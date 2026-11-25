---
name: Sapphire Precision
colors:
  surface: '#faf8ff'
  surface-dim: '#d2d9f4'
  surface-bright: '#faf8ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f2f3ff'
  surface-container: '#eaedff'
  surface-container-high: '#e2e7ff'
  surface-container-highest: '#dae2fd'
  on-surface: '#131b2e'
  on-surface-variant: '#444651'
  inverse-surface: '#283044'
  inverse-on-surface: '#eef0ff'
  outline: '#757682'
  outline-variant: '#c5c5d3'
  surface-tint: '#4059aa'
  primary: '#00236f'
  on-primary: '#ffffff'
  primary-container: '#1e3a8a'
  on-primary-container: '#90a8ff'
  inverse-primary: '#b6c4ff'
  secondary: '#0051d5'
  on-secondary: '#ffffff'
  secondary-container: '#316bf3'
  on-secondary-container: '#fefcff'
  tertiary: '#00312c'
  on-tertiary: '#ffffff'
  tertiary-container: '#004942'
  on-tertiary-container: '#4ebdb0'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#dce1ff'
  primary-fixed-dim: '#b6c4ff'
  on-primary-fixed: '#00164e'
  on-primary-fixed-variant: '#264191'
  secondary-fixed: '#dbe1ff'
  secondary-fixed-dim: '#b4c5ff'
  on-secondary-fixed: '#00174b'
  on-secondary-fixed-variant: '#003ea8'
  tertiary-fixed: '#89f5e7'
  tertiary-fixed-dim: '#6bd8cb'
  on-tertiary-fixed: '#00201d'
  on-tertiary-fixed-variant: '#005049'
  background: '#faf8ff'
  on-background: '#131b2e'
  surface-variant: '#dae2fd'
typography:
  headline-xl:
    fontFamily: Inter
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 40px
    letterSpacing: -0.025em
  headline-xl-mobile:
    fontFamily: Inter
    fontSize: 26px
    fontWeight: '700'
    lineHeight: 34px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.02em
  headline-sm:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 26px
    letterSpacing: -0.01em
  body-lg:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
    letterSpacing: -0.005em
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
    letterSpacing: 0em
  body-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
    letterSpacing: 0.005em
  label-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
    letterSpacing: 0.01em
  label-sm:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 14px
    letterSpacing: 0.04em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  margin: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
---

## Brand & Style

The design system embodies modern minimalism rooted in architectural discipline, clarity, and utilitarian elegance. Tailored for mobile workflows, it prioritizes immediate legibility, high task focus, and frictionless navigation. 

### Visual Character
- **Aesthetic Direction:** Refined Minimalist Corporate with tactile warmth. The interface utilizes generous negative space, crisp hairline dividers, and controlled bursts of deep sapphire blue to guide intent.
- **Audience:** Users requiring dependable, orderly, and dignified utility tools where clarity and zero cognitive clutter are non-negotiable.
- **Emotional Signature:** Calm, structured, deliberate, and authoritative yet approachable. The interface behaves like a precision instrument: quiet, responsive, and robust.

## Colors

The palette relies on structural neutrality, framing information against pure whites and crystalline slate grays, accented by deep, trustworthy sapphire tones.

### Palette Architecture
- **Primary (`#1E3A8A`):** Deep Sapphire. Used for prominent active states, core branding anchors, primary CTAs, and selected navigation nodes. Communicates institutional permanence and trust.
- **Secondary (`#2563EB`):** Royal Azure. Used for interactive highlights, dynamic indicators, toggles, badges, and focal interactive micro-elements.
- **Tertiary (`#0D9488`):** Deep Teal. Reserved for secondary affirmative states, completion metrics, and complementary utility accents.
- **Neutral Surface Ecosystem:**
  - Base Canvas: `#F8FAFC` (Slate 50)
  - Card & Container Fill: `#FFFFFF` (Pure White)
  - Subdued / Input Fills: `#F1F5F9` (Slate 100)
  - Hairline Boundaries: `#E2E8F0` (Slate 200)
  - Text Primary: `#0F172A` (Slate 900)
  - Text Muted: `#64748B` (Slate 500)

## Typography

The type system is unified through **Inter**, engineered for optimal screen legibility down to small touch targets. 

### Rules & Application
- **Optical Kerning & Tracking:** Large headers feature subtle negative tracking (`-0.02em` to `-0.025em`) to ensure title rigidity and modern editorial composure. Captions and compact utility labels utilize positive tracking (`+0.01em` to `+0.04em`) to safeguard legibility under compact mobile constraints.
- **Hierarchy Enforcement:** Never skip hierarchy tiers within the same visual block. For forms and data rows, pair `label-md` with `body-md` directly.
- **Numbers & Metrics:** Use tabular figures (`font-variant-numeric: tabular-nums`) across all data displays, lists, and counters to maintain strict visual alignment.

## Layout & Spacing

The layout is built for standard mobile viewports (~390px, base reference iPhone / high-density Android) adhering to an explicit 4px/8px incremental grid.

