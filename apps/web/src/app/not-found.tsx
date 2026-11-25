import Link from "next/link";
export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <h1 className="text-xl font-semibold">Page not found</h1>
        <p className="mt-2 text-sm text-muted">The page does not exist, or you do not have access to it.</p>
        <Link href="/app" className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-accent px-5 text-sm font-medium text-on-accent">Go to MEDIQ</Link>
      </div>
    </div>
  );
}
