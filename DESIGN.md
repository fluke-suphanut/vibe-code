# Design System v2 — Modern SaaS, warm burgundy

The visual system for the restaurant stock app. It replaced the v1 editorial cookbook style (`docs/design-v1-editorial.md`) on 24 Sep 2026; the reasons are in `docs/adr/0001-modern-saas-design.md`. Tokens live in `src/app/globals.css` (`@theme`); primitives in `src/components/ui.tsx`. `.claude/rules/ui.md` is the checklist for building screens.

**Feel:** calm, precise, premium operations software. White surfaces on a warm canvas, crisp Thai sans, one confident accent, generous but efficient spacing, motion that confirms rather than decorates.

## Color

| Token                                                 | Value                                         | Use                                                               |
| ----------------------------------------------------- | --------------------------------------------- | ----------------------------------------------------------------- |
| `canvas`                                              | `#f7f6f4`                                     | Page background                                                   |
| `surface`                                             | `#ffffff`                                     | Cards, tables, inputs, top bar                                    |
| `surface-muted` / `surface-sunken`                    | `#f5f4f2` / `#efedea`                         | Table headers, hovers, tracks, skeletons                          |
| `ink` / `ink-muted` / `ink-subtle`                    | `#1c1917` / `#57534e` / `#8a837d`             | Text: primary, secondary, tertiary                                |
| `line` / `line-strong`                                | `#e7e5e4` / `#d6d3d1`                         | Borders; control borders                                          |
| `primary` / `primary-hover`                           | `#9f1239` / `#881337`                         | Primary buttons, links, active states, focus ring                 |
| `primary-soft` / `primary-muted`                      | `#fff1f3` / `#fecdd6`                         | Tints behind primary content                                      |
| `danger` · `warning` · `success` · `info` (+ `-soft`) | `#b91c1c` · `#b45309` · `#047857` · `#1d4ed8` | Status: critical · attention · ok/done · informational/in transit |
| `sidebar` / `sidebar-ink` / `sidebar-muted`           | `#171211` / `#e7e1dc` / `#9b918a`             | Dark navigation rail and the sign-in hero                         |

Status always pairs color with a Thai label (`Status` pill with a dot). Critical dots pulse.

v1 token names (`parchment-canvas`, `linen-card`, `aubergine-ink`, `hairline-mist`, `buttery-highlight`, `vintage-burgundy`, `paper-white`) remain as aliases so older screens restyle automatically. **New code uses the v2 names.**

## Type

- **IBM Plex Sans Thai** (300–700) for everything; tabular numerals in tables and KPIs.
- **Noto Serif Thai** only for the sign-in headline.
- Scale: `text-table` 14 · `text-body-sm` 15 (body) · `text-body` 16 · `text-subheading` 18 semibold · `text-heading-sm` 24 · `text-heading` 30 · KPI figures 28 semibold.

## Shape, depth, surfaces

- Radius: controls 8px (`rounded-md`), cards 12px (`rounded-lg`), pills full.
- Shadows: `shadow-xs` resting cards and controls, `shadow-md` hover lift, `shadow-lg` drawers, `shadow-primary` on primary buttons.
- Cards: white, 1px `line` border, `shadow-xs`; interactive cards lift 2px on hover.
- Gradients only for accents: KPI card top bars, the logo mark, progress/bar fills, and the sign-in hero overlay. No glassmorphism on content.

## Layout

- Signed-in frame: dark sidebar (264px, sections: ภาพรวม · คลังสินค้า · จัดซื้อ · ครัวและ POS · รายงาน · ระบบ) + white 64px top bar (date, site switcher) + content max 1280px.
- 768–1023px: 72px icon rail; below 768px: off-canvas drawer from the top bar.
- Page: `PageHeader` (eyebrow, title, description, actions, bottom rule) then sections 40px apart; grids gap 16–24px.

## Motion (all ≤ 700ms, off under `prefers-reduced-motion`)

- Page content rises in (360ms) with a 40ms stagger; card grids use `.stagger`.
- KPI numbers count up; sparklines draw; chart bars grow from their baseline.
- Hover: cards lift, links/arrows nudge, rows tint. Press: buttons compress 1px.
- Loading: `.skeleton` shimmer; pending buttons show a progress bar.

## Imagery

Real, licensed food photography stored in `public/images` (credits in `public/images/CREDITS.md`): item thumbnails (square), recipe covers (16:10), the sign-in hero, and empty states. Icons: `lucide-react`, 18–20px, stroke style.
