import { ExternalLink } from "lucide-react";

/** WHO attribution and provenance, shown on every ICD screen (brief 7.3; licence CC BY-ND 3.0 IGO). */
export function IcdSourceNote({ release, source, retrievedAt, browserUrl }: { release: string; source: "official" | "test"; retrievedAt?: string; browserUrl?: string | null }) {
  return (
    <div className="mt-6 space-y-1 border-t border-border pt-4 text-xs text-muted">
      <p>
        Source: World Health Organization, ICD-11 for Mortality and Morbidity Statistics, release {release}, English. Shown unaltered under
        CC BY-ND 3.0 IGO.{retrievedAt ? ` Retrieved ${new Date(retrievedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST.` : ""}
      </p>
      {source === "test" && (
        <p className="font-medium text-warning">
          Development data: served from WHO&apos;s test server, which may not be fully up to date. Verify codes in the official ICD-11 browser before use.
        </p>
      )}
      {browserUrl && (
        <a href={browserUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">
          Open in the WHO ICD-11 browser <ExternalLink aria-hidden className="size-3" />
        </a>
      )}
    </div>
  );
}
