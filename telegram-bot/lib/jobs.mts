import { CHANNEL_ID, CHANNEL_LINK, FOOT_PRELIMS, WA, byRow, cardUrl, compact, computeWinner, daysBetween, fmtDuration, getBotUsername, getDaySet, istDate, istShift, pretty, store, tg, type Winner } from "./core.mts";

async function sendPhotoBuffer(chatId: string, png: Buffer, caption: string) {
  const token = Netlify.env.get("TELEGRAM_BOT_TOKEN");
  const fd = new FormData();
  fd.append("chat_id", chatId);
  fd.append("caption", caption);
  fd.append("photo", new Blob([png], { type: "image/png" }), "topper.png");
  const r = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, { method: "POST", body: fd });
  const j = await r.json(); if (!j.ok) throw new Error("sendPhoto(topper) failed: " + j.description);
  return j.result;
}

function topperCaption(y: string, w: Winner): string {
  let detail = "";
  if (w.source === "daily10") {
    detail = `${w.score}/${w.total} in ${fmtDuration(w.ms || 0)}.` + (w.runnerUp ? ` Runner-up ${w.runnerUp.name} with ${w.runnerUp.score}.` : "") + " Congratulations! 🔥";
  } else if (w.source === "qotd") {
    detail = "First correct answer on yesterday's Question of the Day. Congratulations! 🔥";
  } else {
    detail = (w.score ? `${w.score}/${w.total || 10}${w.ms ? ` in ${fmtDuration(w.ms)}` : ""}. ` : "") + (w.runnerUp ? `Runner-up ${w.runnerUp.name} with ${w.runnerUp.score}. ` : "") + "Congratulations! 🔥";
  }
  return `🏆 Topper of the Day (${pretty(y)}): ${w.name}\n\n${detail}\n\nToppers aren't born. They're made by daily practice. Today's Daily 10 is right below 👇 Will today's name be yours?\n\n${FOOT_PRELIMS}`;
}

export async function run11(force = false): Promise<string[]> {
  const log: string[] = [];
  const today = istDate(0); const y = istShift(today, -1);
  const st = store();
  if (!force) {
    const { modified } = await st.set(`posted/${today}/11am`, String(Date.now()), { onlyIfNew: true });
    if (!modified) return ["11 AM already posted today"];
  }
  const set = await getDaySet(today);
  const bot = await getBotUsername();

  // A. yesterday's topper
  const w = await computeWinner(y);
  if (w) {
    const { topperCard } = await import("./card.mts");
    await sendPhotoBuffer(CHANNEL_ID, topperCard(y, w), topperCaption(y, w));
    log.push(`topper ${y}: ${w.name} (${w.source})`);
    await st.setJSON(`winnerposted/${y}`, w);
  } else log.push(`no topper for ${y}`);

  // B. today's Daily 10
  const d10Caption = `🏆 LeanPrep Daily 10 · UPSC Prelims · ${pretty(today)}\n\n` +
    (w ? "" : "No topper yesterday. Be the first today! 🔥\n\n") +
    `10 questions, all Prelims subjects mixed. Tap ▶️ Play: the quiz opens in our bot, one question at a time. Highest score is today's Topper of the Day; ties go to the faster player. Topper announced tomorrow at 11 AM.\n\n🤝 Challenge a friend: forward this and beat their score.\n\n${FOOT_PRELIMS}`;
  await tg("sendPhoto", {
    chat_id: CHANNEL_ID, photo: cardUrl("daily10.png"), caption: d10Caption,
    reply_markup: { inline_keyboard: [[{ text: "▶️ Play Daily 10", url: `https://t.me/${bot}?start=d10_${compact(today)}` }]] },
  });
  log.push(`daily10 ${today}: rows ${set.rows.join(",")}`);

  // C. Question of the Day (one tap, in the channel)
  const q = byRow(set.qotd);
  const qCaption = `❓ Question of the Day · ${pretty(today)} · ${q.subject}\n\nTap a, b, c or d below. One try each. If nobody plays the Daily 10, the first correct answer here is tomorrow's Topper of the Day.\n\n${FOOT_PRELIMS}`;
  await tg("sendPhoto", {
    chat_id: CHANNEL_ID, photo: cardUrl(`b${q.row}.png`), caption: qCaption,
    reply_markup: { inline_keyboard: [["a", "b", "c", "d"].map((o) => ({ text: `(${o})`, callback_data: `q|${compact(today)}|${o}` }))] },
  });
  log.push(`qotd ${today}: row ${q.row}`);
  return log;
}

const SIX_PM: Record<string, { card: string; caption: string }> = {
  PRELIMS: { card: "p_prelims.png", caption: `🚀 100+ aspirants are already practising on LEAD Prelims 2027. Are you one of them?\n\nThe notes and tests are designed by Rahul Shekhar (AIR 75, UPSC CSE 2025), so you practise the way a topper prepared.\n\n✅ Smaran notes, GS and CSAT tests\n✅ Open Tests with an All-India rank\n✅ Not sure yet? Take the free tests first.\n\n${FOOT_PRELIMS}` },
  MAINS: { card: "p_mains.png", caption: `🎯 27 of our 47 Mains students got the UPSC CSE 2026 interview call.\n\nDo you have what it takes to be the 28th?\n\nLEAD Mains 2027 is led by Rahul Shekhar (AIR 75, UPSC CSE 2025).\n\nStart today, free: write one answer (max 250 words), upload it, and get it evaluated.\n\nAvailable in English & Hindi medium.\n🎯 Learn more: https://leanprep.in/#lead-batch\n💬 Any doubt? Say hello on WhatsApp: ${WA}` },
  BPSC: { card: "p_bpsc.png", caption: `🚀 Preparing for BPSC Prelims? Bihar's next officers are already practising.\n\nStart with 3 free BPSC sectional tests at exam level. Then go for the full LEAD BPSC Prelims 2027: sectional and full tests plus revision notes.\n\nAvailable in English & Hindi medium.\n📚 Learn more: https://leanprep.in/lead-bpsc-prelims\n💬 Any doubt? Say hello on WhatsApp: ${WA}` },
};

export async function run6(force = false): Promise<string[]> {
  const today = istDate(0);
  const n = daysBetween("2026-12-20", today);
  if (n < 0) return ["6 PM: before 20 Dec, the hand-scheduled posts cover it"];
  const st = store();
  if (!force) {
    const { modified } = await st.set(`posted/${today}/6pm`, String(Date.now()), { onlyIfNew: true });
    if (!modified) return ["6 PM already posted today"];
  }
  const kind = ["PRELIMS", "MAINS", "BPSC"][n % 3];
  const p = SIX_PM[kind];
  await tg("sendPhoto", { chat_id: CHANNEL_ID, photo: cardUrl(p.card), caption: p.caption });
  return [`6 PM ${today}: ${kind}`];
}

export { CHANNEL_LINK };
