<script lang="ts">
  import { ArrowLeft, ArrowRight, CalendarCheck2, Clock3, PencilLine, Target } from '@lucide/svelte';
  import { untrack } from 'svelte';
  import { listTimeEntries } from '../../lib/db';
  import { formatLongDate, formatMonthYear, formatShortDate, fromDateKey, getMonthGrid, isSameDay, isSameMonth, minutesToLabel, monthKey, toDateKey, totalMinutes } from '../../lib/dates';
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
  const average = $derived(activeDays > 0 ? Math.round(total / activeDays) : 0);
  const goalMinutes = $derived(($activeProfile?.monthlyGoal ?? 50) * 60);
  const progress = $derived(Math.min(100, Math.round((total / goalMinutes) * 100)));

  function entryFor(date: Date) {
    return entries.find((entry) => entry.date === toDateKey(date)) ?? null;
  }

  function openEntry(date: Date) {
    const key = toDateKey(date);
    if (!isSameMonth(date, monthDate)) monthDate = new Date(date.getFullYear(), date.getMonth(), 1);
    entryModal = { open: true, dateKey: key, existing: entryFor(date) };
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
    <button class="btn btn-secondary" type="button" onclick={() => (monthDate = new Date())}>Hoy</button>
  </div>

  <section class="calendar-card card" aria-label={`Calendario de ${formatMonthYear(monthDate)}`}>
    <div class="calendar-toolbar">
      <button class="icon-btn" type="button" aria-label="Mes anterior" onclick={() => moveMonth(-1)}><ArrowLeft size={20} /></button>
      <h2>{formatMonthYear(monthDate)}</h2>
      <button class="icon-btn" type="button" aria-label="Mes siguiente" onclick={() => moveMonth(1)}><ArrowRight size={20} /></button>
    </div>
    <div class="weekdays" aria-hidden="true">
      {#each ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as day (day)}<span>{day.slice(0, 1)}</span>{/each}
    </div>
    <div class="month-grid">
      {#each grid as day (toDateKey(day))}
        {@const entry = entryFor(day)}
        <button class="calendar-day" class:outside={!isSameMonth(day, monthDate)} class:today={isSameDay(day, new Date())} class:recorded={Boolean(entry)} type="button" onclick={() => openEntry(day)} aria-label={`${formatLongDate(day)}${entry ? `, ${minutesToLabel(totalMinutes(entry))}` : ', sin registro'}`}>
          <span class="day-number tabular">{day.getDate()}</span>
          <span class="day-hours tabular">{entry ? minutesToLabel(totalMinutes(entry)) : ''}</span>
          {#if entry}<span class="record-dot" aria-hidden="true"></span>{/if}
        </button>
      {/each}
    </div>
    <div class="calendar-legend"><span><i></i>Día con registro</span><span><i class="today-dot"></i>Hoy</span></div>
  </section>

  <section class="summary-card card" aria-labelledby="month-total-title">
    <div class="summary-heading">
      <div><span class="summary-label">Total del mes</span><h2 id="month-total-title" class="tabular">{minutesToLabel(total)}</h2></div>
      <button class="goal-chip" type="button" onclick={() => (goalOpen = true)}><Target size={15} />Meta: {$activeProfile?.monthlyGoal ?? 50} h</button>
    </div>
    <div class="summary-progress-label"><span>Progreso mensual</span><strong class="tabular">{progress}%</strong></div>
    <div class="progress-track" role="progressbar" aria-label="Progreso mensual" aria-valuemin="0" aria-valuemax="100" aria-valuenow={progress}><span style={`width:${progress}%`}></span></div>
    <div class="summary-stats">
      <div><span class="stat-icon"><Clock3 size={18} /></span><span><strong class="tabular">{minutesToLabel(average)}</strong><small>Promedio / día activo</small></span></div>
      <div><span class="stat-icon mint"><CalendarCheck2 size={18} /></span><span><strong class="tabular">{activeDays}</strong><small>{activeDays === 1 ? 'Día activo' : 'Días activos'}</small></span></div>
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
            <span class="record-copy"><strong>{formatLongDate(fromDateKey(entry.date))}</strong><small>{entry.note || `${entry.publications} publicaciones · ${entry.videos} vídeos`}</small></span>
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
    gap: 22px;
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

  .calendar-card {
    overflow: hidden;
    padding: 8px 10px 12px;
  }

  .calendar-toolbar {
    min-height: 54px;
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr) 44px;
    align-items: center;
    border-bottom: 1px solid #f1f5f9;
  }

  .calendar-toolbar h2 {
    margin: 0;
    font-size: 18px;
    line-height: 26px;
    font-weight: 700;
    letter-spacing: -0.02em;
    text-align: center;
  }

  .weekdays,
  .month-grid {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
  }

  .weekdays {
    height: 34px;
    align-items: center;
  }

  .weekdays span {
    color: #64748b;
    font-size: 10px;
    font-weight: 700;
    text-align: center;
    text-transform: uppercase;
  }

  .month-grid {
    gap: 3px;
  }

  .calendar-day {
    position: relative;
    min-width: 0;
    min-height: 60px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    border: 1px solid transparent;
    border-radius: 11px;
    color: #0f172a;
    background: transparent;
    transition: border-color 160ms ease-out, background-color 160ms ease-out, transform 160ms ease-out;
  }

  .calendar-day:hover {
    border-color: #e2e8f0;
    background: #f8fafc;
  }

  .calendar-day:active {
    transform: scale(0.95);
  }

  .calendar-day.outside {
    color: #94a3b8;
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
    width: 27px;
    height: 27px;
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
  }

  .calendar-day.today.recorded .day-number {
    box-shadow: 0 0 0 3px #bfdbfe;
  }

  .day-hours {
    max-width: 100%;
    overflow: hidden;
    color: #1d4ed8;
    font-size: 9px;
    line-height: 12px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .calendar-day.outside .day-hours {
    color: #94a3b8;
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

  .calendar-legend {
    display: flex;
    justify-content: center;
    gap: 18px;
    margin-top: 10px;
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

  .summary-card {
    padding: 19px;
  }

  .summary-label {
    color: #64748b;
    font-size: 12px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .summary-heading h2 {
    margin: 5px 0 0;
    font-size: 36px;
    line-height: 42px;
    font-weight: 700;
    letter-spacing: -0.035em;
  }

  .goal-chip {
    min-height: 44px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 1px solid #bfdbfe;
    border-radius: 999px;
    padding: 8px 11px;
    color: #1e3a8a;
    background: #eff6ff;
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
  }

  .summary-progress-label {
    margin-top: 15px;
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
    gap: 10px;
    margin-top: 18px;
  }

  .summary-stats > div {
    display: flex;
    align-items: center;
    gap: 10px;
    border-radius: 12px;
    padding: 11px;
    background: #f8fafc;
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
    color: #64748b;
    font-size: 12px;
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
    color: #1e3a8a;
    font-size: 12px;
    font-weight: 700;
    white-space: nowrap;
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
