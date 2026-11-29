import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Download, PlusCircle, Store, Trash2 } from "lucide-react";
import { toast, Toaster } from "sonner";
import {
  addLedgerEntry,
  formatPKR,
  summarizeLedger,
  validateLedgerEntry,
  type LedgerEntry,
  type LedgerEntryType,
} from "@/lib/dukaan-ledger";

const STORAGE_KEY = "ai-buddy-dukaan-ledger-v1";

export const Route = createFileRoute("/dukaan")({
  head: () => ({
    meta: [
      { title: "Dukaan Hisab — AI-Buddy" },
      { name: "description", content: "Simple shop sales, expenses and customer credit ledger." },
    ],
  }),
  component: DukaanPage,
});

const TYPES: { value: LedgerEntryType; label: string }[] = [
  { value: "cash_sale", label: "Cash sale" },
  { value: "credit_sale", label: "Udhar sale" },
  { value: "credit_payment", label: "Udhar payment received" },
  { value: "expense", label: "Shop expense" },
];

function DukaanPage() {
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [type, setType] = useState<LedgerEntryType>("cash_sale");
  const [amount, setAmount] = useState("");
  const [customer, setCustomer] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const safeEntries = parsed.filter((item): item is LedgerEntry => {
            if (!item || typeof item !== "object") return false;
            try { return validateLedgerEntry(item as LedgerEntry).length === 0; }
            catch { return false; }
          });
          setEntries(safeEntries);
        }
      }
    } catch {
      toast.error("Saved shop data could not be read. Please restore your backup if you have one.");
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch {
      toast.error("Phone storage is full. Download a backup and free some space.");
    }
  }, [entries, loaded]);

  const summary = useMemo(() => summarizeLedger(entries), [entries]);
  const needsCustomer = type === "credit_sale" || type === "credit_payment";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric <= 0 || !Number.isSafeInteger(Math.round(numeric * 100))) {
      toast.error("Enter an amount greater than zero.");
      return;
    }
    const entry: LedgerEntry = {
      id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
      type,
      amountPaisa: Math.round(numeric * 100),
      createdAt: new Date().toISOString(),
      customerName: needsCustomer ? customer.trim() : undefined,
      note: note.trim() || undefined,
    };
    try {
      setEntries((current) => addLedgerEntry(current, entry));
      setAmount("");
      setCustomer("");
      setNote("");
      toast.success("Hisab saved on this phone.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save this entry.");
    }
  }

  function backup() {
    const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), entries }, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "dukaan-hisab-backup.json";
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success("Backup downloaded.");
  }

  function removeEntry(id: string) {
    if (!window.confirm("Delete this entry from this phone? This cannot be undone unless you have a backup.")) return;
    setEntries((current) => current.filter((entry) => entry.id !== id));
  }

  const cards = [
    ["Total sales", summary.totalSalesPaisa],
    ["Shop expenses", summary.expensesPaisa],
    ["Sales minus expenses", summary.salesLessExpensesPaisa],
    ["Customers' udhar left", summary.outstandingCreditPaisa],
  ] as const;

  return (
    <main className="min-h-dvh bg-background px-4 py-5 text-foreground">
      <Toaster position="top-center" />
      <div className="mx-auto max-w-2xl space-y-5">
        <header className="flex items-center gap-3">
          <div className="grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground"><Store /></div>
          <div>
            <p className="text-sm text-muted-foreground">AI-Buddy • Simple shop tool</p>
            <h1 className="text-2xl font-bold">Dukaan Hisab</h1>
            <p className="text-sm text-muted-foreground">Sales, udhar aur kharcha — ek jagah.</p>
          </div>
        </header>

        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <strong>Important:</strong> Abhi data sirf isi phone ke browser mein save hota hai. App data clear, phone change ya browser change karne se pehle backup download karein. Is first version mein cloud sync ya login nahi hai.
        </div>

        <section className="grid grid-cols-2 gap-3">
          {cards.map(([label, value]) => (
            <div key={label} className="rounded-2xl border border-border bg-card p-3">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="mt-1 break-words text-lg font-bold">{formatPKR(value)}</p>
            </div>
          ))}
        </section>

        <form onSubmit={submit} className="space-y-3 rounded-2xl border border-border bg-card p-4">
          <h2 className="text-lg font-bold">Naya hisab likhein</h2>
          <label className="block space-y-1 text-sm font-medium">
            Kis cheez ka hisab?
            <select value={type} onChange={(event) => setType(event.target.value as LedgerEntryType)}
              className="w-full rounded-xl border border-input bg-background p-3 text-base">
              {TYPES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label className="block space-y-1 text-sm font-medium">
            Amount (PKR)
            <input inputMode="decimal" type="number" min="0.01" step="0.01" value={amount}
              onChange={(event) => setAmount(event.target.value)} placeholder="Misal: 250" required
              className="w-full rounded-xl border border-input bg-background p-3 text-base" />
          </label>
          {needsCustomer && (
            <label className="block space-y-1 text-sm font-medium">
              Customer ka naam
              <input value={customer} onChange={(event) => setCustomer(event.target.value)}
                placeholder="Customer name" required maxLength={80}
                className="w-full rounded-xl border border-input bg-background p-3 text-base" />
            </label>
          )}
          <label className="block space-y-1 text-sm font-medium">
            Note (optional)
            <input value={note} onChange={(event) => setNote(event.target.value)} maxLength={120}
              placeholder="Kya cheez / kis liye?" className="w-full rounded-xl border border-input bg-background p-3 text-base" />
          </label>
          <button type="submit" disabled={!loaded}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 font-bold text-primary-foreground disabled:opacity-50">
            <PlusCircle className="size-5" /> Hisab save karein
          </button>
        </form>

        <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Aaj tak ka record</h2>
            <button type="button" onClick={backup} disabled={!loaded || entries.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-secondary px-3 py-2 text-sm font-semibold disabled:opacity-50">
              <Download className="size-4" /> Backup
            </button>
          </div>
          {entries.length === 0 ? (
            <p className="rounded-xl bg-secondary/60 p-4 text-sm text-muted-foreground">Abhi koi hisab nahi. Pehli sale ya kharcha yahan likhein.</p>
          ) : (
            <ul className="divide-y divide-border">
              {[...entries].reverse().map((entry) => (
                <li key={entry.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{TYPES.find((item) => item.value === entry.type)?.label}</p>
                    {entry.customerName && <p className="text-sm text-muted-foreground">{entry.customerName}</p>}
                    {entry.note && <p className="break-words text-sm text-muted-foreground">{entry.note}</p>}
                    <p className="text-xs text-muted-foreground">{new Date(entry.createdAt).toLocaleString()}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <strong>{formatPKR(entry.amountPaisa)}</strong>
                    <button type="button" onClick={() => removeEntry(entry.id)} aria-label="Delete entry"
                      className="rounded-lg p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="text-xs leading-relaxed text-muted-foreground">
          Note: “Sales minus expenses” is not final business profit. Stock purchase cost, returns and taxes are not included yet. Keep a paper record until you have tested this tool and confirmed your backup.
        </p>
      </div>
    </main>
  );
}
