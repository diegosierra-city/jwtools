<script lang="ts">
  import { BookOpenText, CalendarClock, Check, Clock3, MapPin, NotebookPen, Phone, Plus, Search, Trash2, UserRoundPlus, X } from '@lucide/svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { untrack } from 'svelte';
  import { page } from '$app/state';
  import { db, deleteRevisit, listRevisits, makeId, saveRevisit } from '../../lib/db';
  import { dateTimeLocalValue, formatDateTime, formatShortDate, initials } from '../../lib/dates';
  import { activeProfile, notify } from '../../lib/stores/app';
  import type { Revisit, RevisitCategory } from '../../lib/types';
  import EmptyState from '../../lib/components/EmptyState.svelte';
  import Modal from '../../lib/components/Modal.svelte';

  let categories = $state<RevisitCategory[]>([]);
  let categoryModalCategories = $state<RevisitCategory[]>([]);
  let revisits = $state<Revisit[]>([]);
  let query = $state('');
  let selectedCategory = $state('all');
  let formOpen = $state(false);
  let editing = $state<Revisit | null>(null);
  let categoryOpen = $state(false);
  let visitOpen = $state(false);
  let visiting = $state<Revisit | null>(null);
  let categoryName = $state('');
  let categoryColor = $state('#2563EB');
  let formError = $state('');
  let visitError = $state('');

  let form = $state({ categoryId: '', name: '', phone: '', address: '', status: 'Interesado', topic: '', note: '', nextVisit: '' });
  let visitForm = $state({ date: '', topic: '', note: '', nextVisit: '' });

  const colors = ['#2563EB', '#0D9488', '#7C3AED', '#B45309', '#BE123C'];

  let loadGeneration = 0;
  let loadedProfileId = $state<string | null>(null);

  $effect(() => {
    const profile = $activeProfile;
    const generation = ++loadGeneration;
    loadedProfileId = null;
    categories = [];
    categoryModalCategories = [];
    revisits = [];
    selectedCategory = 'all';
    formOpen = false;
    categoryOpen = false;
    visitOpen = false;
    editing = null;
    visiting = null;
    if (!profile) return;
    void load(profile.id, generation);
    return () => { loadGeneration += 1; };
  });

  $effect(() => {
    const personId = page.url.searchParams.get('person');
    const profileId = $activeProfile?.id;
    if (!personId || !profileId || loadedProfileId !== profileId) return;
    untrack(() => {
      const person = revisits.find((revisit) => revisit.id === personId);
      if (!person) return;
      openEditor(person);
      void goto(resolve('/revisitas'), { replaceState: true });
    });
  });

  async function load(profileId: string, generation = loadGeneration) {
    const [loadedCategories, loadedRevisits] = await Promise.all([
      db.revisitCategories.where('profileId').equals(profileId).toArray(),
      listRevisits(profileId)
    ]);
    if (generation !== loadGeneration || $activeProfile?.id !== profileId) return;
    categories = loadedCategories.sort((a, b) => a.name.localeCompare(b.name));
    revisits = loadedRevisits.sort((a, b) => a.name.localeCompare(b.name));
    loadedProfileId = profileId;
    categoryModalCategories = [...categories];
    if (selectedCategory !== 'all' && !categories.some((category) => category.id === selectedCategory)) selectedCategory = 'all';
  }

  const filtered = $derived.by(() => {
    const normalized = query.trim().toLowerCase();
    return revisits.filter((revisit) => {
      const inCategory = selectedCategory === 'all' || revisit.categoryId === selectedCategory;
      const matches = !normalized || `${revisit.name} ${revisit.address} ${revisit.topic} ${revisit.note} ${revisit.status}`.toLowerCase().includes(normalized);
      return inCategory && matches;
    });
  });

  function openNew() {
    if (categories.length === 0) {
      categoryOpen = true;
      notify('Crea primero una categoría para esta revisita.', 'info');
      return;
    }
    editing = null;
    form = { categoryId: categories[0].id, name: '', phone: '', address: '', status: 'Interesado', topic: '', note: '', nextVisit: '' };
    formError = '';
    formOpen = true;
  }

  function openEditor(revisit: Revisit) {
    editing = revisit;
    form = {
      categoryId: revisit.categoryId ?? categories[0]?.id ?? '',
      name: revisit.name,
      phone: revisit.phone,
      address: revisit.address,
      status: revisit.status,
      topic: revisit.topic,
      note: revisit.note,
      nextVisit: revisit.nextVisit ? dateTimeLocalValue(new Date(revisit.nextVisit)) : ''
    };
    formError = '';
    formOpen = true;
  }

  async function savePerson(event: SubmitEvent) {
    event.preventDefault();
    if (!$activeProfile) return;
    if (!form.name.trim()) {
      formError = 'Escribe el nombre de la persona.';
      return;
    }
    if (!form.categoryId) {
      formError = 'Selecciona una categoría.';
      return;
    }
    const revisit: Revisit = {
      id: editing?.id ?? makeId(),
      profileId: $activeProfile.id,
      categoryId: form.categoryId,
      name: form.name.trim(),
      phone: form.phone.trim(),
      address: form.address.trim(),
      status: form.status.trim() || 'Interesado',
      topic: form.topic.trim(),
      note: form.note.trim(),
      lastVisit: editing?.lastVisit ?? null,
      nextVisit: form.nextVisit ? new Date(form.nextVisit).toISOString() : null,
      createdAt: editing?.createdAt ?? new Date().toISOString()
    };
    await saveRevisit(revisit);
    formOpen = false;
    notify(editing ? 'Revisita actualizada.' : 'Persona añadida a Revisitas.');
    await load($activeProfile.id);
  }

  async function removePerson() {
    if (!editing || !window.confirm(`¿Eliminar a ${editing.name} de Revisitas?`)) return;
    await deleteRevisit(editing.id);
    formOpen = false;
    notify('Revisita eliminada.', 'info');
    await load($activeProfile!.id);
  }

  function openCategoryManager() {
    categoryModalCategories = [...categories];
    categoryName = '';
    categoryColor = colors[0];
    categoryOpen = true;
  }

  async function addCategory(event: SubmitEvent) {
    event.preventDefault();
    if (!$activeProfile || !categoryName.trim()) return;
    const category: RevisitCategory = { id: makeId(), profileId: $activeProfile.id, name: categoryName.trim(), color: categoryColor };
    await db.revisitCategories.add(category);
    categoryModalCategories = [...categoryModalCategories, category];
    categories = [...categories, category].sort((a, b) => a.name.localeCompare(b.name));
    categoryName = '';
    notify('Categoría creada.');
  }

  async function removeCategory(category: RevisitCategory) {
    const count = revisits.filter((revisit) => revisit.categoryId === category.id).length;
    if (count > 0) {
      notify(`Mueve las ${count} revisitas antes de eliminar esta categoría.`, 'error');
      return;
    }
    await db.revisitCategories.delete(category.id);
    categories = categories.filter((item) => item.id !== category.id);
    categoryModalCategories = categoryModalCategories.filter((item) => item.id !== category.id);
    notify('Categoría eliminada.', 'info');
  }

  function openVisit(revisit: Revisit) {
    visiting = revisit;
    const now = new Date();
    visitForm = { date: dateTimeLocalValue(now), topic: revisit.topic, note: '', nextVisit: '' };
    visitError = '';
    visitOpen = true;
  }

  async function saveVisit(event: SubmitEvent) {
    event.preventDefault();
    if (!visiting || !$activeProfile) return;
    if (!visitForm.date) {
      visitError = 'Indica cuándo fue la visita.';
      return;
    }
    const updated: Revisit = {
      ...visiting,
      topic: visitForm.topic.trim(),
      note: visitForm.note.trim() || visiting.note,
      lastVisit: new Date(visitForm.date).toISOString(),
      nextVisit: visitForm.nextVisit ? new Date(visitForm.nextVisit).toISOString() : visiting.nextVisit
    };
    await saveRevisit(updated);
    visitOpen = false;
    notify('Visita registrada.');
    await load($activeProfile.id);
  }

  function statusClass(status: string) {
    if (status === 'Estudio potencial') return 'badge-mint';
    if (status === 'Poblado norte') return 'badge-slate';
    return 'badge-blue';
  }

  function categoryFor(id: string | null) {
    return categories.find((category) => category.id === id);
  }
