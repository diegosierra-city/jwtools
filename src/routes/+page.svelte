<script lang="ts">
  import { ArrowRight, BookOpen, CalendarDays, Clock3, MapPin, Plus, UsersRound } from '@lucide/svelte';
  import { resolve } from '$app/paths';
  import { untrack } from 'svelte';
  import { listRevisits, listStudies, listTimeEntries } from '../lib/db';
  import { addDays, formatLongDate, formatMonthYear, formatTime, fromDateKey, getWeekDays, isSameDay, minutesToLabel, monthKey, toDateKey, totalMinutes } from '../lib/dates';
  import { activeProfile } from '../lib/stores/app';
  import type { Revisit, Study, TimeEntry } from '../lib/types';
  import EmptyState from '../lib/components/EmptyState.svelte';
  import TimeEntryModal from '../lib/components/TimeEntryModal.svelte';

  let entries = $state<TimeEntry[]>([]);
  let revisits = $state<Revisit[]>([]);
  let studies = $state<Study[]>([]);
  let selectedDate = $state(new Date());
  let entryModal = $state<{ open: boolean; dateKey: string; existing: TimeEntry | null }>({ open: false, dateKey: '', existing: null });

  let loadGeneration = 0;

  $effect(() => {
    const profile = $activeProfile;
    untrack(() => {
      const generation = ++loadGeneration;
      entries = [];
      revisits = [];
      studies = [];
      entryModal.open = false;
      if (!profile) return;
      selectedDate = new Date();
      void load(profile.id, generation);
    });
    return () => { loadGeneration += 1; };
  });

  async function load(profileId: string, generation = loadGeneration) {
    const [loadedEntries, loadedRevisits, loadedStudies] = await Promise.all([
      listTimeEntries(profileId),
      listRevisits(profileId),
      listStudies(profileId)
    ]);
    if (generation !== loadGeneration || $activeProfile?.id !== profileId) return;
    entries = loadedEntries;
    revisits = loadedRevisits;
    studies = loadedStudies;
  }

  const selectedKey = $derived(toDateKey(selectedDate));
  const selectedEntry = $derived(entries.find((entry) => entry.date === selectedKey) ?? null);
  const selectedMinutes = $derived(selectedEntry ? totalMinutes(selectedEntry) : 0);
  const weekDays = $derived(getWeekDays(selectedDate));
  const currentMonth = $derived(monthKey(selectedDate));
  const monthEntries = $derived(entries.filter((entry) => entry.date.startsWith(currentMonth)));
  const monthMinutes = $derived(monthEntries.reduce((sum, entry) => sum + totalMinutes(entry), 0));
  const goalMinutes = $derived(($activeProfile?.monthlyGoal ?? 50) * 60);
  const progress = $derived(Math.min(100, Math.round((monthMinutes / goalMinutes) * 100)));

  const appointments = $derived.by(() => {
    const items: { id: string; kind: 'visit' | 'study'; name: string; detail: string; time: string; href: string }[] = [];
    for (const revisit of revisits) {
      if (!revisit.nextVisit || toDateKey(new Date(revisit.nextVisit)) !== selectedKey) continue;
      items.push({
        id: revisit.id,
        kind: 'visit',
        name: revisit.name,
        detail: revisit.address || revisit.topic || 'Revisita',
        time: formatTime(revisit.nextVisit),
        href: resolve(`/revisitas?person=${revisit.id}`)
      });
    }
    for (const study of studies) {
      if (!study.nextSession || toDateKey(new Date(study.nextSession)) !== selectedKey) continue;
      items.push({
        id: study.id,
        kind: 'study',
        name: study.name,
        detail: study.publication || 'Sesión de estudio',
        time: formatTime(study.nextSession),
        href: resolve(`/estudios?person=${study.id}`)
      });
    }
    return items.sort((a, b) => a.time.localeCompare(b.time));
  });

  function openEntry(date: Date) {
    selectedDate = date;
    const key = toDateKey(date);
    entryModal = { open: true, dateKey: key, existing: entries.find((entry) => entry.date === key) ?? null };
  }

  function dayMinutes(date: Date) {
    const key = toDateKey(date);
    const entry = entries.find((item) => item.date === key);
    return entry ? entry.hours * 60 + entry.minutes : 0;
  }
</script>

