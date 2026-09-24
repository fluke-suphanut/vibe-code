// Left (desktop) / top (tablet, phone) brand panel of the sign-in page. Everything here is
// static sample copy in the shape of real system events: the page is public, so it must
// never show live stock data.

import { UtensilsCrossed } from "lucide-react";
import Image from "next/image";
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
      <ul className="login-ticker-track gap-3" aria-hidden="true">
        {row.map(([label, value], i) => (
          <li
            key={i}
            className="flex shrink-0 items-baseline gap-2 rounded-full bg-white/8 px-4 py-1.5 ring-1 ring-white/10 backdrop-blur-sm"
          >
            <span className="text-white">{label}</span>
            <span className="text-rose-200">{value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Dark hero with a burgundy glow; `heroImage` (public path) is laid underneath when available. */
export function BrandPanel({ heroImage }: { heroImage?: string | null }) {
  return (
    <section className="relative isolate flex flex-col justify-between overflow-hidden bg-sidebar px-6 pt-8 pb-6 text-white md:px-12 lg:min-h-screen lg:px-16 lg:pt-14 lg:pb-12">
      {heroImage && (
        <Image
          src={heroImage}
          alt=""
          fill
          priority
          sizes="(min-width: 1024px) 55vw, 100vw"
          className="login-hero-image -z-20 object-cover"
        />
      )}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_20%_0%,rgba(225,29,72,0.45),transparent_55%),linear-gradient(180deg,rgba(23,18,17,0.55)_0%,rgba(23,18,17,0.85)_60%,rgba(23,18,17,0.97)_100%)]"
      />
      <div>
        <div className="login-rise flex items-center gap-3" style={{ "--d": "0ms" } as CSSProperties}>
          <span className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-rose-500 to-primary shadow-primary">
            <UtensilsCrossed className="size-5" aria-hidden />
          </span>
          <h1 className="text-subheading font-semibold text-white">ระบบสต็อก</h1>
        </div>
        <p
          className="mt-8 font-serif text-[34px] leading-[1.05] font-light tracking-[-0.02em] md:text-[48px] lg:mt-24 lg:text-[76px]"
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
        <p className="login-rise mt-4 max-w-md text-body text-white/75 lg:mt-8" style={{ "--d": "520ms" } as CSSProperties}>
          คลังกลาง 1 แห่ง · 3 สาขา · FEFO/FIFO · เชื่อม POS
        </p>
      </div>

      <div className="login-rise mt-6 space-y-3 pt-4 text-table lg:mt-16" style={{ "--d": "680ms" } as CSSProperties}>
        <TickerRow items={TICKER_A} />
        <div className="hidden lg:block">
          <TickerRow items={TICKER_B} reverse />
        </div>
      </div>
    </section>
  );
}
