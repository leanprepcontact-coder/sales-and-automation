import { Resvg } from "@resvg/resvg-js";
import { writeFileSync, existsSync } from "node:fs";
import * as F from "./fonts.mts";
import { type Winner, fmtDuration, pretty } from "./core.mts";

const files: Record<string, string> = {
  serifBold: "/tmp/lp-serif-bold.ttf", serifBoldItalic: "/tmp/lp-serif-bi.ttf",
  sans: "/tmp/lp-sans.ttf", sansBold: "/tmp/lp-sans-bold.ttf",
};
function ensureFonts() {
  for (const [k, p] of Object.entries(files)) if (!existsSync(p)) writeFileSync(p, Buffer.from((F as any)[k], "base64"));
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function topperCard(date: string, w: Winner): Buffer {
  ensureFonts();
  const name = w.name.length > 22 ? w.name.slice(0, 21) + "…" : w.name;
  const nameSize = name.length > 14 ? 76 : 96;
  const line = w.source === "daily10"
    ? `${w.score}/${w.total} in ${fmtDuration(w.ms || 0)}`
    : w.source === "qotd" ? "First correct answer · Question of the Day" : (w.score ? `${w.score}/${w.total || 10}` : "");
  const b1 = w.source === "qotd" ? "• First to answer the Question of the Day correctly." : "• Top score in the LeanPrep Daily 10 (UPSC Prelims).";
  const tag = `TOPPER OF THE DAY · ${pretty(date).toUpperCase()}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1E1E1E"/><stop offset="1" stop-color="#2A1A10"/></linearGradient></defs>
  <rect width="1080" height="1350" fill="url(#g)"/>
  <rect width="1080" height="18" fill="#F26B1D"/>
  <rect x="80" y="100" rx="31" width="${tag.length * 19 + 60}" height="62" fill="#F26B1D"/>
  <text x="110" y="142" font-family="Liberation Sans" font-weight="bold" font-size="30" fill="#fff">${esc(tag)}</text>
  <circle cx="540" cy="390" r="130" fill="#F26B1D" opacity="0.18"/>
  <text x="540" y="450" text-anchor="middle" font-family="Liberation Serif" font-weight="bold" font-size="190" fill="#F26B1D">#1</text>
  <text x="540" y="640" text-anchor="middle" font-family="Liberation Serif" font-weight="bold" font-size="${nameSize}" fill="#fff">${esc(name)}</text>
  <text x="540" y="720" text-anchor="middle" font-family="Liberation Serif" font-style="italic" font-weight="bold" font-size="50" fill="#FFB98A">${esc(line)}</text>
  <text x="120" y="860" font-family="Liberation Sans" font-size="37" fill="#D6D6D6">${esc(b1)}</text>
  <text x="120" y="930" font-family="Liberation Sans" font-size="37" fill="#D6D6D6">• Toppers aren't born. They're made by daily practice.</text>
  <text x="80" y="1140" font-family="Liberation Sans" font-weight="bold" font-size="52" fill="#fff">Today's quiz is just below. Your turn.</text>
  <rect y="1260" width="1080" height="90" fill="#F26B1D"/>
  <text x="80" y="1316" font-family="Liberation Sans" font-weight="bold" font-size="30" fill="#fff">LeanPrep · English &amp; Hindi medium · leanprep.in</text>
</svg>`;
  const r = new Resvg(svg, { font: { loadSystemFonts: false, fontFiles: Object.values(files), defaultFontFamily: "Liberation Sans" } });
  return Buffer.from(r.render().asPng());
}
