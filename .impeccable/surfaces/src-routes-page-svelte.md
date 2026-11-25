---
version: 1
slug: "src-routes-page-svelte"
primary_target: "src/routes/+page.svelte"
related_targets: []
---

## Scope and mode

Operate. Mobile-first PWA for a team member managing their own local data. The home surface answers “what do I need to do today?” and connects to Calendario, Revisitas, Estudios, Mapa and Notas. Content is the member’s real records; empty and loading states must be complete. Constraints: offline, no account, separate local profiles, 44px touch targets, keyboard access and no invented personal data.

## Direction contract

THESIS: The day is the unit of work, not a dashboard of disconnected metrics. A large time record leads into a chronological line of visits; the month remains present without competing with today.

OWN-WORLD: Sapphire Precision uses Inter, #F8FAFC ground, white cards, #E2E8F0 hairlines, #1E3A8A primary actions and #0D9488 for completion. Rounded 16px containers, restrained shadows and tabular numbers make the screen feel like a precise daily instrument.

STORY: The member sees today’s hours, registers missing time in one modal, scans the next appointments and moves directly into the relevant person or study. The weekly strip and docked monthly progress preserve continuity with the calendar.

FIRST VIEWPORT: Compact JW Tools header and profile control; “Hoy, 24 de noviembre”; a dominant time card with total and “Registrar tiempo”; “Visitas de hoy” timeline; seven-day hour strip; monthly progress docked above the five-item bottom navigation.

FORM: Agenda de hoy, selected from the dealt surface structures. SEED REFERENCE: seed:ddb89abf5c923799. Signature interaction: selecting a weekday slides the day context into the time card and timeline. Motion grammar: the time card lifts into a bottom sheet, the selected day compresses into a sapphire pill, and saved feedback settles with a short exponential ease-out.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.

## Open decisions

The Bible RTF/EPUB file has not been supplied. The importer will be available, while manual references with optional text remain the complete path. No official logo or personal records were supplied; use a neutral JW monogram and empty states rather than fabricated production data.
