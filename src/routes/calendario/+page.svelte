<script lang="ts">
  import { ArrowLeft, ArrowRight, CalendarCheck2, Clock3, PencilLine, Plus, Target } from '@lucide/svelte';
  import { untrack } from 'svelte';
  import { listTimeEntries } from '../../lib/db';
  import { expectedMonthMinutes, formatLongDate, formatMonthYear, formatShortDate, fromDateKey, getMonthGrid, isSameDay, isSameMonth, minutesToLabel, monthKey, toDateKey, totalMinutes } from '../../lib/dates';
  import { activeProfile, notify, updateProfile } from '../../lib/stores/app';
  import type { TimeEntry } from '../../lib/types';
  import EmptyState from '../../lib/components/EmptyState.svelte';
  import Modal from '../../lib/components/Modal.svelte';
  import TimeEntryModal from '../../lib/components/TimeEntryModal.svelte';

  let entries = $state<TimeEntry[]>([]);
  let monthDate = $state(new Date());
  let entryModal = $state<{ open: boolean; dateKey: string; existing: TimeEntry | null }>({ open: false, dateKey: '', existing: null });
  let goalOpen = $state(false);
  let goalDraft = $state(50);

  let loadGeneration = 0;

  $effect(() => {
    const profile = $activeProfile;
    untrack(() => {
      const generation = ++loadGeneration;
      entries = [];
      entryModal.open = false;
      goalOpen = false;
      if (!profile) return;
      monthDate = new Date();
      goalDraft = profile.monthlyGoal;
      void load(profile.id, generation);
    });
    return () => { loadGeneration += 1; };
  });

  async function load(profileId: string, generation = loadGeneration) {
    const loaded = await listTimeEntries(profileId);
    if (generation !== loadGeneration || $activeProfile?.id !== profileId) return;
    entries = loaded;
  }

  const grid = $derived(getMonthGrid(monthDate));
  const currentMonth = $derived(monthKey(monthDate));
  const monthEntries = $derived(entries.filter((entry) => entry.date.startsWith(currentMonth)));
  const sortedEntries = $derived([...monthEntries].sort((a, b) => b.date.localeCompare(a.date)));
  const total = $derived(monthEntries.reduce((sum, entry) => sum + totalMinutes(entry), 0));
  const activeDays = $derived(monthEntries.length);
  const goalMinutes = $derived(($activeProfile?.monthlyGoal ?? 50) * 60);
  const isFutureMonth = $derived(monthKey(new Date()) < currentMonth);
  const expectedToDate = $derived(expectedMonthMinutes(goalMinutes, monthDate));
  const paceDifference = $derived(total - expectedToDate);
  const paceState = $derived(isFutureMonth ? 'future' : paceDifference < 0 ? 'behind' : paceDifference > 0 ? 'ahead' : 'on-track');
  const paceValue = $derived(paceState === 'future' ? '—' : paceState === 'on-track' ? 'Al día' : minutesToLabel(Math.abs(paceDifference)));
  const paceLabel = $derived(paceState === 'future' ? 'Mes futuro' : paceState === 'behind' ? 'Horas atrasadas' : paceState === 'ahead' ? 'Horas adelantadas' : 'Ritmo de la meta');
  const progress = $derived(Math.min(100, Math.round((total / goalMinutes) * 100)));
  const remaining = $derived(Math.max(0, goalMinutes - total));
  const remainingLabel = $derived(remaining % 60 === 0 ? `${remaining / 60}h` : minutesToLabel(remaining));
  const goalStatus = $derived(total > goalMinutes
    ? `Meta superada por ${minutesToLabel(total - goalMinutes)}`
    : total === goalMinutes ? 'Meta mensual cumplida' : `${remainingLabel} para tu meta`);

  function entryFor(date: Date) {
    return entries.find((entry) => entry.date === toDateKey(date)) ?? null;
  }

  function openEntry(date: Date) {
    const key = toDateKey(date);
    if (!isSameMonth(date, monthDate)) monthDate = new Date(date.getFullYear(), date.getMonth(), 1);
    entryModal = { open: true, dateKey: key, existing: entryFor(date) };
  }

  function compactMinutesLabel(minutes: number) {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours === 0) return `${mins}m`;
    if (mins === 0) return `${hours}h`;
    return `${hours}h${String(mins).padStart(2, '0')}`;
  }

  function moveMonth(amount: number) {
    monthDate = new Date(monthDate.getFullYear(), monthDate.getMonth() + amount, 1);
  }

  async function saveGoal(event: SubmitEvent) {
    event.preventDefault();
    if (!$activeProfile) return;
    const monthlyGoal = Math.min(1000, Math.max(1, Math.round(goalDraft || 50)));
    await updateProfile($activeProfile.id, { monthlyGoal });
    goalDraft = monthlyGoal;
    goalOpen = false;
    notify('Meta mensual actualizada.');
  }
