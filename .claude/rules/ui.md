---
paths:
  - "**/*.tsx"
  - "**/*.css"
---

# UI

`DESIGN.md` is the visual system: cream canvas, warm-ink serif, flat, zero radius. It was written for an editorial site; this file is the single place where it is adapted for a data-dense, Thai-language stock app. When the two disagree, this file wins.

## Tokens

- Colors, spacing and type scale come only from the `DESIGN.md` Tailwind v4 `@theme` block, plus the status colors below.
- Surfaces: page `parchment-canvas`, cards/table rows `linen-card`, borders 1px `hairline-mist`. Radius 0 everywhere; elevation is surface steps and hairlines only.

## Type

- Thai glyphs: the Latin substitutes have none, so every stack ends in Noto Serif Thai. Display: Cormorant Garamond (300) → Noto Serif Thai; body/UI: Lora (400/500) → Noto Serif Thai. Load with `next/font/google`.
- App scale: page title `heading-sm`–`heading` weight 300; section title `subheading`; body and form labels `body-sm` (18px). Table cells and numeric inputs use 16px with `tabular-nums` — the one deliberate step below the DESIGN.md scale, for density.
- Numbers right-aligned in tables; every quantity carries its unit label ("1,250 ก.", "3 แผง (90 ฟอง)"), per spec §5.
- Dates `th-TH` locale (Buddhist year) in Asia/Bangkok, e.g. `24 ก.ย. 2569 10:00`.

## Actions and links

- Primary: filled `aubergine-ink`, white text, 8px 16px padding. One primary per view region.
- Secondary: ink text, 1px ink border, transparent fill.
- Links: ink text on a `buttery-highlight` background swatch. (Buttery text on cream is unreadable; the swatch is the DESIGN.md intent.)
- Touch targets at least 44px tall: receiving and branch screens run on tablets and phones.

## Status

DESIGN.md defines no status colors; use exactly these, always paired with a Thai text label so color is never the only signal:

| Status | Treatment | Examples |
| --- | --- | --- |
| Critical | `vintage-burgundy` text and 2px left rule | หมดอายุ, สต็อกไม่พอ, POS ผิดพลาด, ถูกปฏิเสธ |
| Warning | `buttery-highlight` background, ink text | ใกล้หมดอายุ, ต่ำกว่าจุดสั่งซื้อ, รออนุมัติ, ส่วนต่าง |
| Neutral | ink text | ปกติ, อนุมัติแล้ว, รับครบ |

## Layout

Max width 1200px. Section rhythm 48–64px inside app screens (80–96px is for marketing pages). Tables and forms stack to a single column below 768px, with no horizontal page scroll.

## Verify

Screenshot changed screens at 1280px and 768px through the Playwright MCP against the workspace port, or dispatch the `design-reviewer` agent.
