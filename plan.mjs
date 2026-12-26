// Two steps: (1) mode "understand": work out which dates the message is asking for
//            (2) default: write tasks for up to 14 of those dates
const BASE_URL = (process.env.AI_BASE_URL || "").replace(/\/+$/, "");
const MODEL = process.env.AI_MODEL || "";
const MAX_DATES = 14;   // dates per AI call
const MAX_DAYS = 60;    // longest plan from one message (protects the free limit)
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

const toDate = (s) => new Date(s + "T00:00:00Z");
const isDate = (s) => DATE_RE.test(s) && !isNaN(toDate(s)) && toDate(s).toISOString().slice(0, 10) === s;
const plus = (s, n) => new Date(toDate(s).getTime() + n * 86400000).toISOString().slice(0, 10);
const weekday = (s) => toDate(s).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });

export const config = { path: "/api/plan" };

async function askAI(apiKey, system, prompt, maxTokens) {
  let res;
  try {
    res = await fetch(BASE_URL + "/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + apiKey },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: maxTokens,
        temperature: 0.4,
        messages: [{ role: "system", content: system }, { role: "user", content: prompt }],
      }),
    });
  } catch {
    return { error: json({ error: "Could not reach the AI service." }, 502) };
  }
  if (res.status === 429) return { error: json({ error: "The free AI limit was reached. Wait a minute and try again." }, 429) };
  if (!res.ok) return { error: json({ error: "The AI service returned an error (" + res.status + "). Check the model name and key." }, 502) };
  const data = await res.json().catch(() => ({}));
  return { text: String(data.choices?.[0]?.message?.content || "") };
}

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return json({ error: "Not allowed." }, 403);

  const apiKey = process.env.AI_API_KEY;
  if (!apiKey || !BASE_URL || !MODEL) {
    return json({ error: "The server AI settings are incomplete (AI_API_KEY, AI_BASE_URL, AI_MODEL)." }, 500);
  }

  let body;
  try { body = await req.json(); } catch { return json({ error: "Invalid request." }, 400); }
  const goal = String(body.goal || "").trim().slice(0, 600);
  if (!goal) return json({ error: "Tell me what you want to do." }, 400);

  // step 1: which dates does the message ask for?
  if (body.mode === "understand") {
    const today = String(body.today || "");
    if (!isDate(today)) return json({ error: "Invalid date." }, 400);
    const leftInWeek = ((7 - toDate(today).getUTCDay()) % 7) + 1;
    const [y, m, d] = today.split("-").map(Number);
    const leftInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate() - d + 1;

    const ai = await askAI(apiKey,
      'You decide which dates a planning request is about. Reply with ONLY JSON: {"start":"YYYY-MM-DD","days":number}. ' +
      "A near-term period always wins over a long-term goal (learn X this year, but plan this week, means this week). " +
      "'3 days' or 'these 3 days' means 3 days from today. 'this week' means today through Sunday. " +
      "'next week' means 7 days from next Monday. 'tomorrow' means 1 day from tomorrow. " +
      "'this month' means today through the end of the month. If no near-term period is given, use 7 days from today.",
      `Today is ${today} (${weekday(today)}). Days left in this week including today: ${leftInWeek}. ` +
      `Next Monday is ${plus(today, leftInWeek)}. Days left in this month including today: ${leftInMonth}.\n` +
      `Request: ${goal}`,
      1500);
    if (ai.error) return ai.error;

    let found = {};
    try { found = JSON.parse(ai.text.match(/\{[\s\S]*\}/)[0]); } catch {}
    const startOk = isDate(String(found.start)) && found.start >= today && found.start <= plus(today, 300);
    const days = Math.min(MAX_DAYS, Math.max(1, parseInt(found.days, 10) || 7));
    return json({ start: startOk ? found.start : today, days });
  }

  // step 2: write the tasks
  const context = String(body.context || "").trim().slice(0, 1500);
  const totalDays = Math.min(MAX_DAYS, Math.max(1, parseInt(body.totalDays, 10) || 1));
  const dates = Array.isArray(body.dates) ? body.dates.map(String) : [];
  if (!dates.length || dates.length > MAX_DATES || !dates.every(isDate)) return json({ error: "Invalid dates." }, 400);

  const system =
    "You are the planning engine of a to-do app. The user's message may mention a long-term goal; " +
    "plan only the dates you are given, as the right next steps toward it. Respect any daily time, level, " +
    "rest days or preferences in the message. Reply with ONLY lines in the exact format `YYYY-MM-DD | task`, " +
    "one task per line, no headings, markdown or commentary. Give each date 1 to 3 specific tasks under 80 " +
    "characters (skip a date only if the user asked for that rest day). Use the same language as the message.";
  const prompt =
    `Message: ${goal}\nThis plan covers ${totalDays} day(s). Plan these dates now:\n` +
    dates.map((s) => `${s} (${weekday(s)})`).join("\n") +
    (context ? `\n\nAlready planned just before these dates (continue from here, do not repeat):\n${context}` : "");

  const ai = await askAI(apiKey, system, prompt, 4000);
  if (ai.error) return ai.error;

  const allowed = new Set(dates), perDay = {}, lines = [];
  for (const raw of ai.text.split(/\r?\n/)) {
    const m = /^\s*(\d{4}-\d{2}-\d{2})\s*\|\s*(.+?)\s*$/.exec(raw);
    if (!m || !allowed.has(m[1])) continue;
    perDay[m[1]] = (perDay[m[1]] || 0) + 1;
    if (perDay[m[1]] > 4) continue;
    lines.push(m[1] + " | " + m[2].replace(/[*_`]+/g, "").slice(0, 80));
  }
  if (!lines.length) return json({ error: "The AI reply could not be read. Please try again." }, 502);
  return json({ lines });
};


