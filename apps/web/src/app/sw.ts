/// <reference lib="webworker" />
import { defaultCache } from "@serwist/next/worker";
import type { PrecacheEntry, SerwistGlobalConfig, RuntimeCaching } from "serwist";
import { NetworkOnly, Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}
declare const self: ServiceWorkerGlobalScope;

/**
 * Cache policy (ADR-006, brief 4.2 "Offline and caching safety"):
 *  - Private areas (/app, /admin, /onboarding, /auth, /api, Supabase) are NetworkOnly:
 *    never written to Cache Storage, so a shared device keeps no clinical or personal data.
 *  - Only the static app shell and the offline page are precached.
 *  - Static assets (JS, CSS, fonts, images) use Serwist's default strategies.
 */
const STATIC_ASSET_CACHES = new Set([
  "static-font-assets",
  "static-image-assets",
  "next-static-js-assets",
  "next-image",
  "static-js-assets",
  "static-style-assets",
]);

const PRIVATE = /^\/(app|admin|onboarding|auth|api)(\/|$)/;

const privateNetworkOnly: RuntimeCaching[] = [
  {
    matcher: ({ url, sameOrigin }) => sameOrigin && PRIVATE.test(url.pathname),
    handler: new NetworkOnly(),
  },
  {
    matcher: ({ url }) => url.hostname.endsWith(".supabase.co") || url.hostname.endsWith(".supabase.in"),
    handler: new NetworkOnly(),
  },
  {
    // RSC payloads and any page with a session cookie: never cache.
    matcher: ({ request }) => request.headers.get("RSC") === "1" || request.mode === "navigate",
    handler: new NetworkOnly(),
  },
];

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: false, // the user decides when to update (see sw-register.tsx)
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    ...privateNetworkOnly,
    // From Serwist's defaults keep ONLY static-asset caches (explicit allowlist).
    // Defaults that would cache pages, RSC payloads, APIs, JSON or cross-origin responses are dropped.
    ...defaultCache.filter((entry) =>
      STATIC_ASSET_CACHES.has((entry.handler as { cacheName?: string }).cacheName ?? ""),
    ),
  ],
  fallbacks: {
    entries: [{ url: "/offline", matcher: ({ request }) => request.destination === "document" }],
  },
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") void self.skipWaiting();
  if (event.data?.type === "CLEAR_RUNTIME_CACHES") {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.filter((k) => !k.includes("precache")).map((k) => caches.delete(k)))),
    );
  }
});

serwist.addEventListeners();
