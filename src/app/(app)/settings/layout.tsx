import { Notice, PageHeader } from "@/components/ui";
import { SettingsTabs } from "@/features/settings/forms";
import { hasAnyRole, requireUser } from "@/lib/auth";

// Settings are admin-only (spec §3). Non-admins get a Thai notice instead of the screens; the
// database refuses their commands regardless.
export default async function SettingsLayout({ children }: LayoutProps<"/settings">) {
  const user = await requireUser();
  if (!hasAnyRole(user, ["admin"])) {
    return (
      <>
        <PageHeader title="ตั้งค่า" />
        <Notice tone="critical">หน้านี้สำหรับผู้ดูแลระบบเท่านั้น</Notice>
      </>
    );
  }
  return (
    <>
      <SettingsTabs />
      {children}
    </>
  );
}
