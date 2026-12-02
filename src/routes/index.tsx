import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Session } from "@supabase/supabase-js";

type Contact = { id: string; phone: string; created_at: string };
type Page = "dashboard" | "send" | "calendar" | "general" | "noResponse";
const LOGIN_EMAIL = "maxvisiontv@remarket.local";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "Remarket_MaxV" }, { name: "description", content: "Gestão de remarketing" }] }),
  component: App,
});

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [checking, setChecking] = useState(true);
  const [page, setPage] = useState<Page>("dashboard");
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [username, setUsername] = useState("MaxVisionTV");
  const [password, setPassword] = useState("");
  const [numbers, setNumbers] = useState("");
  const [contactSearch, setContactSearch] = useState("");
  const [selectedDate, setSelectedDate] = useState(localDate(new Date()));
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const clock = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(clock);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) setError(error.message);
      setSession(data.session);
      setChecking(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setChecking(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session) void loadContacts();
    else setContacts([]);
  }, [session]);

  async function loadContacts() {
    setLoading(true);
    const { data, error } = await supabase.from("contacts").select("id, phone, created_at").order("created_at", { ascending: false });
    if (error) setError("Não foi possível carregar os contatos: " + error.message);
    else setContacts((data ?? []) as Contact[]);
    setLoading(false);
  }

  async function login(e: React.FormEvent) {
    e.preventDefault(); setError(""); setLoading(true);
    if (username.trim().toLowerCase() !== "maxvisiontv") {
      setError("Usuário ou senha inválidos."); setLoading(false); return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email: LOGIN_EMAIL, password });
    if (error) setError(`Falha no login (${error.status ?? "sem status"}): ${error.message}. Verifique se o site está apontando para o projeto Supabase IPTV App e se a senha foi cadastrada corretamente.`);
    setLoading(false);
  }

  async function logout() {
    await supabase.auth.signOut();
    setPage("dashboard");
    setPassword("");
  }

  function normalizeMobilePhone(raw: string) {
    const digits = raw.replace(/\D/g, "");
    // Brasil: 55 + DDD (2 dígitos) + número local. Se tiver 8 dígitos locais, acrescenta 9.
    if (!digits.startsWith("55") || (digits.length !== 12 && digits.length !== 13)) return null;
    if (digits.length === 13) return raw;
    return raw.replace(/^(\D*55\D*\d{2})(\D*)(\d)(.*)$/, "$1$2 9$3$4");
  }

  function handleNumbersPaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text");
    const textarea = e.currentTarget;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const insertion = pasted.endsWith("\\n") ? pasted : pasted + "\\n";
    const next = numbers.slice(0, start) + insertion + numbers.slice(end);
    setNumbers(next);
    const cursor = start + insertion.length;
    requestAnimationFrame(() => {
      textarea.selectionStart = cursor;
      textarea.selectionEnd = cursor;
    });
  }

  async function addNumbers(e: React.FormEvent) {
    e.preventDefault(); setError(""); setNotice("");
    if (!session) return;
    const entries = numbers.split(/[\n,;\t]+/).map((v) => v.trim()).filter(Boolean);
    const normalized = entries.map((phone) => normalizeMobilePhone(phone));
    const invalid = entries.filter((_phone, index) => normalized[index] === null);
    if (invalid.length) { setError(`${invalid.length} número(s) inválido(s). Use +55, DDD e número com 8 ou 9 dígitos.`); return; }
    // Acrescenta o nono dígito apenas quando o número local ainda tem 8 dígitos.
    const unique = [...new Set(normalized.filter((phone): phone is string => phone !== null))];
    setLoading(true);
    const rows = unique.map((phone) => ({ phone, user_id: session.user.id }));
    const { data, error } = await supabase.from("contacts").upsert(rows, { onConflict: "user_id,phone", ignoreDuplicates: true }).select("id");
    if (error) setError("Erro ao salvar: " + error.message);
    else {
      const added = data?.length ?? 0;
      setNotice(`${added} contato(s) adicionado(s). ${unique.length - added} duplicado(s) ignorado(s).`);
      setNumbers("");
      await loadContacts();
    }
    setLoading(false);
  }

  async function deleteContact(id: string) {
    if (!window.confirm("Excluir permanentemente este contato? Esta ação não pode ser desfeita.")) return;
    const { error } = await supabase.from("contacts").delete().eq("id", id);
    if (error) setError("Não foi possível excluir: " + error.message);
    else { setContacts((current) => current.filter((c) => c.id !== id)); setNotice("Contato excluído permanentemente."); }
  }

  async function copyPhones(list: Contact[]) {
    if (!list.length) return;
    await navigator.clipboard.writeText(list.map((c) => c.phone).join("\n"));
    setNotice(`${list.length} número(s) copiado(s).`);
  }

  const dueContacts = useMemo(() => contacts.filter((c) => localDate(new Date(new Date(c.created_at).getTime() + 7 * 86400000)) === selectedDate), [contacts, selectedDate]);
  const today = localDate(new Date());
  const dueToday = contacts.filter((c) => localDate(new Date(new Date(c.created_at).getTime() + 7 * 86400000)) === today);
  const noResponseContacts = contacts.filter((c) => localDate(new Date(new Date(c.created_at).getTime() + 7 * 86400000)) < today);
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0,0,0,0);
  const thisMonth = contacts.filter((c) => new Date(c.created_at) >= monthStart).length;

  if (checking) return <div className="min-h-screen grid place-items-center bg-slate-950 text-white">Carregando segurança…</div>;

  if (!session) return (
    <main className="min-h-screen bg-[#0b1220] flex items-center justify-center p-5 text-white">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center"><div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-violet-600 text-2xl font-bold">M</div><p className="text-sm font-semibold tracking-[0.25em] text-violet-300">MAXVISION</p><h1 className="mt-2 text-3xl font-bold">Remarket_MaxV</h1><p className="mt-2 text-sm text-slate-400">Acesse sua área administrativa</p></div>
        <form onSubmit={login} className="rounded-2xl border border-white/10 bg-slate-900/[0.06] p-7 shadow-2xl">
          <label className="mb-2 block text-sm text-slate-300">Usuário</label><input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" className="mb-5 w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3 outline-none focus:border-violet-500" required />
          <label className="mb-2 block text-sm text-slate-300">Senha</label><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" className="w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-3 outline-none focus:border-violet-500" required />
          {error && <p role="alert" className="mt-4 rounded-lg bg-red-950/400/10 p-3 text-sm text-red-300">{error}</p>}
          <button disabled={loading} className="mt-6 w-full rounded-xl bg-violet-600 px-4 py-3 font-semibold transition hover:bg-violet-500 disabled:opacity-50">{loading ? "Entrando…" : "Entrar no sistema"}</button>
        </form>
        <p className="mt-5 text-center text-xs text-slate-400">Acesso protegido por autenticação Supabase</p>
      </div>
    </main>
  );

  const nav: { id: Page; label: string; icon: string }[] = [
    { id: "dashboard", label: "Dashboard", icon: "▦" },
    { id: "send", label: "Enviar Números", icon: "＋" },
    { id: "calendar", label: "Calendário", icon: "▣" },
    { id: "general", label: "Geral", icon: "☷" },
    { id: "noResponse", label: "Sem resposta", icon: "◷" },
  ];
  const filteredGeneralContacts = contacts.filter((contact) => {
    const query = contactSearch.trim().toLowerCase();
    if (!query) return true;
    const queryDigits = query.replace(/\D/g, "");
    return contact.phone.toLowerCase().includes(query) || (queryDigits.length > 0 && contact.phone.replace(/\D/g, "").includes(queryDigits));
  });
  const visible = page === "calendar" ? dueContacts : page === "general" ? filteredGeneralContacts : page === "noResponse" ? noResponseContacts : [];
  return (
    <div className="min-h-screen bg-[#0b1220] text-slate-100 md:flex">
      <aside className="w-full bg-[#111827] p-5 text-white md:flex md:min-h-screen md:w-64 md:shrink-0 md:flex-col">
        <div className="mb-8 flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-violet-600 font-bold">M</div><div><p className="font-bold">Remarket_MaxV</p><p className="text-xs text-slate-400">Painel administrativo</p></div></div>
        <nav className="grid grid-cols-2 gap-2 md:grid-cols-1">{nav.map((item) => <button key={item.id} onClick={() => { setPage(item.id); setError(""); setNotice(""); }} className={`flex items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium ${page === item.id ? "bg-violet-600 text-white" : "text-slate-300 hover:bg-slate-900/10"}`}><span>{item.icon}</span>{item.label}</button>)}</nav>
        <button onClick={logout} className="mt-6 w-full rounded-xl border border-white/10 px-4 py-3 text-left text-sm text-slate-300 hover:bg-slate-900/10 md:mt-auto">↪ Sair da conta</button>
      </aside>
      <main className="min-w-0 flex-1 p-5 md:p-9">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm text-slate-400">Bem-vindo, MaxVisionTV</p><h1 className="text-2xl font-bold">{nav.find((n) => n.id === page)?.label}</h1></div><div className="flex flex-wrap items-center gap-3"><div className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-2 text-right"><p className="text-sm font-semibold capitalize text-slate-100">{now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })}</p><p className="text-xs capitalize text-slate-400">{now.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" })}</p></div><span className="rounded-full bg-emerald-950/40 px-3 py-1.5 text-xs font-semibold text-emerald-300">● Sistema conectado</span></div></header>
        {error && <div role="alert" className="mb-5 rounded-xl border border-red-900 bg-red-950/40 p-3 text-sm text-red-300">{error}<button className="float-right" onClick={() => setError("")}>✕</button></div>}
        {notice && <div className="mb-5 rounded-xl border border-emerald-900 bg-emerald-950/40 p-3 text-sm text-emerald-300">{notice}</div>}
        {page === "dashboard" && <><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[{label:"Total de contatos",value:contacts.length},{label:"Atenção necessária hoje",value:dueToday.length},{label:"Sem resposta",value:noResponseContacts.length},{label:"Adicionados este mês",value:thisMonth}].map((item) => <div key={item.label} className="rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-sm"><p className="text-sm text-slate-400">{item.label}</p><p className="mt-3 text-4xl font-bold">{item.value}</p></div>)}</div><button onClick={() => { setSelectedDate(today); setPage("calendar"); setError(""); setNotice(""); }} className="mt-6 flex w-full items-center justify-between gap-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-6 text-left transition hover:border-amber-400 hover:bg-amber-500/15"><div><p className="text-lg font-bold text-amber-300">Atenção Necessária</p><p className="mt-1 text-sm text-slate-300">Contatos que completaram 7 dias e precisam receber mensagem hoje</p></div><div className="flex shrink-0 items-center gap-3"><span className="text-3xl font-bold text-amber-300">{dueToday.length}</span><span className="text-sm font-semibold text-amber-200">Ver números →</span></div></button><section className="mt-7 rounded-2xl border border-slate-800 bg-slate-900 p-6"><h2 className="font-semibold">Resumo</h2><p className="mt-2 text-sm text-slate-400">Os contatos ficam disponíveis para remarketing após 7 dias corridos do cadastro.</p><button onClick={() => setPage("calendar")} className="mt-4 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white">Ver contatos disponíveis</button></section></>}
        {page === "send" && <section className="max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-sm"><h2 className="text-lg font-semibold">Cadastrar números</h2><p className="mt-1 text-sm text-slate-400">Cole um ou vários telefones. Separe por linha, vírgula ou ponto e vírgula.</p><form onSubmit={addNumbers}><textarea value={numbers} onChange={(e) => setNumbers(e.target.value)} onPaste={handleNumbersPaste} rows={9} placeholder={"+55 81 9479-1901\n+55 21 97547-1441"} className="mt-5 w-full rounded-xl border border-slate-800 p-4 font-mono text-sm outline-none focus:border-violet-500" required /><button disabled={loading} className="mt-4 rounded-xl bg-violet-600 px-5 py-3 font-semibold text-white disabled:opacity-50">{loading ? "Salvando…" : "Salvar números"}</button></form></section>}
        {page === "calendar" && <><div className="mb-5 flex flex-wrap items-center gap-3"><label className="text-sm font-medium">Data do remarketing</label><input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2" /><button onClick={() => void copyPhones(dueContacts)} className="rounded-lg border border-slate-800 bg-slate-900 px-4 py-2 text-sm font-semibold">Copiar todos</button></div><ContactList list={visible} loading={loading} onDelete={deleteContact} onCopy={copyPhones} /></>}
        {page === "general" && <><div className="mb-5 flex flex-col gap-3 sm:flex-row"><input type="search" value={contactSearch} onChange={(e) => setContactSearch(e.target.value)} placeholder="Pesquisar número específico..." aria-label="Pesquisar número específico" className="min-w-0 flex-1 rounded-xl border border-slate-800 bg-slate-900 px-4 py-3 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-violet-500" /><button onClick={() => setContactSearch("")} className="rounded-lg border border-slate-800 bg-slate-900 px-4 py-2 text-sm font-semibold">Limpar pesquisa</button><button onClick={() => void copyPhones(visible)} className="rounded-lg border border-slate-800 bg-slate-900 px-4 py-2 text-sm font-semibold">Copiar resultados</button></div><p className="mb-3 text-xs text-slate-400">Exibindo {visible.length} de {contacts.length} contato(s)</p><ContactList list={visible} loading={loading} onDelete={deleteContact} onCopy={copyPhones} /></>}
        {page === "noResponse" && <><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-400">Números cujo dia de remarketing terminou sem registro de retorno. Eles permanecem salvos aqui.</p><button onClick={() => void copyPhones(noResponseContacts)} className="rounded-lg border border-slate-800 bg-slate-900 px-4 py-2 text-sm font-semibold">Copiar todos</button></div><ContactList list={visible} loading={loading} onDelete={deleteContact} onCopy={copyPhones} /></>}
      </main>
    </div>
  );
}

