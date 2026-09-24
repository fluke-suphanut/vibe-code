import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { Card, EmptyState, PageHeader, TextLink } from "@/components/ui";
import { REQUESTER_ROLES } from "@/features/transfers/labels";
import { requestFormItems } from "@/features/transfers/queries";
import { RequestForm } from "@/features/transfers/request-form";
import { hasAnyRole, requireUser } from "@/lib/auth";
import { getCurrentSite } from "@/lib/site";

export default async function NewRequestPage() {
  const user = await requireUser();
  if (!hasAnyRole(user, REQUESTER_ROLES)) notFound();
  const current = await getCurrentSite(user);
  const branches = user.sites.filter((s) => s.type === "branch");
  // The working site first, so a manager of several branches starts from the one they are in.
  const sites = [...branches].sort((a, b) => Number(b.id === current?.id) - Number(a.id === current?.id));
  const items = await requestFormItems();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });

  return (
    <>
      <PageHeader
        title="สร้างคำขอเติม"
        description={
          <>
            คำขอส่งถึงคลังกลางเพื่ออนุมัติและจัดของ · <TextLink href="/transfers">กลับไปเติมสาขา</TextLink>
          </>
        }
      />
      {sites.length ? (
        <Card>
          <RequestForm items={items} sites={sites} idempotencyKey={randomUUID()} today={today} />
        </Card>
      ) : (
        <EmptyState>คุณไม่มีสิทธิ์ในสาขาใด จึงสร้างคำขอเติมไม่ได้</EmptyState>
      )}
    </>
  );
}