### Layout Principles
- **Margins & Guttering:** A baseline margin of `16px` (`1rem`) anchors the outer canvas, ensuring touch elements sit comfortably inside modern physical bezel boundaries. On larger screens (>640px), the content area locks into a centered max-width container (480px for standard utility flows, 768px for split-pane master-detail).
- **Rhythm & Touch Density:** Component touch targets must never drop below 44px vertical height. Vertical component gap is predominantly `space-md` (16px), while tight metadata pairings use `space-xs` (4px) or `space-sm` (8px).
- **Safe Area Insets:** Layout shells must respect bottom home indicator padding (`env(safe-area-inset-bottom)`) and status bar clearance (`env(safe-area-inset-top)`).

## Elevation & Depth

This system avoids aggressive skeuomorphic drops or high-contrast heavy shadows, relying instead on ambient light dissipation and boundary definition.

### Elevation Hierarchy
- **Level 0 (Flat Surface / Canvas):** Pure background (`#F8FAFC`), strictly 0px elevation.
- **Level 1 (Card & Content Containers):** Floating upon the `#F8FAFC` base using pure white surfaces (`#FFFFFF`), a crisp structural perimeter border (`1px solid #E2E8F0`), and an ambient diffuse shadow:
  - `box-shadow: 0 1px 3px 0 rgba(15, 23, 42, 0.03), 0 1px 2px -1px rgba(15, 23, 42, 0.03)`
- **Level 2 (Modals, Bottom Sheets & Action Drawers):** Elevated sheet panels use an extended soft blur:
  - `box-shadow: 0 10px 25px -5px rgba(15, 23, 42, 0.08), 0 8px 10px -6px rgba(15, 23, 42, 0.04)`
  - Backdropped with a subtle dimming scrim (`rgba(15, 23, 42, 0.4)`).
- **Interactive Depress States:** Active cards or buttons settle to Level 0 with a `transform: scale(0.98)` feedback transition.

## Shapes

The design uses balanced, modern radii that feel tactile yet professional.

### Curvature Guidelines
- **Standard UI Elements (`rounded-md` / 8px):** Checkboxes, form text inputs, small badges, and action chips.
- **Core Cards & Action Blocks (`rounded-xl` / 16px):** Primary interactive cards, collection cells, and alert banners.
- **Featured Panels & Sheets (`rounded-2xl` / 24px):** Top corners of bottom-sheets, modal alert containers, and segmented tool controllers.
- **Pill Geometry (`rounded-full`):** Floating action triggers, search bars, and active indicator pills.

## Components

### Buttons
- **Primary:** Background `#1E3A8A`, text `#FFFFFF`, height `48px`, border-radius `12px` (`rounded-xl`), font `label-md`. Active state shifts to `#172554`. Focus ring: 2px offset with `#2563EB`.
- **Secondary / Subdued:** Background `#F1F5F9`, text `#1E3A8A`, border `1px solid transparent`. Active state darkens to `#E2E8F0`.
- **Outline:** Background `#FFFFFF`, text `#0F172A`, border `1px solid #E2E8F0`.

### Cards
- **Structure:** Surface `#FFFFFF`, border `1px solid #E2E8F0`, border-radius `16px` (`rounded-xl`), elevation level 1.
- **Padding:** Inner padding is standardized to `space-md` (16px) or `space-lg` (24px) for featured overview tiles.

### Input Fields
- **Container:** Height `48px`, background `#FFFFFF`, border `1px solid #E2E8F0`, border-radius `10px`. 
- **Typography:** Text input rendered in `body-md` (`#0F172A`), placeholder text in `#94A3B8`.
- **Focus State:** Border transitions to `#2563EB` with an ambient glow (`box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12)`).

### Lists & Row Items
- **List Groups:** Grouped cards housing stacked list items separated by `1px solid #F1F5F9` dividers, inset by 16px to prevent edge bleed.
- **Row Anatomy:** Left-aligned icon container (36x36px, `#F1F5F9` fill, rounded-lg), center title (`label-md`) + optional subtitle (`body-sm`, `#64748B`), right-aligned chevron icon (`16px`, `#94A3B8`).

### Chips & Filter Tabs
- **Default:** Height `32px`, border-radius `rounded-full`, background `#FFFFFF`, border `1px solid #E2E8F0`, text `body-sm` (`#64748B`).
- **Selected:** Background `#1E3A8A`, border `1px solid #1E3A8A`, text `#FFFFFF`, font-weight `600`.

### Checkboxes & Radios
- **Size:** `20px x 20px`. Border `1.5px solid #CBD5E1`.
- **Checked:** Background `#1E3A8A`, border `#1E3A8A`. Check glyph rendered in crisp white hairline vector.

### Iconography Style
- Styled after modern 20px/24px outline systems (e.g., Lucide, Heroicons).
- Stroke width: uniform `1.75px`, rounded stroke ends (`stroke-linecap="round"`), optical sizing matching Inter cap-height.