<script lang="ts">
  import { BookOpen, CalendarDays, Minus, Plus, Search, Trash2, UsersRound, X } from '@lucide/svelte';
  import { deleteTimeEntry, listRevisits, listStudies, makeId, saveTimeEntry } from '../db';
  import { normalizeSearch } from '../bible-reference';
  import { formatLongDate, fromDateKey, totalMinutes } from '../dates';
  import { activeProfile, notify } from '../stores/app';
  import type { RecordedVisit, Revisit, Study, TimeEntry } from '../types';
  import Modal from './Modal.svelte';

  let {
    open = false,
    dateKey,
    existing = null,
    onClose,
    onSaved
  }: {
    open?: boolean;
    dateKey: string;
    existing?: TimeEntry | null;
    onClose: () => void;
    onSaved: (entry: TimeEntry) => void;
  } = $props();

  let hours = $state(0);
  let minutes = $state(0);
  let note = $state('');
  let error = $state('');
  let saving = $state(false);

  let studies = $state<Study[]>([]);
  let revisits = $state<Revisit[]>([]);
  let visitedStudies = $state<RecordedVisit[]>([]);
  let visitedRevisits = $state<RecordedVisit[]>([]);
  let visitKind = $state<'study' | 'revisit'>('study');
  let visitQuery = $state('');
  let loadingVisits = $state(false);
  let visitsError = $state('');

  const availableVisits = $derived(visitKind === 'study' ? studies : revisits);
  const searchTerms = $derived(normalizeSearch(visitQuery).split(/\s+/).filter(Boolean));
  const filteredVisits = $derived(availableVisits.filter((person) => searchTerms.every((term) => normalizeSearch(person.name).includes(term))));
  const selectedIds = $derived(new Set((visitKind === 'study' ? visitedStudies : visitedRevisits).map((person) => person.id)));
  const selectedVisits = $derived([
    ...visitedStudies.map((person) => ({ ...person, kind: 'study' as const })),
    ...visitedRevisits.map((person) => ({ ...person, kind: 'revisit' as const }))
  ]);

  $effect(() => {
    const profileId = $activeProfile?.id;
    if (!open || !profileId) return;
    const record = existing?.profileId === profileId && existing.date === dateKey ? existing : null;
    hours = record?.hours ?? 0;
    minutes = record?.minutes ?? 0;
    note = record?.note ?? '';
    visitedStudies = (record?.visitedStudies ?? []).map((person) => ({ ...person }));
    visitedRevisits = (record?.visitedRevisits ?? []).map((person) => ({ ...person }));
    visitQuery = '';
    visitKind = 'study';
    studies = [];
    revisits = [];
    error = '';
    visitsError = '';
    saving = false;
    loadingVisits = true;
    let cancelled = false;
    void Promise.all([listStudies(profileId), listRevisits(profileId)])
      .then(([loadedStudies, loadedRevisits]) => {
        if (cancelled) return;
        studies = loadedStudies.sort((a, b) => a.name.localeCompare(b.name, 'es'));
        revisits = loadedRevisits.sort((a, b) => a.name.localeCompare(b.name, 'es'));
      })
      .catch(() => {
        if (!cancelled) visitsError = 'No se pudieron cargar los contactos. Cierra y vuelve a abrir el registro para reintentar.';
      })
      .finally(() => {
        if (!cancelled) loadingVisits = false;
      });
    return () => { cancelled = true; };
  });

  function toggleVisit(person: RecordedVisit, kind: 'study' | 'revisit') {
    const selected = kind === 'study' ? visitedStudies : visitedRevisits;
    const next = selected.some((item) => item.id === person.id)
      ? selected.filter((item) => item.id !== person.id)
      : [...selected, { id: person.id, name: person.name }];
    if (kind === 'study') visitedStudies = next;
    else visitedRevisits = next;
  }

  function clamp(value: number, min: number, max: number) {
    return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
  }

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    const profile = $activeProfile;
    if (!profile || saving || loadingVisits) return;
    const total = totalMinutes({ hours, minutes });
    if (total <= 0) {
      error = 'Añade al menos un minuto para guardar el registro.';
      return;
    }

    const entry: TimeEntry = {
      id: existing?.id ?? makeId(),
      profileId: profile.id,
      date: dateKey,
      hours: clamp(hours, 0, 24),
      minutes: clamp(minutes, 0, 59),
      publications: existing?.publications ?? 0,
      videos: existing?.videos ?? 0,
      note: note.trim(),
      visitedStudies: visitedStudies.map(({ id, name }) => ({ id, name })),
      visitedRevisits: visitedRevisits.map(({ id, name }) => ({ id, name }))
    };
    saving = true;
    try {
      const saved = await saveTimeEntry(entry);
      notify('Registro de tiempo guardado.');
      onSaved(saved);
      onClose();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'No se pudo guardar el registro.';
      saving = false;
    }
  }

  async function handleDelete() {
    if (!existing || !window.confirm('¿Eliminar este registro de tiempo?')) return;
    await deleteTimeEntry(existing.id);
    notify('Registro eliminado.', 'info');
    onSaved({ ...existing, hours: 0, minutes: 0 });
    onClose();
  }
