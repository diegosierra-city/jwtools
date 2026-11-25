---
name: JW Tools
description: Un instrumento diario, tranquilo y preciso para organizar el trabajo bíblico.
colors:
  primary: "#1E3A8A"
  primary-deep: "#172554"
  interactive: "#2563EB"
  affirmative: "#0D9488"
  affirmative-deep: "#0F766E"
  canvas: "#F8FAFC"
  surface: "#FFFFFF"
  surface-subdued: "#F1F5F9"
  sapphire-soft: "#EFF6FF"
  sapphire-mid: "#DBEAFE"
  ink: "#0F172A"
  text-secondary: "#334155"
  text-tertiary: "#475569"
  muted: "#64748B"
  line: "#E2E8F0"
  danger: "#B91C1C"
typography:
  display:
    fontFamily: "Inter Variable, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "34px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Inter Variable, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "26px"
    fontWeight: 700
    lineHeight: "34px"
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Inter Variable, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: "26px"
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Inter Variable, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "20px"
    letterSpacing: "0em"
  label:
    fontFamily: "Inter Variable, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: "16px"
    letterSpacing: "0.04em"
rounded:
  sm: "10px"
  md: "12px"
  notification: "14px"
  lg: "16px"
  xl: "24px"
  full: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  xxl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.primary-deep}"
    textColor: "{colors.surface}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.primary}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
    height: "44px"
  button-soft:
    backgroundColor: "{colors.sapphire-soft}"
    textColor: "{colors.primary}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
    height: "44px"
  field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "11px 13px"
    height: "48px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "16px"
  chip:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-tertiary}"
    typography: "{typography.body}"
    rounded: "{rounded.full}"
    padding: "9px 14px"
    height: "44px"
  navigation-item:
    backgroundColor: "transparent"
    textColor: "{colors.muted}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "11px 14px"
    height: "48px"
  modal:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "0px"
    width: "520px"
---

# Design System: JW Tools

## Overview

**Creative North Star: "The Daily Instrument"**

JW Tools applies Sapphire Precision as a calm working instrument rather than a dashboard. Deep sapphire marks intent, white surfaces isolate each task, and fine slate boundaries keep dense records orderly without making the interface feel heavy. The visual language is mobile-first, dependable and quietly confident.

Inter supplies a single, self-hosted voice across navigation, forms, metrics and writing. Generous canvas space, compact metadata and tabular figures make the same system work for a quick daily entry and a long note. Empty states explain the next action without inventing people, activity or progress.

**Key Characteristics:**
- Mobile-first task flow with a fixed five-item bottom navigation.
- Sapphire reserved for identity, primary actions and selected states.
- White task surfaces on a cool canvas, separated by fine borders.
- Restrained ambient elevation and immediate tactile feedback.
- Lucide outline icons with consistent stroke and optical size.
- Spanish copy, local dates, tabular measurements and 44 px touch targets.

## Colors

The palette combines trustworthy sapphire, a restrained teal accent and a cool slate neutral ecosystem.

### Primary
- **Deep Sapphire** (`{colors.primary}`): brand mark, primary buttons, active navigation and selected filters.
- **Midnight Sapphire** (`{colors.primary-deep}`): primary hover, note titles and the contextual action menu.

### Secondary
- **Royal Azure** (`{colors.interactive}`): focus borders, links, interactive highlights and the field focus ring.
- **Pale Sapphire** (`{colors.sapphire-soft}`) and **Sapphire Mist** (`{colors.sapphire-mid}`): selected navigation, soft actions and citation surfaces.

### Tertiary
- **Deep Teal** (`{colors.affirmative}`): local-data status and completion indicators.
- **Dark Teal** (`{colors.affirmative-deep}`): affirmative badge text that needs stronger contrast.

### Neutral
- **Cool Canvas** (`{colors.canvas}`): the application ground.
- **White** (`{colors.surface}`): cards, navigation, fields and modal panels.
- **Slate Mist** (`{colors.surface-subdued}`): subdued fills and inactive tool controls.
- **Blue Black** (`{colors.ink}`): primary text.
- **Slate Body** (`{colors.text-secondary}`): editor text and secondary form labels.
- **Slate Secondary** (`{colors.text-tertiary}`): inactive navigation and control labels.
- **Slate Muted** (`{colors.muted}`): supporting copy, metadata and placeholders.
- **Slate Hairline** (`{colors.line}`): card boundaries, dividers and input strokes.
- **Muted Crimson** (`{colors.danger}`): destructive actions and errors.

**The Sapphire Voice Rule.** Sapphire identifies the current choice or the next committed action; it does not decorate every card or section.

## Typography

**Display Font:** Inter Variable, self-hosted, with Inter and system sans fallbacks.  
**Body Font:** Inter Variable with the same fallback stack.  
**Label/Mono Font:** No separate display or monospace family; measurement data uses tabular figures.

**Character:** Neutral, highly legible and compact. Tight tracking in headings creates precision; open body leading protects longer forms and notes.

### Hierarchy
- **Display** (700, up to 34 px / 1.2): the note title and primary writing context.
- **Headline** (700, 26 px / 34 px): page headings and selected calendar dates.
- **Title** (600, 18 px / 26 px): section headings; modal titles use a nearby 20 px / 28 px step.
- **Body** (400, 14 px / 20 px): controls, records, forms and general UI copy; rich text uses 15 px / 1.85 for reading.
- **Label** (600, 11 px / 16 px): compact metadata and uppercase utility labels with positive tracking.

**The Measurement Rule.** Hours, durations, counters and calendar data use tabular numerals so values align across rows and states.

## Layout

The shell uses a 244 px fixed sidebar at 1024 px and above. Below that breakpoint, a compact header and fixed five-column bottom navigation preserve access to every module. The bottom bar reserves `env(safe-area-inset-bottom)` and content adds matching clearance.

