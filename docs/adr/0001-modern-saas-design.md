# 0001 — Replace the editorial design with a modern SaaS design system

**Status:** accepted · 24 Sep 2026

## Context

v1 (`docs/design-v1-editorial.md`) was a cookbook-author reference: cream paper, warm-ink serif, zero radius, no shadows, no icons, 18–20px body text. After the first demo the product owner found it too plain for operations software and asked for a premium look, explicitly without keeping to v1. The app is data-dense (lots, ledgers, POs) and used all day on desktops and tablets.

## Decision

Adopt DESIGN.md v2: warm-neutral canvas with white surfaces, IBM Plex Sans Thai, burgundy primary with semantic status colors, 8/12px radii, soft layered shadows, a dark grouped sidebar with lucide icons, KPI dashboard, licensed food photography, and restrained motion.

The v1 color tokens are kept as aliases mapped to v2 values, so every existing screen restyles without edits and in-flight tickets merge cleanly; new code uses v2 names.

## Alternatives considered

- **Warm editorial luxury** (keep cream/burgundy, add depth): closest to v1 but still reads as a brochure, not a tool.
- **Dark luxury** (near-black, gold, glass): striking, but long tables are tiring to read and glass hurts contrast.
- **Rewrite every screen**: cleaner code, but conflicts with seven tickets still in progress.

## Consequences

- Screens built before v2 may carry v1 class names; they render correctly through the aliases and can be migrated opportunistically.
- A dark mode is not included; the semantic tokens make it an additive change later.
- Food photography adds ~2–3 MB to the repo and needs its credits file kept current.
