<script lang="ts">
  import { ArrowLeft, ArrowRight, BookOpen, CalendarCheck2, CalendarRange, Check, Clock3, PencilLine, Plus, Target, Trash2 } from '@lucide/svelte';
  import { untrack } from 'svelte';
  import { deleteMonthTotal, listMonthTotals, listTimeEntries, makeId, saveMonthTotal as persistMonthTotal } from '../../lib/db';
  import { expectedMonthMinutes, expectedServiceYearMinutes, formatLongDate, formatMonthYear, formatShortDate, formatShortMonth, fromDateKey, getMonthGrid, getServiceYear, isPastMonth, isSameDay, isSameMonth, minutesToLabel, monthKey, toDateKey, totalMinutes } from '../../lib/dates';
  import { activeProfile, notify, updateProfile } from '../../lib/stores/app';
  import type { MonthTotal, TimeEntry } from '../../lib/types';
  import { countMonthlyStudents } from '../../lib/time-entries';
  import EmptyState from '../../lib/components/EmptyState.svelte';
  import Modal from '../../lib/components/Modal.svelte';
  import TimeEntryModal from '../../lib/components/TimeEntryModal.svelte';

  let entries = $state<TimeEntry[]>([]);
  let monthTotals = $state<MonthTotal[]>([]);
  let monthDate = $state(new Date());
  let entryModal = $state<{ open: boolean; dateKey: string; existing: TimeEntry | null }>({ open: false, dateKey: '', existing: null });
  let monthTotalModal = $state<{ open: boolean; month: string }>({ open: false, month: '' });
  let monthTotalHours = $state(0);
  let monthTotalMinutes = $state(0);
  let monthTotalNote = $state('');
  let monthTotalError = $state('');
  let monthTotalSaving = $state(false);
  let goalOpen = $state(false);
  let goalDraft = $state(50);

  let loadGeneration = 0;

  $effect(() => {
    const profile = $activeProfile;
    untrack(() => {
      const generation = ++loadGeneration;
      entries = [];
      monthTotals = [];
      entryModal.open = false;
      monthTotalModal.open = false;
      goalOpen = false;
      if (!profile) return;
      monthDate = new Date();
      goalDraft = profile.monthlyGoal;
      void load(profile.id, generation);
    });
    return () => { loadGeneration += 1; };
  });

  async function load(profileId: string, generation = loadGeneration) {
    const [loadedEntries, loadedMonthTotals] = await Promise.all([
      listTimeEntries(profileId),
      listMonthTotals(profileId)
    ]);
    if (generation !== loadGeneration || $activeProfile?.id !== profileId) return;
    entries = loadedEntries;
    monthTotals = loadedMonthTotals;
  }

  const grid = $derived(getMonthGrid(monthDate));
  const currentMonth = $derived(monthKey(monthDate));
  const monthEntries = $derived(entries.filter((entry) => entry.date.startsWith(currentMonth)));
  const sortedEntries = $derived([...monthEntries].sort((a, b) => b.date.localeCompare(a.date)));
  const selectedMonthTotal = $derived(monthTotals.find((item) => item.month === currentMonth) ?? null);
  const dailyMonthMinutes = $derived(monthEntries.reduce((sum, entry) => sum + totalMinutes(entry), 0));
  const total = $derived(selectedMonthTotal ? totalMinutes(selectedMonthTotal) : dailyMonthMinutes);
  const usesManualTotal = $derived(Boolean(selectedMonthTotal));
  const activeDays = $derived(monthEntries.length);
  const monthlyStudents = $derived(countMonthlyStudents(entries, $activeProfile?.id ?? '', currentMonth));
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

  const today = $derived(new Date());
  const serviceYear = $derived(getServiceYear(today));
  const serviceYearMonths = $derived(serviceYear.months.map((date) => {
    const key = monthKey(date);
    const manual = monthTotals.find((item) => item.month === key) ?? null;
    const dailyMinutes = entries
      .filter((entry) => entry.date.startsWith(key))
      .reduce((sum, entry) => sum + totalMinutes(entry), 0);
    return {
      date,
      key,
      manual,
      dailyMinutes,
      minutes: manual ? totalMinutes(manual) : dailyMinutes,
      isPast: isPastMonth(date, today)
    };
  }));
  const pastMonths = $derived(serviceYearMonths.filter((month) => month.isPast));
  const yearTotal = $derived(pastMonths.reduce((sum, month) => sum + month.minutes, 0));
  const yearExpected = $derived(expectedServiceYearMinutes(goalMinutes, today, today));
  const yearDifference = $derived(yearTotal - yearExpected);
  const yearPaceState = $derived(yearDifference < 0 ? 'behind' : yearDifference > 0 ? 'ahead' : 'on-track');
  const yearPaceValue = $derived(yearPaceState === 'on-track' ? 'Al día' : minutesToLabel(Math.abs(yearDifference)));
  const yearPaceLabel = $derived(yearPaceState === 'behind' ? 'Horas atrasadas en el año' : yearPaceState === 'ahead' ? 'Horas adelantadas en el año' : 'Ritmo anual de la meta');
  const yearGoal = $derived(goalMinutes * 12);
  const yearProgress = $derived(Math.min(100, Math.round((yearTotal / yearGoal) * 100)));
  const editingMonthTotal = $derived(monthTotals.find((item) => item.month === monthTotalModal.month) ?? null);

  function entryFor(date: Date) {
    return entries.find((entry) => entry.date === toDateKey(date)) ?? null;
  }

  function openEntry(date: Date) {
    const key = toDateKey(date);
    if (monthTotals.some((item) => item.month === key.slice(0, 7))) {
      openMonthTotal(date);
      return;
    }
    if (!isSameMonth(date, monthDate)) monthDate = new Date(date.getFullYear(), date.getMonth(), 1);
    entryModal = { open: true, dateKey: key, existing: entryFor(date) };
  }

  function openMonthTotal(date: Date) {
    const month = monthKey(date);
    const existing = monthTotals.find((item) => item.month === month) ?? null;
    monthTotalModal = { open: true, month };
    monthTotalHours = existing?.hours ?? 0;
    monthTotalMinutes = existing?.minutes ?? 0;
    monthTotalNote = existing?.note ?? '';
    monthTotalError = '';
    monthTotalSaving = false;
  }

  function closeMonthTotal() {
    monthTotalModal.open = false;
  }

  async function saveMonthlyTotal(event: SubmitEvent) {
    event.preventDefault();
    const profile = $activeProfile;
    if (!profile || monthTotalSaving) return;
    const selectedMonthDate = fromDateKey(`${monthTotalModal.month}-01`);
    if (!isPastMonth(selectedMonthDate)) {
      monthTotalError = 'Sólo puedes guardar un total mensual para un mes pasado.';
      return;
    }
    const hours = Math.min(744, Math.max(0, Math.round(monthTotalHours || 0)));
    const minutes = Math.min(59, Math.max(0, Math.round(monthTotalMinutes || 0)));
    if (hours * 60 + minutes <= 0) {
      monthTotalError = 'Añade al menos un minuto para guardar el total del mes.';
      return;
    }
    monthTotalSaving = true;
    monthTotalError = '';
    try {
      await persistMonthTotal({
        id: makeId(),
        profileId: profile.id,
        month: monthTotalModal.month,
        hours,
        minutes,
        note: monthTotalNote.trim()
      });
      await load(profile.id);
      notify('Total mensual guardado.');
      closeMonthTotal();
    } catch (cause) {
      monthTotalError = cause instanceof Error ? cause.message : 'No se pudo guardar el total mensual.';
      monthTotalSaving = false;
    }
  }

  async function removeMonthlyTotal() {
    const existing = monthTotals.find((item) => item.month === monthTotalModal.month);
    if (!existing || !window.confirm('¿Eliminar el total mensual? Después podrás registrar horas por día.')) return;
    await deleteMonthTotal(existing.id);
    if ($activeProfile) await load($activeProfile.id);
    notify('Total mensual eliminado.', 'info');
    closeMonthTotal();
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
    {#if usesManualTotal}
      <div class="manual-month-notice">
        <span><CalendarRange size={16} />Total mensual registrado: <strong class="tabular">{minutesToLabel(total)}</strong></span>
        <button class="text-link" type="button" onclick={() => openMonthTotal(monthDate)}>Editar total</button>
      </div>
    {/if}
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
        <div><span class="stat-icon mint">{#if usesManualTotal}<CalendarRange size={18} />{:else}<CalendarCheck2 size={18} />{/if}</span><span><strong class:tabular={!usesManualTotal}>{usesManualTotal ? 'Mensual' : activeDays}</strong><small>{usesManualTotal ? 'Sin detalle diario' : activeDays === 1 ? 'Día activo' : 'Días activos'}</small></span></div>
      </div>
      <div class="student-summary">
        <BookOpen size={20} aria-hidden="true" />
        <div><span>Estudiantes visitados</span><small>{usesManualTotal ? 'Sin detalle de visitas en el total mensual.' : 'Cada estudiante cuenta una vez al mes.'}</small></div>
        <strong class="tabular" aria-label={usesManualTotal ? 'Sin detalle de estudiantes' : `${monthlyStudents} estudiantes distintos visitados`}>{usesManualTotal ? '—' : monthlyStudents}</strong>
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
            <span class="record-copy"><strong>{formatLongDate(fromDateKey(entry.date))}</strong><small>{entry.note || 'Sin notas'}</small>{#if entry.visitedStudies?.length || entry.visitedRevisits?.length}<small>{entry.visitedStudies?.length ?? 0} estudios · {entry.visitedRevisits?.length ?? 0} revisitas</small>{/if}</span>
            <span class="record-time tabular">{minutesToLabel(totalMinutes(entry))}</span>
            <PencilLine size={16} class="text-slate-400" />
          </button>
        {/each}
      </div>
    {:else}
      {#if usesManualTotal}
        <EmptyState title="Este mes tiene un total registrado" description="Edita el total o elimínalo para registrar horas por día." actionLabel="Editar total" onAction={() => openMonthTotal(monthDate)} />
      {:else}
        <EmptyState title="Aún no hay registros este mes" description="Toca cualquier día del calendario para añadir tu primer registro." actionLabel="Registrar hoy" onAction={() => openEntry(new Date())} />
      {/if}
    {/if}
  </section>

  <section class="year-card card" aria-labelledby="year-total-title">
    <div class="year-overview">
      <div class="year-heading">
        <span class="summary-label">Año de servicio {serviceYear.label}</span>
        <h2 id="year-total-title" class="tabular">{minutesToLabel(yearTotal)}</h2>
        <p>Acumulado de meses terminados. No incluye el mes actual.</p>
      </div>
      <button class="year-goal-chip" type="button" onclick={() => (goalOpen = true)}><Target size={15} />Meta anual: {yearGoal / 60} h</button>
      <div class="year-pace" class:behind={yearPaceState === 'behind'} class:ahead={yearPaceState === 'ahead'} class:on-track={yearPaceState === 'on-track'}>
        <span class="year-pace-icon"><Clock3 size={18} /></span>
        <span><strong class="tabular">{yearPaceValue}</strong><small>{yearPaceLabel}</small></span>
      </div>
      <div class="year-progress-label"><span>Progreso anual</span><strong class="tabular">{yearProgress}%</strong></div>
      <div class="progress-track" role="progressbar" aria-label="Progreso anual" aria-valuemin="0" aria-valuemax="100" aria-valuenow={yearProgress} aria-valuetext={`${yearProgress}% de la meta anual`}><span style={`width:${yearProgress}%`}></span></div>
      <div class="year-meta"><span>Esperado en meses terminados: <strong class="tabular">{minutesToLabel(yearExpected)}</strong></span><span>Meta: <strong class="tabular">{minutesToLabel(yearGoal)}</strong></span></div>
    </div>
    <div class="past-months">
      <div class="past-months-heading"><h3>Meses del pasado</h3><span class="tabular">{pastMonths.length}</span></div>
      {#if pastMonths.length > 0}
        <div class="past-months-list">
          {#each pastMonths as month (month.key)}
            <div class="past-month-row">
              <button class="past-month-link" type="button" onclick={() => (monthDate = month.date)}>
                <span class="past-month-badge">{formatShortMonth(month.date)}</span>
                <span class="past-month-copy"><strong>{formatMonthYear(month.date)}</strong><small>{month.manual ? 'Total mensual' : month.dailyMinutes > 0 ? 'Registros diarios' : 'Sin total'}</small></span>
              </button>
              <strong class="past-month-total tabular" class:empty={month.minutes === 0}>{month.minutes > 0 ? minutesToLabel(month.minutes) : '—'}</strong>
              {#if month.manual || month.dailyMinutes === 0}
                <button class="icon-btn" type="button" aria-label={month.manual ? `Editar total de ${formatMonthYear(month.date)}` : `Añadir total de ${formatMonthYear(month.date)}`} title={month.manual ? 'Editar total mensual' : 'Añadir total mensual'} onclick={() => openMonthTotal(month.date)}>
                  {#if month.manual}<PencilLine size={16} />{:else}<Plus size={17} />{/if}
                </button>
              {:else}
                <span class="past-month-check" title="Calculado con registros diarios"><Check size={16} /></span>
              {/if}
            </div>
          {/each}
        </div>
      {:else}
        <p class="past-months-empty">Aún no hay meses pasados en este año de servicio.</p>
      {/if}
    </div>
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

<Modal open={monthTotalModal.open} title={monthTotalModal.month ? `Total de ${formatMonthYear(fromDateKey(`${monthTotalModal.month}-01`))}` : 'Total mensual'} onClose={closeMonthTotal}>
  <form id="month-total-form" class="space-y-5" onsubmit={saveMonthlyTotal}>
    <p class="text-sm leading-6 text-slate-600">Guarda el total de un mes pasado sin registros diarios. Si eliminas el total, podrás registrar horas por día.</p>
    <div class="month-total-fields">
      <label><span class="field-label">Horas</span><input class="field tabular text-lg font-bold" type="number" min="0" max="744" inputmode="numeric" bind:value={monthTotalHours} required /></label>
      <label><span class="field-label">Minutos</span><input class="field tabular text-lg font-bold" type="number" min="0" max="59" inputmode="numeric" bind:value={monthTotalMinutes} required /></label>
    </div>
    <label><span class="field-label">Notas del mes <span class="font-normal text-slate-500">(opcional)</span></span><textarea class="field" bind:value={monthTotalNote} placeholder="Resumen opcional del mes"></textarea></label>
    {#if monthTotalError}
      <p class="form-error" role="alert">{monthTotalError}</p>
    {/if}
  </form>
  {#snippet footer()}
    {#if editingMonthTotal}
      <button class="btn btn-danger mr-auto" type="button" onclick={() => void removeMonthlyTotal()}><Trash2 size={17} />Eliminar total</button>
    {/if}
    <button class="btn btn-secondary" type="button" onclick={closeMonthTotal}>Cancelar</button>
    <button class="btn btn-primary" type="submit" form="month-total-form" disabled={monthTotalSaving}>{monthTotalSaving ? 'Guardando…' : 'Guardar total'}</button>
  {/snippet}
</Modal>

<style>
  .calendar-page {
    display: grid;
    gap: 24px;
  }

  .year-card {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    overflow: hidden;
    padding: 0;
  }

  .year-overview {
    padding: 20px;
  }

  .year-card .summary-label {
    color: #1e3a8a;
  }

  .year-heading h2 {
    margin: 5px 0 0;
    font-size: 38px;
    line-height: 44px;
    font-weight: 700;
    letter-spacing: -0.04em;
  }

  .year-heading p {
    margin: 6px 0 0;
    color: #64748b;
    font-size: 12px;
    line-height: 18px;
  }

  .year-goal-chip {
    min-height: 44px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-top: 14px;
    border: 1px solid #bfdbfe;
    border-radius: 999px;
    padding: 8px 11px;
    color: #1e3a8a;
    background: #eff6ff;
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
  }

  .year-goal-chip:hover {
    border-color: #93c5fd;
    background: #dbeafe;
  }

  .year-pace {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 18px;
  }

  .year-pace-icon {
    width: 36px;
    height: 36px;
    display: grid;
    flex: none;
    place-items: center;
    border-radius: 10px;
    color: #2563eb;
    background: #eff6ff;
  }

  .year-pace strong,
  .year-pace small {
    display: block;
  }

  .year-pace strong {
    font-size: 14px;
    line-height: 19px;
  }

  .year-pace small {
    margin-top: 2px;
    color: #64748b;
    font-size: 10px;
    line-height: 14px;
  }

  .year-pace.behind strong,
  .year-pace.behind .year-pace-icon {
    color: #b91c1c;
  }

  .year-pace.behind .year-pace-icon {
    background: #fef2f2;
  }

  .year-pace.ahead strong,
  .year-pace.ahead .year-pace-icon,
  .year-pace.on-track strong,
  .year-pace.on-track .year-pace-icon {
    color: #166534;
  }

  .year-pace.ahead .year-pace-icon,
  .year-pace.on-track .year-pace-icon {
    background: #f0fdf4;
  }

  .year-progress-label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-top: 18px;
    color: #64748b;
    font-size: 12px;
  }

  .year-progress-label strong {
    color: #1e3a8a;
  }

  .year-meta {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 8px 14px;
    margin-top: 9px;
    color: #64748b;
    font-size: 11px;
    line-height: 16px;
  }

  .year-meta strong {
    color: #334155;
    font-weight: 600;
  }

  .past-months {
    padding: 18px 20px 20px;
    border-top: 1px solid #f1f5f9;
  }

  .past-months-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 10px;
  }

  .past-months-heading h3 {
    margin: 0;
    font-size: 15px;
    line-height: 22px;
    font-weight: 700;
    letter-spacing: -0.02em;
  }

  .past-months-heading > span {
    border-radius: 999px;
    padding: 3px 9px;
    color: #475569;
    background: #f1f5f9;
    font-size: 11px;
    font-weight: 700;
  }

  .past-months-list {
    display: grid;
  }

  .past-month-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto 44px;
    align-items: center;
    gap: 8px;
    border-top: 1px solid #f1f5f9;
  }

  .past-month-row:first-child {
    border-top: 0;
  }

  .past-month-link {
    min-width: 0;
    min-height: 58px;
    display: flex;
    align-items: center;
    gap: 10px;
    border: 0;
    padding: 6px 0;
    color: #0f172a;
    background: transparent;
    text-align: left;
  }

  .past-month-badge {
    width: 44px;
    height: 44px;
    display: grid;
    flex: none;
    place-items: center;
    border-radius: 12px;
    color: #1e3a8a;
    background: #eff6ff;
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
  }

  .past-month-copy {
    min-width: 0;
  }

  .past-month-copy strong,
  .past-month-copy small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .past-month-copy strong {
    font-size: 13px;
    line-height: 19px;
    font-weight: 600;
  }

  .past-month-copy small {
    margin-top: 2px;
    color: #64748b;
    font-size: 11px;
    line-height: 16px;
  }

  .past-month-total {
    color: #1e3a8a;
    font-size: 12px;
    white-space: nowrap;
  }

  .past-month-total.empty {
    color: #94a3b8;
  }

  .past-month-check {
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    color: #0f766e;
  }

  .past-months-empty {
    margin: 0;
    color: #64748b;
    font-size: 13px;
    line-height: 20px;
  }

  .manual-month-notice {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin: 10px 0 2px;
    border-radius: 12px;
    padding: 8px 10px;
    color: #1e3a8a;
    background: #eff6ff;
    font-size: 11px;
    line-height: 16px;
  }

  .manual-month-notice > span {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .manual-month-notice .text-link {
    min-height: 36px;
    color: #1e3a8a;
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
  }

  .month-total-fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  .form-error {
    border-radius: 10px;
    padding: 10px 12px;
    color: #991b1b;
    background: #fef2f2;
    font-size: 13px;
    line-height: 18px;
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

  .student-summary {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 18px;
    padding-top: 16px;
    border-top: 1px solid #e2e8f0;
    color: #1e3a8a;
  }

  .student-summary :global(svg) {
    flex: none;
  }

  .student-summary > div {
    flex: 1;
    min-width: 0;
  }

  .student-summary span {
    color: #334155;
    font-size: 13px;
    font-weight: 600;
  }

  .student-summary small {
    display: block;
    margin-top: 3px;
    color: #64748b;
    font-size: 11px;
    line-height: 16px;
  }

  .student-summary strong {
    font-size: 24px;
    line-height: 32px;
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

    .year-overview {
      padding: 18px;
    }

    .year-heading h2 {
      font-size: 34px;
      line-height: 40px;
    }

    .past-months {
      padding: 16px 18px 18px;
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

  @media (max-width: 480px) {
    .manual-month-notice {
      align-items: flex-start;
      flex-direction: column;
      gap: 2px;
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

    .year-card {
      grid-column: 1 / -1;
      grid-row: 4;
      grid-template-columns: minmax(280px, 0.75fr) minmax(0, 1.25fr);
    }

    .year-overview {
      padding: 24px;
    }

    .past-months {
      border-top: 0;
      border-left: 1px solid #f1f5f9;
      padding: 24px;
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
      grid-row: 2;
    }

    .records-section {
      grid-column: 2;
      grid-row: 3;
    }
  }
</style>