</script>

<div class="calendar-page">
  <div class="page-intro">
    <div>
      <h1 class="page-heading">Calendario</h1>
      <p class="page-subtitle">Toca un día para registrar o editar tu tiempo.</p>
    </div>
    <div class="intro-actions">
      <button class="btn btn-secondary" type="button" onclick={() => (monthDate = new Date())}>Hoy</button>
      <button class="btn btn-primary" type="button" onclick={() => openEntry(new Date())}><Plus size={18} />Registrar tiempo</button>
    </div>
  </div>

  <section class="calendar-card card" aria-label={`Calendario de ${formatMonthYear(monthDate)}`}>
    <div class="calendar-toolbar">
      <button class="icon-btn" type="button" aria-label="Mes anterior" onclick={() => moveMonth(-1)}><ArrowLeft size={20} /></button>
      <div class="month-heading">
        <h2>{formatMonthYear(monthDate)}</h2>
        <p><span class="month-status-dot" aria-hidden="true"></span><span class="month-days-full">{activeDays} {activeDays === 1 ? 'día con registro' : 'días con registro'}</span><span class="month-days-compact">{activeDays} {activeDays === 1 ? 'día' : 'días'}</span><span aria-hidden="true">·</span><strong class="tabular">{minutesToLabel(total)}</strong></p>
      </div>
      <button class="icon-btn" type="button" aria-label="Mes siguiente" onclick={() => moveMonth(1)}><ArrowRight size={20} /></button>
    </div>
    <div class="weekdays" aria-hidden="true">
      {#each [{ short: 'L', long: 'Lun' }, { short: 'M', long: 'Mar' }, { short: 'M', long: 'Mié' }, { short: 'J', long: 'Jue' }, { short: 'V', long: 'Vie' }, { short: 'S', long: 'Sáb' }, { short: 'D', long: 'Dom' }] as day (day.short + day.long)}
        <span><span class="weekday-long">{day.long}</span><span class="weekday-short">{day.short}</span></span>
      {/each}
    </div>
    <div class="month-grid">
      {#each grid as day (toDateKey(day))}
        {@const entry = entryFor(day)}
        {@const weekend = day.getDay() === 0 || day.getDay() === 6}
        <button class="calendar-day" class:outside={!isSameMonth(day, monthDate)} class:today={isSameDay(day, new Date())} class:recorded={Boolean(entry)} class:weekend={weekend} type="button" onclick={() => openEntry(day)} aria-current={isSameDay(day, new Date()) ? 'date' : undefined} aria-label={`${formatLongDate(day)}${entry ? `, ${minutesToLabel(totalMinutes(entry))}` : ', sin registro'}`}>
          <span class="day-number tabular">{day.getDate()}</span>
          {#if entry}
            <span class="day-hours tabular"><span class="hours-full">{minutesToLabel(totalMinutes(entry))}</span><span class="hours-compact">{compactMinutesLabel(totalMinutes(entry))}</span></span>
          {/if}
          {#if entry}<span class="record-dot" aria-hidden="true"></span>{/if}
        </button>
      {/each}
    </div>
    <div class="calendar-footer">
      <div class="calendar-legend"><span><i></i>Día con registro</span><span><i class="today-dot"></i>Hoy</span></div>
      <p>Toca un día para añadir o editar</p>
    </div>
  </section>

  <section class="summary-card card" aria-labelledby="month-total-title">
    <div class="summary-hero">
      <div class="summary-heading">
        <div><span class="summary-label">Total del mes</span><h2 id="month-total-title" class="tabular">{minutesToLabel(total)}</h2></div>
        <button class="goal-chip" type="button" onclick={() => (goalOpen = true)}><Target size={15} />Meta: {$activeProfile?.monthlyGoal ?? 50} h</button>
      </div>
      <p class="goal-status" class:complete={total >= goalMinutes}><span aria-hidden="true"></span>{goalStatus}</p>
    </div>
    <div class="summary-body">
      <div class="summary-progress-label"><span>Progreso mensual</span><strong class="tabular">{progress}%</strong></div>
      <div class="progress-track" role="progressbar" aria-label="Progreso mensual" aria-valuemin="0" aria-valuemax="100" aria-valuenow={progress} aria-valuetext={`${progress}% de la meta mensual`}><span style={`width:${progress}%`}></span></div>
      <div class="summary-stats">
        <div class="pace-stat" class:behind={paceState === 'behind'} class:ahead={paceState === 'ahead'} class:on-track={paceState === 'on-track'} class:future={paceState === 'future'}><span class="stat-icon"><Clock3 size={18} /></span><span><strong class:tabular={paceState !== 'on-track'}>{paceValue}</strong><small>{paceLabel}</small></span></div>
        <div><span class="stat-icon mint"><CalendarCheck2 size={18} /></span><span><strong class="tabular">{activeDays}</strong><small>{activeDays === 1 ? 'Día activo' : 'Días activos'}</small></span></div>
      </div>
    </div>
  </section>

  <section class="records-section" aria-labelledby="records-title">
    <div class="section-heading-row">
      <h2 id="records-title" class="section-heading">Registros del mes</h2>
      <span class="count-label tabular">{sortedEntries.length}</span>
    </div>
    {#if sortedEntries.length > 0}
      <div class="records-list card">
        {#each sortedEntries as entry (entry.id)}
          <button class="record-row" type="button" onclick={() => openEntry(fromDateKey(entry.date))}>
            <span class="record-date"><strong class="tabular">{fromDateKey(entry.date).getDate()}</strong><small>{formatShortDate(entry.date).split(' ')[1]}</small></span>
            <span class="record-copy"><strong>{formatLongDate(fromDateKey(entry.date))}</strong><small>{entry.note || 'Sin notas'}</small></span>
            <span class="record-time tabular">{minutesToLabel(totalMinutes(entry))}</span>
            <PencilLine size={16} class="text-slate-400" />
          </button>
        {/each}
      </div>
    {:else}
      <EmptyState title="Aún no hay registros este mes" description="Toca cualquier día del calendario para añadir tu primer registro." actionLabel="Registrar hoy" onAction={() => openEntry(new Date())} />
    {/if}
  </section>
</div>

<TimeEntryModal open={entryModal.open} dateKey={entryModal.dateKey} existing={entryModal.existing} onClose={() => (entryModal.open = false)} onSaved={() => void load($activeProfile!.id)} />

<Modal open={goalOpen} title="Meta mensual" onClose={() => (goalOpen = false)}>
  <form id="goal-form" class="space-y-4" onsubmit={saveGoal}>
    <p class="text-sm leading-6 text-slate-600">Define cuántas horas quieres registrar durante un mes. Puedes cambiarla cuando lo necesites.</p>
    <label><span class="field-label">Horas por mes</span><input class="field tabular text-lg font-bold" type="number" min="1" max="1000" bind:value={goalDraft} required /></label>
  </form>
  {#snippet footer()}
    <button class="btn btn-secondary" type="button" onclick={() => (goalOpen = false)}>Cancelar</button>
    <button class="btn btn-primary" type="submit" form="goal-form">Guardar meta</button>
  {/snippet}
</Modal>

<style>
  .calendar-page {
    display: grid;
    gap: 24px;
  }

  .page-intro,
  .section-heading-row,
  .summary-heading,
  .summary-progress-label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
  }

  .intro-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .calendar-card {
    overflow: hidden;
    padding: 10px 12px 14px;
  }

  .calendar-toolbar {
    min-height: 70px;
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr) 44px;
    align-items: center;
    gap: 8px;
    padding: 4px 0 10px;
    border-bottom: 1px solid #e2e8f0;
  }

  .month-heading {
    min-width: 0;
    text-align: center;
  }

  .month-heading h2 {
    margin: 0;
    font-size: 20px;
    line-height: 28px;
    font-weight: 700;
    letter-spacing: -0.025em;
  }

  .month-heading p {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    margin: 3px 0 0;
    color: #64748b;
    font-size: 11px;
    line-height: 16px;
  }

  .month-heading p strong {
    color: #1e3a8a;
    font-weight: 700;
  }

  .month-status-dot {
    width: 6px;
    height: 6px;
    flex: none;
    border-radius: 50%;
    background: #0d9488;
  }

  .month-days-compact {
    display: none;
  }

  .weekdays,
  .month-grid {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
  }

  .weekdays {
    height: 38px;
    align-items: center;
  }

  .weekdays > span {
    color: #64748b;
    font-size: 10px;
    font-weight: 700;
    text-align: center;
    text-transform: uppercase;
  }

  .weekday-short {
    display: none;
  }

  .month-grid {
    gap: 4px 3px;
    padding-top: 6px;
  }

  .calendar-day {
    position: relative;
    min-width: 0;
    min-height: 64px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    border: 1px solid transparent;
    border-radius: 12px;
    color: #0f172a;
    background: transparent;
    transition: border-color 160ms ease-out, background-color 160ms ease-out, transform 160ms ease-out;
  }

  .calendar-day:hover {
    border-color: #dbeafe;
    background: #f8fafc;
  }

  .calendar-day:active {
    transform: scale(0.96);
  }

  .calendar-day:focus-visible {
    outline: 3px solid rgba(37, 99, 235, 0.28);
    outline-offset: 1px;
  }

  .calendar-day.weekend:not(.today):not(.recorded) {
    background: #f8fafc;
  }

  .calendar-day.outside {
    color: #64748b;
  }

  .calendar-day.today {
    border-color: #93c5fd;
    background: #eff6ff;
  }

  .calendar-day.today .day-number {
    color: #1e3a8a;
    font-weight: 800;
  }

  .day-number {
    width: 30px;
    height: 30px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    font-size: 13px;
    line-height: 18px;
    font-weight: 600;
  }

  .calendar-day.recorded .day-number {
    color: #fff;
    background: #1e3a8a;
    box-shadow: 0 2px 5px rgba(30, 58, 138, 0.18);
  }

  .calendar-day.today.recorded .day-number {
    box-shadow: 0 0 0 3px #bfdbfe, 0 2px 5px rgba(30, 58, 138, 0.18);
  }

  .day-hours {
    max-width: 100%;
    overflow: hidden;
    border-radius: 999px;
    padding: 2px 3px;
    color: #1d4ed8;
    background: #eff6ff;
    font-size: 8.5px;
    line-height: 12px;
    font-weight: 700;
    letter-spacing: -0.02em;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .hours-compact {
    display: none;
  }

  .calendar-day.today .day-hours {
    background: #dbeafe;
  }

  .calendar-day.outside .day-hours {
    color: #64748b;
    background: #f1f5f9;
  }

  .record-dot {
    position: absolute;
    right: 5px;
    top: 5px;
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: #0d9488;
  }

  .calendar-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px solid #f1f5f9;
  }

  .calendar-legend {
    display: flex;
    justify-content: center;
    gap: 16px;
    color: #64748b;
    font-size: 10px;
  }

  .calendar-legend span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .calendar-legend i {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #1e3a8a;
  }

  .calendar-legend .today-dot {
    border: 1px solid #2563eb;
    background: #eff6ff;
  }

  .calendar-footer p {
    margin: 0;
    color: #64748b;
    font-size: 10px;
  }

  .summary-card {
    overflow: hidden;
    padding: 0;
  }

  .summary-hero {
    padding: 20px;
    color: #fff;
    background: #1e3a8a;
  }

  .summary-label {
    color: #bfdbfe;
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .summary-heading {
    align-items: flex-start;
    flex-wrap: wrap;
  }

  .summary-heading h2 {
    margin: 5px 0 0;
    font-size: 38px;
    line-height: 44px;
    font-weight: 700;
    letter-spacing: -0.04em;
  }

  .goal-chip {
    min-height: 44px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 1px solid rgba(255, 255, 255, 0.28);
    border-radius: 999px;
    padding: 8px 11px;
    color: #fff;
    background: rgba(255, 255, 255, 0.1);
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
    transition: background-color 160ms ease-out, border-color 160ms ease-out;
  }

  .goal-chip:hover {
    border-color: rgba(255, 255, 255, 0.48);
    background: rgba(255, 255, 255, 0.16);
  }

  .goal-status {
    display: flex;
    align-items: center;
    gap: 7px;
    margin: 13px 0 0;
    color: #dbeafe;
    font-size: 12px;
    line-height: 18px;
    font-weight: 600;
  }

  .goal-status > span {
    width: 7px;
    height: 7px;
    flex: none;
    border-radius: 50%;
    background: #93c5fd;
  }

  .goal-status.complete {
    color: #ccfbf1;
  }

  .goal-status.complete > span {
    background: #5eead4;
  }

  .summary-body {
    padding: 18px 20px 20px;
  }

  .summary-progress-label {
    color: #64748b;
    font-size: 12px;
  }

  .summary-progress-label strong {
    color: #1e3a8a;
  }

  .progress-track {
    height: 8px;
    overflow: hidden;
    margin-top: 7px;
    border-radius: 999px;
    background: #e2e8f0;
  }

  .progress-track > span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: #2563eb;
    transition: width 300ms ease-out;
  }

  .summary-stats {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
    margin-top: 18px;
    padding-top: 16px;
    border-top: 1px solid #f1f5f9;
  }

  .summary-stats > div {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .summary-stats > div + div {
    padding-left: 14px;
    border-left: 1px solid #f1f5f9;
  }

  .stat-icon {
    width: 36px;
    height: 36px;
    display: grid;
    flex: none;
    place-items: center;
    border-radius: 10px;
    color: #2563eb;
    background: #eff6ff;
  }

  .stat-icon.mint {
    color: #0f766e;
    background: #f0fdfa;
  }

  .pace-stat.behind strong,
  .pace-stat.behind .stat-icon {
    color: #b91c1c;
  }

  .pace-stat.behind .stat-icon {
    background: #fef2f2;
  }

  .pace-stat.ahead strong,
  .pace-stat.ahead .stat-icon,
  .pace-stat.on-track strong,
  .pace-stat.on-track .stat-icon {
    color: #166534;
  }

  .pace-stat.ahead .stat-icon,
  .pace-stat.on-track .stat-icon {
    background: #f0fdf4;
  }

  .pace-stat.future strong,
  .pace-stat.future .stat-icon {
    color: #64748b;
  }

  .summary-stats strong,
  .summary-stats small {
    display: block;
  }

  .summary-stats strong {
    font-size: 14px;
    line-height: 19px;
  }

  .summary-stats small {
    margin-top: 2px;
    color: #64748b;
    font-size: 10px;
    line-height: 14px;
  }

  .section-heading-row {
    margin-bottom: 11px;
  }

  .count-label {
    border-radius: 999px;
    padding: 3px 9px;
    color: #475569;
    background: #f1f5f9;
    font-size: 11px;
    font-weight: 700;
  }

  .records-list {
    overflow: hidden;
    padding: 0 15px;
  }

  .record-row {
    width: 100%;
    min-height: 76px;
    display: grid;
    grid-template-columns: 42px minmax(0, 1fr) auto 18px;
    align-items: center;
    gap: 11px;
    border: 0;
    padding: 10px 0;
    color: #0f172a;
    background: transparent;
    text-align: left;
  }

  .record-row + .record-row {
    border-top: 1px solid #f1f5f9;
  }

  .record-row:hover .record-copy strong {
    color: #1e3a8a;
  }

  .record-date {
    width: 42px;
    height: 46px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    border-radius: 11px;
    color: #1e3a8a;
    background: #eff6ff;
  }

  .record-date strong {
    font-size: 16px;
    line-height: 20px;
  }

  .record-date small {
    color: #64748b;
    font-size: 9px;
    line-height: 12px;
    text-transform: uppercase;
  }

  .record-copy {
    min-width: 0;
  }

  .record-copy strong,
  .record-copy small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .record-copy strong {
    font-size: 13px;
    line-height: 19px;
    font-weight: 600;
  }

  .record-copy small {
    margin-top: 3px;
    color: #64748b;
    font-size: 11px;
    line-height: 16px;
  }

  .record-time {
    border-radius: 8px;
    padding: 5px 8px;
    color: #1e3a8a;
    background: #eff6ff;
    font-size: 11px;
    font-weight: 700;
    white-space: nowrap;
  }

  @media (max-width: 360px) {
    .calendar-card {
      padding-inline: 8px;
    }

    .calendar-toolbar {
      gap: 4px;
    }

    .month-heading h2 {
      font-size: 18px;
      line-height: 24px;
    }

    .month-heading p {
      gap: 4px;
      font-size: 10px;
    }

    .month-days-full {
      display: none;
    }

    .month-days-compact {
      display: inline;
    }

    .intro-actions .btn {
      padding-inline: 10px;
      font-size: 12px;
    }

    .hours-full {
      display: none;
    }

    .hours-compact {
      display: inline;
    }
  }

  @media (max-width: 639px) {
    .page-intro {
      align-items: flex-start;
      flex-direction: column;
    }

    .intro-actions {
      width: 100%;
    }

    .intro-actions .btn {
      flex: 1;
      justify-content: center;
    }

    .weekday-long {
      display: none;
    }

    .weekday-short {
      display: inline;
    }

    .calendar-footer {
      justify-content: center;
    }

    .calendar-footer p {
      display: none;
    }

    .summary-heading h2 {
      font-size: 34px;
      line-height: 40px;
    }
  }

  @media (min-width: 900px) {
    .calendar-page {
      grid-template-columns: minmax(0, 1.45fr) minmax(310px, 0.55fr);
      align-items: start;
      gap: 24px;
    }

    .page-intro {
      grid-column: 1 / -1;
    }

    .calendar-card {
      grid-column: 1;
      grid-row: 2 / span 2;
      padding: 10px 16px 16px;
    }

    .calendar-day {
      min-height: 78px;
    }

    .day-hours {
      font-size: 10px;
    }

    .summary-card {
      grid-column: 2;
    }

    .records-section {
      grid-column: 2;
    }
  }
</style>
