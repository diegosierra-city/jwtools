<script lang="ts">
  import { Check, Clipboard, Crosshair, Layers3, MapPin, Minus, Pencil, Plus, Search, Trash2, X } from '@lucide/svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { untrack } from 'svelte';
  import { page } from '$app/state';
  import { db, listRevisits, makeId } from '../../lib/db';
  import { initials } from '../../lib/dates';
  import { activeProfile, notify } from '../../lib/stores/app';
  import type { MapLocation, Revisit, Territory } from '../../lib/types';
  import EmptyState from '../../lib/components/EmptyState.svelte';
  import Modal from '../../lib/components/Modal.svelte';

  const colors = ['#2563EB', '#0D9488', '#7C3AED', '#B45309', '#BE123C'];
  let territories = $state<Territory[]>([]);
  let locations = $state<MapLocation[]>([]);
  let revisits = $state<Revisit[]>([]);
  let query = $state('');
  let selectedTerritory = $state('all');
  let selectedLocationId = $state<string | null>(null);
  let zoom = $state(1);
  let locationOpen = $state(false);
  let editingLocation = $state<MapLocation | null>(null);
  let territoryOpen = $state(false);
  let formError = $state('');

  let locationForm = $state({ territoryId: '', name: '', personName: '', address: '', type: 'Dirección' as MapLocation['type'], note: '' });
  let territoryForm = $state({ name: '', description: '', color: colors[0] });

  let loadGeneration = 0;
  let loadedProfileId = $state<string | null>(null);

  $effect(() => {
    const profile = $activeProfile;
    const generation = ++loadGeneration;
    loadedProfileId = null;
    territories = [];
    locations = [];
    revisits = [];
    selectedTerritory = 'all';
    selectedLocationId = null;
    locationOpen = false;
    territoryOpen = false;
    editingLocation = null;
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
      const existing = locations.find((location) => location.personName === person.name);
      if (existing) {
        selectedLocationId = existing.id;
      } else {
        openNewLocation({
          name: person.name,
          personName: person.name,
          address: person.address,
          type: 'Revisita',
          note: person.topic
        });
      }
      void goto(resolve('/mapa'), { replaceState: true });
    });
  });

  async function load(profileId: string, generation = loadGeneration) {
    const [loadedTerritories, loadedLocations, loadedRevisits] = await Promise.all([
      db.territories.where('profileId').equals(profileId).toArray(),
      db.locations.where('profileId').equals(profileId).toArray(),
      listRevisits(profileId)
    ]);
    if (generation !== loadGeneration || $activeProfile?.id !== profileId) return;
    territories = loadedTerritories.sort((a, b) => a.name.localeCompare(b.name));
    locations = loadedLocations.sort((a, b) => a.name.localeCompare(b.name));
    revisits = loadedRevisits;
    loadedProfileId = profileId;
    if (selectedTerritory !== 'all' && !territories.some((territory) => territory.id === selectedTerritory)) selectedTerritory = 'all';
    if (selectedLocationId && !locations.some((location) => location.id === selectedLocationId)) selectedLocationId = null;
  }

  const filtered = $derived.by(() => {
    const normalized = query.trim().toLowerCase();
    return locations.filter((location) => {
      const inTerritory = selectedTerritory === 'all' || location.territoryId === selectedTerritory;
      const matches = !normalized || `${location.name} ${location.personName} ${location.address} ${location.note}`.toLowerCase().includes(normalized);
      return inTerritory && matches;
    });
  });

  const selectedLocation = $derived(locations.find((location) => location.id === selectedLocationId) ?? null);

  function markerPosition(index: number) {
    return { left: `${16 + ((index * 29) % 68)}%`, top: `${18 + ((index * 37) % 62)}%` };
  }

  function territoryFor(id: string | null) {
    return territories.find((territory) => territory.id === id);
  }

  function openNewLocation(prefill?: Partial<typeof locationForm>) {
    editingLocation = null;
    locationForm = {
      territoryId: selectedTerritory === 'all' ? territories[0]?.id ?? '' : selectedTerritory,
      name: '',
      personName: '',
      address: '',
      type: 'Dirección',
      note: '',
      ...prefill
    };
    formError = '';
    locationOpen = true;
  }

  function openLocationEditor(location: MapLocation) {
    editingLocation = location;
    locationForm = {
      territoryId: location.territoryId ?? territories[0]?.id ?? '',
      name: location.name,
      personName: location.personName,
      address: location.address,
      type: location.type,
      note: location.note
    };
    formError = '';
    locationOpen = true;
  }

  async function saveLocation(event: SubmitEvent) {
    event.preventDefault();
    if (!$activeProfile) return;
    if (!locationForm.name.trim()) {
      formError = 'Escribe un nombre para la ubicación.';
      return;
    }
    const location: MapLocation = {
      id: editingLocation?.id ?? makeId(),
      profileId: $activeProfile.id,
      territoryId: locationForm.territoryId || null,
      name: locationForm.name.trim(),
      personName: locationForm.personName.trim(),
      address: locationForm.address.trim(),
      type: locationForm.type,
      note: locationForm.note.trim()
    };
    await db.locations.put(location);
    selectedLocationId = location.id;
    locationOpen = false;
    notify(editingLocation ? 'Ubicación actualizada.' : 'Ubicación añadida al mapa.');
    await load($activeProfile.id);
  }

  async function removeLocation() {
    if (!editingLocation || !window.confirm(`¿Eliminar “${editingLocation.name}” del mapa?`)) return;
    await db.locations.delete(editingLocation.id);
    locationOpen = false;
    if (selectedLocationId === editingLocation.id) selectedLocationId = null;
    notify('Ubicación eliminada.', 'info');
    await load($activeProfile!.id);
  }

  function openTerritoryManager() {
    territoryForm = { name: '', description: '', color: colors[0] };
    territoryOpen = true;
  }

  async function addTerritory(event: SubmitEvent) {
    event.preventDefault();
    if (!$activeProfile || !territoryForm.name.trim()) return;
    const territory: Territory = {
      id: makeId(),
      profileId: $activeProfile.id,
      name: territoryForm.name.trim(),
      description: territoryForm.description.trim(),
      color: territoryForm.color
    };
    await db.territories.add(territory);
    territories = [...territories, territory].sort((a, b) => a.name.localeCompare(b.name));
    territoryForm = { name: '', description: '', color: colors[0] };
    notify('Territorio creado.');
  }

  async function removeTerritory(territory: Territory) {
    const count = locations.filter((location) => location.territoryId === territory.id).length;
    if (count > 0) {
      notify(`Mueve las ${count} ubicaciones antes de eliminar este territorio.`, 'error');
      return;
    }
    await db.territories.delete(territory.id);
    territories = territories.filter((item) => item.id !== territory.id);
    if (selectedTerritory === territory.id) selectedTerritory = 'all';
    notify('Territorio eliminado.', 'info');
  }

  async function copyAddress() {
    if (!selectedLocation?.address) return;
    try {
      await navigator.clipboard.writeText(selectedLocation.address);
      notify('Dirección copiada.');
    } catch {
      notify('No se pudo copiar. Selecciona la dirección manualmente.', 'error');
    }
  }

  function typeClass(type: MapLocation['type']) {
    if (type === 'Estudio') return 'badge-mint';
    if (type === 'Revisita') return 'badge-blue';
    return 'badge-slate';
  }
