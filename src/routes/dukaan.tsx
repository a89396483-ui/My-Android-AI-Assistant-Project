import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Download, Mic, MicOff, PlusCircle, Store, Trash2, Volume2, Upload, Megaphone } from "lucide-react";
import { toast, Toaster } from "sonner";
import { parseSpokenAmount } from "@/lib/dukaan-voice";
import {
  addLedgerEntry,
  formatPKR,
  listCustomerBalances,
  removeLedgerEntry,
  summarizeLedger,
  validateLedgerEntry,
  type LedgerEntry,
  type LedgerEntryType,
} from "@/lib/dukaan-ledger";

const STORAGE_KEY = "ai-buddy-dukaan-ledger-v1";
type Language = "hi" | "ur" | "en";
const UI = { hi: { title: "दुकान का हिसाब", subtitle: "बोलिए और अपना हिसाब दर्ज कीजिए", voice: "बोलकर हिसाब लिखें", sales: "कुल बिक्री", expense: "कुल खर्च", due: "बाकी उधार", newEntry: "नया हिसाब", history: "पुराना हिसाब", save: "हिसाब सेव करें", amount: "रकम (PKR)", customer: "ग्राहक का नाम", backup: "बैकअप डाउनलोड", restore: "बैकअप वापस डालें", balances: "ग्राहकों का बाकी उधार", local: "हिसाब अभी सिर्फ इसी फोन में सेव है। फोन बदलने से पहले बैकअप लें।", empty: "अभी कोई हिसाब नहीं।", types: ["नकद बिक्री", "उधार बिक्री", "उधार वापसी", "दुकान खर्च"] }, ur: { title: "دکان کا حساب", subtitle: "بولیں اور اپنا حساب درج کریں", voice: "بول کر حساب لکھیں", sales: "کل فروخت", expense: "کل خرچ", due: "باقی ادھار", newEntry: "نیا حساب", history: "پرانا حساب", save: "حساب محفوظ کریں", amount: "رقم (PKR)", customer: "گاہک کا نام", backup: "بیک اپ ڈاؤن لوڈ", restore: "بیک اپ واپس ڈالیں", balances: "گاہکوں کا باقی ادھار", local: "حساب ابھی صرف اسی فون میں محفوظ ہے۔ فون بدلنے سے پہلے بیک اپ لیں۔", empty: "ابھی کوئی حساب نہیں۔", types: ["نقد فروخت", "ادھار فروخت", "ادھار واپسی", "دکان کا خرچ"] }, en: { title: "Shop Ledger", subtitle: "Speak and record your shop accounts", voice: "Add an entry by voice", sales: "Total sales", expense: "Total expenses", due: "Credit outstanding", newEntry: "New entry", history: "Recent entries", save: "Save entry", amount: "Amount (PKR)", customer: "Customer name", backup: "Download backup", restore: "Restore backup", balances: "Customer balances", local: "Your ledger is saved only in this phone browser. Download a backup before changing phones.", empty: "No entries yet.", types: ["Cash sale", "Credit sale", "Credit repayment", "Shop expense"] } };