</script>

<div class="revisits-page">
  <div class="page-intro">
    <div>
      <h1 class="page-heading">Revisitas</h1>
      <p class="page-subtitle">Personas, temas y próximas visitas.</p>
    </div>
    <button class="btn btn-primary" type="button" onclick={openNew}><UserRoundPlus size={18} /><span class="hidden sm:inline">Nueva revisita</span><span class="sm:hidden">Nueva</span></button>
  </div>

  <label class="search-box">
    <Search size={19} />
    <span class="sr-only">Buscar personas, calles o notas</span>
    <input type="search" bind:value={query} placeholder="Buscar personas, calles o notas" />
    {#if query}<button class="icon-btn" type="button" aria-label="Limpiar búsqueda" onclick={() => (query = '')}><X size={17} /></button>{/if}
  </label>

  <div class="category-bar">
    <div class="scroll-row" role="group" aria-label="Filtrar por categoría">
      <button class="chip" type="button" aria-pressed={selectedCategory === 'all'} onclick={() => (selectedCategory = 'all')}>Todas <span class="chip-count tabular">{revisits.length}</span></button>
      {#each categories as category (category.id)}
        <button class="chip" type="button" aria-pressed={selectedCategory === category.id} onclick={() => (selectedCategory = category.id)}><span class="category-dot" style={`background:${category.color}`}></span>{category.name}<span class="chip-count tabular">{revisits.filter((revisit) => revisit.categoryId === category.id).length}</span></button>
      {/each}
    </div>
    <button class="icon-btn manage-categories" type="button" aria-label="Gestionar categorías" onclick={openCategoryManager}><Plus size={19} /></button>
  </div>

  {#if categories.length === 0}
    <EmptyState title="Crea tu primera categoría" description="Agrupa tus revisitas por interés, calle, población o como prefieras." actionLabel="Crear categoría" onAction={openCategoryManager} />
  {:else if filtered.length === 0}
    <EmptyState title={query ? 'No encontramos coincidencias' : 'No hay revisitas aquí'} description={query ? 'Prueba con otro nombre, dirección o nota.' : 'Añade una persona para empezar a organizar sus visitas.'} actionLabel={query ? 'Limpiar búsqueda' : 'Nueva revisita'} onAction={query ? () => (query = '') : openNew} />
  {:else}
    <div class="revisit-list">
      {#each filtered as revisit (revisit.id)}
        {@const category = categoryFor(revisit.categoryId)}
        <article class="revisit-card card">
          <header class="person-header">
            <span class="person-avatar" style={`background:${category?.color ?? '#2563EB'}14;color:${category?.color ?? '#2563EB'}`}>{initials(revisit.name)}</span>
            <div class="person-title"><h2>{revisit.name}</h2><p><span class="address-icon"><MapPin size={13} /></span>{revisit.address || 'Sin dirección'}</p></div>
            <span class="badge {statusClass(revisit.status)}">{revisit.status}</span>
          </header>

          <div class="visit-meta">
            <span><Clock3 size={15} /><span><small>Última</small><strong>{revisit.lastVisit ? formatShortDate(revisit.lastVisit) : 'Sin visitas'}</strong></span></span>
            <span class:next={Boolean(revisit.nextVisit)}><CalendarClock size={15} /><span><small>Próxima</small><strong>{revisit.nextVisit ? formatDateTime(revisit.nextVisit) : 'Por agendar'}</strong></span></span>
          </div>

          {#if revisit.topic || revisit.note}
            <div class="topic-block"><span class="topic-icon"><BookOpenText size={17} /></span><p>{revisit.topic || revisit.note}</p></div>
          {/if}

          <footer class="person-actions">
            <div class="utility-actions">
              {#if revisit.phone}<a class="icon-btn" href={`tel:${revisit.phone}`} aria-label={`Llamar a ${revisit.name}`}><Phone size={18} /></a>{:else}<button class="icon-btn" type="button" disabled aria-label="Sin teléfono"><Phone size={18} /></button>{/if}
              <a class="icon-btn" href={resolve(`/mapa?person=${revisit.id}`)} aria-label={`Ver ${revisit.name} en el mapa`}><MapPin size={18} /></a>
              <button class="icon-btn" type="button" aria-label={`Editar notas de ${revisit.name}`} onclick={() => openEditor(revisit)}><NotebookPen size={18} /></button>
            </div>
            <button class="btn btn-primary" type="button" onclick={() => openVisit(revisit)}><Check size={17} />Registrar visita</button>
          </footer>
        </article>
      {/each}
    </div>
  {/if}
</div>

<Modal open={formOpen} title={editing ? 'Editar revisita' : 'Nueva revisita'} onClose={() => (formOpen = false)}>
  <form id="revisit-form" class="space-y-4" onsubmit={savePerson}>
    <div class="grid gap-4 sm:grid-cols-2">
      <label><span class="field-label">Nombre</span><input class="field" bind:value={form.name} placeholder="Nombre y apellido" maxlength="100" required /></label>
      <label><span class="field-label">Categoría</span><select class="field" bind:value={form.categoryId} required>{#each categories as category (category.id)}<option value={category.id}>{category.name}</option>{/each}</select></label>
    </div>
    <div class="grid gap-4 sm:grid-cols-2">
      <label><span class="field-label">Teléfono <span class="font-normal text-slate-500">(opcional)</span></span><input class="field" type="tel" bind:value={form.phone} placeholder="600 000 000" /></label>
      <label><span class="field-label">Estado</span><input class="field" bind:value={form.status} placeholder="Interesado" list="revisit-statuses" /><datalist id="revisit-statuses"><option value="Interesado"></option><option value="Calle Principal"></option><option value="Poblado Norte"></option><option value="Estudio Potencial"></option></datalist></label>
    </div>
    <label><span class="field-label">Dirección</span><input class="field" bind:value={form.address} placeholder="Calle, número, ciudad" /></label>
    <label><span class="field-label">Tema o última conversación</span><input class="field" bind:value={form.topic} placeholder="¿De qué hablaron?" /></label>
    <label><span class="field-label">Próxima visita</span><input class="field" type="datetime-local" bind:value={form.nextVisit} /></label>
    <label><span class="field-label">Notas</span><textarea class="field" bind:value={form.note} placeholder="Preferencias, horarios o detalles importantes"></textarea></label>
    {#if formError}<p class="form-error" role="alert">{formError}</p>{/if}
  </form>
  {#snippet footer()}
    {#if editing}<button class="btn btn-danger mr-auto" type="button" onclick={removePerson}><Trash2 size={17} />Eliminar</button>{/if}
    <button class="btn btn-secondary" type="button" onclick={() => (formOpen = false)}>Cancelar</button>
    <button class="btn btn-primary" type="submit" form="revisit-form">Guardar</button>
  {/snippet}
</Modal>

<Modal open={categoryOpen} title="Categorías de revisitas" onClose={() => (categoryOpen = false)}>
  <form class="inline-form" onsubmit={addCategory}>
    <label class="sr-only" for="category-name">Nombre de la categoría</label>
    <input id="category-name" class="field" bind:value={categoryName} placeholder="Ej. Interesados" maxlength="50" required />
    <button class="btn btn-primary" type="submit"><Plus size={17} />Crear</button>
  </form>
  <div class="color-picker" role="group" aria-label="Color de la categoría">
    {#each colors as color (color)}<button type="button" style={`background:${color}`} class:selected={categoryColor === color} aria-label={`Color ${color}`} aria-pressed={categoryColor === color} onclick={() => (categoryColor = color)}>{#if categoryColor === color}<Check size={15} />{/if}</button>{/each}
  </div>
  {#if categoryModalCategories.length > 0}
    <div class="category-list">
      {#each categoryModalCategories as category (category.id)}
        <div class="category-row"><span class="category-dot" style={`background:${category.color}`}></span><strong>{category.name}</strong><small class="tabular">{revisits.filter((revisit) => revisit.categoryId === category.id).length}</small><button class="icon-btn" type="button" aria-label={`Eliminar categoría ${category.name}`} onclick={() => void removeCategory(category)}><Trash2 size={16} /></button></div>
      {/each}
    </div>
  {:else}
    <p class="empty-categories">Aún no hay categorías. Crea la primera arriba.</p>
  {/if}
</Modal>

<Modal open={visitOpen} title="Registrar visita" onClose={() => (visitOpen = false)}>
  <form id="visit-form" class="space-y-4" onsubmit={saveVisit}>
    <div class="visit-person"><span class="person-avatar">{visiting ? initials(visiting.name) : ''}</span><div><strong>{visiting?.name}</strong><small>{visiting?.address}</small></div></div>
    <label><span class="field-label">Fecha y hora</span><input class="field" type="datetime-local" bind:value={visitForm.date} required /></label>
    <label><span class="field-label">Tema tratado</span><input class="field" bind:value={visitForm.topic} placeholder="Tema de la conversación" /></label>
    <label><span class="field-label">Notas de la visita</span><textarea class="field" bind:value={visitForm.note} placeholder="Seguimiento, preguntas o acuerdos"></textarea></label>
    <label><span class="field-label">Próxima visita <span class="font-normal text-slate-500">(opcional)</span></span><input class="field" type="datetime-local" bind:value={visitForm.nextVisit} /></label>
    {#if visitError}<p class="form-error" role="alert">{visitError}</p>{/if}
  </form>
  {#snippet footer()}
    <button class="btn btn-secondary" type="button" onclick={() => (visitOpen = false)}>Cancelar</button>
    <button class="btn btn-primary" type="submit" form="visit-form"><Check size={17} />Guardar visita</button>
  {/snippet}
</Modal>

<style>
  .revisits-page {
    display: grid;
    gap: 18px;
  }

  .page-intro {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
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
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.03);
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

  .search-box input::placeholder {
    color: #64748b;
  }

  .category-bar {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .category-bar .scroll-row {
    flex: 1;
    min-width: 0;
  }

  .chip-count {
    display: inline-grid;
    min-width: 20px;
    height: 20px;
    place-items: center;
    border-radius: 999px;
    padding: 0 5px;
    color: #475569;
    background: #f1f5f9;
    font-size: 10px;
  }

  .chip[aria-pressed="true"] .chip-count {
    color: #fff;
    background: rgba(255, 255, 255, 0.18);
  }

  .category-dot {
    width: 8px;
    height: 8px;
    flex: none;
    border-radius: 50%;
  }

  .manage-categories {
    border-color: #e2e8f0;
    background: #fff;
  }

  .revisit-list {
    display: grid;
    gap: 14px;
  }

  .revisit-card {
    padding: 16px;
  }

  .person-header {
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr) auto;
    align-items: center;
    gap: 11px;
  }

  .person-avatar {
    width: 44px;
    height: 44px;
    display: grid;
    flex: none;
    place-items: center;
    border-radius: 50%;
    color: #1e3a8a;
    background: #eff6ff;
    font-size: 13px;
    font-weight: 700;
  }

  .person-title {
    min-width: 0;
  }

  .person-title h2 {
    margin: 0;
    overflow: hidden;
    font-size: 16px;
    line-height: 22px;
    font-weight: 600;
    letter-spacing: -0.01em;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .person-title p {
    display: flex;
    align-items: center;
    gap: 4px;
    margin: 4px 0 0;
    overflow: hidden;
    color: #64748b;
    font-size: 11px;
    line-height: 16px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .address-icon {
    flex: none;
  }

  .visit-meta {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    margin-top: 15px;
  }

  .visit-meta > span {
    display: flex;
    align-items: center;
    gap: 8px;
    border-radius: 11px;
    padding: 9px 10px;
    color: #64748b;
    background: #f8fafc;
  }

  .visit-meta > span.next {
    color: #1e3a8a;
    background: #eff6ff;
  }

  .visit-meta small,
  .visit-meta strong {
    display: block;
  }

  .visit-meta small {
    color: #64748b;
    font-size: 9px;
    line-height: 13px;
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }

  .visit-meta strong {
    margin-top: 2px;
    overflow: hidden;
    color: #334155;
    font-size: 11px;
    line-height: 15px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .visit-meta .next strong {
    color: #1e3a8a;
  }

  .topic-block {
    display: flex;
    align-items: flex-start;
    gap: 9px;
    margin-top: 12px;
    border-radius: 11px;
    padding: 10px 11px;
    color: #475569;
    background: #f8fafc;
  }

  .topic-icon {
    flex: none;
    margin-top: 1px;
    color: #1e3a8a;
  }

  .topic-block p {
    display: -webkit-box;
    margin: 0;
    overflow: hidden;
    font-size: 12px;
    line-height: 18px;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }

  .person-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-top: 14px;
  }

  .utility-actions {
    display: flex;
    gap: 2px;
  }

  .utility-actions .icon-btn {
    width: 40px;
    height: 44px;
    color: #475569;
  }

  .person-actions .btn {
    min-height: 44px;
    padding: 9px 12px;
    font-size: 12px;
  }

  .inline-form {
    display: flex;
    align-items: flex-end;
    gap: 10px;
  }

  .inline-form .field {
    flex: 1;
  }

  .color-picker {
    display: flex;
    gap: 10px;
    margin-top: 16px;
  }

  .color-picker button {
    width: 36px;
    height: 36px;
    display: grid;
    place-items: center;
    border: 3px solid #fff;
    border-radius: 50%;
    color: #fff;
    box-shadow: 0 0 0 1px #e2e8f0;
  }

  .color-picker button.selected {
    box-shadow: 0 0 0 2px #0f172a;
  }

  .category-list {
    display: grid;
    gap: 4px;
    margin-top: 18px;
  }

  .category-row {
    min-height: 50px;
    display: flex;
    align-items: center;
    gap: 10px;
    border-bottom: 1px solid #f1f5f9;
  }

  .category-row strong {
    font-size: 14px;
    font-weight: 600;
  }

  .category-row small {
    margin-left: auto;
    color: #64748b;
    font-size: 12px;
  }

  .empty-categories {
    margin: 20px 0 0;
    color: #64748b;
    font-size: 13px;
    text-align: center;
  }

  .visit-person {
    display: flex;
    align-items: center;
    gap: 12px;
    border-radius: 14px;
    padding: 12px;
    background: #f8fafc;
  }

  .visit-person strong,
  .visit-person small {
    display: block;
  }

  .visit-person strong {
    font-size: 14px;
    line-height: 20px;
  }

  .visit-person small {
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
    .revisit-list {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 520px) {
    .person-header {
      grid-template-columns: 44px minmax(0, 1fr);
    }

    .person-header > .badge {
      grid-column: 2;
      justify-self: start;
      margin-top: -4px;
    }

    .inline-form {
      align-items: stretch;
      flex-direction: column;
    }
  }
</style>
