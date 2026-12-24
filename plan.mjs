// Works with any OpenAI-compatible provider (Groq, Google Gemini, OpenRouter, ...).
// Configure it with three environment variables: AI_BASE_URL, AI_API_KEY, AI_MODEL.
const BASE_URL = (process.env.AI_BASE_URL || "").replace(/\/+$/, "");
const MODEL = process.env.AI_MODEL || "";
const MAX_DATES = 14;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

export const config = { path: "/api/plan" };

export default async (req) => {
  // 1. basic checks
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);

  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return json({ error: "Not allowed." }, 403);

  const apiKey = process.env.AI_API_KEY;
  if (!apiKey || !BASE_URL || !MODEL) {
    return json({ error: "The server AI settings are incomplete (AI_API_KEY, AI_BASE_URL, AI_MODEL)." }, 500);
  }

  // 2. read and validate what the page sent
  let body;
  try { body = await req.json(); } catch { return json({ error: "Invalid request." }, 400); }

  const goal = String(body.goal || "").trim().slice(0, 300);
  const context = String(body.context || "").trim().slice(0, 1500);
  const totalDays = Math.min(365, Math.max(1, parseInt(body.totalDays, 10) || 1));
  const dates = Array.isArray(body.dates) ? body.dates.map(String) : [];

  if (!goal) return json({ error: "Please describe your goal." }, 400);
  if (!dates.length || dates.length > MAX_DATES ||
      !dates.every((d) => DATE_RE.test(d) && !isNaN(new Date(d + "T00:00:00Z")))) {
    return json({ error: "Invalid dates." }, 400);
  }

  // 3. build the prompt
  const labelled = dates.map((d) => {
    const day = new Date(d + "T00:00:00Z").toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
    return `${d} (${day})`;
  });

  const system =
    "You are the planning engine of a to-do app. Turn the user's goal into realistic, specific daily tasks. " +
    "Reply with ONLY lines in the exact format `YYYY-MM-DD | task`, one task per line. " +
    "No headings, no markdown, no commentary. Use only the dates you are given, and give every date 1 to 3 tasks. " +
    "Keep each task under 80 characters, use the same language as the goal, and include lighter days when useful.";

  const prompt =
    `Goal: ${goal}\nThis plan covers ${totalDays} day(s) in total. Plan these dates now:\n${labelled.join("\n")}` +
    (context ? `\n\nTasks planned just before these dates (continue the progression, do not repeat them):\n${context}` : "");

  // 4. call the AI (OpenAI-compatible chat completions)
  let res;
  try {
    res = await fetch(BASE_URL + "/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + apiKey },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 2000,
        temperature: 0.4,
        messages: [
          { role: "system", content: system },
          { role: "user", content: prompt },
        ],
      }),
    });
  } catch {
    return json({ error: "Could not reach the AI service." }, 502);
  }
  if (res.status === 429) return json({ error: "The free AI limit was reached. Wait a minute and try again." }, 429);
  if (!res.ok) return json({ error: "The AI service returned an error (" + res.status + "). Check the model name and key." }, 502);

  // 5. clean the answer: keep only valid lines for the dates we asked for
  const data = await res.json().catch(() => ({}));
  const text = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || "";

  const allowed = new Set(dates), perDay = {}, lines = [];
  for (const raw of String(text).split(/\r?\n/)) {
    const m = /^\s*(\d{4}-\d{2}-\d{2})\s*\|\s*(.+?)\s*$/.exec(raw);
    if (!m || !allowed.has(m[1])) continue;
    perDay[m[1]] = (perDay[m[1]] || 0) + 1;
    if (perDay[m[1]] > 4) continue;
    lines.push(m[1] + " | " + m[2].replace(/[*_`]+/g, "").slice(0, 80));
  }
  if (!lines.length) return json({ error: "The AI reply could not be read. Please try again." }, 502);

  // 6. send the lines back to the page
  return json({ lines });
};
