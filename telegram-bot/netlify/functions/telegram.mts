import type { Config } from "@netlify/functions";
import { CHANNEL_LINK, WA, byRow, cardUrl, compact, displayName, fmtDuration, getBotUsername, getDaySet, istDate, pretty, store, tg, uncompact, type Player } from "../../lib/core.mts";

const short = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

async function sendQuestion(chatId: number, date: string, idx: number) {
  const { rows } = await getDaySet(date);
  const q = byRow(rows[idx]);
  await tg("sendPhoto", {
    chat_id: chatId, photo: cardUrl(`b${q.row}.png`),
    caption: `Q${idx + 1}/10 · ${q.subject}\nRead the card and tap your answer:`,
    reply_markup: { inline_keyboard: [["a", "b", "c", "d"].map((o) => ({ text: `(${o})`, callback_data: `d|${compact(date)}|${idx}|${o}` }))] },
  });
}

async function finish(chatId: number, date: string, p: Player) {
  const ms = (p.finishedAt || Date.now()) - p.startedAt;
  const share = `https://t.me/share/url?url=${encodeURIComponent(CHANNEL_LINK)}&text=${encodeURIComponent(`I scored ${p.score}/10 on today's LeanPrep Daily 10 (UPSC Prelims). Can you beat me?`)}`;
  await tg("sendMessage", {
    chat_id: chatId,
    text: `🏁 Done! You scored ${p.score}/10 in ${fmtDuration(ms)}.\n\nThe Topper of the Day (${pretty(date)}) is announced tomorrow at 11 AM in the LeanPrep channel. Highest score wins; ties go to the faster player.\n\nWant the full tests and notes? 📚 https://leanprep.in/lead-prelims\n💬 Any doubt? Say hello on WhatsApp: ${WA}`,
    link_preview_options: { is_disabled: true },
    reply_markup: { inline_keyboard: [[{ text: "🤝 Challenge a friend", url: share }], [{ text: "📣 Open the LeanPrep channel", url: CHANNEL_LINK }]] },
  });
}

async function handleStart(msg: any) {
  const chatId = msg.chat.id; const from = msg.from;
  const arg = (msg.text || "").split(" ")[1] || "";
  const today = istDate(0);
  const m = arg.match(/^d10_(\d{8})$/);
  const date = m ? uncompact(m[1]) : today;
  if (date !== today) {
    const bot = await getBotUsername();
    await tg("sendMessage", { chat_id: chatId, text: `That Daily 10 (${pretty(date)}) is closed. Today's quiz is open now 👇`,
      reply_markup: { inline_keyboard: [[{ text: "▶️ Play today's Daily 10", url: `https://t.me/${bot}?start=d10_${compact(today)}` }]] } });
    return;
  }
  const st = store(); const key = `play/${date}/${from.id}`;
  let p = (await st.get(key, { type: "json" })) as Player | null;
  if (p?.finishedAt) return finish(chatId, date, p);
  if (!p) {
    p = { id: from.id, name: displayName(from), startedAt: Date.now(), idx: 0, score: 0, answers: [] };
    await st.setJSON(key, p);
    await tg("sendMessage", { chat_id: chatId, text: `🏆 LeanPrep Daily 10 · ${pretty(date)}\n\n10 UPSC Prelims questions, all subjects mixed. Your clock starts now: highest score wins, and ties go to the faster player. Good luck!` });
  }
  await sendQuestion(chatId, date, p.idx);
}

async function handleDaily(cb: any, dateC: string, idx: number, opt: string) {
  const date = uncompact(dateC); const st = store(); const key = `play/${date}/${cb.from.id}`;
  const p = (await st.get(key, { type: "json" })) as Player | null;
  if (!p || p.finishedAt || p.idx !== idx) { await tg("answerCallbackQuery", { callback_query_id: cb.id, text: "Already answered." }); return; }
  const { rows } = await getDaySet(date); const q = byRow(rows[idx]);
  const ok = opt === q.answer;
  p.answers.push(opt); if (ok) p.score++; p.idx++; p.lastAt = Date.now();
  if (p.idx >= rows.length) p.finishedAt = Date.now();
  await st.setJSON(key, p);
  await tg("answerCallbackQuery", { callback_query_id: cb.id, text: ok ? "✅ Correct!" : `❌ The answer is (${q.answer})` });
  try {
    await tg("editMessageCaption", { chat_id: cb.message.chat.id, message_id: cb.message.message_id,
      caption: `Q${idx + 1}/10 · ${q.subject}\nYou chose (${opt}). ${ok ? "✅ Correct!" : `❌ Answer: (${q.answer})`}\n💡 Remember: ${q.remember}`, reply_markup: { inline_keyboard: [] } });
  } catch { /* message too old or unchanged: ignore */ }
  if (p.finishedAt) await finish(cb.message.chat.id, date, p); else await sendQuestion(cb.message.chat.id, date, p.idx);
}

async function handleQotd(cb: any, dateC: string, opt: string) {
  const date = uncompact(dateC); const st = store();
  if (date !== istDate(0)) { await tg("answerCallbackQuery", { callback_query_id: cb.id, text: "This Question of the Day is closed. Look for today's post!", show_alert: true }); return; }
  const { qotd } = await getDaySet(date); const q = byRow(qotd);
  const { modified } = await st.set(`qotd/${date}/${cb.from.id}`, opt, { onlyIfNew: true });
  if (!modified) { await tg("answerCallbackQuery", { callback_query_id: cb.id, text: `You've already answered. The answer is (${q.answer}).`, show_alert: true }); return; }
  const ok = opt === q.answer;
  let first = false;
  if (ok) first = (await st.setJSON(`qotdwin/${date}`, { name: displayName(cb.from), id: cb.from.id, at: Date.now() }, { onlyIfNew: true })).modified;
  const text = ok
    ? `✅ Correct!${first ? " You're the FIRST correct answer today 🏆" : ""}\nRemember: ${q.remember}`
    : `❌ Not quite. The answer is (${q.answer}).\nRemember: ${q.remember}`;
  await tg("answerCallbackQuery", { callback_query_id: cb.id, text: short(text, 199), show_alert: true });
}

export default async (req: Request) => {
  const secret = Netlify.env.get("WEBHOOK_SECRET");
  if (!secret || req.headers.get("x-telegram-bot-api-secret-token") !== secret) return new Response("forbidden", { status: 403 });
  const u = await req.json();
  try {
    if (u.message?.chat?.type === "private") {
      if ((u.message.text || "").startsWith("/start")) await handleStart(u.message);
      else {
        const bot = await getBotUsername();
        await tg("sendMessage", { chat_id: u.message.chat.id, text: "Tap below to play today's LeanPrep Daily 10 (UPSC Prelims).",
          reply_markup: { inline_keyboard: [[{ text: "▶️ Play Daily 10", url: `https://t.me/${bot}?start=d10_${compact(istDate(0))}` }]] } });
      }
    } else if (u.callback_query) {
      const parts = String(u.callback_query.data || "").split("|");
      if (parts[0] === "d") await handleDaily(u.callback_query, parts[1], parseInt(parts[2], 10), parts[3]);
      else if (parts[0] === "q") await handleQotd(u.callback_query, parts[1], parts[2]);
    }
  } catch (e) { console.error("update failed", e); }
  return new Response("ok");
};

export const config: Config = { path: "/tg" };
