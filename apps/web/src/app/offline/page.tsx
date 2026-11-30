import { WifiOff } from "lucide-react";
import { Logo } from "@/components/ui/logo";

export const metadata = { title: "Offline" };
export const dynamic = "force-static";

/** Precached by the service worker and shown when a page cannot load offline. Contains no personal data. */
export default function Offline() {
  return (
    <main className="pt-safe pb-safe grid min-h-dvh place-items-center px-6 text-center">
      <div className="max-w-sm">
        <div className="flex justify-center"><Logo /></div>
        <WifiOff aria-hidden className="mx-auto mt-10 size-10 text-muted" />
        <h1 className="mt-4 text-xl font-semibold">You are offline</h1>
        <p className="mt-2 text-sm text-muted">MEDIQ keeps your cases and notes on the server, not on this device, so they need a connection. Reconnect and try again.</p>
        {/* A full page load is intended here (re-checks the network), so not <Link>. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/app" className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-accent px-5 text-sm font-medium text-on-accent">Try again</a>
      </div>
    </main>
  );
}
