import { mockUserId } from "../../../mock-data";
import type { SeedModule } from "../context";

// The two baseline replenishment requests (mock-data/documents.json) in their documented states
// (ticket 08): RQ-2609-001 submitted by BR-ARI, RQ-2609-002 approved for BR-SIAM. Neither moves
// stock; shipping and receiving happen only through ship_transfer / receive_transfer (S03).
// An approved request's lines are approved as requested. Rerunning the seed changes nothing.
const seed: SeedModule = async ({ sql, mock, log }) => {
  const { replenishment_requests } = mock.documents;

  await sql.begin(async (tx) => {
    for (const rq of replenishment_requests) {
      const approved = rq.status === "approved";
      const [row] = await tx`
        insert into public.replenishment_requests (
          code, site_id, from_site_id, status, requested_by, requested_at, approved_by, approved_at, created_at)
        select ${rq.code}, site.id, cw.id, ${rq.status}, ${mockUserId(rq.requested_by)}, ${rq.requested_at},
               ${rq.approved_by ? mockUserId(rq.approved_by) : null}, ${rq.approved_at ?? null}, ${rq.requested_at}
          from public.sites site, public.sites cw
         where site.code = ${rq.site} and cw.type = 'central'
        on conflict (code) do nothing
        returning id`;
      if (!row) continue;
      for (const [n, l] of rq.lines.entries()) {
        await tx`
          insert into public.replenishment_request_lines (request_id, line_no, item_id, qty_requested, qty_approved)
          select ${row.id}, ${n + 1}, i.id, ${l.qty}, ${approved ? l.qty : null}
            from public.items i where i.code = ${l.item}`;
      }
    }
  });
  log(`${replenishment_requests.length} replenishment requests`);
};

export default seed;