</script>

<div class="map-page">
  <div class="page-intro">
    <div>
      <h1 class="page-heading">Mapa</h1>
      <p class="page-subtitle">Territorios y ubicaciones de tu trabajo.</p>
    </div>
    <button class="btn btn-primary" type="button" onclick={() => openNewLocation()}><Plus size={18} /><span class="hidden sm:inline">Nueva ubicación</span><span class="sm:hidden">Añadir</span></button>
  </div>

  <label class="search-box">
    <Search size={19} />
    <span class="sr-only">Buscar por nombre, calle o territorio</span>
    <input type="search" bind:value={query} placeholder="Buscar por nombre, calle o territorio" />
    {#if query}<button class="icon-btn" type="button" aria-label="Limpiar búsqueda" onclick={() => (query = '')}><X size={17} /></button>{/if}
  </label>

  <div class="category-bar">
    <div class="scroll-row" role="group" aria-label="Filtrar por territorio">
      <button class="chip" type="button" aria-pressed={selectedTerritory === 'all'} onclick={() => (selectedTerritory = 'all')}>Todos <span class="chip-count tabular">{locations.length}</span></button>
      {#each territories as territory (territory.id)}
        <button class="chip" type="button" aria-pressed={selectedTerritory === territory.id} onclick={() => (selectedTerritory = territory.id)}><span class="category-dot" style={`background:${territory.color}`}></span>{territory.name}<span class="chip-count tabular">{locations.filter((location) => location.territoryId === territory.id).length}</span></button>
      {/each}
    </div>
    <button class="icon-btn manage-categories" type="button" aria-label="Gestionar territorios" onclick={openTerritoryManager}><Layers3 size={18} /></button>
  </div>

  <section class="map-card card" aria-label="Mapa esquemático de ubicaciones">
    <div class="map-viewport">
      <div class="map-canvas" style={`transform:scale(${zoom})`}>
        <svg class="street-map" viewBox="0 0 800 520" preserveAspectRatio="none" aria-hidden="true">
          <rect width="800" height="520" fill="#EEF2F6" />
          <g fill="#E2E8F0">
            <rect x="28" y="24" width="172" height="106" rx="10" /><rect x="232" y="24" width="214" height="106" rx="10" /><rect x="478" y="24" width="292" height="106" rx="10" />
            <rect x="28" y="164" width="172" height="142" rx="10" /><rect x="232" y="164" width="214" height="142" rx="10" /><rect x="478" y="164" width="292" height="142" rx="10" />
            <rect x="28" y="340" width="172" height="154" rx="10" /><rect x="232" y="340" width="214" height="154" rx="10" /><rect x="478" y="340" width="292" height="154" rx="10" />
          </g>
          <g fill="none" stroke="#FFFFFF" stroke-width="22">
            <path d="M0 146H800M0 322H800M214 0V520M460 0V520" />
          </g>
          <g fill="none" stroke="#CBD5E1" stroke-width="2" stroke-dasharray="8 10">
            <path d="M0 146H800M0 322H800M214 0V520M460 0V520" />
          </g>
          <path d="M92 0C110 150 70 320 118 520" fill="none" stroke="#BAE6FD" stroke-width="18" opacity=".65" />
        </svg>

        {#each filtered as location, index (location.id)}
          <button class="map-marker" class:selected={selectedLocationId === location.id} class:study={location.type === 'Estudio'} style={`left:${markerPosition(index).left};top:${markerPosition(index).top};background:${territoryFor(location.territoryId)?.color ?? '#2563EB'}`} type="button" onclick={() => (selectedLocationId = location.id)} aria-label={`${location.name}, ${location.type}`} aria-pressed={selectedLocationId === location.id}>
            {#if location.personName}<span>{initials(location.personName)}</span>{:else}<MapPin size={18} />{/if}
          </button>
        {/each}

        {#if filtered.length === 0}
          <div class="map-empty"><MapPin size={26} /><strong>{locations.length === 0 ? 'Añade tu primera ubicación' : 'No hay coincidencias'}</strong><span>{locations.length === 0 ? 'Los puntos aparecerán aquí.' : 'Prueba con otro filtro o búsqueda.'}</span></div>
        {/if}
      </div>
      <div class="map-controls" aria-label="Controles del mapa">
        <button class="icon-btn" type="button" aria-label="Acercar" disabled={zoom >= 1.6} onclick={() => (zoom = Math.min(1.6, zoom + 0.2))}><Plus size={18} /></button>
        <button class="icon-btn" type="button" aria-label="Alejar" disabled={zoom <= 0.8} onclick={() => (zoom = Math.max(0.8, zoom - 0.2))}><Minus size={18} /></button>
        <button class="icon-btn" type="button" aria-label="Centrar primera ubicación" disabled={filtered.length === 0} onclick={() => (selectedLocationId = filtered[0]?.id ?? null)}><Crosshair size={18} /></button>
      </div>
      <span class="map-disclaimer">Plano esquemático · sin ubicación real</span>
    </div>

    {#if selectedLocation}
      <div class="location-detail">
        <div class="location-detail-header"><span class="location-pin" style={`background:${territoryFor(selectedLocation.territoryId)?.color ?? '#2563EB'}`}><MapPin size={20} /></span><div><span class="badge {typeClass(selectedLocation.type)}">{selectedLocation.type}</span><h2>{selectedLocation.name}</h2></div><button class="icon-btn" type="button" aria-label="Cerrar detalle" onclick={() => (selectedLocationId = null)}><X size={18} /></button></div>
        {#if selectedLocation.address}<p class="location-address"><span class="location-address-icon"><MapPin size={15} /></span>{selectedLocation.address}</p>{/if}
        {#if selectedLocation.note}<p class="location-note">{selectedLocation.note}</p>{/if}
        <div class="location-actions"><button class="btn btn-secondary" type="button" disabled={!selectedLocation.address} onclick={copyAddress}><Clipboard size={16} />Copiar dirección</button><button class="btn btn-primary" type="button" onclick={() => openLocationEditor(selectedLocation)}><Pencil size={16} />Editar</button></div>
      </div>
    {/if}
  </section>

  <section class="locations-section" aria-labelledby="locations-title">
    <div class="section-heading-row"><h2 id="locations-title" class="section-heading">Ubicaciones</h2><span class="count-label tabular">{filtered.length}</span></div>
    {#if filtered.length > 0}
      <div class="location-list card">
        {#each filtered as location (location.id)}
          <button class="location-row" type="button" onclick={() => { selectedLocationId = location.id; document.querySelector('.map-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }}>
            <span class="location-row-icon" style={`color:${territoryFor(location.territoryId)?.color ?? '#2563EB'};background:${territoryFor(location.territoryId)?.color ?? '#2563EB'}14`}><MapPin size={18} /></span>
            <span class="location-row-copy"><strong>{location.name}</strong><small>{location.address || territoryFor(location.territoryId)?.name || 'Sin dirección'}</small></span>
            <span class="badge {typeClass(location.type)}">{location.type}</span>
          </button>
        {/each}
      </div>
    {:else}
      <EmptyState title={locations.length === 0 ? 'Tu mapa está vacío' : 'No hay ubicaciones con estos filtros'} description={locations.length === 0 ? 'Crea un territorio y añade calles, personas o estudios.' : 'Cambia de territorio o limpia la búsqueda.'} actionLabel={locations.length === 0 ? 'Nueva ubicación' : 'Limpiar filtros'} onAction={locations.length === 0 ? () => openNewLocation() : () => { query = ''; selectedTerritory = 'all'; }} />
    {/if}
  </section>
</div>

<Modal open={locationOpen} title={editingLocation ? 'Editar ubicación' : 'Nueva ubicación'} onClose={() => (locationOpen = false)}>
  <form id="location-form" class="space-y-4" onsubmit={saveLocation}>
    <label><span class="field-label">Nombre de la ubicación</span><input class="field" bind:value={locationForm.name} placeholder="Ej. Av. San Martín 452" maxlength="100" required /></label>
    <label><span class="field-label">Persona asociada <span class="font-normal text-slate-500">(opcional)</span></span><input class="field" bind:value={locationForm.personName} placeholder="Nombre de la persona" list="map-people" /><datalist id="map-people">{#each revisits as revisit (revisit.id)}<option value={revisit.name}></option>{/each}</datalist></label>
    <label><span class="field-label">Dirección</span><input class="field" bind:value={locationForm.address} placeholder="Calle, número y ciudad" /></label>
    <div class="grid gap-4 sm:grid-cols-2">
      <label><span class="field-label">Tipo</span><select class="field" bind:value={locationForm.type}><option>Dirección</option><option>Revisita</option><option>Estudio</option></select></label>
      <label><span class="field-label">Territorio</span><select class="field" bind:value={locationForm.territoryId}><option value="">Sin territorio</option>{#each territories as territory (territory.id)}<option value={territory.id}>{territory.name}</option>{/each}</select></label>
    </div>
    <label><span class="field-label">Notas</span><textarea class="field" bind:value={locationForm.note} placeholder="Detalles del territorio o seguimiento"></textarea></label>
    {#if formError}<p class="form-error" role="alert">{formError}</p>{/if}
  </form>
  {#snippet footer()}
    {#if editingLocation}<button class="btn btn-danger mr-auto" type="button" onclick={removeLocation}><Trash2 size={17} />Eliminar</button>{/if}
    <button class="btn btn-secondary" type="button" onclick={() => (locationOpen = false)}>Cancelar</button>
    <button class="btn btn-primary" type="submit" form="location-form">Guardar</button>
  {/snippet}
</Modal>

<Modal open={territoryOpen} title="Territorios" onClose={() => (territoryOpen = false)}>
  <form class="space-y-4" onsubmit={addTerritory}>
    <label><span class="field-label">Nombre del territorio</span><input class="field" bind:value={territoryForm.name} placeholder="Ej. Territorio #14 · Centro" maxlength="70" required /></label>
    <label><span class="field-label">Descripción</span><input class="field" bind:value={territoryForm.description} placeholder="Calles o zona que comprende" /></label>
    <div class="color-picker" role="group" aria-label="Color del territorio">{#each colors as color (color)}<button type="button" style={`background:${color}`} class:selected={territoryForm.color === color} aria-label={`Color ${color}`} aria-pressed={territoryForm.color === color} onclick={() => (territoryForm.color = color)}>{#if territoryForm.color === color}<Check size={15} />{/if}</button>{/each}</div>
    <button class="btn btn-primary" type="submit"><Plus size={17} />Crear territorio</button>
  </form>
  {#if territories.length > 0}
    <div class="territory-list">{#each territories as territory (territory.id)}<div class="territory-row"><span class="category-dot" style={`background:${territory.color}`}></span><span><strong>{territory.name}</strong><small>{territory.description || 'Sin descripción'}</small></span><span class="count-label tabular">{locations.filter((location) => location.territoryId === territory.id).length}</span><button class="icon-btn" type="button" aria-label={`Eliminar territorio ${territory.name}`} onclick={() => void removeTerritory(territory)}><Trash2 size={16} /></button></div>{/each}</div>
  {/if}
</Modal>

<style>
  .map-page {
    display: grid;
    gap: 18px;
  }

  .page-intro,
  .section-heading-row,
  .location-detail-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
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

  .map-card {
    overflow: hidden;
  }

  .map-viewport {
    position: relative;
    height: 390px;
    overflow: hidden;
    background: #eef2f6;
  }

  .map-canvas {
    position: absolute;
    inset: 0;
    transform-origin: center;
    transition: transform 220ms ease-out;
  }

  .street-map {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .map-marker {
    position: absolute;
    z-index: 3;
    width: 42px;
    height: 42px;
    display: grid;
    place-items: center;
    transform: translate(-50%, -50%);
    border: 3px solid #fff;
    border-radius: 50% 50% 50% 12px;
    rotate: -45deg;
    color: #fff;
    box-shadow: 0 8px 18px -6px rgba(15, 23, 42, 0.35);
    font-size: 11px;
    font-weight: 700;
    transition: scale 160ms ease-out, box-shadow 160ms ease-out;
  }

  .map-marker > * {
    rotate: 45deg;
  }

  .map-marker.selected {
    z-index: 4;
    scale: 1.16;
    box-shadow: 0 0 0 5px rgba(37, 99, 235, 0.2), 0 10px 22px -6px rgba(15, 23, 42, 0.4);
  }

  .map-controls {
    position: absolute;
    top: 14px;
    right: 14px;
    z-index: 5;
    display: grid;
    overflow: hidden;
    border: 1px solid #e2e8f0;
    border-radius: 13px;
    background: #fff;
    box-shadow: 0 8px 20px -8px rgba(15, 23, 42, 0.22);
  }

  .map-controls .icon-btn {
    border-radius: 0;
  }

  .map-controls .icon-btn + .icon-btn {
    border-top: 1px solid #f1f5f9;
  }

  .map-disclaimer {
    position: absolute;
    left: 12px;
    bottom: 12px;
    z-index: 5;
    border-radius: 999px;
    padding: 6px 9px;
    color: #475569;
    background: rgba(255, 255, 255, 0.92);
    font-size: 9px;
    font-weight: 600;
  }

  .map-empty {
    position: absolute;
    top: 50%;
    left: 50%;
    z-index: 2;
    width: min(80%, 300px);
    display: flex;
    flex-direction: column;
    align-items: center;
    transform: translate(-50%, -50%);
    border: 1px solid #e2e8f0;
    border-radius: 16px;
    padding: 20px;
    color: #1e3a8a;
    background: rgba(255, 255, 255, 0.94);
    text-align: center;
    box-shadow: 0 10px 24px -12px rgba(15, 23, 42, 0.2);
  }

  .map-empty strong {
    margin-top: 10px;
    font-size: 14px;
  }

  .map-empty span {
    margin-top: 4px;
    color: #64748b;
    font-size: 11px;
  }

  .location-detail {
    border-top: 1px solid #e2e8f0;
    padding: 16px;
    background: #fff;
  }

  .location-detail-header {
    justify-content: flex-start;
  }

  .location-detail-header > div {
    min-width: 0;
    flex: 1;
  }

  .location-detail-header h2 {
    margin: 5px 0 0;
    overflow: hidden;
    font-size: 17px;
    line-height: 23px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .location-pin {
    width: 44px;
    height: 44px;
    display: grid;
    flex: none;
    place-items: center;
    border-radius: 14px;
    color: #fff;
  }

  .location-address {
    display: flex;
    align-items: flex-start;
    gap: 7px;
    margin: 13px 0 0;
    color: #475569;
    font-size: 13px;
    line-height: 19px;
  }

  .location-address-icon {
    flex: none;
    margin-top: 2px;
    color: #64748b;
  }

  .location-note {
    margin: 9px 0 0;
    color: #64748b;
    font-size: 12px;
    line-height: 18px;
  }

  .location-actions {
    display: flex;
    gap: 9px;
    margin-top: 14px;
  }

  .location-actions .btn {
    flex: 1;
    padding-inline: 10px;
    font-size: 12px;
  }

  .count-label {
    color: #64748b;
    font-size: 12px;
  }

  .location-list {
    overflow: hidden;
    padding: 0 15px;
  }

  .location-row {
    width: 100%;
    min-height: 70px;
    display: grid;
    grid-template-columns: 38px minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
    border: 0;
    padding: 10px 0;
    color: #0f172a;
    background: transparent;
    text-align: left;
  }

  .location-row + .location-row {
    border-top: 1px solid #f1f5f9;
  }

  .location-row-icon {
    width: 38px;
    height: 38px;
    display: grid;
    place-items: center;
    border-radius: 11px;
  }

  .location-row-copy {
    min-width: 0;
  }

  .location-row-copy strong,
  .location-row-copy small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .location-row-copy strong {
    font-size: 13px;
    line-height: 19px;
    font-weight: 600;
  }

  .location-row-copy small {
    margin-top: 3px;
    color: #64748b;
    font-size: 11px;
    line-height: 16px;
  }

  .color-picker {
    display: flex;
    gap: 10px;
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

  .territory-list {
    display: grid;
    gap: 4px;
    margin-top: 20px;
  }

  .territory-row {
    min-height: 56px;
    display: flex;
    align-items: center;
    gap: 10px;
    border-bottom: 1px solid #f1f5f9;
  }

  .territory-row strong,
  .territory-row small {
    display: block;
  }

  .territory-row strong {
    font-size: 13px;
  }

  .territory-row small {
    margin-top: 2px;
    color: #64748b;
    font-size: 11px;
  }

  .territory-row .count-label {
    margin-left: auto;
  }

  .form-error {
    border-radius: 10px;
    padding: 10px 12px;
    color: #991b1b;
    background: #fef2f2;
    font-size: 13px;
  }

  @media (min-width: 960px) {
    .map-page {
      grid-template-columns: minmax(0, 1.5fr) minmax(300px, 0.5fr);
      align-items: start;
      gap: 22px;
    }

    .page-intro,
    .search-box,
    .category-bar {
      grid-column: 1 / -1;
    }

    .map-card {
      grid-column: 1;
      grid-row: 4 / span 2;
    }

    .map-viewport {
      height: 540px;
    }

    .locations-section {
      grid-column: 2;
    }
  }
</style>
