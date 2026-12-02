import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, Copy, MessageCircle, Megaphone, Bot, Save } from "lucide-react";
import { toast, Toaster } from "sonner";
import { generatePromoMessages, marketingIdeas, buildReplyPreview, eligibleMarketingContacts, approveCampaign, cancelCampaign, type MarketingLanguage, type MarketingTone, type MarketingContact, type MarketingCampaign, type ShopReplySettings } from "@/lib/dukaan-marketing";

export const Route = createFileRoute("/dukaan-marketing")({ component: MarketingPage, head: () => ({ meta: [{ title: "Dukaan Marketing Assistant" }] }) });
const KEYS = { contacts: "dukaan-marketing-contacts-v1", campaigns: "dukaan-marketing-campaigns-v1", replies: "dukaan-marketing-replies-v1" };
const emptyReply: ShopReplySettings = { shopName: "", hours: "", location: "", activeOffer: "", contact: "", awayMessage: "", faqs: [] };
function readSaved<T,>(key: string, fallback: T): T {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) as T : fallback; } catch { return fallback; }
}

function MarketingPage() {
  const [language, setLanguage] = useState<MarketingLanguage>("roman");
  const [tone, setTone] = useState<MarketingTone>("standard");
  const [title, setTitle] = useState(""); const [product, setProduct] = useState(""); const [deal, setDeal] = useState("");
  const [shopName, setShopName] = useState(""); const [phone, setPhone] = useState(""); const [expiry, setExpiry] = useState("");
  const [messages, setMessages] = useState<{broadcast:string;status:string;comeback:string}|null>(null);
  const [contacts, setContacts] = useState<MarketingContact[]>([]);
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [reply, setReply] = useState<ShopReplySettings>(emptyReply);
  const [question, setQuestion] = useState(""); const [answer, setAnswer] = useState("");
  const [tab, setTab] = useState("offer");
  const [ready, setReady] = useState(false);
  const [sendQueue, setSendQueue] = useState<MarketingContact[]>([]);
  const [sendIndex, setSendIndex] = useState(0);
  const [sendMessage, setSendMessage] = useState("");
  const [currentChatOpened, setCurrentChatOpened] = useState(false);

  useEffect(() => { setContacts(readSaved(KEYS.contacts, [])); setCampaigns(readSaved(KEYS.campaigns, [])); setReply(readSaved(KEYS.replies, emptyReply)); setReady(true); }, []);
  useEffect(() => { if (ready) localStorage.setItem(KEYS.contacts, JSON.stringify(contacts)); }, [contacts, ready]);
  useEffect(() => { if (ready) localStorage.setItem(KEYS.campaigns, JSON.stringify(campaigns)); }, [campaigns, ready]);
  useEffect(() => { if (ready) localStorage.setItem(KEYS.replies, JSON.stringify(reply)); }, [reply, ready]);
  const eligible = useMemo(() => eligibleMarketingContacts(contacts), [contacts]);
  const ideas = useMemo(() => marketingIdeas(product || "general retail", language), [product, language]);
  const copy = async (value: string) => { try { await navigator.clipboard.writeText(value); toast.success("Copied."); } catch { toast.error("Copy is unavailable in this browser."); } };
  const share = (value: string) => { window.open("https://wa.me/?text=" + encodeURIComponent(value), "_blank", "noopener,noreferrer"); };
  function openNextCustomer() {
    const customer = sendQueue[sendIndex];
    if (!customer) return;
    let digits = customer.phone.replace(/\\D/g, "");
    if (digits.startsWith("0")) digits = "92" + digits.slice(1);
    else if (digits.length === 10 && digits.startsWith("3")) digits = "92" + digits;
    if (!digits.startsWith("92") || digits.length !== 12) {
      toast.error("Number format check karein: Pakistan mobile 03xxxxxxxxx ya +923xxxxxxxxx.");
      return;
    }
    const personal = sendMessage.replaceAll("{{customer}}", customer.name);
    window.open("https://wa.me/" + digits + "?text=" + encodeURIComponent(personal), "_blank", "noopener,noreferrer");
    setCurrentChatOpened(true);
  }
  function confirmSentAndContinue() {
    setCurrentChatOpened(false);
    setSendIndex(i => i + 1);
  }
  function startSelectedSending(message: string) {
    const recipients = eligible.filter(c => selected.includes(c.id));
    if (!recipients.length) { toast.error("Pehle permission wale customers select karein."); return; }
    setSendQueue(recipients);
    setSendIndex(0);
    setCurrentChatOpened(false);
    setSendMessage(message);
    toast.success(recipients.length + " customer chats ready. Har chat mein Send aap khud dabayenge.");
  }

  function generate(event: FormEvent) {
    event.preventDefault();
    if (!title.trim() || !shopName.trim() || (!product.trim() && !deal.trim())) { toast.error("Enter offer title, product or deal, and shop name."); return; }
    setMessages(generatePromoMessages({ title, product, deal, shopName, phone, expiry, language, tone }));
  }
  function saveDraft() {
    if (!messages) return;
    setCampaigns(old => [{ id: crypto.randomUUID(), title: title.trim(), message: messages.broadcast, createdAt: new Date().toISOString(), recipientIds: selected, status: "draft" }, ...old]);
    toast.success("Draft saved. Nothing was sent."); setTab("history");
  }
  function approve(id: string) {
    const item = campaigns.find(c => c.id === id); if (!item) return;
    try { const updated = approveCampaign(item, contacts); setCampaigns(old => old.map(c => c.id === id ? updated : c)); toast.success("Approval recorded. Sending is not connected."); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Approval failed."); }
  }
  function cancel(id: string) {
    const item = campaigns.find(c => c.id === id); if (!item) return;
    try { const updated = cancelCampaign(item); setCampaigns(old => old.map(c => c.id === id ? updated : c)); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Cancel failed."); }
  }
  function addContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    const name = String(data.get("name") || "").trim(); const number = String(data.get("phone") || "").trim();
    if (!name || number.replace(/\D/g, "").length < 7) { toast.error("Enter a name and valid phone number."); return; }
    if (data.get("consent") !== "yes") { toast.error("Customer permission is required."); return; }
    setContacts(old => [...old, { id: crypto.randomUUID(), name, phone: number, optedIn: true, optedOut: false, interests: [], updatedAt: new Date().toISOString() }]);
    event.currentTarget.reset(); toast.success("Customer permission saved.");
  }
  function addFaq() {
    if (!question.trim() || !answer.trim()) return;
    setReply(old => ({ ...old, faqs: [...old.faqs, { question: question.trim(), answer: answer.trim() }] }));
    setQuestion(""); setAnswer("");
  }
  const preview = buildReplyPreview(reply) + reply.faqs.map(f => "\n\nQ: " + f.question + "\nA: " + f.answer).join("");

  return <main className="min-h-dvh bg-background px-4 py-5 text-foreground"><Toaster position="top-center"/><div className="mx-auto max-w-2xl space-y-5">
    <header className="flex items-center gap-3"><Link to="/dukaan" className="rounded-xl p-2 hover:bg-secondary"><ArrowLeft/></Link><div className="grid size-11 place-items-center rounded-2xl bg-primary text-primary-foreground"><Megaphone/></div><div><h1 className="text-xl font-bold">Dukaan Marketing</h1><p className="text-xs text-muted-foreground">Simple tools for local shops</p></div></header>
    <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm"><strong>Free manual mode.</strong> Create, copy and share offers without a paid AI API. Automatic WhatsApp sending and live auto-replies are not connected. Nothing is sent automatically.</div>
    <nav className="grid grid-cols-4 gap-2">{["offer","customers","replies","history"].map(k => <button key={k} onClick={() => setTab(k)} className={"min-h-12 rounded-xl text-xs font-bold capitalize " + (tab===k ? "bg-primary text-primary-foreground" : "bg-secondary")}>{k}</button>)}</nav>

    {tab==="offer" && <section className="space-y-4">
      <form onSubmit={generate} className="space-y-3 rounded-2xl border border-border bg-card p-4"><h2 className="text-lg font-bold">Create an offer</h2>
        <div className="grid grid-cols-2 gap-2"><label className="text-sm">Language<select value={language} onChange={e=>setLanguage(e.target.value as MarketingLanguage)} className="mt-1 w-full rounded-xl border bg-background p-3"><option value="roman">Roman Urdu</option><option value="ur">اردو</option><option value="hi">हिंदी</option><option value="en">English</option></select></label>
        <label className="text-sm">Style<select value={tone} onChange={e=>setTone(e.target.value as MarketingTone)} className="mt-1 w-full rounded-xl border bg-background p-3"><option value="standard">Normal</option><option value="urgent">Urgent sale</option><option value="festive">Festive</option><option value="weekend">Weekend</option><option value="vip">VIP invite</option></select></label></div>
        <label className="block text-sm">Offer title<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={90} placeholder="Grand opening offer" className="mt-1 w-full rounded-xl border bg-background p-3"/></label>
        <label className="block text-sm">Product / service<input value={product} onChange={e=>setProduct(e.target.value)} maxLength={90} placeholder="Clothes, grocery, food..." className="mt-1 w-full rounded-xl border bg-background p-3"/></label>
        <label className="block text-sm">Discount / deal<input value={deal} onChange={e=>setDeal(e.target.value)} maxLength={90} placeholder="20% off / Buy 2 get 1" className="mt-1 w-full rounded-xl border bg-background p-3"/></label>
        <label className="block text-sm">Shop name<input value={shopName} onChange={e=>setShopName(e.target.value)} maxLength={80} placeholder="Your shop name" className="mt-1 w-full rounded-xl border bg-background p-3"/></label>
        <label className="block text-sm">Phone / WhatsApp<input value={phone} onChange={e=>setPhone(e.target.value)} inputMode="tel" maxLength={24} placeholder="03xx xxxxxxx" className="mt-1 w-full rounded-xl border bg-background p-3"/></label>
        <label className="block text-sm">Expiry (optional)<input type="date" value={expiry} onChange={e=>setExpiry(e.target.value)} className="mt-1 w-full rounded-xl border bg-background p-3"/></label>
        <button className="min-h-14 w-full rounded-xl bg-primary font-bold text-primary-foreground">Generate 3 messages</button>
      </form>
      {messages && <div className="space-y-3">{([{key:"broadcast",label:"WhatsApp broadcast / group"},{key:"status",label:"WhatsApp status"},{key:"comeback",label:"Bring old customers back"}] as const).map(m=><article key={m.key} className="space-y-2 rounded-2xl border bg-card p-4"><h3 className="font-bold">{m.label}</h3><p className="whitespace-pre-wrap break-words text-sm">{messages[m.key]}</p><div className="grid grid-cols-2 gap-2"><button onClick={()=>void copy(messages[m.key])} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-secondary font-semibold"><Copy size={17}/>Copy</button><button onClick={()=>share(messages[m.key])} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-green-600 font-semibold text-white"><MessageCircle size={17}/>WhatsApp</button></div></article>)}<button onClick={saveDraft} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl border border-primary bg-primary/10 font-bold"><Save/>Save campaign draft</button></div>}
      <div className="space-y-3 rounded-2xl border border-green-600/30 bg-green-600/5 p-4">
        <h3 className="font-bold">Send to selected customers</h3>
        <p className="text-sm text-muted-foreground">Only customers who agreed to receive offers can be selected. WhatsApp opens one customer at a time with a personal message already typed. Review it and press Send in WhatsApp; then return here and open the next chat.</p>
        <button type="button" disabled={!messages || selected.filter(id=>eligible.some(c=>c.id===id)).length===0} onClick={()=>messages && startSelectedSending(messages.broadcast.replace(shopName, shopName + "\\nDear {{customer}},"))} className="min-h-12 w-full rounded-xl bg-green-700 font-bold text-white disabled:opacity-50">Start sending to {selected.filter(id=>eligible.some(c=>c.id===id)).length} selected</button>
        {sendQueue.length>0 && <div className="space-y-2 rounded-xl border bg-card p-3">
          <p className="text-sm font-semibold">Progress: {Math.min(sendIndex,sendQueue.length)} / {sendQueue.length} confirmed</p>
          {sendIndex<sendQueue.length ? <><p className="text-sm">{currentChatOpened ? "WhatsApp chat opened for " + sendQueue[sendIndex].name + ". Send the message in WhatsApp, then confirm below." : "Next customer: " + sendQueue[sendIndex].name}</p>{!currentChatOpened ? <button type="button" onClick={openNextCustomer} className="min-h-12 w-full rounded-xl bg-green-600 font-bold text-white">Open WhatsApp chat</button> : <button type="button" onClick={confirmSentAndContinue} className="min-h-12 w-full rounded-xl bg-primary font-bold text-primary-foreground">I sent it — next customer</button>}</> : <p className="text-sm text-green-700">All selected chats confirmed by you.</p>}
          <button type="button" onClick={()=>{setSendQueue([]);setSendIndex(0);setCurrentChatOpened(false);}} className="min-h-10 w-full rounded-xl border text-sm">Clear sending list</button>
        </div>}
      </div>
      <div className="rounded-2xl border bg-card p-4"><h3 className="mb-2 flex items-center gap-2 font-bold"><Bot/>3 marketing ideas</h3><ul className="list-disc space-y-2 ps-5 text-sm">{ideas.map((x,i)=><li key={i}>{x}</li>)}</ul></div>
    </section>}

    {tab==="customers" && <section className="space-y-4"><div className="rounded-2xl border bg-card p-4"><h2 className="font-bold">Customer permission list</h2><p className="mt-1 text-sm text-muted-foreground">Only add customers who clearly agreed to receive promotional messages. Ledger contacts are not automatically opted in.</p><form onSubmit={addContact} className="mt-3 space-y-2"><input name="name" required placeholder="Customer name" className="w-full rounded-xl border bg-background p-3"/><input name="phone" required inputMode="tel" placeholder="Phone number" className="w-full rounded-xl border bg-background p-3"/><label className="flex gap-2 text-sm"><input name="consent" type="checkbox" value="yes" className="size-4"/>Customer agreed to receive offers.</label><button className="min-h-12 w-full rounded-xl bg-primary font-bold text-primary-foreground">Save customer</button></form></div>
      <div className="rounded-2xl border bg-card p-4"><h3 className="font-bold">Eligible customers: {eligible.length}</h3>{contacts.map(c=><div key={c.id} className="flex items-center gap-2 border-b py-3"><input type="checkbox" checked={selected.includes(c.id)} disabled={!c.optedIn||c.optedOut} onChange={e=>setSelected(old=>e.target.checked?[...old,c.id]:old.filter(id=>id!==c.id))}/><div className="min-w-0 flex-1"><p className="font-semibold">{c.name}</p><p className="text-xs text-muted-foreground">{c.phone} • {c.optedOut?"Opted out":"Permission recorded"}</p></div><button onClick={()=>{setContacts(old=>old.map(x=>x.id===c.id?{...x,optedOut:true,optedIn:false}:x));setSelected(old=>old.filter(id=>id!==c.id));}} className="rounded-lg border px-2 py-2 text-xs">Opt out</button></div>)}<p className="mt-2 text-xs text-muted-foreground">Selected: {selected.filter(id=>eligible.some(c=>c.id===id)).length}. Stored only on this phone.</p></div></section>}

    {tab==="replies" && <section className="space-y-3 rounded-2xl border bg-card p-4"><h2 className="flex items-center gap-2 text-lg font-bold"><Bot/>Shop reply helper</h2><p className="text-sm text-muted-foreground">Save reusable replies. Live automatic replies require an official WhatsApp Business Platform connection.</p>
      {([["shopName","Shop name"],["hours","Opening / closing times"],["location","Shop location"],["activeOffer","Current offer"],["contact","Contact number"],["awayMessage","After-hours message"]] as const).map(([key,label])=><label key={key} className="block text-sm">{label}<input value={reply[key]} onChange={e=>setReply(old=>({...old,[key]:e.target.value}))} className="mt-1 w-full rounded-xl border bg-background p-3"/></label>)}
      <h3 className="font-bold">Frequently asked questions</h3><input value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Customer question" className="w-full rounded-xl border bg-background p-3"/><textarea value={answer} onChange={e=>setAnswer(e.target.value)} placeholder="Your answer" rows={2} className="w-full rounded-xl border bg-background p-3"/><button onClick={()=>{if(question.trim()&&answer.trim()){setReply(old=>({...old,faqs:[...old.faqs,{question:question.trim(),answer:answer.trim()}]}));setQuestion("");setAnswer("");}}} className="min-h-11 w-full rounded-xl bg-secondary font-bold">Add FAQ</button>
      {reply.faqs.map((f,i)=><p key={i} className="text-sm"><strong>{f.question}</strong> — {f.answer}</p>)}<h3 className="font-bold">Reply preview</h3><pre className="whitespace-pre-wrap rounded-xl border p-3 text-sm">{preview}</pre><button onClick={()=>void copy(preview)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-secondary font-bold"><Copy/>Copy reply</button><p className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm">Template only — not a live chatbot until official WhatsApp integration is configured.</p>
    </section>}

    {tab==="history" && <section className="space-y-3"><h2 className="text-lg font-bold">Campaign history</h2>{campaigns.length===0?<p className="rounded-2xl bg-card p-4 text-sm">No campaigns yet.</p>:campaigns.map(c=><article key={c.id} className="space-y-2 rounded-2xl border bg-card p-4"><div className="flex justify-between gap-2"><strong>{c.title}</strong><span className="rounded-full bg-secondary px-2 py-1 text-xs capitalize">{c.status}</span></div><p className="text-xs text-muted-foreground">{new Date(c.createdAt).toLocaleString()}</p><p className="text-sm">Selected recipients: {c.recipientIds.length}</p><p className="whitespace-pre-wrap text-sm">{c.message}</p><div className="grid grid-cols-2 gap-2"><button onClick={()=>void copy(c.message)} className="min-h-11 rounded-xl bg-secondary">Copy</button><button onClick={()=>share(c.message)} className="min-h-11 rounded-xl bg-green-600 text-white">WhatsApp share</button></div>{c.status==="draft"&&<div className="grid grid-cols-2 gap-2"><button onClick={()=>approve(c.id)} className="min-h-11 rounded-xl border border-primary font-semibold">Record approval</button><button onClick={()=>cancel(c.id)} className="min-h-11 rounded-xl border border-destructive/40">Cancel</button></div>}{c.status==="approved"&&<p className="text-xs text-amber-700">Approval recorded only; no message was sent (API not connected).</p>}</article>)}</section>}
    <footer className="pb-4 text-center text-xs text-muted-foreground">Free local tools • No paid AI API • <Link to="/dukaan" className="underline">Back to ledger</Link></footer>
  </div></main>;
}
