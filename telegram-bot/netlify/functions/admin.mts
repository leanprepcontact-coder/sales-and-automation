import type { Config } from "@netlify/functions";
import { computeWinner, getBotUsername, getDaySet, istDate, siteUrl, store, tg } from "../../lib/core.mts";
import { run11, run6 } from "../../lib/jobs.mts";

// Owner-only maintenance endpoint: /admin?key=ADMIN_KEY&action=...
export default async (req: Request) => {
  const url = new URL(req.url);
  const key = Netlify.env.get("ADMIN_KEY");
  if (!key || url.searchParams.get("key") !== key) return new Response("forbidden", { status: 403 });
  const a = url.searchParams.get("action");
  const date = url.searchParams.get("date") || istDate(0);
  try {
    switch (a) {
      case "setwebhook":
        return Response.json(await tg("setWebhook", { url: `${siteUrl()}/tg`, secret_token: Netlify.env.get("WEBHOOK_SECRET"), allowed_updates: ["message", "callback_query"], drop_pending_updates: true }));
      case "status": {
        const st = store(); const { blobs } = await st.list({ prefix: `play/${date}/` });
        return Response.json({ bot: await getBotUsername(), date, set: await getDaySet(date), players: blobs.length,
          winnerSoFar: await computeWinner(date), webhook: await tg("getWebhookInfo", {}) });
      }
      case "run11": return Response.json(await run11(url.searchParams.get("force") === "1"));
      case "run6": return Response.json(await run6(url.searchParams.get("force") === "1"));
      case "setwinner": {
        // manual winner for a date (e.g. a quiz that ran in @QuizBot)
        const w: any = { name: url.searchParams.get("name"), source: "manual" };
        const s = url.searchParams.get("score"); if (s) { w.score = Number(s); w.total = Number(url.searchParams.get("total") || 10); }
        const ms = url.searchParams.get("ms"); if (ms) w.ms = Number(ms);
        const rn = url.searchParams.get("runner"); if (rn) w.runnerUp = { name: rn, score: Number(url.searchParams.get("runnerscore") || 0) };
        if (!w.name) return new Response("name required", { status: 400 });
        await store().setJSON(`winner/${date}`, w);
        return Response.json({ ok: true, date, w });
      }
      default: return new Response("actions: setwebhook | status | run11 | run6 | setwinner", { status: 400 });
    }
  } catch (e: any) { return Response.json({ error: String(e?.message || e) }, { status: 500 }); }
};
export const config: Config = { path: "/admin" };
