// Left (desktop) / top (tablet, phone) brand panel of the sign-in page. Everything here is
// static sample copy in the shape of real system events: the page is public, so it must
// never show live stock data.

import type { CSSProperties } from "react";

const HEADLINE = ["จากคลังกลาง", "ถึงจาน", "ที่ขาย"];

const TICKER_A = [
  ["หมูสับ", "FEFO · หมดอายุ 25 ก.ย."],
  ["ส่ง 10 กก. → รับ 9 กก.", "ส่วนต่าง 1 กก."],
  ["PO-2609-002", "รออนุมัติ"],
  ["กะทิ CW-COCONUT-B", "ตัดก่อน · หมดอายุ 5 ต.ค."],
  ["ผัดกะเพรา v2", "หมู 160 ก. ต่อจาน"],
  ["ถั่วงอก ARI-SPROUT-A", "ของเสีย 2 กก. · 60 บาท"],
];

const TICKER_B = [
  ["ข้าวหอมมะลิ", "FIFO · ล็อตเก่าก่อน"],
  ["สาขาสยาม", "ยอดพร้อมใช้ 12,000 ก."],
  ["ใบกะเพรา CW-BASIL-A", "หมดอายุ · ข้ามการจัดส่ง"],
  ["RQ-2609-002", "ระหว่างขนส่ง"],
  ["น้ำปลา", "ลัง 12 ขวด = 8,400 มล."],
  ["ทองหล่อ", "ต่ำกว่าจุดสั่งซื้อ"],
];

function TickerRow({ items, reverse }: { items: string[][]; reverse?: boolean }) {
  // The list is rendered twice so the -50% translate loops seamlessly.
  const row = [...items, ...items];
  return (
    <div className="login-ticker" data-reverse={reverse ? "" : undefined}>
      <ul className="login-ticker-track" aria-hidden="true">
        {row.map(([label, value], i) => (
          <li key={i} className="flex shrink-0 items-baseline gap-3 pr-12">
            <span className="text-paper-white">{label}</span>
            <span className="text-buttery-highlight">{value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BrandPanel() {
  return (
    <section className="relative flex flex-col justify-between overflow-hidden bg-aubergine-ink px-6 pt-8 pb-6 text-paper-white md:px-12 lg:min-h-screen lg:px-16 lg:pt-16 lg:pb-12">
      <div>
        <h1
          className="login-rise font-display text-subheading text-paper-white lg:text-heading-sm"
          style={{ "--d": "0ms" } as CSSProperties}
        >
          ระบบสต็อก
        </h1>
        <p
          className="mt-6 font-display text-heading-sm leading-none font-light tracking-[-0.03em] md:text-heading lg:mt-24 lg:text-[80px]"
          aria-label={HEADLINE.join("")}
        >
          {HEADLINE.map((word, i) => (
            <span
              key={word}
              aria-hidden="true"
              className="login-rise mr-3 inline-block lg:block"
              style={{ "--d": `${120 + i * 110}ms` } as CSSProperties}
            >
              {word}
            </span>
          ))}
        </p>
        <p
          className="login-rise mt-4 text-body-sm text-paper-white/80 lg:mt-8"
          style={{ "--d": "520ms" } as CSSProperties}
        >
          คลังกลาง 1 แห่ง · 3 สาขา · FEFO/FIFO · เชื่อม POS
        </p>
      </div>

      <div
        className="login-rise mt-6 space-y-3 border-t border-paper-white/15 pt-4 text-table lg:mt-16 lg:pt-6"
        style={{ "--d": "680ms" } as CSSProperties}
      >
        <TickerRow items={TICKER_A} />
        <div className="hidden lg:block">
          <TickerRow items={TICKER_B} reverse />
        </div>
      </div>
    </section>
  );
}