Content is centered within an 1180 px maximum width. Mobile gutters are 16 px with 20 px top spacing and 112 px plus safe-area bottom clearance; desktop gutters increase to 32 px. Vertical rhythm follows a 4 px base with 8, 12, 16, 24 and 32 px steps. Tight metadata groups stay close; independent sections receive clearly more separation.

Calendar uses a fixed six-week grid beginning on Monday. Notes use a responsive list/editor split that becomes a single mobile pane. Detail dialogs remain overlays rather than stealing width from the underlying list.

**The Touch Distance Rule.** Interactive targets are at least 44 px in both dimensions; compact visual icons may sit inside a larger target.

## Elevation & Depth

Depth is primarily tonal and structural: white surfaces separate from the canvas through a fine border, not heavy shadow. Cards use a very low two-part ambient shadow. Modals, bottom sheets, toasts and the contextual note menu receive stronger soft shadows because they float above protected content. The modal scrim dims the canvas and adds a subtle 2 px backdrop blur.

**The Quiet Elevation Rule.** Resting content stays nearly flat. Stronger shadow is earned by overlay hierarchy, never by decoration.

### Shadow Vocabulary
- **Card ambient:** `0 1px 3px rgba(15, 23, 42, 0.03), 0 1px 2px -1px rgba(15, 23, 42, 0.03)`.
- **Modal float:** `0 24px 60px -12px rgba(15, 23, 42, 0.28), 0 8px 20px -8px rgba(15, 23, 42, 0.16)`.
- **Toast float:** `0 12px 28px -8px rgba(15, 23, 42, 0.2)`.

## Shapes

The form language is softly rectilinear. Fields use 10 px corners, buttons and icon controls 12 px, recurring containers and cards 16 px, and floating notifications 14 px. Dialogs use 24 px corners, becoming top-only bottom-sheet corners on small screens. Filters, status badges and avatars use pill geometry.

Borders are 1 px slate hairlines. Selected states use pale sapphire fill rather than thick accent outlines. Lucide icons are drawn at 16–22 px with rounded caps and a consistent 1.75–2 px stroke.

**The Soft Rectangle Rule.** Use rounded rectangles for task containers; reserve circular geometry for avatars, status markers, color swatches and genuinely pill-shaped controls.

## Components

### Buttons
- **Shape:** 12 px radius, 44 px minimum height, 8 px icon/label gap.
- **Primary:** sapphire fill, white label, 16 px horizontal padding; midnight sapphire on hover.
- **Secondary:** white fill, sapphire label and slate border; slate mist on hover.
- **Soft:** pale sapphire fill and sapphire label; sapphire mist on hover.
- **Danger:** white fill, crimson label and pale red border.
- **Feedback:** active controls settle to 98% scale; focus uses the shared royal-azure ring.

### Chips
- **Style:** white fill, slate label, fine border and pill shape; selected chips invert to sapphire and white.
- **State:** selection is conveyed by fill plus `aria-pressed`, never color alone.

### Cards / Containers
- **Corner Style:** 16 px radius.
- **Background:** white against the cool canvas.
- **Shadow Strategy:** low card ambient shadow; no nested card stacks.
- **Border:** 1 px slate hairline.
- **Internal Padding:** 16 px baseline, with 24 px for more spacious editorial surfaces.

### Inputs / Fields
- **Style:** white fill, 10 px radius, 1 px slate border and 48 px minimum height.
- **Focus:** royal-azure border with a soft 3 px focus ring; placeholder text remains slate muted.
- **Error / Disabled:** errors use crimson text and explicit recovery copy; disabled controls reduce opacity and do not accept input.

### Navigation
- **Style:** Lucide icon plus concise Spanish label; 48 px sidebar rows and full-height bottom-bar targets.
- **Default / Hover:** slate label with transparent or canvas hover fill.
- **Active:** sapphire label, pale sapphire icon bed and `aria-current="page"`.
- **Mobile:** five equal columns, fixed to the bottom, with safe-area clearance.

### Modal and Bottom Sheet
Native dialogs provide protected focus, Escape handling and backdrop dismissal. Desktop panels are centered at 520 px, or 760 px for wide workflows. Mobile panels align to the bottom with 24 px top corners; the header stays fixed while the body scrolls.

### Note Editor and Contextual Menu
The editor is a writing surface, not a form card: a large title, generous leading, restrained formatting tools and contextual citation/dictation actions. Right-click or touch long-press opens a compact midnight-sapphire menu near the selection. Bible citations use pale sapphire containers with a strong reference line and optional italic text.

### Empty States
Empty states use one relevant outline icon, a direct explanation and a single next action where useful. They describe the absent content without demo records, fabricated counts or decorative metrics.

## Do's and Don'ts

### Do:
- **Do** use sapphire for identity, the primary action and the current selection.
- **Do** keep task surfaces white on the cool canvas with fine slate boundaries.
- **Do** self-host Inter Variable and use tabular figures for measurements.
- **Do** maintain at least 44 px touch targets, visible keyboard focus and safe-area clearance.
- **Do** use complete empty, loading, error and success states.
- **Do** preserve Spanish sentence case in formatted dates and months.

### Don't:
- **Don't** fill empty screens with invented people, notes, activity or progress.
- **Don't** use heavy shadows, gradient text, glass decoration or thick colored card borders.
- **Don't** nest cards inside cards or turn every section into the same metric tile.
- **Don't** rely on color alone to communicate selection, status or errors.
- **Don't** move a detail panel into a sticky column that steals width from its list.
- **Don't** imply cloud accounts, synchronization or online speech processing; data stays local and dictation capability depends on the browser.
