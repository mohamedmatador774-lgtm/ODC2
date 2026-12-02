---
name: "Masna3k Industrial Tech"
description: "An industrial-tech, precision-engineered design system for Masna3k, Egypt's AI-powered on-demand manufacturing marketplace."
---

## Overview

Masna3k connects individuals, engineers, startups, and enterprises with verified manufacturing workshops across Egypt ("From Digital Designs to Real-World Products."). The design system balances **warm Egyptian craftsmanship** with **precision CAD-inspired engineering**.

- **Brand Personality:** Innovative, Professional, Reliable, Industrial, Modern, Egyptian, Technology-driven.
- **Design Style:** Modern SaaS meets industrial-tech minimalism. Dominant warm Off-White (`#FAF7F2`) canvas, crisp White (`#FFFFFF`) elevated work surfaces, Sand Beige (`#E8DCC6`) secondary structural bands, and authoritative Burgundy (`#7A0F2E`) for primary actions, active states, and technical highlights.
- **Do's and Don'ts:**
  - **Do** use Off-White (`#FAF7F2`) as the dominant page background and White (`#FFFFFF`) for elevated cards, forms, and workspaces.
  - **Do** reserve Burgundy (`#7A0F2E`) for primary CTAs, active navigation, key engineering highlights, and primary icons.
  - **Do** use `tabular-nums` and monospace typography for all CAD dimensions, file sizes, EGP pricing, and order IDs.
  - **Don't** use dark-mode or full-burgundy page backgrounds, excessive gradients, neon glows, or unnecessary glassmorphism (`backdrop-blur`).
  - **Don't** use decorative cartoon illustrations; pair UI with realistic industrial photography and clean technical CAD linework.

## Colors

The palette preserves Masna3k's exact brand colors while providing contrast-compliant tonal containers and borders for data-dense dashboards, CAD analysis panels, and marketplace cards.

- **Primary (Burgundy `#7A0F2E`):** Authoritative brand color for primary buttons, active navigation, and key technical highlights. Paired with `#FFFFFF` (`on-primary`) for high-contrast clarity.
- **Surfaces:** Off-White (`#FAF7F2`) serves as the main canvas; White (`#FFFFFF`) defines elevated cards and interactive panels; Sand Beige (`#E8DCC6`) anchors secondary sections and trust bands; Soft Rose (`#F3E6EA`) highlights AI-recommended badges and subtle active tints.
- **Status:** Success Green (`#24865B`), Warning Amber (`#D99A32`), and Error Red (`#C74747`) are reserved strictly for DFM validation checks, order statuses, and form feedback.

```yaml
colors:
  burgundy: "#7A0F2E"
  off-white: "#FAF7F2"
  sand-beige: "#E8DCC6"
  charcoal: "#2D2D2D"
  soft-rose: "#F3E6EA"
  white: "#FFFFFF"
  light-gray: "#F1F1F1"
  primary: "#7A0F2E"
  on-primary: "#FFFFFF"
  primary-hover: "#670022"
  primary-container: "#F3E6EA"
  on-primary-container: "#400012"
  secondary: "#E8DCC6"
  on-secondary: "#211B0D"
  surface: "#FAF7F2"
  surface-container-low: "#F3F0EB"
  surface-container: "#FFFFFF"
  surface-container-high: "#F1F1F1"
  surface-sand: "#E8DCC6"
  on-surface: "#2D2D2D"
  on-surface-variant: "#5F5E5E"
  outline: "#C8C6C2"
  outline-variant: "#E5E2DD"
  success: "#24865B"
  on-success: "#FFFFFF"
  success-container: "#E6F4ED"
  on-success-container: "#003822"
  warning: "#D99A32"
  on-warning: "#291800"
  warning-container: "#FFEEDC"
  on-warning-container: "#442B00"
  error: "#C74747"
  on-error: "#FFFFFF"
  error-container: "#FFEDEB"
  on-error-container: "#68000E"
```

## Typography

Masna3k pairs **Manrope** for geometric, authoritative headlines and UI labels with **Instrument Sans** for clean, high-legibility body copy and **Fragment Mono** for CAD dimensions, tolerance metrics, EGP pricing, and order tracking IDs. For Arabic localization, **Cairo** is the designated companion family.

```yaml
typography:
  display-lg:
    fontFamily: "Manrope"
    fontSize: 52px
    fontWeight: 800
    lineHeight: 58px
    letterSpacing: -1.2px
  display-lg-mobile:
    fontFamily: "Manrope"
    fontSize: 32px
    fontWeight: 800
    lineHeight: 38px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Manrope"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 42px
    letterSpacing: -0.75px
  headline-lg-mobile:
    fontFamily: "Manrope"
    fontSize: 26px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.4px
  headline-md:
    fontFamily: "Manrope"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.4px
  headline-sm:
    fontFamily: "Manrope"
    fontSize: 22px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: -0.25px
  title-lg:
    fontFamily: "Manrope"
    fontSize: 18px
    fontWeight: 700
    lineHeight: 24px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Manrope"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 17px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 19px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Manrope"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Manrope"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.25px
  label-sm:
    fontFamily: "Manrope"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-md:
    fontFamily: "Fragment Mono"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Fragment Mono"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

The layout uses a **12-column CSS Grid** inside a `1280px`–`1440px` max-width container on desktop (`1280px` primary content container with `32px` page margins), collapsing to 8 columns on tablet (`768px`) and 1–4 columns on mobile (`375px`) with `16px` margins. An `8px` base unit governs all component padding and section rhythm.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section-md: 64px
  section-lg: 96px
  page-margin: 32px
```

## Elevation & Depth

Depth is communicated primarily through **tonal surface contrast** (`#FAF7F2` canvas → `#FFFFFF` cards → `#E8DCC6` secondary bands) and **crisp 1px structural borders** (`#E5E2DD`). Interactive cards and dropdowns use subtle, low-opacity warm charcoal shadows (`0 4px 16px rgba(45, 45, 45, 0.05)`) rather than heavy drop shadows or glassmorphism.

## Shapes

Cards, upload zones, and dashboard panels use generous industrial-modern rounded corners (`12px`–`16px`). Buttons and inputs use `12px` (`md`), status badges and pills use `9999px` (`full`), and nested inner elements step down by `4px` (`8px` `DEFAULT` inside `12px`–`16px` containers).

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 18px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp, mechanical, and purposeful. Hover and focus transitions resolve in `150ms` using `transform`, `opacity`, and color shifts only. Progress bars, AI DFM scan indicators, and modal entrances decelerate smoothly over `250ms`.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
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

- **Tone of Voice:** Direct, technical, trustworthy, and encouraging. Avoid marketing fluff ("elevate", "seamlessly", "reimagine"). Speak to engineers, founders, and makers in clear manufacturing terms.
- **Capitalisation:** Title Case for navigation items, section headings, and primary buttons (`Get Instant Quote`, `Find Manufacturers`); sentence case for body copy, tooltips, and AI DFM explanations.
- **Numbers & Currency:** Always use `EGP` as the default currency (e.g., `1,450 EGP`), `mm` / `cm³` for CAD geometry, and realistic Egyptian governorates and industrial zones (10th of Ramadan, 6th of October, Borg El Arab, Maadi, Nasr City, Alexandria).
- **Estimates vs. Verified:** Clearly distinguish AI-estimated pricing and manufacturability checks from final workshop confirmation.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
