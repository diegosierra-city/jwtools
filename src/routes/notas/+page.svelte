<script lang="ts">
  import { ArrowLeft, Bold, BookOpen, BookOpenText as Bible, Check, ChevronRight, Clock3, CloudCheck, FolderPlus, Italic, List, Mic, Plus, Save, Search, Share2, SquarePen, StopCircle, Trash2, X } from '@lucide/svelte';
  import DOMPurify from 'dompurify';
  import { tick, untrack } from 'svelte';
  import { db, deleteNote, getNote, listBiblePassages, listNotes, makeId, saveNote } from '../../lib/db';
  import { formatShortDate, formatTime } from '../../lib/dates';
  import { activeProfile, notify } from '../../lib/stores/app';
  import type { BiblePassage, Note, NoteCategory } from '../../lib/types';
  import EmptyState from '../../lib/components/EmptyState.svelte';
  import Modal from '../../lib/components/Modal.svelte';

  const colors = ['#2563EB', '#0D9488', '#7C3AED', '#B45309', '#BE123C'];
interface EditorContext { profileId: string; noteId: string; createdAt: string; generation: number }
  let notes = $state<Note[]>([]);
  let categories = $state<NoteCategory[]>([]);
  let selectedId = $state<string | null>(null);
  let editorTitle = $state('');
  let editorCategory = $state('');
  let editorHtml = $state('');
  let query = $state('');
  let categoryFilter = $state('all');
  let saveStatus = $state<'Guardado' | 'Guardando…' | 'Sin guardar'>('Guardado');
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let saveChain = Promise.resolve();
  let editRevision = 0;
