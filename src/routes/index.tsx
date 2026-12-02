import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Jogo da Memória" },
      { name: "description", content: "Encontre todos os pares no menor número de jogadas." },
      { property: "og:title", content: "Jogo da Memória" },
      { property: "og:description", content: "Encontre todos os pares no menor número de jogadas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const SYMBOLS = ["🌵", "🍉", "🦜", "🌻", "🐢", "🍋", "🦋", "🌙"];

type Card = { id: number; symbol: string };

function shuffle(): Card[] {
  const deck = [...SYMBOLS, ...SYMBOLS].map((symbol, id) => ({ id, symbol }));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const a = deck[i]!;
    deck[i] = deck[j]!;
    deck[j] = a;
  }
  return deck;
}

function Index() {
  const [deck, setDeck] = useState<Card[]>([]);
  const [open, setOpen] = useState<number[]>([]);
  const [found, setFound] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);

  const restart = () => {
    setDeck(shuffle());
    setOpen([]);
    setFound([]);
    setMoves(0);
  };

  useEffect(restart, []);

  useEffect(() => {
    if (open.length !== 2) return;
    const [a, b] = open.map((i) => deck[i]?.symbol);
    setMoves((m) => m + 1);
    if (a && a === b) {
      setFound((f) => [...f, a]);
      setOpen([]);
      return;
    }
    const t = setTimeout(() => setOpen([]), 800);
    return () => clearTimeout(t);
  }, [open, deck]);

  const flip = (i: number) => {
    const card = deck[i];
    if (!card || open.length === 2 || open.includes(i) || found.includes(card.symbol)) return;
    setOpen((o) => [...o, i]);
  };

  const won = deck.length > 0 && found.length === SYMBOLS.length;

  return (
    <main className="min-h-screen bg-background px-4 py-12 text-foreground">
      <div className="mx-auto max-w-xl">
        <h1 className="font-display text-5xl font-bold tracking-tight text-primary">Jogo da Memória</h1>
        <p className="mt-2 text-muted-foreground">Vire duas cartas por vez e encontre todos os pares.</p>
        <div className="mt-6 flex items-center justify-between">
          <span className="text-lg font-semibold">Jogadas: {moves}</span>
          <button
            onClick={restart}
            className="rounded-full bg-primary px-5 py-2 font-semibold text-primary-foreground transition hover:opacity-90"
          >
            Recomeçar
          </button>
        </div>
        {won && (
          <p className="mt-4 rounded-xl bg-accent p-4 text-center font-semibold text-accent-foreground">
            Parabéns! Você venceu em {moves} jogadas 🎉
          </p>
        )}
        <div className="mt-6 grid grid-cols-4 gap-3">
          {deck.map((card, i) => {
            const shown = open.includes(i) || found.includes(card.symbol);
            return (
              <button
                key={card.id}
                aria-label={shown ? card.symbol : "Carta virada"}
                onClick={() => flip(i)}
                className={`aspect-square rounded-2xl text-4xl shadow-md transition-all duration-300 ${
                  shown ? "bg-card" : "bg-secondary hover:scale-105"
                } ${found.includes(card.symbol) ? "opacity-60" : ""}`}
              >
                {shown ? card.symbol : ""}
              </button>
            );
          })}
        </div>
      </div>
    </main>
  );
}
