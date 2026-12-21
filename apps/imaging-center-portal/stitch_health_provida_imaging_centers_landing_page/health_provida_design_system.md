---
name: "Health Provida Imaging Network"
description: "A high-trust, dark-forest-green healthcare marketplace design system built for Nigerian diagnostic imaging providers and patients."
---

## Overview

Health Provida's visual identity pairs the institutional credibility of a modern diagnostic healthcare network with the clarity and warmth of a patient-centered digital marketplace. Designed for imaging center owners, radiology practice leaders, and facility administrators across Nigeria, the interface communicates reliability, operational efficiency, and verified clinical standards.

The aesthetic is **Corporate / Modern** with disciplined **Minimalism**: generous whitespace, crisp 1px borders, restrained tonal green surfaces, and clear typographic hierarchy. Every surface avoids visual clutter—no neon accents, no heavy drop shadows, no glassmorphism, and no decorative gradients.

## Colors

The palette is anchored by a mandatory **Primary Dark Green** (`#064E3B`) that establishes clinical authority and trust, balanced by crisp white (`#FFFFFF`), soft neutral (`#F8FAF9`), and muted botanical (`#F0F7F3`) grounds to create calm visual rhythm across long-scroll pages.

- **Primary & Deep Forest Green:** Used for primary CTAs, key headline emphasis, active navigation states, and dark-background conversion sections.
- **Secondary & Hover Green:** Used for interactive hover states, secondary accents, and subtle focus highlights.
- **Light & Muted Green Surfaces:** Used for icon containers, callout highlights, and alternating section backgrounds that give the layout breathing room.
- **Text & Borders:** Deep forest-tinted charcoal (`#10251D`) provides high-contrast legibility for headings and body copy, paired with slate secondary text (`#4E5D57` on tinted surfaces, `#64748B` on white) and subtle `#DCE5DF` structural borders.

```yaml
colors:
  primary: "#064E3B"
  on-primary: "#FFFFFF"
  primary-deep: "#033D2E"
  on-primary-deep: "#FFFFFF"
  primary-hover: "#065F46"
  on-primary-hover: "#FFFFFF"
  secondary: "#047857"
  on-secondary: "#FFFFFF"
  primary-container: "#ECFDF5"
  on-primary-container: "#064E3B"
  surface: "#FFFFFF"
  on-surface: "#10251D"
  surface-secondary: "#F8FAF9"
  on-surface-secondary: "#10251D"
  surface-muted: "#F0F7F3"
  on-surface-muted: "#10251D"
  text-secondary: "#4B5C55"
  text-muted: "#64748B"
  outline: "#DCE5DF"
  outline-strong: "#BFC9C3"
  success: "#047857"
  on-success: "#FFFFFF"
  error: "#DC2626"
  on-error: "#FFFFFF"
  error-container: "#FEF2F2"
  on-error-container: "#991B1B"
  warning: "#D97706"
  on-warning: "#2A2A2A"
  warning-container: "#FFFBEB"
  on-warning-container: "#92400E"
```

## Typography

The typography pairs **Wix Madefor Display** for confident, geometric headlines with **Instrument Sans** for clean, highly legible body copy and UI controls, and **Red Hat Mono** for step indices and structured metadata. Every display and headline token larger than 32px includes a dedicated `-mobile` counterpart for 390px viewports.

```yaml
typography:
  display-lg:
    fontFamily: "Wix Madefor Display"
    fontSize: 52px
    fontWeight: 700
    lineHeight: 60px
    letterSpacing: -1px
  display-lg-mobile:
    fontFamily: "Wix Madefor Display"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 38px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Wix Madefor Display"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.5px
  headline-lg-mobile:
    fontFamily: "Wix Madefor Display"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Wix Madefor Display"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.25px
  title-lg:
    fontFamily: "Instrument Sans"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: 0px
  title-md:
    fontFamily: "Instrument Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 18px
    fontWeight: 400
    lineHeight: 28px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Instrument Sans"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0.25px
  label-sm:
    fontFamily: "Red Hat Mono"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.75px
```

## Layout & Spacing

Desktop layouts target a 1440px viewport with a centered 1248px max-width container (`1200–1280px` range), a 12-column responsive grid, and generous vertical section rhythm. Tablet collapses multi-column grids to 2 columns, and mobile (`390px`) uses a single-column flow with 20px horizontal page gutters and zero horizontal overflow.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section-sm: 48px
  section-md: 64px
  section-lg: 96px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy relies on **tonal surface layering** and **low-contrast 1px outlines** (`#DCE5DF`) rather than heavy drop shadows. White cards sit cleanly on `#F8FAF9` or `#F0F7F3` section backgrounds, and elevated overlays (such as the sticky header or illustrative hero cards) use restrained, ultra-soft shadows without blur or glassmorphism.

## Shapes

Corner radii are modern, approachable, and structured—never overly pill-heavy on large containers, while keeping interactive badges and status pills crisp.

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp, calm, and purposeful. Hover states on buttons, links, and cards transition color and border subtly within 150ms. FAQ accordions expand and collapse smoothly without layout jitter. Nothing loops or animates purely for decoration, and `prefers-reduced-motion` is respected.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 250ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

Copy is **authoritative, clear, and reassuring**—speaking directly to diagnostic imaging leaders without SaaS hype or unverified claims.

- **Capitalisation:** Title Case for major display headlines, navigation items, and primary CTAs; Sentence case for body copy, checklists, and FAQ answers.
- **Terminology:** Always refer to diagnostic facilities as "imaging centers" and diagnostic procedures as "imaging services" or "scans." Never reuse laboratory terminology such as specimen collection or home sample collection.
- **Claims & Compliance:** Never invent patient volumes, revenue guarantees, instant approval promises, or unverified regulatory badges. Clearly distinguish registration from verification ("Verified before visible").

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Accordion** → `@components/accordion.html` — `accordion-single`, `accordion-group`
- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