type SpeechResult = { [index: number]: { transcript: string }; length: number };
type SpeechEvent = { results: SpeechResult[] };
type SpeechErrorEvent = { error: string };
type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechEvent) => void) | null;
  onerror: ((event: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};

function understandVoiceCommand(raw: string): { type: LedgerEntryType; amount: string; customer: string; note: string } | null {
  const text = raw.toLocaleLowerCase();
  const numberMatch = parseSpokenAmount(raw);
  if (!numberMatch) return null;
  const amount = numberMatch.amount;
  let type: LedgerEntryType;
  if (/(उधार.*(वापस|जमा|दे दिया)|udhar.*(wapas|jama|de diye)|ادھار.*(واپس|جمع)|واپس|ادا کیا|payment received|paid back)/i.test(text)) type = "credit_payment";
  else if (/(उधार|ادھار|udhar|credit)/i.test(text)) type = "credit_sale";
  else if (/(खर्च|خرچ|kharcha|expense|बिजली|کرایہ|किराया)/i.test(text)) type = "expense";
  else if (/(बिक्री|बेचा|बेची|बेच दिया|فروخت|sale|sold|cash)/i.test(text)) type = "cash_sale";
  else return null;

  let customer = "";
  if (type === "credit_sale" || type === "credit_payment") {
    const beforeAmount = text.slice(0, numberMatch.index).replace(/(आज|कल|ने|نے|کو|کوئی|को|का|की|के|लिए|मुझे|ग्राहक|customer|उधार|ادھار|واپس|جما|جما|جما|जमा|दे दिया|ne|ko|ka|ki|ke|liye|aaj|kal|udhar)/g, " ").trim();
    customer = beforeAmount.split(/\s+/).filter(Boolean).slice(-2).join(" ");
    if (!customer) {
      const afterAmount = text.slice(numberMatch.index + numberMatch.length);
      customer = afterAmount.replace(/(रुपये|रुपया|का|की|उधार|लिया|दिया|जमा|वापस|ہے|روپے)/g, " ").trim().split(/\s+/).slice(0, 2).join(" ");
    }
  }
  return { type, amount, customer, note: raw };
}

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
  const [voiceText, setVoiceText] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(true);
  const [speechLanguage, setSpeechLanguage] = useState("hi-IN");
  const [language, setLanguage] = useState<Language>("hi");
  const labels = UI[language];
  const customerBalances = useMemo(() => listCustomerBalances(entries), [entries]);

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

  function startVoice() {
    const speechWindow = window as SpeechWindow;
    if (!window.isSecureContext) {
      toast.error("Voice ke liye website HTTPS par kholna zaroori hai.");
      return;
    }
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setVoiceSupported(false);
      toast.error("Is browser mein voice typing available nahi. Chrome Android ya neeche wala form use karein.");
      return;
    }
    const recognition = new Recognition();
    recognition.lang = speechLanguage;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const spoken = event.results[0]?.[0]?.transcript ?? "";
      setVoiceText(spoken);
      const parsed = understandVoiceCommand(spoken);
      if (!parsed) {
        toast.error("Baat poori samajh nahi aayi. Amount ke saath sale, udhar, wapsi ya kharcha bhi boliye.");
        return;
      }
      setType(parsed.type);
      setAmount(parsed.amount);
      setCustomer(parsed.customer);
      setNote(parsed.note);
      toast.success("Baat form mein aa gayi. Naam aur rakam check karke phir save karein.");
    };
    recognition.onerror = (event) => {
      const messages: Record<string, string> = {
        "not-allowed": "Microphone permission band hai. Browser site settings mein Microphone Allow karein.",
        "service-not-allowed": "Browser ne voice service ki ijazat nahi di. Chrome mein dobara koshish karein.",
        "audio-capture": "Microphone nahi mil raha. Phone ka mic check karein.",
        "no-speech": "Awaaz nahi mili. Mic dabakar saaf aur thoda qareeb se boliye.",
        network: "Voice pehchanne ke liye internet connection check karein.",
        "language-not-supported": "Yeh zaban is browser mein support nahi. Hindi ya English try karein.",
        aborted: "Voice entry rok di gayi. Dobara mic dabayein.",
      };
      toast.error(messages[event.error] ?? "Awaaz samajh nahi aayi. Dobara koshish karein.");
      setListening(false);
    };
    recognition.onend = () => setListening(false);
    try {
      setListening(true);
      recognition.start();
    } catch {
      setListening(false);
      toast.error("Mic start nahi hua. Page refresh karke microphone permission check karein.");
    }
  }

  function readSummary() {
    if (!("speechSynthesis" in window)) {
      toast.error("Is browser mein awaaz sunane ki suvidha nahi.");
      return;
    }
    const message = language === "ur"
      ? `کل فروخت ${formatPKR(summary.totalSalesPaisa)}۔ خرچ ${formatPKR(summary.expensesPaisa)}۔ باقی ادھار ${formatPKR(summary.outstandingCreditPaisa)}۔`
      : language === "en"
        ? `Total sales ${formatPKR(summary.totalSalesPaisa)}. Expenses ${formatPKR(summary.expensesPaisa)}. Outstanding credit ${formatPKR(summary.outstandingCreditPaisa)}.`
        : `आज की कुल बिक्री ${formatPKR(summary.totalSalesPaisa)}। खर्च ${formatPKR(summary.expensesPaisa)}। बाकी उधार ${formatPKR(summary.outstandingCreditPaisa)}।`;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(message));
  }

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

  async function restoreBackup(file?: File) {
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      const rows = Array.isArray(parsed) ? parsed : (parsed && typeof parsed === "object" && "entries" in parsed ? (parsed as { entries: unknown }).entries : null);
      if (!Array.isArray(rows)) throw new Error("Invalid backup");
      const ordered = [...rows].sort((a, b) => Date.parse((a as LedgerEntry).createdAt) - Date.parse((b as LedgerEntry).createdAt));
      const restored: LedgerEntry[] = [];
      for (const row of ordered) {
        if (!row || typeof row !== "object" || validateLedgerEntry(row as LedgerEntry).length) throw new Error("Invalid entry");
        restored.push(...addLedgerEntry(restored, row as LedgerEntry).slice(restored.length));
      }
      setEntries(restored);
      toast.success("Backup restored successfully.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Backup file is invalid."); }
  }

  function removeEntry(id: string) {
    if (!window.confirm("Delete this entry?")) return;
    try { setEntries(removeLedgerEntry(entries, id)); } catch (error) { toast.error(error instanceof Error ? error.message : "Cannot delete this entry."); }
  }

  const cards = [
    [labels.sales, summary.totalSalesPaisa],
    [labels.expense, summary.expensesPaisa],
    [language === "hi" ? "बिक्री में से खर्च घटाकर" : language === "ur" ? "فروخت میں سے خرچ نکال کر" : "Sales minus expenses", summary.salesLessExpensesPaisa],
    [labels.due, summary.outstandingCreditPaisa],
  ] as const;

  return (
    <main className="min-h-dvh bg-background px-4 py-5 text-foreground">
      <Toaster position="top-center" />
      <div dir={language === "ur" ? "rtl" : "ltr"} className="mx-auto max-w-2xl space-y-5">
        <header className="flex items-center gap-3">
          <div className="grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground"><Store /></div>
          <div>
            <p className="text-sm text-muted-foreground">AI-Buddy • Simple shop tool</p>
            <h1 className="text-2xl font-bold">{labels.title}</h1>
            <p className="text-sm text-muted-foreground">{labels.subtitle}</p>
          </div>
          <Link to="/dukaan-marketing" className="inline-flex items-center gap-1 rounded-xl bg-primary/10 px-2 py-2 text-xs font-bold"><Megaphone className="size-4"/> Marketing</Link>\n          <select aria-label="Language" value={language} onChange={(event) => { const next = event.target.value as Language; setLanguage(next); setSpeechLanguage(next === "hi" ? "hi-IN" : next === "ur" ? "ur-PK" : "en-US"); }} className="ms-auto rounded-xl border border-input bg-background p-2 text-sm"><option value="hi">हिंदी</option><option value="ur">اردو</option><option value="en">English</option></select>
        </header>

        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          {labels.local} Cloud sync aur login abhi available nahi.
        </div>

        <section className="rounded-3xl border border-primary/20 bg-gradient-to-br from-primary/10 via-card to-card p-5 text-center shadow-sm">
          <p className="text-base font-bold">🎙️ {labels.voice}</p>
          <p className="mt-1 text-sm text-muted-foreground">Misal: “Aaj 5000 ki sale hui” ya “Ali ne 1000 udhar liya”.</p>
          <div className="mt-3 flex justify-center gap-2">
            <button type="button" onClick={() => { setLanguage("hi"); setSpeechLanguage("hi-IN"); }}
              className={`rounded-full px-3 py-2 text-xs font-semibold ${speechLanguage === "hi-IN" ? "bg-primary text-primary-foreground" : "bg-secondary"}`}>हिंदी</button>
            <button type="button" onClick={() => { setLanguage("ur"); setSpeechLanguage("ur-PK"); }}
              className={`rounded-full px-3 py-2 text-xs font-semibold ${speechLanguage === "ur-PK" ? "bg-primary text-primary-foreground" : "bg-secondary"}`}>اردو</button>
            <button type="button" onClick={() => { setLanguage("en"); setSpeechLanguage("en-US"); }} className={`rounded-full px-3 py-2 text-xs font-semibold ${speechLanguage === "en-US" ? "bg-primary text-primary-foreground" : "bg-secondary"}`}>English</button>
          </div>
          <button type="button" onClick={startVoice} disabled={listening}
            className="mx-auto mt-4 flex min-h-20 min-w-20 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition active:scale-95 disabled:opacity-60"
            aria-label="Start voice entry">
            {listening ? <MicOff className="size-9" /> : <Mic className="size-9" />}
          </button>
          <p className="mt-2 text-sm font-semibold">{listening ? "Sun raha hoon… ab boliye" : "Mic dabayein aur boliye"}</p>
          <p className="mt-1 text-xs text-muted-foreground">Chrome mein microphone Allow rakhein aur internet on ho. Urdu voice ki availability phone aur browser par depend karti hai; na chale to Hindi ya English try karein.</p>
          {voiceText && <p className="mt-3 rounded-xl bg-background/80 p-3 text-sm" aria-live="polite">Aapne kaha: “{voiceText}”</p>}
          {!voiceSupported && <p className="mt-2 text-xs text-muted-foreground">Voice support nahi mila — neeche buttons aur form se hisaab likh sakte hain.</p>}
          <button type="button" onClick={readSummary} className="mx-auto mt-3 inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-medium">
            <Volume2 className="size-4" /> Mera hisaab sunaao
          </button>
        </section>

        <section className="grid grid-cols-2 gap-3">
          {cards.map(([label, value]) => (
            <div key={label} className="rounded-2xl border border-border bg-card p-3">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="mt-1 break-words text-lg font-bold">{formatPKR(value)}</p>
            </div>
          ))}
        </section>

        <section className="grid grid-cols-2 gap-3">
          {[
            { value: "cash_sale" as const, label: "Bikri", hint: "Paise aaye", emoji: "🛍️" },
            { value: "credit_sale" as const, label: "Udhar diya", hint: "Customer ne liya", emoji: "📒" },
            { value: "credit_payment" as const, label: "Udhar wapas", hint: "Paise mile", emoji: "🤝" },
            { value: "expense" as const, label: "Kharcha", hint: "Paise gaye", emoji: "💸" },
          ].map((item) => (
            <button key={item.value} type="button" onClick={() => setType(item.value)}
              className={`min-h-24 rounded-2xl border p-3 text-left transition ${type === item.value ? "border-primary bg-primary/10 ring-2 ring-primary/20" : "border-border bg-card"}`}>
              <span className="text-2xl">{item.emoji}</span>
              <span className="mt-1 block font-bold">{item.label}</span>
              <span className="block text-xs text-muted-foreground">{item.hint}</span>
            </button>
          ))}
        </section>

        <form onSubmit={submit} className="space-y-3 rounded-2xl border border-border bg-card p-4">
          <h2 className="text-lg font-bold">{labels.newEntry}</h2>
          <label className="block space-y-1 text-sm font-medium">
            Kis cheez ka hisab?
            <select value={type} onChange={(event) => setType(event.target.value as LedgerEntryType)}
              className="w-full rounded-xl border border-input bg-background p-3 text-base">
              {TYPES.map((item, index) => <option key={item.value} value={item.value}>{labels.types[index]}</option>)}
            </select>
          </label>
          <label className="block space-y-1 text-sm font-medium">
            {labels.amount}
            <input inputMode="decimal" type="number" min="0.01" step="0.01" value={amount}
              onChange={(event) => setAmount(event.target.value)} placeholder="Misal: 250" required
              className="w-full rounded-xl border border-input bg-background p-3 text-base" />
          </label>
          {needsCustomer && (
            <label className="block space-y-1 text-sm font-medium">
              {labels.customer}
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
            <PlusCircle className="size-5" /> {labels.save}
          </button>
        </form>

        <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
          <h2 className="text-lg font-bold">{labels.balances}</h2>
          {customerBalances.length === 0 ? <p className="text-sm text-muted-foreground">{labels.empty}</p> : <ul className="divide-y divide-border">{customerBalances.map((row) => <li key={row.customerName} className="flex justify-between gap-3 py-2"><span>{row.customerName}</span><strong>{formatPKR(row.balancePaisa)}</strong></li>)}</ul>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">{labels.history}</h2>
            <div className="flex flex-wrap gap-2"><button type="button" onClick={backup} disabled={!loaded || entries.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-secondary px-3 py-2 text-sm font-semibold disabled:opacity-50">
              <Download className="size-4" /> {labels.backup}
            </button><label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm font-semibold"><Upload className="size-4" />{labels.restore}<input type="file" accept=".json,application/json" className="sr-only" onChange={(event) => { void restoreBackup(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label></div>
          </div>
          {entries.length === 0 ? (
            <p className="rounded-xl bg-secondary/60 p-4 text-sm text-muted-foreground">{labels.empty}</p>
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
