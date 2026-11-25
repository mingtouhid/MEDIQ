/**
 * Removes every runtime cache (anything that is not the precached app shell)
 * and tells the service worker to do the same. Called on sign-out so a shared
 * device keeps nothing from the previous user (brief 4.2, risk R10).
 */
export async function clearPrivateCaches() {
  try {
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => !k.includes("precache")).map((k) => caches.delete(k)));
    }
    navigator.serviceWorker?.controller?.postMessage({ type: "CLEAR_RUNTIME_CACHES" });
    sessionStorage.clear();
  } catch {
    // Best effort: private routes are NetworkOnly and never cached in the first place.
  }
}
