import { ButtonLink, Notice, PageHeader, Section, TextLink } from "@/components/ui";
import { REQUESTER_ROLES, WAREHOUSE_ROLES } from "@/features/transfers/labels";
import { directory, listDiscrepancies, listRequests } from "@/features/transfers/queries";
import { RequestTable } from "@/features/transfers/request-table";
import { hasAnyRole, requireUser } from "@/lib/auth";
import { getCurrentSite } from "@/lib/site";

// เติมสาขา: the whole replenishment flow as queues. A branch works in its own site; the
// warehouse (central site) and all-sites users see every branch.
export default async function TransfersPage() {
  const user = await requireUser();
  const site = await getCurrentSite(user);
  const [all, discrepancies, names] = await Promise.all([listRequests(), listDiscrepancies(), directory()]);
  const branchId = site?.type === "branch" ? site.id : null;
  const requests = branchId ? all.filter((r) => r.site_id === branchId) : all;
  const open = discrepancies.filter(
    (d) => d.status === "under_investigation" && (!branchId || d.transfer?.to_site_id === branchId),
  );
  const isWarehouse = hasAnyRole(user, WAREHOUSE_ROLES);

  const queue = (title: string, status: string[], empty: string, hint?: string) => (
    <Section title={title}>
      {hint && <p className="mb-6">{hint}</p>}
      <RequestTable
        requests={requests.filter((r) => status.includes(r.status))}
        label={title}
        empty={empty}
        userName={names.user}
        siteName={names.site}
      />
    </Section>
  );

  return (
    <>
      <PageHeader
        title="เติมสาขา"
        description={`สาขาขอเติม คลังกลางอนุมัติ จัดของและส่ง สาขายืนยันรับ · ${site ? site.name_th : "ทุก site ที่เข้าถึงได้"}`}
        actions={
          hasAnyRole(user, REQUESTER_ROLES) && <ButtonLink href="/transfers/requests/new">สร้างคำขอเติม</ButtonLink>
        }
      />
      {open.length > 0 && (
        <Notice tone="warning">
          มีส่วนต่างจากการรับโอนรอสอบสวน {open.length} รายการ ·{" "}
          <TextLink href="/transfers/discrepancies">ดูรายการส่วนต่าง</TextLink>
        </Notice>
      )}
      {queue(
        "รออนุมัติ",
        ["submitted"],
        "ไม่มีคำขอรออนุมัติ",
        isWarehouse ? "เปิดคำขอเพื่อดูล็อตที่จะจัดและอนุมัติหรือปฏิเสธ" : undefined,
      )}
      {queue("รอจัดของและส่ง", ["approved"], "ไม่มีคำขอที่รอจัดส่ง")}
      {queue(
        "ระหว่างขนส่ง",
        ["shipped"],
        "ไม่มีของระหว่างขนส่ง",
        "ยอดระหว่างขนส่งไม่อยู่ในยอดพร้อมใช้ของคลังกลางหรือสาขา จนกว่าสาขาจะยืนยันรับ",
      )}
      {queue("ประวัติ", ["received", "rejected"], "ยังไม่มีคำขอที่ปิดแล้ว")}
      <p>
        <TextLink href="/transfers/discrepancies">รายการส่วนต่างทั้งหมด</TextLink>
      </p>
    </>
  );
}
