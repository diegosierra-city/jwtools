<script lang="ts">
  import { BookOpen, BookOpenCheck, CalendarClock, Clock3, GraduationCap, Pencil, Play, Plus, Search, Trash2, UserRoundPlus, X } from '@lucide/svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { untrack } from 'svelte';
  import { page } from '$app/state';
  import { deleteStudy, listStudies, listStudySessions, makeId, saveStudy, saveStudySession } from '../../lib/db';
  import { dateTimeLocalValue, formatDateTime, formatShortDate, initials, minutesToLabel, monthKey, toDateKey } from '../../lib/dates';
  import { activeProfile, notify } from '../../lib/stores/app';
  import type { Study, StudySession } from '../../lib/types';
  import EmptyState from '../../lib/components/EmptyState.svelte';
  import Modal from '../../lib/components/Modal.svelte';

  let studies = $state<Study[]>([]);
  let sessions = $state<StudySession[]>([]);
  let query = $state('');
  let formOpen = $state(false);
  let editing = $state<Study | null>(null);
  let sessionOpen = $state(false);
  let sessioning = $state<Study | null>(null);
  let formError = $state('');

  let form = $state({ name: '', status: 'Activo', schedule: '', publication: '', lesson: '', section: '', nextSession: '', note: '' });
  let sessionForm = $state({ date: '', duration: 45, lesson: '', publication: '', note: '', nextSession: '' });

  let loadGeneration = 0;
  let loadedProfileId = $state<string | null>(null);

  $effect(() => {
    const profile = $activeProfile;
    const generation = ++loadGeneration;
    loadedProfileId = null;
    studies = [];
    sessions = [];
    formOpen = false;
    sessionOpen = false;
    editing = null;
    sessioning = null;
    if (!profile) return;
    void load(profile.id, generation);
    return () => { loadGeneration += 1; };
  });

  $effect(() => {
    const personId = page.url.searchParams.get('person');
    const profileId = $activeProfile?.id;
    if (!personId || !profileId || loadedProfileId !== profileId) return;
    untrack(() => {
      const study = studies.find((item) => item.id === personId);
      if (!study) return;
      openEditor(study);
      void goto(resolve('/estudios'), { replaceState: true });
    });
  });

  async function load(profileId: string, generation = loadGeneration) {
    const [loadedStudies, loadedSessions] = await Promise.all([listStudies(profileId), listStudySessions(profileId)]);
    if (generation !== loadGeneration || $activeProfile?.id !== profileId) return;
    studies = loadedStudies.sort((a, b) => a.name.localeCompare(b.name));
    sessions = loadedSessions.sort((a, b) => b.date.localeCompare(a.date));
    loadedProfileId = profileId;
  }

  const filtered = $derived.by(() => {
    const normalized = query.trim().toLowerCase();
    return studies.filter((study) => !normalized || `${study.name} ${study.publication} ${study.lesson} ${study.schedule} ${study.status}`.toLowerCase().includes(normalized));
  });

  const currentMonth = $derived(monthKey(new Date()));
  const monthSessions = $derived(sessions.filter((session) => toDateKey(new Date(session.date)).startsWith(currentMonth)));
  const activeCount = $derived(studies.filter((study) => study.status !== 'Pausado').length);
  const monthMinutes = $derived(monthSessions.reduce((sum, session) => sum + session.durationMinutes, 0));

  function openNew() {
    editing = null;
    form = { name: '', status: 'Activo', schedule: '', publication: '', lesson: '', section: '', nextSession: '', note: '' };
    formError = '';
    formOpen = true;
  }

  function openEditor(study: Study) {
    editing = study;
    form = {
      name: study.name,
      status: study.status,
      schedule: study.schedule,
      publication: study.publication,
      lesson: study.lesson,
      section: study.section,
      nextSession: study.nextSession ? dateTimeLocalValue(new Date(study.nextSession)) : '',
      note: study.note
    };
    formError = '';
    formOpen = true;
  }

  async function saveStudyForm(event: SubmitEvent) {
    event.preventDefault();
    if (!$activeProfile) return;
    if (!form.name.trim()) {
      formError = 'Escribe el nombre de la persona o familia.';
      return;
    }
    const study: Study = {
      id: editing?.id ?? makeId(),
      profileId: $activeProfile.id,
      name: form.name.trim(),
      status: form.status.trim() || 'Activo',
      schedule: form.schedule.trim(),
      publication: form.publication.trim(),
      lesson: form.lesson.trim(),
      section: form.section.trim(),
      note: form.note.trim(),
      nextSession: form.nextSession ? new Date(form.nextSession).toISOString() : null,
      createdAt: editing?.createdAt ?? new Date().toISOString()
    };
    await saveStudy(study);
    formOpen = false;
    notify(editing ? 'Estudio actualizado.' : 'Estudio añadido.');
    await load($activeProfile.id);
  }

  async function removeStudy() {
    if (!editing || !window.confirm(`¿Eliminar el estudio de ${editing.name} y sus sesiones?`)) return;
    await deleteStudy(editing.id);
    formOpen = false;
    notify('Estudio eliminado.', 'info');
    await load($activeProfile!.id);
  }

  function openSession(study: Study) {
    sessioning = study;
    const now = new Date();
    sessionForm = {
      date: dateTimeLocalValue(now),
      duration: 45,
      lesson: study.lesson,
      publication: study.publication,
      note: '',
      nextSession: study.nextSession ? dateTimeLocalValue(new Date(study.nextSession)) : ''
    };
    sessionOpen = true;
  }

  async function saveSession(event: SubmitEvent) {
    event.preventDefault();
    if (!sessioning || !$activeProfile || !sessionForm.date) return;
    const session: StudySession = {
      id: makeId(),
      profileId: $activeProfile.id,
      studyId: sessioning.id,
      date: new Date(sessionForm.date).toISOString(),
      durationMinutes: Math.max(1, Math.min(600, Math.round(sessionForm.duration || 45))),
      lesson: sessionForm.lesson.trim(),
      note: sessionForm.note.trim()
    };
    await saveStudySession(session, {
      ...sessioning,
      publication: sessionForm.publication.trim(),
      lesson: sessionForm.lesson.trim(),
      note: sessionForm.note.trim() || sessioning.note,
      nextSession: sessionForm.nextSession ? new Date(sessionForm.nextSession).toISOString() : sessioning.nextSession
    });
    sessionOpen = false;
    notify('Sesión registrada.');
    await load($activeProfile.id);
  }

  function lastSession(studyId: string) {
    return sessions.find((session) => session.studyId === studyId);
  }

  function statusClass(status: string) {
    if (status === 'Constante') return 'badge-mint';
    if (status === 'Familiar') return 'badge-slate';
    if (status === 'Pausado') return 'badge-amber';
    return 'badge-blue';
  }
