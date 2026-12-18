import type { Config } from "@netlify/functions";
import { run11 } from "../../lib/jobs.mts";

// 11:00 AM IST = 05:30 UTC (India has no DST)
export default async () => {
  try { console.log((await run11()).join("\n")); } catch (e) { console.error("11 AM run failed", e); }
};
export const config: Config = { schedule: "30 5 * * *" };