let loadGeneration = 0;
let passageGeneration = 0;
let editorContext: EditorContext | null = null;
  let mobileList = $state(true);
  let guideOpen = $state(false);
  let categoryOpen = $state(false);
  let categoryName = $state('');
  let categoryColor = $state(colors[0]);
  let citationOpen = $state(false);
  let citationReference = $state('');
  let citationText = $state('');
  let citationSource = $state('Manual');
  let citationSearch = $state('');
  let passageResults = $state<BiblePassage[]>([]);
  let passageLoading = $state(false);
  let savedRange = $state<Range | null>(null);
  let editor = $state<HTMLDivElement>();
  let quickMenu = $state<{ x: number; y: number } | null>(null);
  let pressTimer: ReturnType<typeof setTimeout> | undefined;
  let listening = $state(false);
  let recognition: SpeechRecognitionLike | null = null;

  interface SpeechRecognitionResultLike { isFinal: boolean; 0: { transcript: string } }
  interface SpeechRecognitionEventLike { resultIndex: number; results: { length: number; [index: number]: SpeechRecognitionResultLike } }
  interface SpeechRecognitionErrorLike { error: string }
  interface SpeechRecognitionLike {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    onresult: ((event: SpeechRecognitionEventLike) => void) | null;
    onerror: ((event: SpeechRecognitionErrorLike) => void) | null;
    onend: (() => void) | null;
    start: () => void;
    stop: () => void;
  }
  type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

  $effect(() => {
    const profile = $activeProfile;
    untrack(() => {
      const generation = ++loadGeneration;
      passageGeneration += 1;
      citationOpen = false;
      quickMenu = null;
      savedRange = null;
      listening = false;
      recognition?.stop();
      recognition = null;
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = undefined;
      notes = [];
      categories = [];
      selectedId = null;
      editorTitle = '';
      editorCategory = '';
      editorHtml = '';
      editorContext = null;
      saveStatus = 'Guardado';
      mobileList = true;
      if (!profile) return;
      void load(profile.id, generation);
    });
    return () => {
      loadGeneration += 1;
      passageGeneration += 1;
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = undefined;
      if (saveStatus === 'Sin guardar' && editorContext) void persistCurrent(editRevision, editorContext, false);
    };
  });

  $effect(() => {
    const profile = $activeProfile;
    const query = citationSearch;
    const generation = ++passageGeneration;
    if (!citationOpen || !profile) {
      passageResults = [];
      passageLoading = false;
      return;
    }
    passageLoading = true;
    const timer = setTimeout(() => {
      void listBiblePassages(profile.id, query).then((results) => {
        if (generation !== passageGeneration) return;
        passageResults = results;
        passageLoading = false;
      }).catch(() => {
        if (generation !== passageGeneration) return;
        passageResults = [];
        passageLoading = false;
      });
    }, 250);
    return () => clearTimeout(timer);
  });

  async function load(profileId: string, generation: number) {
    const [loadedNotes, loadedCategories] = await Promise.all([
      listNotes(profileId),
      db.noteCategories.where('profileId').equals(profileId).toArray()
    ]);
    if (generation !== loadGeneration || $activeProfile?.id !== profileId) return;
    notes = loadedNotes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    categories = loadedCategories.sort((a, b) => a.name.localeCompare(b.name));
    const latest = notes[0];
    selectedId = latest?.id ?? null;
    editorTitle = latest?.title ?? '';
    editorCategory = latest?.categoryId ?? '';
    editorHtml = latest ? sanitize(latest.contentHtml) : '';
    editorContext = latest ? { profileId, noteId: latest.id, createdAt: latest.createdAt, generation } : null;
    saveStatus = 'Guardado';
    editRevision += 1;
    if (categoryFilter !== 'all' && !categories.some((category) => category.id === categoryFilter)) categoryFilter = 'all';
  }

  function sanitize(html: string) {
    return DOMPurify.sanitize(html, {
      USE_PROFILES: { html: true },
      FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button'],
      FORBID_ATTR: ['style']
    });
  }

  function htmlToText(html: string) {
    return html
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<\/(p|div|h2|h3|li|blockquote)>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  const selectedNote = $derived(notes.find((note) => note.id === selectedId) ?? null);
  const readingMinutes = $derived(Math.max(1, Math.ceil(htmlToText(editorHtml).split(/\s+/).filter(Boolean).length / 200)));
  const filteredNotes = $derived.by(() => {
    const normalized = query.trim().toLowerCase();
    return notes.filter((note) => {
      const inCategory = categoryFilter === 'all' || note.categoryId === categoryFilter;
      const matches = !normalized || `${note.title} ${htmlToText(note.contentHtml)}`.toLowerCase().includes(normalized);
      return inCategory && matches;
    });
  });

  function isCurrentContext(context: EditorContext) {
    return editorContext?.profileId === context.profileId
      && editorContext.noteId === context.noteId
      && editorContext.generation === context.generation;
  }

  function markDirty() {
    if (!editorContext) return;
    editRevision += 1;
    saveStatus = 'Sin guardar';
    if (saveTimer) clearTimeout(saveTimer);
    const context = editorContext;
    saveTimer = setTimeout(() => void persistCurrent(editRevision, context), 650);
  }

  async function persistCurrent(revision = editRevision, context = editorContext, updateUi = true): Promise<boolean> {
    if (!context) return true;
    const current = isCurrentContext(context);
    const note: Note = {
      id: context.noteId,
      profileId: context.profileId,
      categoryId: editorCategory || null,
      title: editorTitle.trim() || 'Nota sin título',
      contentHtml: sanitize(editorHtml),
      createdAt: context.createdAt,
      updatedAt: new Date().toISOString()
    };
    if (updateUi && current) saveStatus = 'Guardando…';
    const operation = saveChain.catch(() => undefined).then(async () => { await saveNote(note); });
    saveChain = operation.catch(() => undefined);
    try {
      await operation;
    } catch (error) {
      if (updateUi && isCurrentContext(context)) {
        saveStatus = 'Sin guardar';
        notify(error instanceof Error ? error.message : 'No se pudo guardar la nota.', 'error');
      }
      return false;
    }
    if (isCurrentContext(context)) {
      notes = [note, ...notes.filter((item) => item.id !== note.id)].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      if (revision === editRevision) saveStatus = 'Guardado';
    }
    return true;
  }

  async function flushSave() {
    const context = editorContext;
    if (!context) return true;
    const revision = editRevision;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = undefined;
    const saved = saveStatus === 'Guardado' ? true : await persistCurrent(revision, context);
    await saveChain;
    return saved && (!isCurrentContext(context) || saveStatus === 'Guardado');
  }

  async function manualSave() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = undefined;
    await persistCurrent();
  }

  function newNote() {
    const profile = $activeProfile;
    if (!profile) return;
    void flushSave();
    const note: Note = {
      id: makeId(),
      profileId: profile.id,
      categoryId: categoryFilter === 'all' ? null : categoryFilter,
      title: '',
      contentHtml: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    notes = [note, ...notes];
    selectedId = note.id;
    editorTitle = '';
    editorCategory = note.categoryId ?? '';
    editorHtml = '';
    editorContext = { profileId: profile.id, noteId: note.id, createdAt: note.createdAt, generation: loadGeneration };
    editRevision += 1;
    saveStatus = 'Sin guardar';
    mobileList = false;
    requestAnimationFrame(() => editor?.focus());
  }

  async function openNote(note: Note) {
    if (selectedId === note.id && editorContext?.noteId === note.id) {
      mobileList = false;
      quickMenu = null;
      return;
    }
    if (!(await flushSave()) || $activeProfile?.id !== note.profileId) return;
    const latest = await getNote(note.id, note.profileId);
    if (!latest || $activeProfile?.id !== latest.profileId) return;
    selectedId = latest.id;
    editorTitle = latest.title;
    editorCategory = latest.categoryId ?? '';
    editorHtml = sanitize(latest.contentHtml);
    editorContext = { profileId: latest.profileId, noteId: latest.id, createdAt: latest.createdAt, generation: loadGeneration };
    saveStatus = 'Guardado';
    mobileList = false;
    quickMenu = null;
  }

  async function removeCurrentNote() {
    const context = editorContext;
    if (!selectedNote || !context || !window.confirm(`¿Eliminar “${selectedNote.title}”?`)) return;
    if (!(await flushSave()) || !isCurrentContext(context)) return;
    await deleteNote(context.noteId);
    if (!isCurrentContext(context)) return;
    notes = notes.filter((note) => note.id !== context.noteId);
    const next = notes[0];
    selectedId = next?.id ?? null;
    editorTitle = next?.title ?? '';
    editorCategory = next?.categoryId ?? '';
    editorHtml = next ? sanitize(next.contentHtml) : '';
    editorContext = next ? { profileId: context.profileId, noteId: next.id, createdAt: next.createdAt, generation: context.generation } : null;
    saveStatus = 'Guardado';
    mobileList = true;
    notify('Nota eliminada.', 'info');
  }

  async function addCategory(event: SubmitEvent) {
    event.preventDefault();
    if (!$activeProfile || !categoryName.trim()) return;
    const category: NoteCategory = { id: makeId(), profileId: $activeProfile.id, name: categoryName.trim(), color: categoryColor };
    await db.noteCategories.add(category);
    categories = [...categories, category].sort((a, b) => a.name.localeCompare(b.name));
    categoryName = '';
    notify('Categoría creada.');
  }

  async function removeCategory(category: NoteCategory) {
    const count = notes.filter((note) => note.categoryId === category.id).length;
    if (count > 0) {
      notify(`Mueve las ${count} notas antes de eliminar esta categoría.`, 'error');
      return;
    }
    await db.noteCategories.delete(category.id);
    categories = categories.filter((item) => item.id !== category.id);
    if (categoryFilter === category.id) categoryFilter = 'all';
    notify('Categoría eliminada.', 'info');
  }

  function rememberSelection() {
    const selection = window.getSelection();
    if (!selection?.rangeCount || !editor) return;
    const range = selection.getRangeAt(0);
    if (editor.contains(range.commonAncestorContainer)) savedRange = range.cloneRange();
  }

  function restoreSelection() {
    if (!editor) return;
    editor.focus();
    const range = savedRange?.cloneRange();
    if (range && editor.contains(range.commonAncestorContainer)) {
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    } else {
      const range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
  }

  function format(command: 'bold' | 'italic' | 'insertUnorderedList') {
    rememberSelection();
    restoreSelection();
    document.execCommand(command);
    editorHtml = sanitize(editor?.innerHTML ?? '');
    markDirty();
    quickMenu = null;
  }

  function addHeading(level: 'h2' | 'h3') {
    rememberSelection();
    restoreSelection();
    document.execCommand('formatBlock', false, level);
    editorHtml = sanitize(editor?.innerHTML ?? '');
    markDirty();
  }

  function openCitation() {
    rememberSelection();
    citationReference = '';
    citationText = '';
    citationSource = 'Manual';
    citationSearch = '';
    citationOpen = true;
    quickMenu = null;
  }

  function choosePassage(passage: BiblePassage) {
    citationReference = passage.reference;
    citationText = passage.text;
    citationSource = 'Biblia importada';
  }

  async function insertCitation(event: SubmitEvent) {
    event.preventDefault();
    const reference = citationReference.trim();
    if (!reference) return;
    const text = citationText.trim();
    citationOpen = false;
    await tick();
    restoreSelection();
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    if (range && editor) {
      range.deleteContents();
      const blockquote = document.createElement('blockquote');
      blockquote.className = 'bible-citation';
      blockquote.dataset.reference = reference;
      blockquote.dataset.source = citationSource;
      const label = document.createElement('span');
      label.className = 'citation-reference';
      label.textContent = reference;
      blockquote.append(label);
      if (text) {
        const paragraph = document.createElement('p');
        paragraph.textContent = `“${text}”`;
        blockquote.append(paragraph);
      }
      const trailing = document.createElement('p');
      trailing.append(document.createElement('br'));
      const fragment = document.createDocumentFragment();
      fragment.append(blockquote, trailing);
      range.insertNode(fragment);
      range.selectNodeContents(trailing);
      range.collapse(true);
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    editorHtml = sanitize(editor?.innerHTML ?? '');
    markDirty();
    notify(text ? 'Cita bíblica insertada.' : 'Referencia bíblica añadida.');
  }

  function startDictation() {
    if (listening) {
      recognition?.stop();
      return;
    }
    const speechWindow = window as unknown as { SpeechRecognition?: SpeechRecognitionConstructor; webkitSpeechRecognition?: SpeechRecognitionConstructor };
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      notify('Este navegador no admite dictado. Puedes seguir escribiendo con el teclado.', 'error');
      return;
    }
    rememberSelection();
    const instance = new Recognition();
    instance.lang = 'es-ES';
    instance.continuous = true;
    instance.interimResults = true;
    instance.onresult = (event) => {
      let finalText = '';
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) finalText += `${result[0].transcript.trim()} `;
      }
      if (!finalText) return;
      restoreSelection();
      document.execCommand('insertText', false, finalText);
      editorHtml = sanitize(editor?.innerHTML ?? '');
      rememberSelection();
      markDirty();
    };
    instance.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') notify('Permite el acceso al micrófono para dictar.', 'error');
    };
    instance.onend = () => {
      listening = false;
      recognition = null;
    };
    recognition = instance;
    listening = true;
    quickMenu = null;
    try {
      instance.start();
    } catch {
      listening = false;
      recognition = null;
      notify('No se pudo iniciar el micrófono.', 'error');
    }
  }

  function handleContextMenu(event: MouseEvent) {
    event.preventDefault();
    rememberSelection();
    quickMenu = { x: Math.min(event.clientX, window.innerWidth - 292), y: Math.min(event.clientY, window.innerHeight - 210) };
  }

  function handleTouchStart(event: PointerEvent) {
    if (event.pointerType !== 'touch') return;
    if (pressTimer) clearTimeout(pressTimer);
    pressTimer = setTimeout(() => {
      rememberSelection();
      quickMenu = { x: Math.min(event.clientX, window.innerWidth - 292), y: Math.min(event.clientY, window.innerHeight - 210) };
    }, 520);
  }

  function clearPress() {
    if (pressTimer) clearTimeout(pressTimer);
    pressTimer = undefined;
  }

  async function shareNote() {
    const context = editorContext;
    if (!selectedNote || !context || !(await flushSave()) || !isCurrentContext(context)) return;
    const latest = await getNote(context.noteId, context.profileId);
    if (!latest) return;
    const text = `${latest.title}\n\n${htmlToText(latest.contentHtml)}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: latest.title, text });
        return;
      } catch (error) {
        if ((error as Error).name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      notify('Nota copiada para compartir.');
    } catch {
      notify('No se pudo compartir la nota.', 'error');
    }
  }

  function handleEditorInput(event: Event) {
    editorHtml = sanitize((event.currentTarget as HTMLDivElement).innerHTML);
    markDirty();
  }
</script>

<svelte:window onselectionchange={rememberSelection} onpointerdown={(event) => { if (quickMenu && !(event.target as Element).closest('.quick-menu')) quickMenu = null; }} onkeydown={(event) => { if (event.key === 'Escape') { quickMenu = null; if (listening) recognition?.stop(); } }} onvisibilitychange={() => { if (document.visibilityState === 'hidden') void flushSave(); }} onpagehide={() => void flushSave()} />

<h1 class="sr-only">Notas</h1>

<div class="notes-layout" class:mobile-list={mobileList} class:mobile-editor={!mobileList && selectedNote}>
  <aside class="notes-sidebar card" aria-label="Listado de notas">
    <div class="sidebar-heading"><div><h2>Mis notas</h2><span class="count-label tabular">{notes.length}</span></div><button class="icon-btn" type="button" aria-label="Gestionar categorías" onclick={() => (categoryOpen = true)}><FolderPlus size={19} /></button></div>
    <label class="search-box"><Search size={18} /><span class="sr-only">Buscar notas</span><input type="search" bind:value={query} placeholder="Buscar notas" />{#if query}<button class="icon-btn" type="button" aria-label="Limpiar búsqueda" onclick={() => (query = '')}><X size={16} /></button>{/if}</label>
    <div class="note-categories scroll-row" role="group" aria-label="Filtrar por categoría">
      <button class="chip" type="button" aria-pressed={categoryFilter === 'all'} onclick={() => (categoryFilter = 'all')}>Todas</button>
      {#each categories as category (category.id)}<button class="chip" type="button" aria-pressed={categoryFilter === category.id} onclick={() => (categoryFilter = category.id)}><span class="category-dot" style={`background:${category.color}`}></span>{category.name}</button>{/each}
    </div>
    <button class="btn btn-primary new-note" type="button" onclick={newNote}><Plus size={18} />Nueva nota</button>
    {#if filteredNotes.length > 0}
      <div class="note-list">
        {#each filteredNotes as note (note.id)}
          <button class="note-list-item" type="button" class:selected={selectedId === note.id} onclick={() => void openNote(note)}>
            <span class="note-list-title">{note.title}</span>
            <span class="note-list-preview">{htmlToText(note.contentHtml) || 'Nota vacía'}</span>
            <span class="note-list-meta">{formatShortDate(note.updatedAt)}<span>·</span>{formatTime(note.updatedAt)}</span>
          </button>
        {/each}
      </div>
    {:else}
      <div class="sidebar-empty"><SquarePen size={22} /><p>{notes.length === 0 ? 'Aún no hay notas.' : 'No hay coincidencias.'}</p></div>
    {/if}
    <button class="sidebar-help" type="button" onclick={() => (guideOpen = !guideOpen)}><BookOpen size={17} />Guía del editor<span class="help-chevron" class:active={guideOpen}><ChevronRight size={16} /></span></button>
    {#if guideOpen}<div class="guide-copy"><strong>Escribe a tu ritmo</strong><p>Usa H2 y H3 para organizar ideas. Mantén pulsado el texto o haz clic derecho para insertar una cita bíblica o dictar.</p><p>Las notas se guardan automáticamente en este navegador. Puedes importar tu Biblia desde el menú de perfil.</p></div>{/if}
  </aside>

  <section class="editor-card card" aria-label="Editor de notas">
    {#if selectedNote}
      <header class="editor-header">
        <button class="back-button" type="button" onclick={() => (mobileList = true)}><ArrowLeft size={19} />Notas</button>
        <div class="save-indicator" class:saving={saveStatus === 'Guardando…'}><CloudCheck size={16} /><span>{saveStatus}</span></div>
        <div class="editor-header-actions"><button class="icon-btn" type="button" aria-label="Compartir nota" onclick={() => void shareNote()}><Share2 size={18} /></button><button class="icon-btn" type="button" aria-label="Eliminar nota" onclick={() => void removeCurrentNote()}><Trash2 size={18} /></button></div>
      </header>
      <div class="editor-meta">
        <label><span class="sr-only">Categoría de la nota</span><select class="category-select" bind:value={editorCategory} onchange={markDirty}><option value="">Sin categoría</option>{#each categories as category (category.id)}<option value={category.id}>{category.name}</option>{/each}</select></label>
        <button class="manual-save" type="button" onclick={() => void manualSave()}><Save size={15} />Guardar</button>
      </div>
      <div class="editor-toolbar scroll-row" role="toolbar" aria-label="Formato de la nota">
        <button class="tool-button" type="button" onclick={() => addHeading('h2')}><span class="tool-h2">H2</span>Subtítulo</button>
        <button class="tool-button" type="button" onclick={() => addHeading('h3')}><span class="tool-h3">H3</span>Sección</button>
        <button class="tool-button" type="button" onclick={openCitation}><Bible size={17} />Cita bíblica</button>
        <button class="tool-button dictation" class:listening type="button" onclick={startDictation}>{#if listening}<StopCircle size={17} />Detener{:else}<Mic size={17} />Dictar{/if}</button>
      </div>
      <div class="format-toolbar" role="toolbar" aria-label="Estilos de texto">
        <button class="icon-btn" type="button" aria-label="Negrita" onclick={() => format('bold')}><Bold size={18} /></button>
        <button class="icon-btn" type="button" aria-label="Cursiva" onclick={() => format('italic')}><Italic size={18} /></button>
        <button class="icon-btn" type="button" aria-label="Lista con viñetas" onclick={() => format('insertUnorderedList')}><List size={19} /></button>
        <span class="format-hint">Selecciona texto para dar formato</span>
      </div>
      <div class="editor-body">
        <input class="note-title" bind:value={editorTitle} oninput={markDirty} placeholder="Título de la nota" maxlength="160" aria-label="Título de la nota" />
        <div class="reading-meta"><Clock3 size={14} /><span>{readingMinutes} min de lectura</span><span>·</span><span>Guardado local</span></div>
        <div class="rich-editor" bind:this={editor} bind:innerHTML={editorHtml} contenteditable="true" role="textbox" tabindex="0" aria-multiline="true" aria-label="Contenido de la nota" data-placeholder="Escribe tus ideas o mantén pulsado para insertar una cita…" spellcheck="true" oninput={handleEditorInput} oncontextmenu={handleContextMenu} onpointerdown={handleTouchStart} onpointerup={clearPress} onpointercancel={clearPress} onpointerleave={clearPress}></div>
      </div>
      <footer class="editor-footer"><div><span class="status-dot" class:active={listening}></span>{listening ? 'Escuchando… habla con naturalidad' : 'Mantén pulsado el texto para acciones rápidas'}</div><button type="button" onclick={() => (guideOpen = !guideOpen)}>Guía</button></footer>
    {:else}
      <EmptyState title="Crea tu primera nota" description="Organiza discursos, reuniones y seguimientos. Todo queda guardado solo en este navegador." actionLabel="Nueva nota" onAction={newNote} />
    {/if}
  </section>
</div>

{#if quickMenu}
  <div class="quick-menu" role="menu" aria-label="Acciones rápidas" style={`left:${Math.max(12, quickMenu.x)}px;top:${Math.max(12, quickMenu.y)}px`}>
    <div class="quick-menu-heading"><span>Acciones rápidas</span><button class="icon-btn" type="button" aria-label="Cerrar acciones" onclick={() => (quickMenu = null)}><X size={16} /></button></div>
    <button type="button" role="menuitem" onclick={openCitation}><Bible size={18} /><span><strong>Insertar cita bíblica</strong><small>Buscar o escribir una referencia</small></span><ChevronRight size={16} /></button>
    <button type="button" role="menuitem" onclick={startDictation}><Mic size={18} /><span><strong>{listening ? 'Detener dictado' : 'Activar dictado por voz'}</strong><small>La voz se inserta como texto</small></span><ChevronRight size={16} /></button>
    <div class="quick-styles"><span>Estilos</span><button type="button" aria-label="Negrita" onclick={() => format('bold')}><Bold size={17} /></button><button type="button" aria-label="Cursiva" onclick={() => format('italic')}><Italic size={17} /></button></div>
  </div>
{/if}

<Modal open={citationOpen} title="Cita bíblica" onClose={() => (citationOpen = false)} wide>
  <form id="citation-form" class="space-y-4" onsubmit={insertCitation}>
    <label><span class="field-label">Referencia</span><input class="field" bind:value={citationReference} placeholder="Ej. Juan 5:28-29" maxlength="100" required /></label>
    <label><span class="field-label">Texto de la cita <span class="font-normal text-slate-500">(opcional)</span></span><textarea class="field" bind:value={citationText} placeholder="Pega o escribe el versículo. Puedes dejar este campo vacío."></textarea></label>
    <p class="citation-source"><BookOpen size={15} />{citationSource === 'Manual' ? 'Cita manual' : 'Seleccionada de tu Biblia importada'}</p>
  </form>
  <div class="passage-search">
    <label class="search-box"><Search size={17} /><span class="sr-only">Buscar en la Biblia importada</span><input type="search" bind:value={citationSearch} placeholder="Buscar en tu Biblia importada" /></label>
    {#if passageLoading}<p class="passage-empty">Buscando pasajes…</p>{:else if passageResults.length > 0}
      <div class="passage-results">{#each passageResults as passage (passage.id)}<button type="button" class:selected={citationReference === passage.reference && citationText === passage.text} onclick={() => choosePassage(passage)}><strong>{passage.reference}</strong><span>{passage.text}</span></button>{/each}</div>
    {:else}<p class="passage-empty">{citationSearch ? 'No se encontraron pasajes con esa búsqueda.' : 'Importa una Biblia RTF o EPUB desde tu perfil, o añade la cita manualmente.'}</p>{/if}
  </div>
  {#snippet footer()}<button class="btn btn-secondary" type="button" onclick={() => (citationOpen = false)}>Cancelar</button><button class="btn btn-primary" type="submit" form="citation-form"><Bible size={17} />Insertar</button>{/snippet}
</Modal>

<Modal open={categoryOpen} title="Categorías de notas" onClose={() => (categoryOpen = false)}>
  <form class="space-y-4" onsubmit={addCategory}>
    <label><span class="field-label">Nombre de la categoría</span><input class="field" bind:value={categoryName} placeholder="Ej. Discursos" maxlength="60" required /></label>
    <div class="color-picker" role="group" aria-label="Color de la categoría">{#each colors as color (color)}<button type="button" style={`background:${color}`} class:selected={categoryColor === color} aria-label={`Color ${color}`} aria-pressed={categoryColor === color} onclick={() => (categoryColor = color)}>{#if categoryColor === color}<Check size={15} />{/if}</button>{/each}</div>
    <button class="btn btn-primary" type="submit"><Plus size={17} />Crear categoría</button>
  </form>
  {#if categories.length > 0}<div class="category-manager-list">{#each categories as category (category.id)}<div class="category-manager-row"><span class="category-dot" style={`background:${category.color}`}></span><strong>{category.name}</strong><span class="count-label tabular">{notes.filter((note) => note.categoryId === category.id).length}</span><button class="icon-btn" type="button" aria-label={`Eliminar categoría ${category.name}`} onclick={() => void removeCategory(category)}><Trash2 size={16} /></button></div>{/each}</div>{/if}
</Modal>

<style>
  .notes-layout {
    display: grid;
    gap: 18px;
    align-items: start;
  }

  .notes-sidebar {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 13px;
    padding: 16px;
  }

  .sidebar-heading,
  .sidebar-heading > div,
  .editor-header,
  .save-indicator,
  .editor-meta,
  .reading-meta,
  .editor-footer,
  .editor-footer > div {
    display: flex;
    align-items: center;
  }

  .sidebar-heading {
    justify-content: space-between;
    gap: 10px;
  }

  .sidebar-heading > div {
    gap: 8px;
  }

  .sidebar-heading h2 {
    margin: 0;
    font-size: 19px;
    line-height: 26px;
    letter-spacing: -0.02em;
  }

  .count-label {
    color: #64748b;
    font-size: 12px;
  }

  .search-box {
    min-height: 46px;
    display: flex;
    align-items: center;
    gap: 9px;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    padding: 2px 4px 2px 12px;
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
    font-size: 13px;
  }

  .search-box .icon-btn {
    width: 44px;
    height: 44px;
  }

  .note-categories {
    gap: 7px;
  }

  .note-categories .chip {
    min-height: 44px;
    padding: 7px 11px;
    font-size: 11px;
  }

  .category-dot {
    width: 7px;
    height: 7px;
    flex: none;
    border-radius: 50%;
  }

  .new-note {
    width: 100%;
  }

  .note-list {
    display: grid;
    max-height: 460px;
    gap: 5px;
    overflow-y: auto;
  }

  .note-list-item {
    width: 100%;
    display: flex;
    flex-direction: column;
    border: 1px solid transparent;
    border-radius: 12px;
    padding: 12px;
    color: #0f172a;
    background: transparent;
    text-align: left;
    transition: background-color 160ms ease-out, border-color 160ms ease-out;
  }

  .note-list-item:hover {
    background: #f8fafc;
  }

  .note-list-item.selected {
    border-color: #bfdbfe;
    background: #eff6ff;
  }

  .note-list-title,
  .note-list-preview {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .note-list-title {
    font-size: 13px;
    line-height: 19px;
    font-weight: 600;
  }

  .note-list-preview {
    margin-top: 4px;
    color: #64748b;
    font-size: 11px;
    line-height: 16px;
  }

  .note-list-meta {
    display: flex;
    gap: 5px;
    margin-top: 7px;
    color: #64748b;
    font-size: 10px;
    font-variant-numeric: tabular-nums;
  }

  .sidebar-empty {
    display: grid;
    place-items: center;
    padding: 26px 12px;
    color: #64748b;
    text-align: center;
  }

  .sidebar-empty p {
    margin: 8px 0 0;
    font-size: 12px;
  }

  .sidebar-help {
    min-height: 40px;
    display: flex;
    align-items: center;
    gap: 8px;
    border: 0;
    border-top: 1px solid #f1f5f9;
    padding: 12px 2px 0;
    color: #1e3a8a;
    background: transparent;
    font-size: 12px;
    font-weight: 600;
  }

  .help-chevron {
    margin-left: auto;
    transition: transform 160ms ease-out;
  }

  .help-chevron.active {
    transform: rotate(90deg);
  }

  .guide-copy {
    border-radius: 10px;
    padding: 12px;
    color: #475569;
    background: #f1f5f9;
    font-size: 11px;
    line-height: 17px;
  }

  .guide-copy strong {
    color: #1e3a8a;
    font-size: 12px;
  }

  .guide-copy p {
    margin: 6px 0 0;
  }

  .editor-card {
    min-width: 0;
    overflow: hidden;
  }

  .editor-card > :global(.empty-state) {
    min-height: 480px;
    border: 0;
  }

  .editor-header {
    min-height: 60px;
    justify-content: space-between;
    gap: 8px;
    border-bottom: 1px solid #f1f5f9;
    padding: 8px 14px;
  }

  .back-button {
    display: none;
  }

  .save-indicator {
    gap: 6px;
    color: #0f766e;
    font-size: 11px;
    font-weight: 600;
  }

  .save-indicator.saving {
    color: #64748b;
  }

  .editor-header-actions {
    display: flex;
    gap: 2px;
  }

  .editor-header-actions .icon-btn {
    width: 44px;
    height: 44px;
  }

  .editor-meta {
    justify-content: space-between;
    gap: 10px;
    padding: 10px 18px 0;
  }

  .category-select {
    max-width: 100%;
    min-height: 44px;
    border: 0;
    border-radius: 8px;
    padding: 5px 27px 5px 9px;
    color: #1e3a8a;
    background: #eff6ff;
    font-size: 11px;
    font-weight: 600;
  }

  .manual-save {
    min-height: 44px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    border: 0;
    padding: 4px 7px;
    color: #64748b;
    background: transparent;
    font-size: 11px;
    font-weight: 600;
  }

  .editor-toolbar {
    gap: 5px;
    margin: 8px 0 0;
    padding: 8px 14px;
  }

  .tool-button {
    min-height: 44px;
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 6px;
    border: 0;
    border-radius: 9px;
    padding: 7px 10px;
    color: #334155;
    background: #f1f5f9;
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
  }

  .tool-h2 {
    color: #1e3a8a;
    font-size: 13px;
    font-weight: 800;
  }

  .tool-h3 {
    color: #475569;
    font-size: 12px;
    font-weight: 800;
  }

  .tool-button.dictation {
    color: #1e3a8a;
    background: #dbeafe;
  }

  .tool-button.dictation.listening {
    color: #991b1b;
    background: #fee2e2;
  }

  .format-toolbar {
    display: flex;
    align-items: center;
    gap: 2px;
    border-block: 1px solid #f1f5f9;
    padding: 4px 13px;
  }

  .format-toolbar .icon-btn {
    width: 44px;
    height: 44px;
  }

  .format-hint {
    margin-left: auto;
    color: #64748b;
    font-size: 10px;
  }

  .editor-body {
    padding: 24px 22px 50px;
  }

  .note-title {
    width: 100%;
    border: 0;
    outline: 0;
    padding: 0;
    color: #172554;
    background: transparent;
    font-size: clamp(24px, 4vw, 34px);
    line-height: 1.2;
    font-weight: 700;
    letter-spacing: -0.03em;
  }

  .note-title::placeholder {
    color: #94a3b8;
  }

  .reading-meta {
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 10px;
    color: #64748b;
    font-size: 11px;
  }

  .rich-editor {
    min-height: 400px;
    margin-top: 24px;
    color: #334155;
    font-size: 15px;
    line-height: 1.85;
    overflow-wrap: anywhere;
  }

  .rich-editor:focus-visible {
    border-radius: 4px;
    outline: 3px solid rgba(37, 99, 235, 0.3);
    outline-offset: 6px;
  }

  .rich-editor:empty::before {
    content: attr(data-placeholder);
    color: #64748b;
    pointer-events: none;
  }

  .rich-editor :global(p) {
    margin: 0 0 15px;
  }

  .rich-editor :global(h2) {
    margin: 32px 0 12px;
    color: #0f172a;
    font-size: 21px;
    line-height: 29px;
    font-weight: 650;
    letter-spacing: -0.02em;
  }

  .rich-editor :global(h3) {
    margin: 24px 0 10px;
    color: #334155;
    font-size: 16px;
    line-height: 23px;
    font-weight: 650;
  }

  .rich-editor :global(ul) {
    margin: 0 0 16px;
    padding-left: 24px;
    list-style: disc;
  }

  .rich-editor :global(li) {
    margin-bottom: 6px;
  }

  .rich-editor :global(mark) {
    border-radius: 3px;
    padding: 1px 2px;
    background: #fef08a;
  }

  .rich-editor :global(.bible-citation) {
    position: relative;
    margin: 24px 0;
    border: 1px solid #dbeafe;
    border-radius: 14px;
    padding: 16px 18px;
    background: #eff6ff;
  }

  .rich-editor :global(.citation-reference) {
    display: block;
    margin-bottom: 7px;
    color: #1e3a8a;
    font-size: 12px;
    font-weight: 700;
  }

  .rich-editor :global(.bible-citation p) {
    margin: 0;
    color: #1e3a5f;
    font-style: italic;
  }

  .editor-footer {
    min-height: 56px;
    justify-content: space-between;
    gap: 12px;
    border-top: 1px solid #e2e8f0;
    padding: 10px 18px;
    color: #64748b;
    background: #f8fafc;
    font-size: 10px;
  }

  .editor-footer > div {
    gap: 7px;
  }

  .editor-footer button {
    flex: none;
    min-height: 44px;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 5px 11px;
    color: #1e3a8a;
    background: #fff;
    font-size: 11px;
    font-weight: 600;
  }

  .status-dot {
    width: 7px;
    height: 7px;
    flex: none;
    border-radius: 50%;
    background: #0d9488;
  }

  .status-dot.active {
    background: #dc2626;
    animation: pulse 1.4s ease-in-out infinite;
  }

  .quick-menu {
    position: fixed;
    z-index: 80;
    width: 280px;
    overflow: hidden;
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 15px;
    padding: 6px;
    color: #f8fafc;
    background: #172554;
    box-shadow: 0 18px 40px -12px rgba(15, 23, 42, 0.5);
  }

  .quick-menu-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 2px 4px 4px 8px;
    color: #bfdbfe;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .quick-menu-heading .icon-btn {
    width: 44px;
    height: 44px;
    color: #e0e7ff;
  }

  .quick-menu > button {
    width: 100%;
    min-height: 54px;
    display: flex;
    align-items: center;
    gap: 10px;
    border: 0;
    border-radius: 10px;
    padding: 8px 10px;
    color: #eff6ff;
    background: transparent;
    text-align: left;
  }

  .quick-menu > button:hover {
    background: rgba(255, 255, 255, 0.09);
  }

  .quick-menu > button > span {
    min-width: 0;
    flex: 1;
  }

  .quick-menu strong,
  .quick-menu small {
    display: block;
  }

  .quick-menu strong {
    font-size: 12px;
    line-height: 17px;
  }

  .quick-menu small {
    margin-top: 2px;
    color: #bfdbfe;
    font-size: 10px;
    line-height: 14px;
  }

  .quick-styles {
    display: flex;
    align-items: center;
    gap: 4px;
    border-top: 1px solid rgba(255, 255, 255, 0.12);
    margin-top: 5px;
    padding: 7px 5px 1px;
  }

  .quick-styles span {
    margin-right: auto;
    color: #bfdbfe;
    font-size: 10px;
  }

  .quick-styles button {
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    border: 0;
    border-radius: 7px;
    color: #fff;
    background: rgba(255, 255, 255, 0.08);
  }

  .citation-source {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    color: #64748b;
    font-size: 11px;
  }

  .passage-search {
    margin-top: 18px;
    border-top: 1px solid #e2e8f0;
    padding-top: 16px;
  }

  .passage-results {
    display: grid;
    max-height: 260px;
    gap: 6px;
    margin-top: 10px;
    overflow-y: auto;
  }

  .passage-results button {
    display: flex;
    flex-direction: column;
    gap: 5px;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 11px;
    color: #334155;
    background: #fff;
    text-align: left;
  }

  .passage-results button.selected {
    border-color: #93c5fd;
    background: #eff6ff;
  }

  .passage-results strong {
    color: #1e3a8a;
    font-size: 12px;
  }

  .passage-results span {
    display: -webkit-box;
    overflow: hidden;
    font-size: 11px;
    line-height: 17px;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
  }

  .passage-empty {
    margin: 12px 0 0;
    color: #64748b;
    font-size: 12px;
    line-height: 18px;
  }

  .color-picker {
    display: flex;
    gap: 10px;
  }

  .color-picker button {
    width: 44px;
    height: 44px;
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

  .category-manager-list {
    margin-top: 20px;
  }

  .category-manager-row {
    min-height: 52px;
    display: flex;
    align-items: center;
    gap: 9px;
    border-bottom: 1px solid #f1f5f9;
  }

  .category-manager-row strong {
    font-size: 13px;
  }

  .category-manager-row .count-label {
    margin-left: auto;
  }

  @keyframes pulse {
    50% { opacity: 0.35; }
  }

  @media (max-width: 899px) {
    .notes-layout.mobile-editor .notes-sidebar {
      display: none;
    }

    .notes-layout.mobile-list .editor-card {
      display: none;
    }

    .back-button {
      min-height: 44px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      border: 0;
      padding: 4px 3px;
      color: #1e3a8a;
      background: transparent;
      font-size: 12px;
      font-weight: 600;
    }

    .note-list {
      max-height: 360px;
    }

    .editor-body {
      padding-inline: 18px;
    }
  }

  @media (min-width: 900px) {
    .notes-layout {
      grid-template-columns: 290px minmax(0, 1fr);
      gap: 20px;
    }

    .notes-sidebar {
      position: sticky;
      top: 92px;
      max-height: calc(100dvh - 120px);
    }

    .editor-card {
      min-height: 720px;
    }
  }
</style>
