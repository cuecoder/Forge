---
version: beta
name: Forge Lakehouse
description: Databricks-matched design system — warm white/cream surfaces, navy-teal ink, a single lava-red brand accent used sparingly, and a deep navy contrast band for brand moments. Tokens verified against databricks.com's production CSS (colors, radii, shadows, font stack).
colors:
  primary: "#FF3621"
  primary-hover: "#EB1600"
  brand-muted: "#FDECEA"
  bg-page: "#F9F7F4"
  surface: "#FFFFFF"
  surface-raised: "#EEEDE9"
  on-surface: "#1B3139"
  text-secondary: "#5A6F77"
  text-tertiary: "#86989E"
  text-inverse: "#FFFFFF"
  border: "#DCE0E2"
  border-strong: "#C4CCD6"
  error: "#BD2B26"
  success: "#00A972"
  warning: "#B45309"
  info: "#2684FF"
  ai-gen: "#2684FF"
  dark-bg: "#1B3139"
  dark-surface: "#22323B"
  dark-text: "#FFFFFF"
  dark-text-secondary: "#90A5B1"
  dark-accent: "#FF9E94"
typography:
  headline-display:
    fontFamily: "DM Sans"
    fontSize: "56px"
    fontWeight: 700
    lineHeight: "1.04"
    letterSpacing: "-0.02em"
  headline-lg:
    fontFamily: "DM Sans"
    fontSize: "40px"
    fontWeight: 700
    lineHeight: "1.1"
    letterSpacing: "-0.015em"
  title:
    fontFamily: "DM Sans"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: "1.3"
  body:
    fontFamily: "DM Sans"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "1.6"
  mono:
    fontFamily: "DM Mono"
    fontSize: "13px"
    fontWeight: 400
---

## Overview
Forge matches the real databricks.com system, not an invented "AI dark mode." The site is **overwhelmingly light** — warm white and cream surfaces, dark navy-teal ink for text — with brand red reserved for a small number of deliberate moments: the logo mark, the single primary CTA per view, one emphasized word in a headline, active indicators, and error states. A deep navy band (`#1B3139`) is used for full-bleed contrast sections (a "platform" style section, a stats band) — it is a second register, not the default theme. There is no dark mode for the product console itself, and there is no multi-hue gradient anywhere in the real brand; treat any purple/blue/violet "aurora" as wrong.

Two registers, one system: marketing sections may alternate light and the navy contrast band for rhythm; the authenticated app stays light throughout, dense and quiet, color reserved strictly for state and interaction.

