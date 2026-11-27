<script lang="ts">
  import { BookOpenText, Check, Database, FileUp, Plus, Trash2, UserRound } from '@lucide/svelte';
  import { importBibleFile } from '../bible';
  import { db, removeBibleSource } from '../db';
  import { activeProfile, addProfile, notify, profiles, removeProfile, switchProfile, updateProfile } from '../stores/app';
  import type { BibleSource } from '../types';
  import Modal from './Modal.svelte';

  let { open, onClose }: { open: boolean; onClose: () => void } = $props();

  let newProfileName = $state('');
  let goalDraft = $state(50);
  let sources = $state<BibleSource[]>([]);
  let sourceGeneration = 0;
  let importing = $state(false);
  let fileInput = $state<HTMLInputElement>();

  $effect(() => {
    sourceGeneration += 1;
    sources = [];
    if (!open || !$activeProfile) return;
    const generation = sourceGeneration;
    goalDraft = $activeProfile.monthlyGoal;
    void loadSources($activeProfile.id, generation);
    return () => { sourceGeneration += 1; };
  });

  async function loadSources(profileId: string, generation = sourceGeneration) {
    const loaded = await db.bibleSources.where('profileId').equals(profileId).toArray();
    if (generation !== sourceGeneration || $activeProfile?.id !== profileId) return;
    sources = loaded.sort((a, b) => b.importedAt.localeCompare(a.importedAt));
  }

  async function handleAddProfile(event: SubmitEvent) {
    event.preventDefault();
    try {
      const profile = await addProfile(newProfileName);
      await switchProfile(profile.id);
      newProfileName = '';
      notify(`Perfil “${profile.name}” creado.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'No se pudo crear el perfil.', 'error');
    }
  }

  async function handleGoal(event: SubmitEvent) {
    event.preventDefault();
    if (!$activeProfile) return;
    const goal = Math.min(1000, Math.max(1, Math.round(goalDraft || 50)));
    await updateProfile($activeProfile.id, { monthlyGoal: goal });
    goalDraft = goal;
    notify('Meta mensual actualizada.');
  }

  async function handleImport() {
    const file = fileInput?.files?.[0];
    if (!file || !$activeProfile) return;
    importing = true;
    try {
      const result = await importBibleFile(file, $activeProfile.id);
      await loadSources($activeProfile.id);
      notify(`${result.count} fragmentos importados desde ${result.source.name}.`);
      if (fileInput) fileInput.value = '';
    } catch (error) {
      notify(error instanceof Error ? error.message : 'No se pudo importar la Biblia.', 'error');
    } finally {
      importing = false;
    }
  }

  async function handleRemoveSource(source: BibleSource) {
    if (!window.confirm(`¿Eliminar la fuente “${source.name}” y sus fragmentos?`)) return;
    await removeBibleSource(source.profileId, source.id);
    await loadSources(source.profileId);
    notify('Fuente bíblica eliminada.', 'info');
  }

  async function handleDeleteProfile() {
    if (!$activeProfile) return;
    if (!window.confirm(`¿Eliminar el perfil “${$activeProfile.name}” y todos sus datos de este navegador?`)) return;
    try {
      await removeProfile($activeProfile.id);
      notify('Perfil eliminado.', 'info');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'No se pudo eliminar el perfil.', 'error');
    }
  }
</script>

<Modal {open} title="Perfil y datos" onClose={onClose} wide>
  <div class="space-y-7">
    <section aria-labelledby="profiles-title">
      <div class="section-title-row">
        <div>
          <h3 id="profiles-title">Perfiles</h3>
          <p>Cada perfil mantiene sus datos separados.</p>
        </div>
        <UserRound size={20} class="text-slate-400" />
      </div>
      <div class="profile-list">
        {#each $profiles as profile (profile.id)}
          <button type="button" class="profile-option" class:selected={$activeProfile?.id === profile.id} onclick={() => void switchProfile(profile.id)}>
            <span class="profile-avatar" style={`background:${profile.color}14;color:${profile.color}`}>{profile.name.slice(0, 1).toUpperCase()}</span>
            <span class="profile-copy"><strong>{profile.name}</strong><small>Meta mensual: {profile.monthlyGoal} h</small></span>
            {#if $activeProfile?.id === profile.id}<span class="profile-selected"><Check size={18} /></span>{/if}
          </button>
        {/each}
      </div>
      <form class="inline-form" onsubmit={handleAddProfile}>
        <label class="sr-only" for="new-profile">Nombre del nuevo perfil</label>
        <input id="new-profile" class="field" bind:value={newProfileName} placeholder="Nombre del nuevo perfil" maxlength="60" required />
        <button class="btn btn-secondary" type="submit"><Plus size={17} />Añadir</button>
      </form>
    </section>

    <section aria-labelledby="goal-title">
      <h3 id="goal-title">Meta mensual de tiempo</h3>
      <form class="inline-form" onsubmit={handleGoal}>
        <label class="sr-only" for="monthly-goal">Horas por mes</label>
        <div class="goal-input">
          <input id="monthly-goal" class="field tabular" type="number" min="1" max="1000" bind:value={goalDraft} required />
          <span>horas</span>
        </div>
        <button class="btn btn-secondary" type="submit">Guardar meta</button>
      </form>
    </section>

    <section aria-labelledby="bible-title">
      <div class="section-title-row">
        <div>
          <h3 id="bible-title">Biblia local</h3>
          <p>Importa un EPUB o RTF para buscar citas sin conexión. El EPUB ofrece referencias más precisas; el texto de cada cita sigue siendo opcional.</p>
        </div>
        <BookOpenText size={20} class="text-slate-400" />
      </div>
      <input bind:this={fileInput} class="sr-only" type="file" accept=".epub,.rtf" onchange={handleImport} />
      <button class="btn btn-soft import-button" type="button" disabled={importing} onclick={() => fileInput?.click()}>
        <FileUp size={17} />
        {importing ? 'Importando…' : 'Seleccionar EPUB o RTF'}
      </button>
      {#if sources.length > 0}
        <div class="source-list">
          {#each sources as source (source.id)}
            <div class="source-row">
              <span class="source-icon"><BookOpenText size={18} /></span>
              <span><strong>{source.name}</strong><small>{source.format.toUpperCase()} · {source.passageCount.toLocaleString('es')} fragmentos</small></span>
              <button class="icon-btn" type="button" aria-label={`Eliminar ${source.name}`} onclick={() => void handleRemoveSource(source)}><Trash2 size={17} /></button>
            </div>
          {/each}
        </div>
      {/if}
    </section>

    <div class="privacy-note">
      <span class="privacy-icon"><Database size={19} /></span>
      <p><strong>Todo queda en este navegador.</strong> No hay cuentas ni sincronización. Borrar los datos del sitio también elimina los perfiles y sus registros.</p>
    </div>

    {#if $profiles.length > 1}
      <button class="delete-profile" type="button" onclick={handleDeleteProfile}><Trash2 size={16} />Eliminar el perfil actual y sus datos</button>
    {/if}
  </div>
</Modal>

<style>
  h3 {
    margin: 0;
    font-size: 16px;
    line-height: 22px;
    font-weight: 600;
  }

  .section-title-row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
  }

  .section-title-row p {
    margin: 5px 0 0;
  }

  p {
    color: #64748b;
    font-size: 13px;
    line-height: 19px;
  }

  .profile-list {
    display: grid;
    gap: 8px;
    margin-top: 14px;
  }

  .profile-option {
    width: 100%;
    min-height: 62px;
    display: flex;
    align-items: center;
    gap: 12px;
    border: 1px solid #e2e8f0;
    border-radius: 14px;
    padding: 9px 12px;
    color: #0f172a;
    background: #fff;
    text-align: left;
  }

  .profile-option:hover {
    background: #f8fafc;
  }

  .profile-option.selected {
    border-color: #93c5fd;
    background: #eff6ff;
  }

  .profile-selected {
    margin-left: auto;
    color: #1e3a8a;
  }

  .profile-avatar {
    width: 40px;
    height: 40px;
    display: grid;
    flex: none;
    place-items: center;
    border-radius: 50%;
    font-size: 14px;
    font-weight: 700;
  }

  .profile-copy {
    min-width: 0;
  }

  .profile-copy strong,
  .profile-copy small {
    display: block;
  }

  .profile-copy strong {
    overflow: hidden;
    font-size: 14px;
    line-height: 20px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .profile-copy small {
    margin-top: 2px;
    color: #64748b;
    font-size: 12px;
    line-height: 16px;
  }

  .inline-form {
    display: flex;
    align-items: flex-end;
    gap: 10px;
    margin-top: 12px;
  }

  .inline-form > .field,
  .inline-form > label,
  .goal-input {
    flex: 1;
  }

  .goal-input {
    position: relative;
  }

  .goal-input span {
    position: absolute;
    top: 50%;
    right: 13px;
    transform: translateY(-50%);
    color: #64748b;
    font-size: 13px;
  }

  .goal-input input {
    padding-right: 58px;
  }

  .import-button {
    position: relative;
    margin-top: 14px;
  }

  .import-button:disabled {
    pointer-events: none;
    opacity: 0.6;
  }

  .source-list {
    display: grid;
    gap: 8px;
    margin-top: 12px;
  }

  .source-row {
    display: flex;
    align-items: center;
    gap: 10px;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    padding: 8px 8px 8px 12px;
  }

  .source-icon {
    width: 34px;
    height: 34px;
    display: grid;
    flex: none;
    place-items: center;
    border-radius: 10px;
    color: #1e3a8a;
    background: #eff6ff;
  }

  .source-row strong,
  .source-row small {
    display: block;
  }

  .source-row strong {
    max-width: 36ch;
    overflow: hidden;
    font-size: 13px;
    line-height: 18px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .source-row small {
    color: #64748b;
    font-size: 11px;
    line-height: 16px;
  }

  .source-row .icon-btn {
    margin-left: auto;
  }

  .privacy-note {
    display: flex;
    align-items: flex-start;
    gap: 11px;
    border-radius: 14px;
    padding: 14px;
    color: #115e59;
    background: #f0fdfa;
  }

  .privacy-icon {
    flex: none;
    margin-top: 1px;
  }

  .privacy-note p {
    margin: 0;
    color: #115e59;
  }

  .delete-profile {
    min-height: 44px;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    border: 0;
    padding: 8px 0;
    color: #b91c1c;
    background: transparent;
    font-size: 13px;
    font-weight: 600;
  }

  @media (max-width: 520px) {
    .inline-form {
      align-items: stretch;
      flex-direction: column;
    }

    .inline-form .btn {
      width: 100%;
    }
  }
</style>
