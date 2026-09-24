import { WASTE_TYPE_LABEL } from "@/features/waste/labels";
import { formatTHB } from "@/lib/format";

const dayLabel = (date: string) =>
  new Intl.DateTimeFormat("th-TH", { weekday: "short", day: "numeric", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );

/** Grouped bars: stock movements in (green) and out (neutral) per day for the last 7 days. */
export function ActivityChart({ series }: { series: { date: string; in: number; out: number }[] }) {
  const max = Math.max(1, ...series.flatMap((d) => [d.in, d.out]));
  const total = series.reduce((sum, d) => sum + d.in + d.out, 0);
  return (
    <figure>
      <div className="mb-4 flex items-center gap-4 text-table text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-success" /> รับเข้า
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-ink-subtle" /> จ่ายออก
        </span>
        <span className="ml-auto tabular-nums">{total} รายการ</span>
      </div>
      <div
        className="grid h-44 grid-cols-7 items-end gap-2 border-b border-line"
        role="img"
        aria-label={`จำนวนการเคลื่อนไหวของสต็อกรายวัน 7 วันล่าสุด รวม ${total} รายการ`}
      >
        {series.map((d, i) => (
          <div
            key={d.date}
            className="flex h-full items-end justify-center gap-1"
            title={`${dayLabel(d.date)}: รับ ${d.in} · จ่าย ${d.out}`}
          >
            <span
              className="bar-grow w-3 rounded-t bg-success/85 sm:w-4"
              style={{ height: `${(d.in / max) * 100}%`, animationDelay: `${i * 40}ms` }}
            />
            <span
              className="bar-grow w-3 rounded-t bg-ink-subtle/70 sm:w-4"
              style={{ height: `${(d.out / max) * 100}%`, animationDelay: `${i * 40 + 20}ms` }}
            />
          </div>
        ))}
      </div>
      <figcaption className="mt-2 grid grid-cols-7 gap-2 text-center text-[12px] text-ink-subtle">
        {series.map((d) => (
          <span key={d.date}>{dayLabel(d.date)}</span>
        ))}
      </figcaption>
    </figure>
  );
}

/** Horizontal bars: waste value by type for the last 7 days. */
export function WasteByType({ rows }: { rows: { type: string; value: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (rows.length === 0) return <p className="text-ink-muted">ไม่มีของเสียใน 7 วันล่าสุด</p>;
  return (
    <ul className="space-y-4">
      {rows.map((r, i) => (
        <li key={r.type}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-table">
            <span className="font-medium">{WASTE_TYPE_LABEL[r.type as keyof typeof WASTE_TYPE_LABEL] ?? r.type}</span>
            <span className="text-ink-muted tabular-nums">{formatTHB(r.value)}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-sunken">
            <div
              className="bar-grow-x h-full rounded-full bg-gradient-to-r from-rose-300 to-primary"
              style={{ width: `${Math.max(4, (r.value / max) * 100)}%`, animationDelay: `${i * 60}ms` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