</script>

<div class="studies-page">
  <div class="page-intro">
    <div>
      <h1 class="page-heading">Estudios</h1>
      <p class="page-subtitle">Personas, lecciones y progreso de cada estudio.</p>
    </div>
    <button class="btn btn-primary" type="button" onclick={openNew}><UserRoundPlus size={18} /><span class="hidden sm:inline">Nuevo estudio</span><span class="sm:hidden">Nuevo</span></button>
  </div>

  <section class="metrics" aria-label="Resumen de estudios">
    <div class="metric card"><span class="metric-icon"><GraduationCap size={20} /></span><span><strong class="tabular">{activeCount}</strong><small>Estudios activos</small></span></div>
    <div class="metric card"><span class="metric-icon mint"><BookOpenCheck size={20} /></span><span><strong class="tabular">{monthSessions.length}</strong><small>Sesiones este mes</small></span></div>
    <div class="metric card"><span class="metric-icon slate"><Clock3 size={20} /></span><span><strong class="tabular">{minutesToLabel(monthMinutes)}</strong><small>Tiempo de estudio</small></span></div>
  </section>

  <label class="search-box">
    <Search size={19} />
    <span class="sr-only">Buscar estudios</span>
    <input type="search" bind:value={query} placeholder="Buscar por nombre, publicación o lección" />
    {#if query}<button class="icon-btn" type="button" aria-label="Limpiar búsqueda" onclick={() => (query = '')}><X size={17} /></button>{/if}
  </label>

  <div class="section-heading-row"><h2 class="section-heading">Mis estudios</h2><span class="count-label tabular">{filtered.length}</span></div>

  {#if studies.length === 0}
    <EmptyState title="Añade tu primer estudio" description="Guarda los datos de la persona o familia y registra cada sesión." actionLabel="Nuevo estudio" onAction={openNew} />
  {:else if filtered.length === 0}
    <EmptyState title="No encontramos coincidencias" description="Prueba con otro nombre, publicación o lección." actionLabel="Limpiar búsqueda" onAction={() => (query = '')} />
  {:else}
    <div class="study-list">
      {#each filtered as study (study.id)}
        {@const last = lastSession(study.id)}
        <article class="study-card card">
          <header class="study-header">
            <span class="study-avatar">{initials(study.name)}</span>
            <div class="study-title"><h2>{study.name}</h2><p><CalendarClock size={13} />{study.schedule || 'Sin horario'}</p></div>
            <span class="badge {statusClass(study.status)}"><span class="badge-dot"></span>{study.status}</span>
            <button class="icon-btn edit-button" type="button" aria-label={`Editar estudio de ${study.name}`} onclick={() => openEditor(study)}><Pencil size={17} /></button>
          </header>

          {#if study.publication || study.lesson}
            <div class="lesson-block"><span class="lesson-icon"><BookOpen size={19} /></span><div><strong>{study.publication || 'Publicación sin definir'}</strong><small>{study.lesson ? `Lección ${study.lesson}` : 'Sin lección'}{study.section ? ` · ${study.section}` : ''}</small></div></div>
          {/if}

          {#if study.note}<p class="study-note">{study.note}</p>{/if}

          <div class="study-footer">
            <span class="last-session"><small>Última sesión</small><strong>{last ? formatShortDate(last.date) : 'Aún no hay sesiones'}</strong></span>
            <div class="study-actions">
              <button class="icon-btn delete-button" type="button" aria-label={`Eliminar estudio de ${study.name}`} onclick={async () => { if (window.confirm(`¿Eliminar el estudio de ${study.name} y sus sesiones?`)) { await deleteStudy(study.id); notify('Estudio eliminado.', 'info'); await load($activeProfile!.id); } }}><Trash2 size={17} /></button>
              <button class="btn btn-primary" type="button" onclick={() => openSession(study)}><Play size={16} fill="currentColor" />Iniciar sesión</button>
            </div>
          </div>
        </article>
      {/each}
    </div>
  {/if}

  <div class="sync-note"><span class="sync-icon"><BookOpenCheck size={20} /></span><p>Registra cada sesión para mantener actualizadas las lecciones y el progreso mensual.</p></div>
</div>

<Modal open={formOpen} title={editing ? 'Editar estudio' : 'Nuevo estudio'} onClose={() => (formOpen = false)}>
  <form id="study-form" class="space-y-4" onsubmit={saveStudyForm}>
    <label><span class="field-label">Nombre o familia</span><input class="field" bind:value={form.name} placeholder="Ej. Marcos Delgado" maxlength="100" required /></label>
    <div class="grid gap-4 sm:grid-cols-2">
      <label><span class="field-label">Estado</span><select class="field" bind:value={form.status}><option>Activo</option><option>Constante</option><option>Familiar</option><option>Pausado</option></select></label>
      <label><span class="field-label">Horario</span><input class="field" bind:value={form.schedule} placeholder="Miércoles · 18:30" /></label>
    </div>
    <div class="grid gap-4 sm:grid-cols-2">
      <label><span class="field-label">Publicación</span><input class="field" bind:value={form.publication} placeholder="Disfrute de la vida" /></label>
      <label><span class="field-label">Lección</span><input class="field" bind:value={form.lesson} placeholder="14" /></label>
    </div>
    <div class="grid gap-4 sm:grid-cols-2">
      <label><span class="field-label">Sección</span><input class="field" bind:value={form.section} placeholder="Sec. 2" /></label>
      <label><span class="field-label">Próxima sesión</span><input class="field" type="datetime-local" bind:value={form.nextSession} /></label>
    </div>
    <label><span class="field-label">Notas</span><textarea class="field" bind:value={form.note} placeholder="Objetivos, preguntas o seguimiento"></textarea></label>
    {#if formError}<p class="form-error" role="alert">{formError}</p>{/if}
  </form>
  {#snippet footer()}
    {#if editing}<button class="btn btn-danger mr-auto" type="button" onclick={removeStudy}><Trash2 size={17} />Eliminar</button>{/if}
    <button class="btn btn-secondary" type="button" onclick={() => (formOpen = false)}>Cancelar</button>
    <button class="btn btn-primary" type="submit" form="study-form">Guardar</button>
  {/snippet}
</Modal>

<Modal open={sessionOpen} title="Registrar sesión" onClose={() => (sessionOpen = false)}>
  <form id="session-form" class="space-y-4" onsubmit={saveSession}>
    <div class="session-person"><span class="study-avatar">{sessioning ? initials(sessioning.name) : ''}</span><div><strong>{sessioning?.name}</strong><small>{sessioning?.schedule || 'Sin horario'}</small></div></div>
    <div class="grid gap-4 sm:grid-cols-2">
      <label><span class="field-label">Fecha y hora</span><input class="field" type="datetime-local" bind:value={sessionForm.date} required /></label>
      <label><span class="field-label">Duración (minutos)</span><input class="field tabular" type="number" min="1" max="600" bind:value={sessionForm.duration} required /></label>
    </div>
    <div class="grid gap-4 sm:grid-cols-2">
      <label><span class="field-label">Publicación</span><input class="field" bind:value={sessionForm.publication} /></label>
      <label><span class="field-label">Lección</span><input class="field" bind:value={sessionForm.lesson} /></label>
    </div>
    <label><span class="field-label">Notas de la sesión</span><textarea class="field" bind:value={sessionForm.note} placeholder="Qué se trató y qué sigue"></textarea></label>
    <label><span class="field-label">Próxima sesión</span><input class="field" type="datetime-local" bind:value={sessionForm.nextSession} /></label>
  </form>
  {#snippet footer()}
    <button class="btn btn-secondary" type="button" onclick={() => (sessionOpen = false)}>Cancelar</button>
    <button class="btn btn-primary" type="submit" form="session-form"><Play size={16} />Guardar sesión</button>
  {/snippet}
</Modal>

<style>
  .studies-page {
    display: grid;
    gap: 18px;
  }

  .page-intro,
  .section-heading-row,
  .study-header,
  .study-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .metrics {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 9px;
  }

  .metric {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 13px;
  }

  .metric-icon {
    width: 36px;
    height: 36px;
    display: grid;
    place-items: center;
    border-radius: 11px;
    color: #2563eb;
    background: #eff6ff;
  }

  .metric-icon.mint {
    color: #0f766e;
    background: #f0fdfa;
  }

  .metric-icon.slate {
    color: #475569;
    background: #f1f5f9;
  }

  .metric strong,
  .metric small {
    display: block;
  }

  .metric strong {
    overflow: hidden;
    font-size: 19px;
    line-height: 25px;
    letter-spacing: -0.02em;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .metric small {
    margin-top: 3px;
    color: #64748b;
    font-size: 9px;
    line-height: 13px;
  }

  .search-box {
    min-height: 50px;
    display: flex;
    align-items: center;
    gap: 10px;
    border: 1px solid #e2e8f0;
    border-radius: 14px;
    padding: 3px 5px 3px 14px;
    color: #64748b;
    background: #fff;
  }

  .search-box:focus-within {
    border-color: #2563eb;
    box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12);
  }

  .search-box input {
    width: 100%;
    min-width: 0;
    border: 0;
    outline: 0;
    color: #0f172a;
    background: transparent;
    font-size: 14px;
  }

  .count-label {
    color: #64748b;
    font-size: 12px;
  }

  .study-list {
    display: grid;
    gap: 14px;
  }

  .study-card {
    padding: 16px;
  }

  .study-header {
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr) auto 44px;
    justify-content: initial;
  }

  .study-avatar {
    width: 44px;
    height: 44px;
    display: grid;
    flex: none;
    place-items: center;
    border-radius: 50%;
    color: #1e3a8a;
    background: #eef2ff;
    font-size: 13px;
    font-weight: 700;
  }

  .study-title {
    min-width: 0;
  }

  .study-title h2 {
    margin: 0;
    overflow: hidden;
    font-size: 16px;
    line-height: 22px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .study-title p {
    display: flex;
    align-items: center;
    gap: 4px;
    margin: 4px 0 0;
    color: #64748b;
    font-size: 11px;
    line-height: 16px;
  }

  .badge-dot {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: currentColor;
  }

  .edit-button {
    color: #64748b;
  }

  .lesson-block {
    display: flex;
    align-items: center;
    gap: 11px;
    margin-top: 15px;
    border-radius: 12px;
    padding: 11px 12px;
    color: #1e3a8a;
    background: #f8fafc;
  }

  .lesson-icon {
    flex: none;
  }

  .lesson-block strong,
  .lesson-block small {
    display: block;
  }

  .lesson-block strong {
    color: #334155;
    font-size: 13px;
    line-height: 18px;
    font-weight: 600;
  }

  .lesson-block small {
    margin-top: 2px;
    color: #64748b;
    font-size: 11px;
    line-height: 16px;
  }

  .study-note {
    display: -webkit-box;
    margin: 11px 0 0;
    overflow: hidden;
    color: #64748b;
    font-size: 12px;
    line-height: 18px;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }

  .study-footer {
    margin-top: 15px;
  }

  .last-session small,
  .last-session strong {
    display: block;
  }

  .last-session small {
    color: #64748b;
    font-size: 9px;
    line-height: 13px;
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }

  .last-session strong {
    margin-top: 3px;
    color: #475569;
    font-size: 11px;
    line-height: 16px;
    font-weight: 600;
  }

  .study-actions {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .delete-button {
    color: #94a3b8;
  }

  .delete-button:hover {
    color: #b91c1c;
    background: #fef2f2;
  }

  .study-actions .btn {
    min-height: 44px;
    padding: 9px 12px;
    font-size: 12px;
  }

  .sync-note {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    border-radius: 14px;
    padding: 14px;
    color: #115e59;
    background: #f0fdfa;
  }

  .sync-icon {
    flex: none;
  }

  .sync-note p {
    margin: 0;
    color: #115e59;
    font-size: 12px;
    line-height: 18px;
  }

  .session-person {
    display: flex;
    align-items: center;
    gap: 12px;
    border-radius: 14px;
    padding: 12px;
    background: #f8fafc;
  }

  .session-person strong,
  .session-person small {
    display: block;
  }

  .session-person strong {
    font-size: 14px;
  }

  .session-person small {
    margin-top: 2px;
    color: #64748b;
    font-size: 12px;
  }

  .form-error {
    border-radius: 10px;
    padding: 10px 12px;
    color: #991b1b;
    background: #fef2f2;
    font-size: 13px;
  }

  @media (min-width: 900px) {
    .study-list {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .metric {
      flex-direction: row;
      align-items: center;
    }
  }

  @media (max-width: 520px) {
    .study-header {
      grid-template-columns: 44px minmax(0, 1fr) 44px;
    }

    .study-header > .badge {
      grid-column: 2;
      justify-self: start;
      margin-top: -3px;
    }

    .edit-button {
      grid-column: 3;
      grid-row: 1;
    }

    .study-footer {
      align-items: flex-end;
    }

    .study-actions .btn {
      padding-inline: 10px;
    }
  }
</style>
