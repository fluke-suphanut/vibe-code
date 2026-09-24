---
paths:
  - "**/*.tsx"
  - "**/*.css"
---

# UI

`DESIGN.md` (v2, modern SaaS with a burgundy accent) is the visual system; tokens are in `src/app/globals.css`, primitives in `src/components/ui.tsx`.

## Build screens from the primitives

- `PageHeader` (eyebrow, title, description, actions) → `Section` / `Card` → `Table/Th/Td`, `Field` + `Input/Select/Textarea`, `Button`/`ButtonLink` (primary, secondary, ghost), `Status` (critical, warning, neutral, success, info), `Notice`, `EmptyState` (icon or photo, title, action), `Avatar`.
- Colors: v2 semantic names only (`canvas`, `surface`, `ink`, `ink-muted`, `line`, `primary`, `danger`, `warning`, `success`, `info` and their `-soft` tints). The v1 names exist only as aliases for older screens.
- Icons: `lucide-react`, 16–20px, `aria-hidden` next to a text label.
- Photos: `itemImage(code)` / `recipeImage(code)` from `src/lib/images.ts` with `next/image`; fall back to an icon when they return null. Add any new photo to `public/images/CREDITS.md`.

## Navigation

A new screen adds one entry to `src/lib/nav.ts` with `group` (one of `NAV_GROUPS`) and `icon` (a lucide name that exists in the `ICONS` map in `src/app/(app)/app-shell.tsx`; add it there if missing).

## Content rules

- UI copy is Thai. Every quantity shows its unit (`formatQty`), money uses `formatTHB`, dates use `formatDate` / `formatDateTime` (Buddhist year, Asia/Bangkok).
- Status is never color-only: always a Thai label.
- Numbers right-aligned and tabular in tables.
- Touch targets at least 40px; forms and tables stack to one column below 768px; no horizontal page scroll.

## Motion

Use the existing classes (`.page-enter` is applied by the shell, `.stagger` for card grids, `.skeleton`, `.bar-grow`, `ui-card-interactive`, `CountUp`). Keep durations ≤ 700ms; everything must still work with `prefers-reduced-motion`.

## Verify

Screenshot changed screens at 1280px and 768px (Playwright, the workspace port) or dispatch the `design-reviewer` agent.
