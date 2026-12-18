"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

/**
 * Registers the service worker and shows an "update available" prompt.
 * A new version never reloads the page on its own, so half-typed work is not lost.
 */
export function ServiceWorkerRegistration() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    let reloading = false;
    // Ignore the initial claim when no controller existed yet; only reload when updating an existing controller.
    let hasController = Boolean(navigator.serviceWorker.controller);

    const onControllerChange = () => {
      if (!hasController) {
        hasController = true;
        return;
      }
      if (reloading) return;
      reloading = true;
      window.location.reload();
    };

    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).then((reg) => {
      if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const sw = reg.installing;
        sw?.addEventListener("statechange", () => {
          if (sw.state === "installed" && navigator.serviceWorker.controller) setWaiting(sw);
        });
      });
      // Check for updates when the user comes back to the app.
      const onVisible = () => document.visibilityState === "visible" && reg.update().catch(() => {});
      document.addEventListener("visibilitychange", onVisible);
    }).catch(() => {});

    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    return () => navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
  }, []);

  if (!waiting) return null;
  return (
    <div role="status" className="pb-safe fixed inset-x-3 bottom-[calc(var(--nav-h)+12px)] z-50 mx-auto flex max-w-md items-center gap-3 rounded-xl border border-border bg-surface p-3 shadow-xl md:bottom-6">
      <RefreshCw aria-hidden className="size-5 shrink-0 text-accent" />
      <p className="flex-1 text-sm">A new version of MEDIQ is ready.</p>
      <button onClick={() => setWaiting(null)} className="min-h-11 rounded-lg px-3 text-sm text-muted hover:bg-surface-2">Later</button>
      <button onClick={() => waiting.postMessage({ type: "SKIP_WAITING" })} className="min-h-11 rounded-lg bg-accent px-3 text-sm font-medium text-on-accent">Update</button>
    </div>
  );
}
