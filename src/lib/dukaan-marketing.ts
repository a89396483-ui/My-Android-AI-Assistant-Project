export type MarketingLanguage = "ur" | "hi" | "roman" | "en";
export type MarketingTone = "standard" | "urgent" | "festive" | "weekend" | "vip";
export type PromoInput = {
  title: string;
  product: string;
  deal: string;
  shopName: string;
  phone: string;
  expiry?: string;
  language: MarketingLanguage;
  tone: MarketingTone;
};
export type PromoMessages = { broadcast: string; status: string; comeback: string };

const toneLines: Record<MarketingTone, Record<MarketingLanguage, string>> = {
  standard: { ur: "خاص آفر آپ کے لیے!", hi: "आपके लिए खास ऑफर!", roman: "Aap ke liye khaas offer!", en: "A special offer for you!" },
  urgent: { ur: "جلدی کریں، آفر محدود وقت کے لیے ہے!", hi: "जल्दी करें, ऑफर सीमित समय के लिए है!", roman: "Jaldi karein, offer limited time ke liye hai!", en: "Hurry! This limited-time offer won't last!" },
  festive: { ur: "خوشیوں کے موقع پر خصوصی ڈیل!", hi: "खुशियों के मौके पर खास डील!", roman: "Khushiyon ke mauqe par khaas deal!", en: "Celebrate with a special deal!" },
  weekend: { ur: "ویک اینڈ کی خاص پیشکش!", hi: "वीकेंड की खास पेशकश!", roman: "Weekend ki khaas peshkash!", en: "Your weekend special is here!" },
  vip: { ur: "ہمارے معزز گاہک کے لیے خصوصی دعوت!", hi: "हमारे खास ग्राहक के लिए विशेष निमंत्रण!", roman: "Hamare khaas customer ke liye special invite!", en: "A personal invitation for our valued customer!" },
};

const copy: Record<MarketingLanguage, { offer: string; product: string; expiry: string; visit: string; comeback: string; contact: string }> = {
  ur: { offer: "آفر", product: "پیشکش", expiry: "آفر کی آخری تاریخ", visit: "آج ہی تشریف لائیں", comeback: "آپ کی دکان پر آمد کا انتظار رہے گا۔ واپس آئیں اور یہ خصوصی آفر حاصل کریں۔", contact: "رابطہ / واٹس ایپ" },
  hi: { offer: "ऑफर", product: "पेशकश", expiry: "ऑफर की आखिरी तारीख", visit: "आज ही आइए", comeback: "आपका फिर से स्वागत है। वापस आइए और यह खास ऑफर पाइए।", contact: "संपर्क / WhatsApp" },
  roman: { offer: "OFFER", product: "Deal", expiry: "Offer ki aakhri tareekh", visit: "Aaj hi tashreef laayein", comeback: "Aap ka phir se intezar rahega. Wapas aayein aur yeh khaas offer hasil karein.", contact: "Rabita / WhatsApp" },
  en: { offer: "OFFER", product: "Deal", expiry: "Offer ends", visit: "Visit us today", comeback: "We miss seeing you! Visit again and enjoy this special offer.", contact: "Call / WhatsApp" },
};

export function generatePromoMessages(input: PromoInput): PromoMessages {
  const v = (value: string | undefined) => (value ?? "").trim();
  const t = toneLines[input.tone][input.language];
  const c = copy[input.language];
  const expiry = v(input.expiry) ? `\n${c.expiry}: ${v(input.expiry)}` : "";
  const item = [v(input.product), v(input.deal)].filter(Boolean).join(" — ");
  const shop = v(input.shopName);
  const phone = v(input.phone);
  const title = v(input.title);
  const broadcast = [`✨ ${t}`, shop, title, item, expiry, c.visit, phone ? `${c.contact}: ${phone}` : ""].filter(Boolean).join("\n");
  const status = [`🔥 ${title || t}`, item, shop].filter(Boolean).join(" | ");
  const comeback = [`❤️ ${t}`, shop, c.comeback, title, item, expiry, phone ? `${c.contact}: ${phone}` : ""].filter(Boolean).join("\n");
  return { broadcast, status, comeback };
}