function ContactList({ list, loading, onDelete, onCopy }: { list: Contact[]; loading: boolean; onDelete: (id: string) => void; onCopy: (list: Contact[]) => void }) {
  if (loading) return <p className="py-10 text-center text-sm text-slate-400">Carregando contatos…</p>;
  if (!list.length) return <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900 p-12 text-center text-sm text-slate-400">Nenhum contato encontrado para esta seleção.</div>;
  return <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-sm"><div className="flex items-center justify-between border-b border-slate-800 p-4"><span className="text-sm font-semibold">{list.length} contato(s)</span><button onClick={() => void onCopy(list)} className="text-sm font-semibold text-violet-700">Copiar lista</button></div><div className="divide-y divide-slate-100">{list.map((contact) => <div key={contact.id} className="flex items-center justify-between gap-3 px-4 py-3"><div><p className="font-mono text-sm font-medium">{contact.phone}</p><p className="mt-1 text-xs text-slate-400">Cadastro: {new Date(contact.created_at).toLocaleDateString("pt-BR")}</p></div><div className="flex gap-2"><button onClick={() => void navigator.clipboard.writeText(contact.phone)} className="rounded-lg border border-slate-800 px-3 py-2 text-xs">Copiar</button><button onClick={() => onDelete(contact.id)} className="rounded-lg border border-red-900 px-3 py-2 text-xs text-red-600">Excluir</button></div></div>)}</div></div>;
}

function localDate(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
