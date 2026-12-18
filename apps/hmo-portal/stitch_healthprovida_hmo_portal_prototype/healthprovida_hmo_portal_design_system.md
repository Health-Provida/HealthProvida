---
name: "HealthProvida HMO Portal"
description: "A calm, light-themed enterprise healthcare administration design system built around pale mint green accents, crisp 1px borders, and high-legibility Inter typography."
---

## Overview

The HealthProvida HMO Portal design system embodies **trust, calmness, operational clarity, and modern healthcare reliability**. Designed for HMO relationship managers, operations officers, network managers, and utilisation analysts in Nigeria, it replaces cluttered legacy insurance software with a restrained, predominantly white and soft-neutral workspace.

The visual direction draws from the precision of modern SaaS dashboards (clean tabular data, disciplined 8px spacing, subtle 1px hairline borders, and minimal elevation) while keeping pale mint green (`#DDF3E4`) as the unmistakable signature accent. Dark green is never used for sidebars, headers, or large surfaces; all primary actions use dark forest text (`#18251E`) on pale mint surfaces for effortless WCAG AA legibility.

## Colors

The palette is anchored by a pale mint green primary accent (`#DDF3E4`) over a crisp off-white application canvas (`#F8FAF9`) and pure white cards (`#FFFFFF`). Status hues are reserved strictly for semantic feedback (eligibility outcomes, attendance states, and report availability) and are never used decoratively.

- **Primary (`#DDF3E4`) & On-Primary (`#18251E`):** Pale mint green for primary buttons, active chart highlights, and key interface accents, paired with deep forest-charcoal text.
- **Selected Navigation (`#E3F5E8`) & Soft Mint (`#F1FAF4`):** Subtle mint tints for active sidebar items, table row highlights, and calm informational banners.
- **Borders (`#E4EAE6`):** Crisp 1px neutral-green hairlines that define structure without heavy shadows.
- **Semantic Status Pairs:** Distinct background and text pairs for Success (`#E5F6EB` / `#287A45`), Warning (`#FFF4D9` / `#986B16`), Error (`#FDEBEC` / `#B84040`), and Information (`#EAF2FC` / `#3567A8`).

```yaml
colors:
  primary: "#DDF3E4"
  on-primary: "#18251E"
  primary-hover: "#CDEBD7"
  secondary: "#C7EAD3"
  on-secondary: "#18251E"
  surface-mint: "#F1FAF4"
  nav-active: "#E3F5E8"
  background: "#F8FAF9"
  on-background: "#18251E"
  surface: "#FFFFFF"
  on-surface: "#18251E"
  surface-variant: "#F8FAF9"
  on-surface-variant: "#647169"
  muted: "#647169"
  subtle-text: "#89948D"
  outline: "#E4EAE6"
  outline-strong: "#CFD8D3"
  success: "#E5F6EB"
  on-success: "#287A45"
  warning: "#FFF4D9"
  on-warning: "#946815"
  error: "#FDEBEC"
  on-error: "#B84040"
  info: "#EAF2FC"
  on-info: "#3567A8"
  chart-primary: "#287A45"
  chart-secondary: "#8BC9A3"
  chart-neutral: "#CFD8D3"
```

## Typography

**Inter** serves as the unified typeface across headlines, UI controls, body copy, and dense data tables, chosen for its open counters, tall x-height, and clean `tabular-nums` alignment. **JetBrains Mono** is reserved for structured identifiers such as booking references (`HPV-BK-10241`), masked member numbers (`MBR-•••1024`), and plan codes (`PLN-001`).

Icons use **Material Symbols Outlined** (`20px` standard, `18px` compact) with uniform stroke weight, paired with text labels for all navigation and status indicators.

```yaml
typography:
  display-sm:
    fontFamily: "Inter"
    fontSize: 30px
    fontWeight: 600
    lineHeight: 36px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Inter"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 36px
    letterSpacing: -0.4px
  headline-md:
    fontFamily: "Inter"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.2px
  title-md:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 500
    lineHeight: 22px
    letterSpacing: -0.1px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
  body-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
  label-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
  mono-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
```

## Layout & Spacing

The portal is a desktop-first administrative web application designed around a `1440px` reference viewport with a persistent, collapsible `248px` left sidebar, a `64px` top navigation bar, and a fluid main content area with `24px`–`32px` page padding. A strict **8px spacing scale** (with `4px` half-steps for micro-alignment) governs all component padding, grid gaps, and section rhythms.

- **Desktop (1280px–1440px+):** Persistent sidebar, 4-column KPI grids, 12-column analytical grids, and full data tables.
- **Tablet (768px–1024px):** Collapsible sidebar, 2-column KPI grids, stacked analytical charts, and horizontally scrollable tables.
- **Mobile (375px–430px):** Slide-over navigation drawer, compact top bar, single-column stacked layout, and scrollable tables.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 32px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy is established primarily through **surface contrast** (`#F8FAF9` canvas beneath `#FFFFFF` cards) and **1px hairline borders** (`#E4EAE6`). Drop shadows are kept minimal and reserved exclusively for floating menus, dropdowns, modals, and slide-over drawers (`0 4px 16px rgba(24, 37, 30, 0.06)`). Glassmorphism, heavy gradients, and decorative shadows are prohibited.

## Shapes

Corners are crisp and approachable, avoiding excessive pill-shaped containers except on compact status badges.

- **Cards & Containers:** `12px` (`rounded-md`) or `10px` (`rounded-card`)
- **Buttons, Inputs & Navigation Items:** `8px` (`rounded`)
- **Status Badges:** `9999px` (`rounded-full`) or `6px` (`rounded-sm`) for compact tags

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  card: 10px
  md: 12px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

Interactions are immediate, calm, and purposeful. Hover and focus transitions settle within `120ms`, while drawers and modals enter smoothly over `200ms`. No decorative or looping animations are used, and all motion respects `prefers-reduced-motion`.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

Copy is **clear, operational, and privacy-conscious**. All headings, buttons, and navigation labels use **sentence case** (except proper nouns and acronyms such as `HMO`, `CSV`, `PDF`, `WAT`, and `HealthProvida`).

- **Action Labels:** Use clear verb phrases (`View Report`, `Export CSV`, `Clear Filters`, `Verify and Continue`).
- **Localisation:** Nigerian English spelling (`organisation`, `centre`, `authorisation`, `utilisation`), Abuja districts (`Wuse II`, `Maitama`, `Garki`, `Jabi`, `Gwarinpa`, `Kubwa`, `Asokoro`, `Utako`), `DD MMM YYYY` dates, and `WAT` timestamps.
- **Privacy & Scope:** Default to masked member identifiers (`MBR-•••1024`), explicitly state concierge-led eligibility verification, and never expose clinical notes, diagnoses, or post-MVP claims/billing controls.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Modal** → `@components/modal.html` — `modal-standard`, `modal-alert`, `modal-drawer`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`

## Do's and Don'ts

- **Do** use pale mint green (`#DDF3E4`) for primary buttons with dark `#18251E` text.
- **Do** pair every status badge with clear text (and icon where helpful) rather than relying on colour alone.
- **Do** preserve the HealthProvida logo's original colours and proportions without recolouring or distorting it.
- **Don't** use dark green sidebars, dark green headers, white text on pale green buttons, or heavy gradients.
- **Don't** include post-MVP capabilities (claims processing, bulk member import, benefit editing, treatment authorisation, or clinical records).
