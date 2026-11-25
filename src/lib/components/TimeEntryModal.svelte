<script lang="ts">
  import { CalendarDays, Minus, Plus, Trash2 } from '@lucide/svelte';
  import { deleteTimeEntry, makeId, saveTimeEntry } from '../db';
  import { formatLongDate, fromDateKey, totalMinutes } from '../dates';
  import { activeProfile, notify } from '../stores/app';
  import type { TimeEntry } from '../types';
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
  let publications = $state(0);
  let videos = $state(0);
  let note = $state('');
  let error = $state('');
  let saving = $state(false);

  $effect(() => {
    if (!open) return;
    hours = existing?.hours ?? 0;
    minutes = existing?.minutes ?? 0;
    publications = existing?.publications ?? 0;
    videos = existing?.videos ?? 0;
    note = existing?.note ?? '';
    error = '';
    saving = false;
  });

  function clamp(value: number, min: number, max: number) {
    return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
  }

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    const profile = $activeProfile;
    if (!profile || saving) return;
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
      publications: clamp(publications, 0, 999),
      videos: clamp(videos, 0, 999),
      note: note.trim()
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

    <div class="grid grid-cols-2 gap-3">
      <label>
        <span class="field-label">Publicaciones</span>
        <input class="field tabular" type="number" min="0" max="999" bind:value={publications} />
      </label>
      <label>
        <span class="field-label">Vídeos</span>
        <input class="field tabular" type="number" min="0" max="999" bind:value={videos} />
      </label>
    </div>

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
    <button class="btn btn-primary" type="submit" form="time-entry-form" disabled={saving}>{saving ? 'Guardando…' : 'Guardar registro'}</button>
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

  .form-error {
    border-radius: 10px;
    padding: 10px 12px;
    color: #991b1b;
    background: #fef2f2;
    font-size: 13px;
    line-height: 18px;
  }
</style>
