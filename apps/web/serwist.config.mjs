// @ts-check
import { serwist } from "@serwist/next/config";

// Built by `serwist build` after `next build` (Serwist configurator mode, ADR-006).
export default serwist({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  // Do not precache prerendered pages: only the shell assets and the offline page.
  precachePrerendered: false,
  additionalPrecacheEntries: [{ url: "/offline", revision: process.env.GIT_SHA ?? `${Date.now()}` }],
});
