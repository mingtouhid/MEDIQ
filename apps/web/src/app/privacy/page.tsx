import Link from "next/link";
import { Logo } from "@/components/ui/logo";

export const metadata = { title: "Privacy notice (draft)" };

export default function Privacy() {
  return (
    <div className="pt-safe pb-safe mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link href="/"><Logo /></Link>
      <h1 className="mt-8 text-2xl font-semibold">Privacy notice</h1>
      <p className="mt-2 rounded-lg bg-accent-soft p-3 text-sm text-accent-strong">Draft placeholder. The final notice must be reviewed by Indian privacy counsel under the DPDP Act 2023 and DPDP Rules 2025 before any real users are invited.</p>
      <div className="mt-6 space-y-4 text-sm leading-relaxed">
        <p><strong>What we collect:</strong> your email, display name, role(s), specialty, optional training year, institution and interests, your consent choices, and the notes you save.</p>
        <p><strong>What we do not want:</strong> identifiable patient information. Do not enter patient names, phone numbers, addresses, hospital numbers or other identifiers.</p>
        <p><strong>Where it is stored:</strong> in a Supabase Postgres database in Mumbai, India.</p>
        <p><strong>Who can see it:</strong> only you can read your notes. Administrators cannot read private notes or cases.</p>
        <p><strong>Your rights:</strong> you can ask for a copy of your data, correction or erasure. Contact details will be added here.</p>
      </div>
    </div>
  );
}
