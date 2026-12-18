import type { Config } from "@netlify/functions";
import { run6 } from "../../lib/jobs.mts";

// 6:00 PM IST = 12:30 UTC
export default async () => {
  try { console.log((await run6()).join("\n")); } catch (e) { console.error("6 PM run failed", e); }
};
export const config: Config = { schedule: "30 12 * * *" };
