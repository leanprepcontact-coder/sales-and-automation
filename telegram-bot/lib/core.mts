import { getStore } from "@netlify/blobs";
import { QUESTIONS, type Q } from "./questions.mts";

// ---------- config ----------
export const CHANNEL_ID = Netlify.env.get("CHANNEL_ID") || "-1003815350454";
export const CHANNEL_LINK = Netlify.env.get("CHANNEL_LINK") || "https://t.me/leanprep";
export const WA = "https://wa.me/918826711605?text=Hello%20LeanPrep";
export const FOOT_PRELIMS = `Available in English & Hindi medium.\n📚 Learn more: https://leanprep.in/lead-prelims\n💬 Any doubt? Say hello on WhatsApp: ${WA}`;

export function siteUrl(): string {
  return (Netlify.env.get("URL") || "").replace(/\/$/, "");
}
export function cardUrl(name: string): string {
  return `${siteUrl()}/cards/${name}?v=3`;
}

// ---------- dates (IST) ----------
export function istNow(): Date { return new Date(Date.now() + 5.5 * 3600_000); }
export function istDate(offsetDays = 0): string {
  const d = istNow(); d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10); // YYYY-MM-DD in IST
}
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
export function pretty(date: string): string { // 2026-12-19 -> 19 Dec
  const [, m, d] = date.split("-"); return `${parseInt(d, 10)} ${MON[parseInt(m, 10) - 1]}`;
}
export function compact(date: string) { return date.replace(/-/g, ""); }
export function uncompact(c: string) { return `${c.slice(0, 4)}-${c.slice(4, 6)}-${c.slice(6, 8)}`; }
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400_000);
}
export function fmtDuration(ms: number): string {
  const s = Math.max(1, Math.round(ms / 1000)); const m = Math.floor(s / 60);
  return m ? `${m} min ${s % 60} s` : `${s} s`;
}

// ---------- telegram ----------
export async function tg(method: string, body: Record<string, unknown>): Promise<any> {
  const token = Netlify.env.get("TELEGRAM_BOT_TOKEN");
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const j = await res.json();
  if (!j.ok) throw new Error(`${method} failed: ${j.description}`);
  return j.result;
}
let botUsername: string | null = null;
export async function getBotUsername(): Promise<string> {
  if (!botUsername) botUsername = (await tg("getMe", {})).username;
  return botUsername!;
}
export function displayName(u: { username?: string; first_name?: string; last_name?: string }): string {
  return u.username ? `@${u.username}` : [u.first_name, u.last_name].filter(Boolean).join(" ") || "A LeanPrep aspirant";
}

// ---------- storage ----------
export const store = () => getStore({ name: "daily10", consistency: "strong" });

export type Player = {
  id: number; name: string; startedAt: number; idx: number; score: number;
  answers: string[]; finishedAt?: number; lastAt?: number;
};
export type Winner = { name: string; score?: number; total?: number; ms?: number; source: "daily10" | "qotd" | "manual"; runnerUp?: { name: string; score: number } ; players?: number };

// ---------- question sets ----------
// The 18 Dec quiz was built by hand in @QuizBot with these rows; keep them out of 19 Dec.
const MANUAL_SETS: Record<string, number[]> = { "2026-12-18": [124, 130, 102, 108, 119, 113, 135, 96, 173, 146] };

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}
export function byRow(row: number): Q { return QUESTIONS.find((q) => q.row === row)!; }

export async function getDaySet(date: string): Promise<{ rows: number[]; qotd: number }> {
  const st = store();
  const saved = await st.get(`set/${date}`, { type: "json" });
  if (saved) return saved as any;
  const prev = (await st.get(`set/${istShift(date, -1)}`, { type: "json" })) as any;
  const avoid = new Set<number>(prev?.rows || MANUAL_SETS[istShift(date, -1)] || []);
  if (prev?.qotd) avoid.add(prev.qotd);
  const rnd = seeded(parseInt(compact(date), 10));
  const pool = [...QUESTIONS].sort(() => rnd() - 0.5);
  const pick: Q[] = []; const per: Record<string, number> = {};
  for (const pass of [0, 1]) {
    for (const q of pool) {
      if (pick.length >= 10) break;
      if (pick.includes(q)) continue;
      if (pass === 0 && avoid.has(q.row)) continue;
      if ((per[q.subject] || 0) >= 2) continue;
      pick.push(q); per[q.subject] = (per[q.subject] || 0) + 1;
    }
  }
  const rest = pool.filter((q) => !pick.includes(q) && !avoid.has(q.row));
  const qotd = (rest[0] || pool.find((q) => !pick.includes(q))!).row;
  const set = { rows: pick.map((q) => q.row), qotd };
  await st.setJSON(`set/${date}`, set, { onlyIfNew: true });
  return ((await st.get(`set/${date}`, { type: "json" })) as any) || set;
}
export function istShift(date: string, days: number): string {
  const d = new Date(date + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10);
}

// ---------- winner ----------
export async function computeWinner(date: string): Promise<Winner | null> {
  const st = store();
  const manual = await st.get(`winner/${date}`, { type: "json" });
  if (manual) return manual as Winner;
  const { blobs } = await st.list({ prefix: `play/${date}/` });
  const players: Player[] = [];
  for (const b of blobs) { const p = (await st.get(b.key, { type: "json" })) as Player | null; if (p) players.push(p); }
  const scored = players.filter((p) => p.score > 0).map((p) => ({ p, ms: (p.finishedAt || p.lastAt || p.startedAt) - p.startedAt }));
  scored.sort((a, b) => b.p.score - a.p.score || a.ms - b.ms);
  if (scored.length) {
    const [w, r] = scored;
    return { name: w.p.name, score: w.p.score, total: 10, ms: w.ms, source: "daily10", players: players.length,
      runnerUp: r ? { name: r.p.name, score: r.p.score } : undefined };
  }
  const q = (await st.get(`qotdwin/${date}`, { type: "json" })) as { name: string } | null;
  if (q) return { name: q.name, source: "qotd" };
  return null;
}
