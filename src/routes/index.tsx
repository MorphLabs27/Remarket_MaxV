import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Remarket_MaxV" },
      { name: "description", content: "Sistema de remarketing." },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
      <div className="text-center">
        <h1 className="text-3xl font-semibold tracking-tight">Remarket_MaxV</h1>
      </div>
    </main>
  );
}
