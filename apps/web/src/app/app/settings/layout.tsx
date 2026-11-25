import { SettingsTabs } from "./tabs";
import { PageHeader } from "@/components/ui/page-header";

export default function SettingsLayout({ children }: LayoutProps<"/app/settings">) {
  return (
    <>
      <PageHeader eyebrow="Settings" title="Account settings" />
      <SettingsTabs />
      <div className="mt-6">{children}</div>
    </>
  );
}
