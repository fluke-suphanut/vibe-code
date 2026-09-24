import { Card, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getCurrentSite } from "@/lib/site";

const ROLE_LABEL: Record<string, string> = {
  admin: "ผู้ดูแลระบบ",
  purchasing_manager: "ผู้จัดการจัดซื้อ",
  approver: "ผู้อนุมัติ",
  warehouse_staff: "พนักงานคลังกลาง",
  branch_manager: "ผู้จัดการสาขา",
  branch_staff: "พนักงานสาขา",
  executive: "ผู้บริหาร",
};

// Overview placeholder; ticket 14 replaces it with the dashboard.
export default async function OverviewPage() {
  const user = await requireUser();
  const site = await getCurrentSite(user);
  return (
    <>
      <PageHeader title="ภาพรวม" description={site ? site.name_th : "ทุก site ที่คุณเข้าถึงได้"} />
      <Card>
        <p>
          บทบาท: <span className="font-medium">{user.roles.map((r) => ROLE_LABEL[r] ?? r).join(", ")}</span>
        </p>
        <p data-testid="accessible-sites">site ที่เข้าถึงได้: {user.sites.map((s) => s.name_th).join(", ")}</p>
      </Card>
    </>
  );
}
