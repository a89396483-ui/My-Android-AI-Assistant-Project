import { createFileRoute } from "@tanstack/react-router";
import { songInput } from "@/lib/ai-input";

const MODEL = "gemini-3.8-flash";
const hits = new Map<string, number[]>();

export const Route = createFileRoute("/api/song")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0] || "anon";
        const now = Date.now();
        for (const [visitor, times] of hits) if (!times.some((t) => now - t < 60_000)) hits.delete(visitor);
        const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
        if (recent.length >= 5) return Response.json({ error: "Please wait one minute before making another song." }, { status: 429 });
        recent.push(now);
        hits.set(ip, recent);

        let raw: unknown;
        try { raw = await request.json(); } catch { return Response.json({ error: "Bad request." }, { status: 400 }); }
        const parsed = songInput.safeParse(raw);
        if (!parsed.success) return Response.json({ error: "Please check your song description and choices." }, { status: 400 });
        const b = parsed.data;
        const idea = b.idea.trim().slice(0, 1000);
        const lang = b.lang ?? "Urdu";
        const style = b.style ?? "romantic";
        const voice = b.voice ?? "female";

        const key = process.env["GEMINI_API_KEY"];
        if (!key) return Response.json({ error: "Gemini API key is not configured on the server." }, { status: 500 });

        let response: Response;
        try {
          response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
            method: "POST",
            headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: {
                parts: [{ text: "You are a gifted songwriter. Write fully original song lyrics; never copy existing songs. Output only a title line, then labelled sections [Verse 1], [Chorus], [Verse 2], [Chorus], [Bridge], [Final Chorus]. Use the requested language's native script. Make the chorus memorable and emotional. Do not claim to generate sung audio." }],
              },
              contents: [{
                role: "user",
                parts: [{ text: `Language: ${lang}. Style: ${style}. Singer voice preference for the lyrics: ${voice}. Song idea: ${idea}` }],
              }],
              generationConfig: { temperature: 0.9, maxOutputTokens: 2048 },
            }),
            signal: AbortSignal.any([request.signal, AbortSignal.timeout(45_000)]),
          });
        } catch {
          if (request.signal.aborted) return new Response(null, { status: 499 });
          return Response.json({ error: "AI-Buddy could not connect to Gemini. Please try again." }, { status: 502 });
        }

        if (!response.ok) {
          let detail = "";
          try { detail = (await response.text()).slice(0, 500); } catch { /* no provider detail */ }
          console.error("Gemini song request failed", response.status, detail);
          const messages: Record<number, string> = {
            400: "The song request could not be processed. Please try a shorter description.",
            401: "Gemini API access was refused. Please check the API key.",
            403: "Gemini API access is blocked for this key or project.",
            404: "The selected Gemini model is not available for this API key.",
            429: "Gemini is busy or the API limit has been reached. Please try again shortly.",
          };
          return Response.json({ error: messages[response.status] ?? "Could not create the song. Please try again." }, { status: response.status });
        }

        const result = await response.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
        const lyrics = result.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("").trim();
        if (!lyrics) return Response.json({ error: "Gemini returned no lyrics. Please try another song idea." }, { status: 502 });
        return Response.json({ lyrics });
      },
    },
  },
});
