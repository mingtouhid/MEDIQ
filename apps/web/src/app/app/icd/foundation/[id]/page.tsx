import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, CornerLeftUp, FileText } from "lucide-react";
import { Card } from "@/components/ui/page-header";
import { getFoundationEntity, IcdError, isValidFoundationId } from "@/lib/icd/client";
import { IcdSourceNote } from "@/components/icd/source-note";

export async function generateMetadata({ params }: PageProps<"/app/icd/foundation/[id]">) {
  const { id } = await params;
  return { title: `ICD-11 Foundation ${id}` };
}

export default async function IcdFoundationPage({ params }: PageProps<"/app/icd/foundation/[id]">) {
  const { id } = await params;
  if (!isValidFoundationId(id)) notFound();

  let entity;
  try {
    entity = await getFoundationEntity(id);
  } catch (e) {
    if (e instanceof IcdError && e.code === "not_found") notFound();
    return (
      <Card className="max-w-3xl">
        <p role="alert" className="text-sm">The WHO Foundation service could not be reached. Please try again shortly.</p>
        <Link href="/app/icd" className="mt-3 inline-block text-sm underline">Back to ICD-11 search</Link>
      </Card>
    );
  }

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1 text-sm text-muted">
        <Link href="/app/icd" className="inline-flex min-h-11 items-center gap-1 hover:text-text">
          <ChevronLeft aria-hidden className="size-4" />
          ICD-11
        </Link>
        <span aria-hidden>/</span>
        <span>Foundation Component</span>
      </nav>

      <div className="mb-6">
        <p className="text-xs font-semibold tracking-wide text-accent uppercase">WHO ICD-11 · Foundation Component</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-[28px]">{entity.title}</h1>
        <p className="mt-2 text-xs text-muted">
          Canonical WHO Foundation URI: <span className="break-all">{entity.uri}</span>
        </p>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid content-start gap-4">
          <Card>
            <h2 className="text-base font-semibold">Foundation description</h2>
            <p className="mt-2 text-sm leading-relaxed whitespace-pre-line">
              {entity.definition ?? "WHO provides no Foundation description for this entity."}
            </p>
          </Card>

          {entity.diagnosticCriteria && (
            <Card>
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <FileText aria-hidden className="size-4 text-accent" />
                Diagnostic requirements (WHO)
              </h2>
              <p className="mt-2 text-sm leading-relaxed whitespace-pre-line">{entity.diagnosticCriteria}</p>
            </Card>
          )}
        </div>

        <div className="grid content-start gap-4">
          {entity.parents.length > 0 && (
            <Card>
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <CornerLeftUp aria-hidden className="size-4 text-accent" />
                Foundation parents ({entity.parents.length})
              </h2>
              <ul className="mt-2 -mx-2 space-y-0.5">
                {entity.parents.map((p) => (
                  <li key={p.uri}>
                    {p.id ? (
                      <Link href={`/app/icd/foundation/${p.id}`} className="flex min-h-11 items-center justify-between gap-2 rounded-lg px-2 text-sm hover:bg-surface-2">
                        <span>{p.title}</span>
                        <ChevronRight aria-hidden className="size-4 text-muted" />
                      </Link>
                    ) : (
                      <span className="block px-2 py-2 text-sm">{p.title}</span>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {entity.children.length > 0 && (
            <Card>
              <h2 className="text-base font-semibold">Foundation children ({entity.children.length})</h2>
              <ul className="mt-2 -mx-2 space-y-0.5">
                {entity.children.map((c) => (
                  <li key={c.uri}>
                    {c.id ? (
                      <Link href={`/app/icd/foundation/${c.id}`} className="flex min-h-11 items-center justify-between gap-2 rounded-lg px-2 text-sm hover:bg-surface-2">
                        <span>{c.title}</span>
                        <ChevronRight aria-hidden className="size-4 text-muted" />
                      </Link>
                    ) : (
                      <span className="block px-2 py-2 text-sm">{c.title}</span>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>

      <IcdSourceNote release="Foundation" source={entity.source} retrievedAt={entity.retrievedAt} browserUrl={entity.browserUrl} />
    </>
  );
}
