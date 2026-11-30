import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen, Music, Store, Megaphone } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AI-Buddy — Your simple AI helper" },
      { name: "description", content: "Simple tools for shopkeepers and creative work." },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  return (
    <main className="min-h-dvh bg-background px-4 py-8 text-foreground">
      <div className="mx-auto max-w-xl space-y-6">
        <header className="rounded-3xl border border-primary/20 bg-gradient-to-br from-primary/15 via-card to-card p-6">
          <p className="text-sm font-semibold text-muted-foreground">AI-Buddy</p>
          <h1 className="mt-2 text-3xl font-bold">Simple tools for everyday work</h1>
          <p className="mt-2 text-sm text-muted-foreground">Choose a tool to get started.</p>
        </header>
        <Link to="/dukaan" className="flex min-h-28 items-center gap-4 rounded-2xl border border-primary/30 bg-card p-5 transition hover:bg-primary/10">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground"><Store className="size-7" /></span>
          <span><strong className="block text-xl">Dukaan Hisab</strong><span className="text-sm text-muted-foreground">Sales, customer credit, repayments and expenses</span></span>
          <BookOpen className="ms-auto size-5" />
        </Link>
        <Link to="/dukaan-marketing" className="flex min-h-28 items-center gap-4 rounded-2xl border border-primary/30 bg-card p-5 transition hover:bg-primary/10">\n          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground"><Megaphone className="size-7" /></span>\n          <span><strong className="block text-xl">Dukaan Marketing</strong><span className="text-sm text-muted-foreground">Offers, customer comeback and reply templates</span></span>\n          <BookOpen className="ms-auto size-5" />\n        </Link>\n        <Link to="/song" className="flex min-h-28 items-center gap-4 rounded-2xl border border-border bg-card p-5 transition hover:bg-secondary">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-secondary"><Music className="size-7" /></span>
          <span><strong className="block text-xl">AI Song Creator</strong><span className="text-sm text-muted-foreground">Create song lyrics in different languages</span></span>
          <BookOpen className="ms-auto size-5" />
        </Link>
      </div>
    </main>
  );
}