<div class="agenda-page">
  <div class="page-intro">
    <div>
      <h1 class="page-heading">{formatLongDate(selectedDate)}</h1>
      <p class="page-subtitle">{isSameDay(selectedDate, new Date()) ? 'Tu día, de un vistazo.' : 'Consulta o registra este día.'}</p>
    </div>
    {#if !isSameDay(selectedDate, new Date())}
      <button class="btn btn-secondary" type="button" onclick={() => (selectedDate = new Date())}>Hoy</button>
    {/if}
  </div>

  <section class="time-card" aria-labelledby="time-title">
    <div class="time-card-top">
      <div class="time-label"><Clock3 size={18} /><span id="time-title">Total del mes</span></div>
      {#if selectedEntry}
        <span class="saved-badge"><span></span>Hoy guardado</span>
      {:else}
        <span class="badge badge-slate">Hoy sin registro</span>
      {/if}
    </div>
    <p class="time-total tabular">{minutesToLabel(monthMinutes)}</p>
    <p class="time-caption">
      <span>Hoy: <strong class="tabular">{minutesToLabel(selectedMinutes)}</strong></span>
      <span class="time-note">{selectedEntry?.note || (selectedEntry ? 'Sin notas para este día.' : 'Añade las horas y minutos de este día.')}</span>
    </p>
    <button class="btn btn-primary record-button" type="button" onclick={() => openEntry(selectedDate)}>
      <Plus size={19} />{selectedEntry ? 'Editar tiempo' : 'Registrar tiempo'}
    </button>
  </section>

  <section class="appointments-section" aria-labelledby="appointments-title">
    <div class="section-heading-row">
      <h2 id="appointments-title" class="section-heading">Visitas de hoy</h2>
      <span class="count-label tabular">{appointments.length} {appointments.length === 1 ? 'cita' : 'citas'}</span>
    </div>
    {#if appointments.length > 0}
      <div class="timeline card">
        {#each appointments as appointment, index (appointment.id)}
          <a class="appointment" href={appointment.href}>
            <time class="appointment-time tabular" datetime={appointment.time}>{appointment.time}</time>
            <span class="timeline-marker" class:study={appointment.kind === 'study'} aria-hidden="true"><span></span></span>
            <span class="appointment-icon" class:study={appointment.kind === 'study'}>
              {#if appointment.kind === 'visit'}<UsersRound size={19} />{:else}<BookOpen size={19} />{/if}
            </span>
            <span class="appointment-copy">
              <strong>{appointment.name}</strong>
              <small>{appointment.detail}</small>
            </span>
            <span class="badge" class:badge-mint={appointment.kind === 'study'} class:badge-blue={appointment.kind === 'visit'}>{appointment.kind === 'visit' ? 'Revisita' : 'Estudio'}</span>
            <span class="appointment-arrow" aria-hidden="true"><ArrowRight size={17} /></span>
            {#if index < appointments.length - 1}<span class="timeline-line" aria-hidden="true"></span>{/if}
          </a>
        {/each}
      </div>
    {:else}
      <EmptyState title="No hay citas para este día" description="Programa la próxima visita o sesión desde Revisitas o Estudios." />
    {/if}
  </section>

  <section class="week-section" aria-labelledby="week-title">
    <div class="section-heading-row">
      <h2 id="week-title" class="section-heading">Esta semana</h2>
      <a class="text-link" href={resolve('/calendario')}>Ver calendario <ArrowRight size={15} /></a>
    </div>
    <div class="week-strip card">
      {#each weekDays as day, index (toDateKey(day))}
        <button class="week-day" class:selected={toDateKey(day) === selectedKey} class:today={isSameDay(day, new Date())} type="button" onclick={() => (selectedDate = day)} aria-pressed={toDateKey(day) === selectedKey} aria-label={`${formatLongDate(day)}, ${minutesToLabel(dayMinutes(day))}`}>
          <span class="weekday">{['L', 'M', 'X', 'J', 'V', 'S', 'D'][index]}</span>
          <span class="weekday-number tabular">{day.getDate()}</span>
          <span class="weekday-hours tabular">{dayMinutes(day) > 0 ? minutesToLabel(dayMinutes(day)) : '—'}</span>
        </button>
      {/each}
    </div>
  </section>

  <section class="month-dock" aria-label={`Progreso de ${formatMonthYear(selectedDate)}`}>
    <div class="month-dock-top">
      <div><CalendarDays size={17} /><strong>{formatMonthYear(selectedDate)}</strong></div>
      <a href={resolve('/calendario')} aria-label="Abrir calendario"><ArrowRight size={17} /></a>
    </div>
    <div class="month-numbers tabular"><span>{minutesToLabel(monthMinutes)} <small>de {$activeProfile?.monthlyGoal ?? 50} h</small></span><strong>{progress}%</strong></div>
    <div class="progress-track" role="progressbar" aria-label="Progreso mensual" aria-valuemin="0" aria-valuemax="100" aria-valuenow={progress}><span style={`width:${progress}%`}></span></div>
  </section>

  <div class="quick-links" aria-label="Accesos rápidos">
    <a href={resolve('/revisitas')}><UsersRound size={18} /><span>Revisitas</span><span class="link-arrow" aria-hidden="true"><ArrowRight size={15} /></span></a>
    <a href={resolve('/mapa')}><MapPin size={18} /><span>Mapa</span><span class="link-arrow" aria-hidden="true"><ArrowRight size={15} /></span></a>
  </div>
</div>

<TimeEntryModal open={entryModal.open} dateKey={entryModal.dateKey} existing={entryModal.existing} onClose={() => (entryModal.open = false)} onSaved={() => void load($activeProfile!.id)} />

<style>
  .agenda-page {
    display: grid;
    gap: 22px;
  }

  .page-intro,
  .section-heading-row,
  .time-card-top,
  .month-dock-top,
  .month-numbers {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
  }

  .time-card {
    position: relative;
    overflow: hidden;
    border-radius: 20px;
    padding: 20px;
    color: #fff;
    background: #1e3a8a;
    box-shadow: 0 14px 30px -12px rgba(30, 58, 138, 0.42);
  }

  .time-card::after {
    content: '';
    position: absolute;
    top: -70px;
    right: -60px;
    width: 190px;
    height: 190px;
    border: 34px solid rgba(255, 255, 255, 0.055);
    border-radius: 50%;
    pointer-events: none;
  }

  .time-label {
    display: flex;
    align-items: center;
    gap: 8px;
    color: #dbeafe;
    font-size: 13px;
    font-weight: 600;
  }

  .saved-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border-radius: 999px;
    padding: 5px 9px;
    color: #ccfbf1;
    background: rgba(13, 148, 136, 0.28);
    font-size: 11px;
    font-weight: 600;
  }

  .saved-badge > span {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #5eead4;
  }

  .time-card :global(.badge-slate) {
    color: #e0e7ff;
    background: rgba(255, 255, 255, 0.12);
  }

  .time-total {
    position: relative;
    z-index: 1;
    margin: 18px 0 0;
    font-size: clamp(42px, 12vw, 58px);
    line-height: 1;
    font-weight: 700;
    letter-spacing: -0.04em;
  }

  .time-caption {
    position: relative;
    z-index: 1;
    display: grid;
    gap: 3px;
    margin: 10px 0 0;
    color: #bfdbfe;
    font-size: 13px;
    line-height: 19px;
  }

  .time-caption strong {
    color: #fff;
    font-size: 14px;
  }

  .time-note {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .record-button {
    position: relative;
    z-index: 1;
    width: 100%;
    margin-top: 18px;
    color: #1e3a8a;
    background: #fff;
  }

  .record-button:hover {
    background: #eff6ff;
  }

  .section-heading-row {
    margin-bottom: 11px;
  }

  .count-label {
    color: #64748b;
    font-size: 12px;
  }

  .text-link {
    min-height: 44px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: #1e3a8a;
    font-size: 12px;
    font-weight: 600;
    text-decoration: none;
  }

  .text-link:hover {
    text-decoration: underline;
    text-underline-offset: 4px;
  }

  .timeline {
    overflow: hidden;
    padding: 4px 14px;
  }

  .appointment {
    position: relative;
    min-height: 86px;
    display: grid;
    grid-template-columns: 42px 16px 38px minmax(0, 1fr) auto;
    align-items: center;
    gap: 9px;
    color: #0f172a;
    text-decoration: none;
  }

  .appointment + .appointment {
    border-top: 1px solid #f1f5f9;
  }

  .appointment-time {
    color: #475569;
    font-size: 12px;
    font-weight: 600;
  }

  .timeline-marker {
    position: relative;
    z-index: 2;
    width: 16px;
    height: 16px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: #fff;
  }

  .timeline-marker > span {
    width: 9px;
    height: 9px;
    border: 2px solid #2563eb;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 0 0 3px #eff6ff;
  }

  .timeline-marker.study > span {
    border-color: #0d9488;
    box-shadow: 0 0 0 3px #f0fdfa;
  }

  .timeline-line {
    position: absolute;
    top: 64px;
    bottom: -22px;
    left: 66px;
    z-index: 1;
    width: 1px;
    background: #e2e8f0;
  }

  .appointment-icon {
    width: 38px;
    height: 38px;
    display: grid;
    place-items: center;
    border-radius: 11px;
    color: #2563eb;
    background: #eff6ff;
  }

  .appointment-icon.study {
    color: #0f766e;
    background: #f0fdfa;
  }

  .appointment-copy {
    min-width: 0;
  }

  .appointment-copy strong,
  .appointment-copy small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .appointment-copy strong {
    font-size: 14px;
    line-height: 20px;
    font-weight: 600;
  }

  .appointment-copy small {
    margin-top: 2px;
    color: #64748b;
    font-size: 11px;
    line-height: 16px;
  }

  .appointment-arrow {
    display: none;
    color: #94a3b8;
  }

  .week-strip {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 3px;
    padding: 8px;
  }

  .week-day {
    min-width: 0;
    min-height: 76px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    border: 0;
    border-radius: 12px;
    color: #64748b;
    background: transparent;
    transition: color 180ms ease-out, background-color 180ms ease-out, transform 180ms ease-out;
  }

  .week-day:hover {
    background: #f8fafc;
  }

  .week-day:active {
    transform: scale(0.96);
  }

  .week-day.selected {
    color: #fff;
    background: #1e3a8a;
    box-shadow: 0 6px 14px -6px rgba(30, 58, 138, 0.5);
  }

  .weekday {
    font-size: 10px;
    line-height: 14px;
    font-weight: 600;
    text-transform: uppercase;
  }

  .weekday-number {
    color: #0f172a;
    font-size: 15px;
    line-height: 20px;
    font-weight: 700;
  }

  .week-day.selected .weekday-number {
    color: #fff;
  }

  .weekday-hours {
    font-size: 9px;
    line-height: 13px;
    white-space: nowrap;
  }

  .month-dock {
    position: sticky;
    bottom: calc(84px + var(--safe-bottom));
    z-index: 15;
    border: 1px solid #e2e8f0;
    border-radius: 16px;
    padding: 13px 15px;
    background: rgba(255, 255, 255, 0.97);
    box-shadow: 0 10px 24px -10px rgba(15, 23, 42, 0.18);
    backdrop-filter: blur(10px);
  }

  .month-dock-top {
    color: #1e3a8a;
    font-size: 12px;
  }

  .month-dock-top > div,
  .month-dock-top a {
    display: flex;
    align-items: center;
    gap: 7px;
  }

  .month-dock-top a {
    width: 36px;
    height: 36px;
    justify-content: center;
    border-radius: 10px;
    color: #1e3a8a;
  }

  .month-dock-top a:hover {
    background: #eff6ff;
  }

  .month-numbers {
    margin-top: 4px;
    font-size: 13px;
  }

  .month-numbers small {
    color: #64748b;
    font-size: 11px;
    font-weight: 400;
  }

  .month-numbers strong {
    color: #0f766e;
    font-size: 12px;
  }

  .progress-track {
    height: 7px;
    overflow: hidden;
    margin-top: 9px;
    border-radius: 999px;
    background: #e2e8f0;
  }

  .progress-track > span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: #0d9488;
    transition: width 300ms ease-out;
  }

  .quick-links {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .quick-links a {
    min-height: 52px;
    display: flex;
    align-items: center;
    gap: 9px;
    border: 1px solid #e2e8f0;
    border-radius: 14px;
    padding: 11px 13px;
    color: #1e3a8a;
    background: #fff;
    font-size: 13px;
    font-weight: 600;
    text-decoration: none;
  }

  .link-arrow {
    margin-left: auto;
    color: #94a3b8;
  }

  @media (min-width: 768px) {
    .agenda-page {
      grid-template-columns: minmax(0, 1.35fr) minmax(300px, 0.65fr);
      align-items: start;
    }

    .page-intro,
    .time-card,
    .appointments-section {
      grid-column: 1;
    }

    .week-section {
      grid-column: 2;
      grid-row: 1 / span 2;
      margin-top: 2px;
    }

    .month-dock {
      position: static;
      grid-column: 2;
      grid-row: 3;
      box-shadow: none;
    }

    .quick-links {
      grid-column: 1 / -1;
    }

    .appointment {
      grid-template-columns: 46px 16px 40px minmax(0, 1fr) auto 18px;
    }

    .appointment-arrow {
      display: block;
    }
  }

  @media (min-width: 1024px) {
    .agenda-page {
      gap: 24px 28px;
    }

    .time-card {
      padding: 24px;
    }
  }
</style>
