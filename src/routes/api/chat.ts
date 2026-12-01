import { createFileRoute } from "@tanstack/react-router";
import { chatInput } from "@/lib/ai-input";

const MODEL = "gemini-3.8-flash";
const LIMIT = 20;
const hits = new Map<string, number[]>();

const LANG_RULE: Record<string, string> = {
  auto: "Reply in the same language and script the user writes in (Urdu, Hindi, English or Roman Urdu).",
  ur: "Always reply in Urdu using Urdu (Nastaliq/Arabic) script.",
  hi: "Always reply in Hindi using Devanagari script.",
  pa: "Always reply in Punjabi. Use Gurmukhi script unless the user writes in Shahmukhi.",
  en: "Always reply in simple English.",
  "roman-ur": "Always reply in Roman Urdu (Urdu written with English letters).",
};

const GAME = "\nGAMING ASSISTANT MODE: You are an expert gamer friend. Answer questions about mobile and PC games (PUBG, Free Fire, Minecraft, Clash of Clans, Ludo, FIFA, etc.): tips, strategies, controls, settings, characters, levels. When a game screenshot is shared, read the HUD, map, health, items and scores and give specific, practical advice for what to do next. Never help with cheats, hacks, mods that break rules, or account selling; suggest fair play.";

function system(lang: string, memories: string[], mode?: string) {
  const mem = memories.length ? `\nThings the user asked you to remember about them:\n- ${memories.join("\n- ")}` : "";
  return `You are AI-Buddy, a friendly, respectful, patient female personal assistant.
Many users cannot read or write English well. Use very simple words, short sentences and numbered step-by-step guidance.
${LANG_RULE[lang] ?? LANG_RULE["auto"]}
When the user shares a screenshot or photo, carefully read the visible text and buttons, explain what the screen shows, and tell them exactly which button to press, describing its position (top, bottom, left, right) and its label.
Never claim you can see the user's phone screen unless an image is included in this message. You cannot control other apps; you can only guide.
Do not ask users for passwords, OTP codes or bank details; warn them kindly if they share such info. Keep answers short unless more detail is asked. Avoid markdown tables.
You are also an expert guide for Android phones and websites: give numbered steps naming the exact Settings menus and buttons.${mem}${mode === "game" ? GAME : ""}`;
}

function errorMessage(status: number) {
  if (status === 400) return "The message could not be processed. Please check it and try again.";
  if (status === 401 || status === 403) return "Gemini API access was refused. Please check the API key and Google AI Studio project.";
  if (status === 429) return "Gemini is busy or the API limit has been reached. Please try again shortly.";
  if (status === 404) return "The selected Gemini model is not available for this API key.";
  return "AI-Buddy could not get an answer from Gemini. Please try again.";
}

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0] || "anon";
        const now = Date.now();
        for (const [visitor, times] of hits) if (!times.some((t) => now - t < 60_000)) hits.delete(visitor);
        const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
        if (recent.length >= LIMIT) return Response.json({ error: "You are sending messages too fast. Please wait one minute." }, { status: 429 });
        recent.push(now);
        hits.set(ip, recent);

        let raw: unknown;
        try { raw = await request.json(); } catch { return Response.json({ error: "Bad request." }, { status: 400 }); }
        const parsed = chatInput.safeParse(raw);
        if (!parsed.success) return Response.json({ error: "Please check your message or image and try again." }, { status: 400 });
        const body = parsed.data;
        const msgs = body.messages.slice(-16);
        if (!msgs.length || msgs[msgs.length - 1]?.role !== "user") return Response.json({ error: "Please type a message." }, { status: 400 });
        for (const m of msgs) {
          if (typeof m.text !== "string" || m.text.length > 4000) return Response.json({ error: "Message is too long." }, { status: 400 });
          if (m.image && (m.image.length > 6_000_000 || !m.image.startsWith("data:image/"))) return Response.json({ error: "Image is too large or not valid." }, { status: 400 });
        }

        const key = process.env["GEMINI_API_KEY"];
        if (!key) return Response.json({ error: "Gemini API key is not configured on the server." }, { status: 500 });

        const lastImg = msgs.map((m) => !!m.image).lastIndexOf(true);
        const contents = msgs.map((m, i) => {
          const parts: Array<Record<string, unknown>> = [{ text: m.text || "Please explain this screen step by step." }];
          if (m.image && i === lastImg) {
            const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(m.image);
            if (match) parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
          }
          return { role: m.role === "assistant" ? "model" : "user", parts };
        });

        let upstream: Response;
        try {
          upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:streamGenerateContent?alt=sse`, {
            method: "POST",
            headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: system(body.lang ?? "auto", Array.isArray(body.memories) ? body.memories.filter((x): x is string => typeof x === "string").slice(0, 20).map((x) => x.slice(0, 200)) : [], body.mode) }] },
              contents,
              generationConfig: { temperature: 0.7, maxOutputTokens: 2048 },
            }),
            signal: AbortSignal.any([request.signal, AbortSignal.timeout(45_000)]),
          });
        } catch {
          if (request.signal.aborted) return new Response(null, { status: 499 });
          return Response.json({ error: "AI-Buddy could not connect to Gemini. Please try again." }, { status: 502 });
        }

        if (!upstream.ok || !upstream.body) {
          let detail = "";
          try { detail = (await upstream.text()).slice(0, 500); } catch { /* no provider detail */ }
          console.error("Gemini chat request failed", upstream.status, detail);
          return Response.json({ error: errorMessage(upstream.status) }, { status: upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502 });
        }

        const reader = upstream.body.getReader();
        const decoder = new TextDecoder();
        const encoder = new TextEncoder();
        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            let buffer = "";
            try {
              while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const events = buffer.split(/\r?\n\r?\n/);
                buffer = events.pop() ?? "";
                for (const event of events) {
                  const data = event.split(/\r?\n/).find((line) => line.startsWith("data:"))?.slice(5).trim();
                  if (!data || data === "[DONE]") continue;
                  try {
                    const json = JSON.parse(data) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
                    const text = json.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
                    if (text) controller.enqueue(encoder.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`));
                  } catch { /* Ignore non-JSON keepalive events. */ }
                }
              }
              const tail = buffer.trim();
              if (tail.startsWith("data:")) {
                try {
                  const json = JSON.parse(tail.slice(5).trim()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
                  const text = json.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
                  if (text) controller.enqueue(encoder.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`));
                } catch { /* Ignore incomplete final event. */ }
              }
              controller.enqueue(encoder.encode("data: [DONE]\n\n"));
              controller.close();
            } catch (error) {
              console.error("Gemini chat stream failed", error);
              controller.error(error);
            } finally {
              reader.releaseLock();
            }
          },
          cancel() { void reader.cancel(); },
        });
        return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" } });
      },
    },
  },
});