</script>

<Modal {open} title={existing ? 'Editar registro' : 'Registrar tiempo'} onClose={onClose}>
  <form id="time-entry-form" class="space-y-5" onsubmit={handleSubmit}>
    <div class="date-banner">
      <span class="date-icon"><CalendarDays size={20} /></span>
      <div>
        <span class="text-xs font-semibold uppercase tracking-wide text-slate-500">Día seleccionado</span>
        <strong>{dateKey ? formatLongDate(fromDateKey(dateKey)) : 'Selecciona un día'}</strong>
      </div>
    </div>

    <div class="grid grid-cols-2 gap-3">
      <div>
        <span class="field-label" id="hours-label">Horas</span>
        <div class="stepper" role="group" aria-labelledby="hours-label">
          <button type="button" aria-label="Quitar una hora" onclick={() => (hours = clamp(hours - 1, 0, 24))}><Minus size={18} /></button>
          <input aria-label="Cantidad de horas" type="number" min="0" max="24" bind:value={hours} onchange={() => (hours = clamp(hours, 0, 24))} />
          <button type="button" aria-label="Añadir una hora" onclick={() => (hours = clamp(hours + 1, 0, 24))}><Plus size={18} /></button>
        </div>
      </div>
      <div>
        <span class="field-label" id="minutes-label">Minutos</span>
        <div class="stepper" role="group" aria-labelledby="minutes-label">
          <button type="button" aria-label="Quitar cinco minutos" onclick={() => (minutes = clamp(minutes - 5, 0, 59))}><Minus size={18} /></button>
          <input aria-label="Cantidad de minutos" type="number" min="0" max="59" bind:value={minutes} onchange={() => (minutes = clamp(minutes, 0, 59))} />
          <button type="button" aria-label="Añadir cinco minutos" onclick={() => (minutes = clamp(minutes + 5, 0, 59))}><Plus size={18} /></button>
        </div>
      </div>
    </div>

    <fieldset class="visits-fieldset" disabled={saving}>
      <legend class="field-label">Visitas realizadas <span class="font-normal text-slate-500">(opcional)</span></legend>
      <p class="visits-hint">Marca los estudios y las revisitas que hiciste este día.</p>
      <div class="visit-kind" role="group" aria-label="Tipo de visita">
        <button type="button" aria-pressed={visitKind === 'study'} onclick={() => { visitKind = 'study'; visitQuery = ''; }}><BookOpen size={16} />Estudios <span class="tabular">{visitedStudies.length}</span></button>
        <button type="button" aria-pressed={visitKind === 'revisit'} onclick={() => { visitKind = 'revisit'; visitQuery = ''; }}><UsersRound size={16} />Revisitas <span class="tabular">{visitedRevisits.length}</span></button>
      </div>
      <label class="visit-search">
        <span class="sr-only">Buscar {visitKind === 'study' ? 'estudiantes' : 'revisitas'} por nombre</span>
        <Search size={17} aria-hidden="true" />
        <input class="field" type="search" bind:value={visitQuery} placeholder="Buscar por nombre…" autocomplete="off" disabled={loadingVisits} />
      </label>
      <div class="visit-options" aria-busy={loadingVisits}>
        {#if loadingVisits}
          <p class="visits-hint" role="status">Cargando contactos…</p>
        {:else if visitsError}
          <p class="form-error" role="alert">{visitsError}</p>
        {:else if availableVisits.length === 0}
          <p class="visits-hint">{visitKind === 'study' ? 'Aún no tienes estudios. Añade estudiantes en Estudios para seleccionarlos aquí.' : 'Aún no tienes revisitas. Añade personas en Revisitas para seleccionarlas aquí.'}</p>
        {:else if filteredVisits.length === 0}
          <p class="visits-hint" role="status">No hay coincidencias. Prueba con otro nombre.</p>
        {:else}
          {#each filteredVisits as person (person.id)}
            <label class="visit-option" class:selected={selectedIds.has(person.id)}>
              <input type="checkbox" checked={selectedIds.has(person.id)} onchange={() => toggleVisit(person, visitKind)} />
              <span>{person.name}</span>
            </label>
          {/each}
        {/if}
      </div>
      {#if selectedVisits.length > 0}
        <ul class="selected-visits" aria-label="Visitas seleccionadas">
          {#each selectedVisits as person (person.kind + person.id)}
            <li>
              <button type="button" onclick={() => toggleVisit(person, person.kind)} aria-label={`Quitar ${person.kind === 'study' ? 'estudio' : 'revisita'} de ${person.name}`}>
                {#if person.kind === 'study'}<BookOpen size={14} />{:else}<UsersRound size={14} />{/if}
                <span>{person.name}</span><X size={14} />
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    </fieldset>

    <label>
      <span class="field-label">Notas del día <span class="font-normal text-slate-500">(opcional)</span></span>
      <textarea class="field" bind:value={note} placeholder="¿Qué hiciste durante este tiempo?"></textarea>
    </label>

    {#if error}
      <p class="form-error" role="alert">{error}</p>
    {/if}
  </form>

  {#snippet footer()}
    {#if existing}
      <button class="btn btn-danger mr-auto" type="button" onclick={handleDelete}><Trash2 size={17} />Eliminar</button>
    {/if}
    <button class="btn btn-secondary" type="button" onclick={onClose}>Cancelar</button>
    <button class="btn btn-primary" type="submit" form="time-entry-form" disabled={saving || loadingVisits}>{saving ? 'Guardando…' : 'Guardar registro'}</button>
  {/snippet}
</Modal>

<style>
  .date-banner {
    display: flex;
    align-items: center;
    gap: 12px;
    border-radius: 14px;
    padding: 13px 14px;
    background: #f8fafc;
  }

  .date-icon {
    width: 40px;
    height: 40px;
    display: grid;
    flex: none;
    place-items: center;
    border-radius: 12px;
    color: #1e3a8a;
    background: #eff6ff;
  }

  .date-banner strong {
    display: block;
    margin-top: 2px;
    font-size: 14px;
    line-height: 20px;
  }

  .stepper {
    min-height: 48px;
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr) 44px;
    align-items: center;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    background: #fff;
  }

  .stepper button {
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    border: 0;
    border-radius: 9px;
    color: #1e3a8a;
    background: transparent;
  }

  .stepper button:hover {
    background: #f1f5f9;
  }

  .stepper input {
    width: 100%;
    min-width: 0;
    border: 0;
    outline: 0;
    color: #0f172a;
    background: transparent;
    font-size: 20px;
    font-weight: 700;
    text-align: center;
    font-variant-numeric: tabular-nums;
    appearance: textfield;
  }

  .stepper input::-webkit-inner-spin-button,
  .stepper input::-webkit-outer-spin-button {
    margin: 0;
    appearance: none;
  }

  .visits-fieldset {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  .visits-hint {
    margin: 0;
    color: #64748b;
    font-size: 12px;
    line-height: 18px;
  }

  .visit-kind {
    display: flex;
    gap: 4px;
    margin: 12px 0;
    border-radius: 12px;
    padding: 4px;
    background: #f1f5f9;
  }

  .visit-kind button {
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 44px;
    border: 0;
    border-radius: 9px;
    padding: 8px;
    color: #475569;
    background: transparent;
    font-size: 13px;
    font-weight: 600;
  }

  .visit-kind button[aria-pressed='true'] {
    color: #1e3a8a;
    background: #fff;
    box-shadow: 0 1px 3px rgb(15 23 42 / 0.08);
  }

  .visit-search {
    position: relative;
    display: block;
  }

  .visit-search :global(svg) {
    position: absolute;
    top: 16px;
    left: 13px;
    color: #64748b;
    pointer-events: none;
  }

  .visit-search input {
    padding-left: 38px;
  }

  .visit-options {
    max-height: 192px;
    overflow-y: auto;
    overscroll-behavior: contain;
    margin-top: 8px;
  }

  .visit-options > p {
    padding: 12px 0;
  }

  .visit-option {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 48px;
    border-radius: 8px;
    padding: 10px;
    color: #334155;
    font-size: 14px;
    line-height: 20px;
    overflow-wrap: anywhere;
    cursor: pointer;
  }

  .visit-option:hover {
    background: #f8fafc;
  }

  .visit-option.selected {
    color: #1e3a8a;
    background: #eff6ff;
  }

  .visit-option input {
    width: 18px;
    height: 18px;
    flex: none;
    accent-color: #1e3a8a;
  }

  .selected-visits {
    display: flex;
    gap: 6px;
    margin: 10px 0 0;
    padding: 0;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scrollbar-width: thin;
    list-style: none;
  }

  .selected-visits li {
    flex: none;
    max-width: 100%;
  }

  .selected-visits button {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 44px;
    max-width: 100%;
    border: 1px solid #dbeafe;
    border-radius: 10px;
    padding: 8px 10px;
    color: #1e3a8a;
    background: #eff6ff;
    font-size: 12px;
    text-align: left;
  }

  .selected-visits button:hover {
    background: #dbeafe;
  }

  .selected-visits span {
    overflow: hidden;
    min-width: 0;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .selected-visits :global(svg) {
    flex: none;
  }

  .form-error {
    border-radius: 10px;
    padding: 10px 12px;
    color: #991b1b;
    background: #fef2f2;
    font-size: 13px;
    line-height: 18px;
  }
</style>
