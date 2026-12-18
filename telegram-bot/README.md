# LeanPrep Daily 10 Telegram bot

Runs the LeanPrep Telegram channel's daily game on Netlify (no laptop needed).

- **11:00 AM IST**: posts yesterday's Topper of the Day card, today's Daily 10 (Play opens the bot, 10 questions one by one), and a one-tap Question of the Day in the channel.
- **Topper rule**: highest Daily 10 score, ties go to the faster player. If nobody played, the first correct answer on the Question of the Day. Never invented.
- **6:00 PM IST** (from 20 Dec 2026): rotating Prelims / Mains / BPSC post. No prices.

Netlify env vars: `TELEGRAM_BOT_TOKEN` (secret, set by the owner), `WEBHOOK_SECRET`, `ADMIN_KEY`, optional `CHANNEL_ID`, `CHANNEL_LINK`.
Owner endpoint: `/admin?key=ADMIN_KEY&action=setwebhook|status|run11|run6|setwinner`.
Questions: `lib/questions.mts` (from the Growth OS sheet, Content Queue). Cards: `public/cards/`.