export type MarketingContact = {
  id: string;
  name: string;
  phone: string;
  optedIn: boolean;
  optedOut: boolean;
  interests: string[];
  updatedAt: string;
};

export function eligibleMarketingContacts(contacts: MarketingContact[]): MarketingContact[] {
  return contacts.filter((c) => c.optedIn && !c.optedOut && c.phone.trim().length >= 7);
}

export type CampaignStatus = "draft" | "approved" | "cancelled";
export type MarketingCampaign = {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  recipientIds: string[];
  status: CampaignStatus;
  approvedAt?: string;
};

export function approveCampaign(campaign: MarketingCampaign, contacts: MarketingContact[], now = new Date().toISOString()): MarketingCampaign {
  if (campaign.status !== "draft") throw new Error("Only a draft campaign can be approved.");
  const eligible = new Set(eligibleMarketingContacts(contacts).map((c) => c.id));
  if (!campaign.recipientIds.length) throw new Error("Select at least one eligible customer.");
  if (campaign.recipientIds.some((id) => !eligible.has(id))) throw new Error("A selected customer has no valid marketing permission.");
  if (!campaign.message.trim()) throw new Error("Campaign message is empty.");
  return { ...campaign, status: "approved", approvedAt: now };
}

export function cancelCampaign(campaign: MarketingCampaign): MarketingCampaign {
  if (campaign.status === "approved") throw new Error("An approved campaign cannot be cancelled here.");
  return { ...campaign, status: "cancelled" };
}

export function marketingIdeas(category: string, language: MarketingLanguage): string[] {
  const key = category.toLocaleLowerCase();
  const ideas: Record<MarketingLanguage, string[]> = {
    en: ["Post one clear product photo with its price and WhatsApp contact.", "Offer a small bundle deal on two related items.", "Invite opted-in previous customers to a limited, genuine offer."],
    hi: ["एक साफ प्रोडक्ट फोटो के साथ कीमत और WhatsApp नंबर लगाएँ।", "दो मिलती-जुलती चीजों पर छोटा कॉम्बो ऑफर दें।", "जिन ग्राहकों ने अनुमति दी है, उन्हें असली खास ऑफर भेजें।"],
    ur: ["ایک صاف پروڈکٹ تصویر کے ساتھ قیمت اور واٹس ایپ نمبر لگائیں۔", "دو متعلقہ چیزوں پر چھوٹا کومبو آفر دیں۔", "اجازت دینے والے پرانے گاہکوں کو حقیقی خصوصی آفر بھیجیں۔"],
    roman: ["Aik saaf product photo ke saath price aur WhatsApp number lagayein.", "Do related items par chhota combo offer dein.", "Jin customers ne ijazat di hai unhein genuine khaas offer bhejein."],
  };
  if (/food|grocery|bakery|restaurant|کھانا|kirana/.test(key)) ideas.en[1] = "Create a breakfast, snack or family bundle with a clear saving.";
  if (/cloth|garment|fashion|کپڑا|kapra/.test(key)) ideas.en[1] = "Show a simple matching outfit or 2-item seasonal bundle.";
  return ideas[language];
}

export type ShopReplySettings = {
  shopName: string;
  hours: string;
  location: string;
  activeOffer: string;
  contact: string;
  awayMessage: string;
  faqs: { question: string; answer: string }[];
};

export function buildReplyPreview(settings: ShopReplySettings): string {
  return [
    settings.shopName ? `Welcome to ${settings.shopName}!` : "Welcome!",
    settings.hours ? `Shop timings: ${settings.hours}` : "",
    settings.location ? `Location: ${settings.location}` : "",
    settings.activeOffer ? `Current offer: ${settings.activeOffer}` : "",
    settings.contact ? `Contact: ${settings.contact}` : "",
    settings.awayMessage ? `\n${settings.awayMessage}` : "",
  ].filter(Boolean).join("\n");
}