## Colors
- **Lava (#FF3621):** The one brand red. Primary buttons, links, focus rings, active navigation, the logo mark, one emphasized headline word. Hover deepens to #EB1600. Never used as a gradient stop or a flat decorative fill — a screen should have at most one lava-filled action.
- **Page (#F9F7F4):** Warm cream canvas — not pure white, not gray. Distinct working surfaces sit on it in pure white (#FFFFFF).
- **Surface (#FFFFFF):** Cards, inputs, modals, the working canvas. Raised/hover state lifts to #EEEDE9 (a warm oat tone, not cool gray).
- **Text:** Primary #1B3139 — a dark navy-teal ink, never pure black. Secondary #5A6F77 for descriptions/metadata. Tertiary #86989E for placeholders and timestamps only.
- **Borders:** #DCE0E2 hairline; #C4CCD6 when a control needs a firmer edge.
- **Semantic set:** Success #00A972, warning #B45309, danger #BD2B26, info #2684FF — each paired with a pale tint background. Use only to communicate state.
- **AI-gen (#2684FF):** The same accessible blue databricks uses for in-product interactive accents, repurposed here to mark AI-generated content — "a model wrote this," never decorative.
- **Dark band (#1B3139 bg / #22323B card / #FF9E94 accent text):** Reserved for full-bleed marketing section wrappers only. Never apply to a product card, input, or panel inside the authenticated app.

## Typography
**DM Sans** is the typeface across display, UI, and body — this is databricks' own public fallback for their proprietary Hubot Sans, so it reads as the same family without hotlinking a private font file. **DM Mono** handles code, IDs, API keys, and log output. Inter remains only as a metrics-compatible fallback.

Marketing display runs large and tight: 56px/700 at -0.02em for hero headlines, 40px/700 for section heads — one word may carry the lava color as a solid accent (never a gradient). Inside the app the scale is compact: page titles 22px/600, section titles 18px/600, card titles 15px/600, body 14px, dense lists/tables 13px. Labels use medium (500) weight. Captions/badges sit at 11px. Sentence case everywhere; reserve uppercase for tiny tracked eyebrow labels (e.g. "FEATURED PRODUCTS").

## Layout
The **landing page** is a centered narrative, alternating light and navy full-bleed bands: light hero (headline + product screenshot mock) → navy "platform" band (segmented pill tabs, feature tiles) → light section (feature grid) → navy stats band → light CTA/footer. Sections constrain to a 1152px column; bands are full-bleed.

The **app shell** is a fixed cream sidebar (#F9F7F4) with the working canvas in white/cream to its right — no dark mode. Content pages use a header band — title, description, primary action right-aligned — then the working area. Spacing is a strict 4px grid: 4, 8, 12, 16, 20, 24, 32, and 64–96 for marketing sections.

## Elevation & Depth
Shadows are **soft and navy-tinted** (`rgba(27,49,57,…)`), never black, never a colored glow. Resting cards carry a hairline border plus a whisper of shadow; hover lifts to a slightly stronger two-layer shadow. Product-screenshot mocks use a heavier six-layer soft shadow stack for a "floating" effect. Modals get the largest shadow. Focus is a 3px lava ring at 20% opacity — the only place lava produces a soft glow-like effect, and only on focus, never resting.

## Shapes
Two registers, and buttons are **not** pills here. Containers are gently rounded: inputs 6–8px, cards 12–16px, marketing panels 16px. **Buttons are rounded rectangles at 8px** (`rounded-lg`), matching the real site's CTA shape. Pills (`rounded-pill`, fully round) are reserved for badges, tags, chips, avatars, toggles, and segmented tab controls — tokens of status or selection, not primary actions. Don't blur the registers: a pill-shaped button breaks the system as much as a square badge does.

## Components
Buttons are 8px-radius rectangles, 36px tall default (28 small, 44 large), 20px horizontal padding, medium-weight labels. `brand`/`primary` are lava-filled (#FF3621, hover #EB1600) with white text — the single loud action per view. `ghost` is transparent with a strong border for secondary actions; `danger` is a muted deep-red fill, rare; `link` is bare lava text underlined on hover. All buttons compress slightly on press (scale 0.98) and show the lava focus ring — no rounded-pill button anywhere.

Cards are white with a hairline border, 12–16px radius, 20–24px padding, and the soft navy-tinted resting shadow. Product-screenshot mocks (landing page) use the heavier `shadow-mock` six-layer stack instead. Segmented tab controls are full pill groups with a white active pill on the navy band, or a bordered active state on light sections.

Badges are 11px medium pills with a tinted background and matching text — active green, draft gray, error red, indexing lava-tinted, and AI-generated content carries the blue `ai-gen` badge. Skeletons shimmer on a warm-cream 1.8s loop; toasts slide up and never stack beyond three.

## Do's and Don'ts
- Do keep the app light — cream page, white cards, navy ink. There is no dark mode for the product.
- Do reserve lava for one action per screen, the logo, and single-word headline emphasis — never a gradient, never a resting glow.
- Do confine the navy contrast band and its `dark-*` tokens to full-bleed marketing section wrappers only.
- Do make buttons 8px-radius rectangles; save pills for badges, chips, toggles, and segmented tabs.
- Do use soft navy-tinted shadows (`rgba(27,49,57,…)`) for elevation — never black, never colored glow except on focus.
- Don't reintroduce a dark app theme or a multi-hue "aurora" gradient — neither exists in the real brand.
- Don't hardcode hex in components — read the tokens; the `lint:tokens` gate fails the build otherwise.
- Don't shout: no oversized display type inside the app shell, no all-caps buttons, no bold body copy.
- Don't crowd rows tighter than the 4px grid allows; density comes from compact type, not removed spacing.
