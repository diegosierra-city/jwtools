<script lang="ts">
  import { ArrowLeft, Bold, BookOpen, BookOpenText as Bible, Check, ChevronRight, Clock3, CloudCheck, FolderPlus, Italic, List, ListOrdered, Mic, Plus, Save, Search, Share2, SquarePen, Trash2, X } from '@lucide/svelte';
  import DOMPurify from 'dompurify';
  import { tick, untrack } from 'svelte';
  import { isCompleteBibleReference } from '../../lib/bible-reference';
  import { db, deleteNote, getNote, listBiblePassages, listNotes, makeId, saveNote } from '../../lib/db';
  import { mediaErrorIssue, recognitionErrorIssue, type DictationIssue } from '../../lib/dictation';
  import { formatShortDate, formatTime } from '../../lib/dates';
  import { activeProfile, notify } from '../../lib/stores/app';
  import type { BiblePassage, Note, NoteCategory } from '../../lib/types';
  import EmptyState from '../../lib/components/EmptyState.svelte';
  import Modal from '../../lib/components/Modal.svelte';

  const colors = ['#2563EB', '#0D9488', '#7C3AED', '#B45309', '#BE123C'];
  const dictationIssues: Record<DictationIssue, string> = {
    unsupported: 'Este navegador no admite dictado por voz. Abre JW Tools en Chrome actualizado o sigue escribiendo con el teclado.',
    insecure: 'El micrófono requiere HTTPS. Abre JW Tools desde una dirección HTTPS; una conexión HTTP local no permite conceder permiso.',
    permission: 'Chrome no ha concedido acceso al micrófono. Si no apareció la ventana, cambia el permiso del sitio a Permitir y vuelve a intentarlo.',
    device: 'No se pudo abrir un micrófono. Conecta o activa el dispositivo y selecciónalo como predeterminado en Chrome.',
    network: 'Chrome necesita conexión a Internet para transcribir la voz. Comprueba la red y vuelve a intentarlo.',
    service: 'El servicio de reconocimiento de voz de Chrome no está disponible. Actualiza Chrome y comprueba que una extensión o política no lo bloquee.',
    unknown: 'No se pudo iniciar el dictado. Reinicia Chrome y vuelve a intentarlo.'
  };
  const microphonePermissionLabels: Record<PermissionState | 'unknown', string> = {
    granted: 'Permitido',
    denied: 'Bloqueado',
    prompt: 'Pendiente de aprobar',
    unknown: 'No se pudo consultar'
  };
  interface EditorContext { profileId: string; noteId: string; createdAt: string; generation: number }
  interface CitationPreview { element: HTMLElement; reference: string; text: string; source: string }
  interface CaretBookmark { path: number[]; offset: number }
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
  let citationPreview = $state<CitationPreview | null>(null);
  let citationReference = $state('');
  let citationText = $state('');
  let citationSource = $state('Manual');
  let citationSearch = $state('');
  let passageResults = $state<BiblePassage[]>([]);
  let passageLoading = $state(false);
  let savedRange = $state<Range | null>(null);
  let editor = $state<HTMLDivElement>();
  let quickMenu = $state<{ x: number; y: number } | null>(null);
  let formatState = $state({ h2: false, h3: false, bold: false, italic: false, unorderedList: false, orderedList: false });
  let pressTimer: ReturnType<typeof setTimeout> | undefined;
  let listening = $state(false);
  let dictationStarting = $state(false);
  let dictationIssue = $state<DictationIssue | null>(null);
  let dictationHelpOpen = $state(false);
  let microphonePermission = $state<PermissionState | 'unknown'>('unknown');
  let recognition: SpeechRecognitionLike | null = null;
  let dictationRequest = 0;
  const citationSearchReady = $derived(isCompleteBibleReference(citationSearch));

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
      citationPreview = null;
      quickMenu = null;
      savedRange = null;
      stopDictation();
      dictationIssue = null;
      dictationHelpOpen = false;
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
    const query = citationSearch.trim();
    const generation = ++passageGeneration;
    if (!citationOpen || !profile || !citationSearchReady) {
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
    citationPreview = null;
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

  function createCitationLink(reference: string, text: string, source: string) {
    const link = document.createElement('a');
    link.className = 'bible-citation-link';
    link.href = '#';
    link.contentEditable = 'false';
    link.dataset.reference = reference;
    link.dataset.text = text;
    link.dataset.source = source;
    link.textContent = reference;
    link.title = text ? 'Ver cita completa' : 'Ver referencia bíblica';
    return link;
  }

  function readCitation(element: HTMLElement) {
    const quotedText = element.querySelector('p')?.textContent?.trim() ?? '';
    const text = element.dataset.text !== undefined
      ? element.dataset.text.trim()
      : quotedText.startsWith('“') && quotedText.endsWith('”') ? quotedText.slice(1, -1).trim() : quotedText;
    return {
      reference: element.dataset.reference?.trim()
        || element.querySelector('.citation-reference')?.textContent?.trim()
        || element.textContent?.trim()
        || '',
      text,
      source: element.dataset.source?.trim() || 'Manual'
    };
  }

  function sanitize(html: string) {
    const clean = DOMPurify.sanitize(html, {
      USE_PROFILES: { html: true },
      FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button'],
      FORBID_ATTR: ['style'],
      ALLOW_DATA_ATTR: true
    });
    if (typeof document === 'undefined') return clean;

    const template = document.createElement('template');
    template.innerHTML = clean;
    template.content.querySelectorAll<HTMLElement>('blockquote.bible-citation').forEach((legacy) => {
      const citation = readCitation(legacy);
      if (!citation.reference) return;
      const previous = legacy.previousElementSibling;
      const next = legacy.nextElementSibling;
      const link = createCitationLink(citation.reference, citation.text, citation.source);
      if (previous?.tagName === 'P') {
        if (!/\s$/.test(previous.textContent ?? '')) previous.append(' ');
        previous.append(link);
        legacy.remove();
      } else {
        legacy.replaceWith(link);
      }
      if (next?.tagName === 'P' && !next.textContent?.trim() && next.querySelector('br')) next.remove();
    });
    template.content.querySelectorAll<HTMLElement>('.bible-citation-link').forEach((link) => {
      link.contentEditable = 'false';
    });
    return template.innerHTML;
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
    stopDictation();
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
    citationPreview = null;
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
    stopDictation();
    if (!(await flushSave()) || $activeProfile?.id !== note.profileId) return;
    const latest = await getNote(note.id, note.profileId);
    if (!latest || $activeProfile?.id !== latest.profileId) return;
    selectedId = latest.id;
    citationPreview = null;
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
    stopDictation();
    if (!(await flushSave()) || !isCurrentContext(context)) return;
    await deleteNote(context.noteId);
    if (!isCurrentContext(context)) return;
    notes = notes.filter((note) => note.id !== context.noteId);
    const next = notes[0];
    selectedId = next?.id ?? null;
    citationPreview = null;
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
    if (quickMenu) updateFormatState();
  }

  function currentSelectionElement() {
    const selection = window.getSelection();
    let node: Node | null = null;
    if (selection?.rangeCount && editor?.contains(selection.getRangeAt(0).commonAncestorContainer)) {
      const range = selection.getRangeAt(0);
      node = range.startContainer === editor ? editor.childNodes[range.startOffset] ?? editor : range.startContainer;
    } else if (savedRange && editor?.contains(savedRange.commonAncestorContainer)) {
      node = savedRange.startContainer === editor ? editor.childNodes[savedRange.startOffset] ?? editor : savedRange.startContainer;
    }
    if (!node) return null;
    return node instanceof Element ? node : node.parentElement;
  }

  function updateFormatState() {
    const element = currentSelectionElement();
    if (!editor || !element || !editor.contains(element)) {
      formatState = { h2: false, h3: false, bold: false, italic: false, unorderedList: false, orderedList: false };
      return;
    }
    const heading = element.closest('h2, h3');
    const list = element.closest('ul, ol');
    const inlineBold = !!element.closest('b, strong');
    formatState = {
      h2: heading?.tagName === 'H2',
      h3: heading?.tagName === 'H3',
      bold: inlineBold || (!heading && document.queryCommandState('bold')),
      italic: !!element.closest('i, em') || (!heading && document.queryCommandState('italic')),
      unorderedList: list?.tagName === 'UL',
      orderedList: list?.tagName === 'OL'
    };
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

  function format(command: 'bold' | 'italic' | 'insertUnorderedList' | 'insertOrderedList') {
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
    const currentHeading = currentSelectionElement()?.closest('h2, h3');
    const nextBlock = currentHeading?.tagName.toLowerCase() === level ? 'p' : level;
    document.execCommand('formatBlock', false, nextBlock);
    editorHtml = sanitize(editor?.innerHTML ?? '');
    markDirty();
    quickMenu = null;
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

  function bookmarkCaret(range: Range): CaretBookmark | null {
    if (!editor) return null;
    const path: number[] = [];
    let node: Node | null = range.startContainer;
    while (node && node !== editor) {
      const parent: Node | null = node.parentNode;
      if (!parent) return null;
      path.unshift(Array.from(parent.childNodes).indexOf(node as ChildNode));
      node = parent;
    }
    return node === editor ? { path, offset: range.startOffset } : null;
  }

  function restoreCaret(bookmark: CaretBookmark) {
    if (!editor) return;
    editor.focus();
    let node: Node = editor;
    for (const index of bookmark.path) {
      const child = node.childNodes[index];
      if (!child) return;
      node = child;
    }
    const limit = node.nodeType === Node.TEXT_NODE ? node.textContent?.length ?? 0 : node.childNodes.length;
    const range = document.createRange();
    range.setStart(node, Math.min(bookmark.offset, limit));
    range.collapse(true);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  }

  function citationInsertionRange(range: Range) {
    if (!editor || range.startContainer !== editor || !range.collapsed) return range;
    const previous = editor.childNodes[range.startOffset - 1];
    const next = editor.childNodes[range.startOffset];
    const previousParagraph = previous?.nodeType === Node.ELEMENT_NODE && (previous as Element).tagName === 'P' ? previous : null;
    const nextParagraph = next?.nodeType === Node.ELEMENT_NODE && (next as Element).tagName === 'P' ? next : null;
    const paragraph = previousParagraph ?? nextParagraph;
    if (paragraph) {
      const paragraphRange = document.createRange();
      paragraphRange.selectNodeContents(paragraph);
      paragraphRange.collapse(!previousParagraph);
      return paragraphRange;
    }
    const created = document.createElement('p');
    range.insertNode(created);
    const paragraphRange = document.createRange();
    paragraphRange.selectNodeContents(created);
    paragraphRange.collapse(true);
    return paragraphRange;
  }

  function openCitationPreview(element: HTMLElement) {
    const citation = readCitation(element);
    if (!citation.reference) return;
    citationPreview = { element, ...citation };
    quickMenu = null;
  }

  function handleEditorClick(event: MouseEvent) {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const citation = target.closest<HTMLElement>('.bible-citation-link, blockquote.bible-citation');
    if (!citation || !editor?.contains(citation)) return;
    event.preventDefault();
    openCitationPreview(citation);
  }

  function handleEditorKeydown(event: KeyboardEvent) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const citation = target.closest<HTMLElement>('.bible-citation-link, blockquote.bible-citation');
    if (!citation || !editor?.contains(citation)) return;
    event.preventDefault();
    openCitationPreview(citation);
  }

  async function removeCitationPreview() {
    const preview = citationPreview;
    if (!preview || !editor || !editor.contains(preview.element)) return;
    const range = document.createRange();
    range.selectNode(preview.element);
    range.deleteContents();
    range.collapse(true);
    const caretBookmark = bookmarkCaret(range);
    citationPreview = null;
    editorHtml = sanitize(editor.innerHTML);
    markDirty();
    notify('Cita bíblica eliminada.');
    await tick();
    if (caretBookmark) restoreCaret(caretBookmark);
    else editor.focus();
    rememberSelection();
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
    const selectedRange = selection?.rangeCount ? selection.getRangeAt(0) : null;
    let caretBookmark: CaretBookmark | null = null;
    if (selectedRange && editor) {
      const range = citationInsertionRange(selectedRange);
      range.deleteContents();
      const before = document.createRange();
      before.selectNodeContents(editor);
      before.setEnd(range.startContainer, range.startOffset);
      const previousCharacter = before.toString().slice(-1);
      const link = createCitationLink(reference, text, citationSource);
      const fragment = document.createDocumentFragment();
      if (previousCharacter && !/\s/.test(previousCharacter) && !'([{«“'.includes(previousCharacter)) fragment.append(' ');
      fragment.append(link);
      range.insertNode(fragment);
      range.setStartAfter(link);
      range.collapse(true);
      selection?.removeAllRanges();
      selection?.addRange(range);
      caretBookmark = bookmarkCaret(range);
    }
    editorHtml = sanitize(editor?.innerHTML ?? '');
    markDirty();
    notify(text ? 'Cita bíblica insertada.' : 'Referencia bíblica añadida.');
    citationReference = '';
    citationText = '';
    citationSource = 'Manual';
    await tick();
    if (caretBookmark) restoreCaret(caretBookmark);
    rememberSelection();
  }

  function stopDictation() {
    dictationRequest += 1;
    dictationStarting = false;
    listening = false;
    const instance = recognition;
    recognition = null;
    try {
      instance?.stop();
    } catch {}
  }

  async function refreshMicrophonePermission() {
    try {
      const status = await navigator.permissions?.query({ name: 'microphone' as PermissionName });
      microphonePermission = status?.state ?? 'unknown';
    } catch {
      microphonePermission = 'unknown';
    }
  }

  function openDictationHelp() {
    dictationHelpOpen = true;
    void refreshMicrophonePermission();
  }

  function showDictationIssue(issue: DictationIssue) {
    stopDictation();
    dictationIssue = issue;
    openDictationHelp();
  }

  async function startDictation() {
    if (listening) {
      recognition?.stop();
      return;
    }
    if (dictationStarting) return;
    const speechWindow = window as unknown as { SpeechRecognition?: SpeechRecognitionConstructor; webkitSpeechRecognition?: SpeechRecognitionConstructor };
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      showDictationIssue('unsupported');
      return;
    }
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      showDictationIssue('insecure');
      return;
    }

    const request = ++dictationRequest;
    rememberSelection();
    dictationStarting = true;
    dictationIssue = null;
    quickMenu = null;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      if (request !== dictationRequest) return;

      const instance = new Recognition();
      instance.lang = 'es-ES';
      instance.continuous = true;
      instance.interimResults = true;
      instance.onresult = (event) => {
        if (request !== dictationRequest) return;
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
        if (request !== dictationRequest) return;
        if (event.error === 'no-speech') {
          notify('No se detectó voz. Acércate al micrófono y vuelve a intentarlo.', 'error');
          return;
        }
        const issue = recognitionErrorIssue(event.error);
        if (issue) showDictationIssue(issue);
      };
      instance.onend = () => {
        if (request !== dictationRequest || recognition !== instance) return;
        listening = false;
        recognition = null;
      };
      recognition = instance;
      listening = true;
      try {
        instance.start();
      } catch {
        showDictationIssue('unknown');
      }
    } catch (error) {
      if (request === dictationRequest) showDictationIssue(mediaErrorIssue(error));
    } finally {
      if (request === dictationRequest) dictationStarting = false;
    }
  }

  function handleContextMenu(event: MouseEvent) {
    event.preventDefault();
    rememberSelection();
    updateFormatState();
    quickMenu = { x: Math.max(12, Math.min(event.clientX, window.innerWidth - 292)), y: Math.max(12, Math.min(event.clientY, window.innerHeight - 320)) };
  }

  function handleTouchStart(event: PointerEvent) {
    if (event.pointerType !== 'touch') return;
    if (pressTimer) clearTimeout(pressTimer);
    pressTimer = setTimeout(() => {
      rememberSelection();
      updateFormatState();
      quickMenu = { x: Math.max(12, Math.min(event.clientX, window.innerWidth - 292)), y: Math.max(12, Math.min(event.clientY, window.innerHeight - 320)) };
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
        <div class="editor-header-actions"><button class="icon-btn" type="button" aria-label="Compartir nota" onclick={() => void shareNote()}><Share2 size={18} /></button><button class="icon-btn delete-note-button" type="button" aria-label="Eliminar nota" title="Eliminar nota" onclick={() => void removeCurrentNote()}><Trash2 size={19} /></button></div>
      </header>
      <div class="editor-meta">
        <label><span class="sr-only">Categoría de la nota</span><select class="category-select" bind:value={editorCategory} onchange={markDirty}><option value="">Sin categoría</option>{#each categories as category (category.id)}<option value={category.id}>{category.name}</option>{/each}</select></label>
        <button class="manual-save" type="button" onclick={() => void manualSave()}><Save size={15} />Guardar</button>
      </div>
      <div class="editor-body">
        <input class="note-title" bind:value={editorTitle} oninput={markDirty} placeholder="Título de la nota" maxlength="160" aria-label="Título de la nota" />
        <div class="reading-meta"><Clock3 size={14} /><span>{readingMinutes} min de lectura</span><span>·</span><span>Guardado local</span></div>
        <div class="rich-editor" bind:this={editor} bind:innerHTML={editorHtml} contenteditable="true" role="textbox" tabindex="0" aria-multiline="true" aria-label="Contenido de la nota" data-placeholder="Escribe tus ideas o mantén pulsado para insertar una cita…" spellcheck="true" oninput={handleEditorInput} onclick={handleEditorClick} onkeydown={handleEditorKeydown} oncontextmenu={handleContextMenu} onpointerdown={handleTouchStart} onpointerup={clearPress} onpointercancel={clearPress} onpointerleave={clearPress}></div>
      </div>
      <footer class="editor-footer"><div><span class="status-dot" class:active={listening || dictationStarting}></span>{dictationStarting ? 'Esperando permiso del micrófono…' : listening ? 'Escuchando… habla con naturalidad' : 'Mantén pulsado el texto para acciones rápidas'}</div><button type="button" onclick={() => (guideOpen = !guideOpen)}>Guía</button></footer>
    {:else}
      <EmptyState title="Crea tu primera nota" description="Organiza discursos, reuniones y seguimientos. Todo queda guardado solo en este navegador." actionLabel="Nueva nota" onAction={newNote} />
    {/if}
  </section>
</div>

{#if quickMenu}
  <div class="quick-menu" role="menu" aria-label="Acciones rápidas" style={`left:${Math.max(12, quickMenu.x)}px;top:${Math.max(12, quickMenu.y)}px`}>
    <div class="quick-menu-heading"><span>Acciones rápidas</span><button class="icon-btn" type="button" aria-label="Cerrar acciones" onclick={() => (quickMenu = null)}><X size={16} /></button></div>
    <button type="button" role="menuitem" onclick={openCitation}><Bible size={18} /><span><strong>Insertar cita bíblica</strong><small>Buscar o escribir una referencia</small></span><ChevronRight size={16} /></button>
    <button type="button" role="menuitem" onclick={startDictation} disabled={dictationStarting}><Mic size={18} /><span><strong>{dictationStarting ? 'Solicitando permiso…' : listening ? 'Detener dictado' : 'Activar dictado por voz'}</strong><small>La voz se inserta como texto</small></span><ChevronRight size={16} /></button>
    <div class="quick-styles" role="group" aria-label="Estilos de texto">
      <span>Estilos</span>
      <button type="button" class:active={formatState.h2} aria-pressed={formatState.h2} aria-label={formatState.h2 ? 'Quitar subtítulo H2' : 'Aplicar subtítulo H2'} title="Subtítulo H2" onclick={() => addHeading('h2')}>H2</button>
      <button type="button" class:active={formatState.h3} aria-pressed={formatState.h3} aria-label={formatState.h3 ? 'Quitar sección H3' : 'Aplicar sección H3'} title="Sección H3" onclick={() => addHeading('h3')}>H3</button>
      <button type="button" class:active={formatState.bold} aria-pressed={formatState.bold} aria-label="Negrita" title="Negrita" onclick={() => format('bold')}><Bold size={17} /></button>
      <button type="button" class:active={formatState.italic} aria-pressed={formatState.italic} aria-label="Cursiva" title="Cursiva" onclick={() => format('italic')}><Italic size={17} /></button>
      <button type="button" class:active={formatState.unorderedList} aria-pressed={formatState.unorderedList} aria-label="Lista con viñetas" title="Lista con viñetas" onclick={() => format('insertUnorderedList')}><List size={17} /></button>
      <button type="button" class:active={formatState.orderedList} aria-pressed={formatState.orderedList} aria-label="Lista numerada" title="Lista numerada" onclick={() => format('insertOrderedList')}><ListOrdered size={17} /></button>
    </div>
  </div>
{/if}

<Modal open={citationOpen} title="Cita bíblica" onClose={() => (citationOpen = false)} wide>
  <form id="citation-form" class="space-y-4" onsubmit={insertCitation}>
    <label><span class="field-label">Referencia</span><input class="field" bind:value={citationReference} placeholder="Ej. Juan 5:28-29" maxlength="100" required /></label>
    <label><span class="field-label">Texto de la cita <span class="font-normal text-slate-500">(opcional)</span></span><textarea class="field" bind:value={citationText} placeholder="Pega o escribe el versículo. Puedes dejar este campo vacío."></textarea></label>
    <p class="citation-source"><BookOpen size={15} />{citationSource === 'Manual' ? 'Cita manual' : 'Seleccionada de tu Biblia importada'}</p>
  </form>
  <div class="passage-search">
    <label class="search-box"><Search size={17} /><span class="sr-only">Buscar en la Biblia importada</span><input type="search" bind:value={citationSearch} placeholder="Ej. 1 Corintios 15 33" /></label>
    {#if passageLoading}<p class="passage-empty">Buscando pasajes…</p>{:else if passageResults.length > 0}
      <div class="passage-results">{#each passageResults as passage (passage.id)}<button type="button" class:selected={citationReference === passage.reference && citationText === passage.text} onclick={() => choosePassage(passage)}><strong>{passage.reference}</strong><span>{passage.text}</span></button>{/each}</div>
    {:else}<p class="passage-empty">{citationSearch ? citationSearchReady ? 'No se encontraron pasajes con esa búsqueda.' : 'Completa libro, capítulo y versículo. Ej. 1 Corintios 15 33.' : 'Escribe libro, capítulo y versículo. Ej. 1 Corintios 15 33. También puedes añadir la cita manualmente.'}</p>{/if}
  </div>
  {#snippet footer()}<button class="btn btn-secondary" type="button" onclick={() => (citationOpen = false)}>Cancelar</button><button class="btn btn-primary" type="submit" form="citation-form"><Bible size={17} />Insertar</button>{/snippet}
</Modal>

<Modal open={citationPreview !== null} title="Cita bíblica" onClose={() => (citationPreview = null)}>
  {#if citationPreview}
    <div class="citation-preview">
      <p class="citation-source"><BookOpen size={15} />{citationPreview.source === 'Manual' ? 'Cita manual' : 'Seleccionada de tu Biblia importada'}</p>
      <h3 class="citation-preview-reference">{citationPreview.reference}</h3>
      {#if citationPreview.text}
        <blockquote class="citation-preview-text">{citationPreview.text}</blockquote>
      {:else}
        <p class="citation-preview-empty">Esta cita se guardó sin texto. La referencia se mantiene en la nota.</p>
      {/if}
    </div>
  {/if}
  {#snippet footer()}<button class="btn btn-secondary" type="button" onclick={() => (citationPreview = null)}>Cerrar</button><button class="btn btn-danger" type="button" onclick={() => void removeCitationPreview()}><Trash2 size={17} />Eliminar cita</button>{/snippet}
</Modal>

<Modal open={categoryOpen} title="Categorías de notas" onClose={() => (categoryOpen = false)}>
  <form class="space-y-4" onsubmit={addCategory}>
    <label><span class="field-label">Nombre de la categoría</span><input class="field" bind:value={categoryName} placeholder="Ej. Discursos" maxlength="60" required /></label>
    <div class="color-picker" role="group" aria-label="Color de la categoría">{#each colors as color (color)}<button type="button" style={`background:${color}`} class:selected={categoryColor === color} aria-label={`Color ${color}`} aria-pressed={categoryColor === color} onclick={() => (categoryColor = color)}>{#if categoryColor === color}<Check size={15} />{/if}</button>{/each}</div>
    <button class="btn btn-primary" type="submit"><Plus size={17} />Crear categoría</button>
  </form>
  {#if categories.length > 0}<div class="category-manager-list">{#each categories as category (category.id)}<div class="category-manager-row"><span class="category-dot" style={`background:${category.color}`}></span><strong>{category.name}</strong><span class="count-label tabular">{notes.filter((note) => note.categoryId === category.id).length}</span><button class="icon-btn" type="button" aria-label={`Eliminar categoría ${category.name}`} onclick={() => void removeCategory(category)}><Trash2 size={16} /></button></div>{/each}</div>{/if}
</Modal>

<Modal open={dictationHelpOpen} title="Permisos y micrófono" onClose={() => (dictationHelpOpen = false)}>
  <div class="microphone-status" role="status">
    <span class="status-dot" class:granted={microphonePermission === 'granted'} class:denied={microphonePermission === 'denied'} class:unknown={microphonePermission === 'unknown'}></span>
    <div><strong>Estado del micrófono</strong><span>{microphonePermissionLabels[microphonePermission]}</span></div>
  </div>
  {#if dictationIssue}<p class="microphone-issue" role="alert">{dictationIssues[dictationIssue]}</p>{/if}

  <section class="microphone-help-section">
    <h3>Si no aparece la ventana de permiso</h3>
    <ol>
      <li>En PC, abre el icono situado a la izquierda de la dirección de Chrome y selecciona <strong>Configuración del sitio → Micrófono → Permitir</strong>.</li>
      <li>Si no ves esa opción, entra en <strong>Configuración → Privacidad y seguridad → Configuración de sitios → Micrófono</strong>, busca la dirección de JW Tools y cámbiala a Permitir.</li>
      <li>En Android, abre <strong>Menú → Configuración → Configuración de sitios → Micrófono</strong>, selecciona JW Tools y elige Permitir.</li>
      <li>En Windows, comprueba también <strong>Configuración → Privacidad y seguridad → Micrófono</strong> y permite el acceso para las aplicaciones de escritorio.</li>
    </ol>
  </section>

  <section class="microphone-help-section">
    <h3>Usar un micrófono USB en PC</h3>
    <p>El dictado de Chrome no permite elegir un dispositivo dentro de la nota. Usa el micrófono USB como predeterminado:</p>
    <ol>
      <li>Abre <strong>Chrome → Configuración → Privacidad y seguridad → Configuración de sitios → Micrófono</strong>.</li>
      <li>Despliega el selector de micrófono predeterminado y elige el dispositivo USB.</li>
      <li>Si no aparece, selecciónalo en <strong>Windows → Sistema → Sonido → Entrada</strong> y vuelve a abrir Chrome.</li>
    </ol>
  </section>
  <p class="microphone-note">La transcripción de Chrome puede requerir conexión a Internet, aunque la nota y el resto de JW Tools funcionen sin conexión.</p>

  {#snippet footer()}
    <button class="btn btn-secondary" type="button" onclick={() => (dictationHelpOpen = false)}>Cerrar</button>
    <button class="btn btn-primary" type="button" disabled={dictationStarting} onclick={() => { dictationHelpOpen = false; void startDictation(); }}><Mic size={17} />Reintentar dictado</button>
  {/snippet}
</Modal>

<style>
  .notes-layout {
    --notes-editor-height: calc(100dvh - 202px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px));
    display: grid;
    gap: 18px;
    align-items: start;
  }

  .notes-sidebar {
    display: flex;
    min-width: 0;
    max-height: var(--notes-editor-height);
    flex-direction: column;
    gap: 13px;
    overflow-y: auto;
    overscroll-behavior: contain;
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
    height: var(--notes-editor-height);
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .editor-card > :global(.empty-state) {
    min-height: 100%;
    flex: 1;
    border: 0;
  }

  .editor-header,
  .editor-meta,
  .editor-footer {
    flex: none;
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

  .delete-note-button {
    color: #dc2626;
  }

  .delete-note-button:hover:not(:disabled) {
    color: #b91c1c;
    background: #fef2f2;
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

  .microphone-status {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 4px 0 14px;
  }

  .microphone-status > div {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .microphone-status strong {
    color: #0f172a;
    font-size: 13px;
  }

  .microphone-status span:last-child {
    color: #64748b;
    font-size: 12px;
  }

  .status-dot.granted {
    background: #0d9488;
  }

  .status-dot.denied {
    background: #dc2626;
  }

  .status-dot.unknown {
    background: #94a3b8;
  }

  .microphone-issue {
    margin: 0;
    border: 1px solid #fecaca;
    border-radius: 10px;
    padding: 12px;
    color: #991b1b;
    background: #fef2f2;
    font-size: 12px;
    line-height: 18px;
  }

  .microphone-help-section {
    margin-top: 20px;
    border-top: 1px solid #e2e8f0;
    padding-top: 16px;
  }

  .microphone-help-section h3 {
    margin: 0 0 8px;
    color: #1e3a8a;
    font-size: 14px;
    line-height: 20px;
  }

  .microphone-help-section p,
  .microphone-help-section ol,
  .microphone-note {
    color: #475569;
    font-size: 12px;
    line-height: 18px;
  }

  .microphone-help-section p {
    margin: 0 0 8px;
  }

  .microphone-help-section ol {
    margin: 0;
    padding-left: 20px;
  }

  .microphone-help-section li + li {
    margin-top: 8px;
  }

  .microphone-help-section strong {
    color: #1e3a8a;
    font-weight: 600;
  }

  .microphone-note {
    margin: 20px 0 0;
  }

  .editor-body {
    min-height: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    padding: 18px 22px 20px;
  }

  .note-title {
    width: 100%;
    flex: none;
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
    flex: none;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 10px;
    color: #64748b;
    font-size: 11px;
  }

  .rich-editor {
    min-height: 0;
    flex: 1;
    margin-top: 18px;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-gutter: stable;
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

  .rich-editor :global(.bible-citation-link) {
    display: inline;
    margin-inline: 2px;
    border: 1px solid #bfdbfe;
    border-radius: 6px;
    padding: 1px 6px;
    color: #1d4ed8;
    background: #eff6ff;
    font-size: 0.92em;
    font-weight: 600;
    line-height: 1.55;
    overflow-wrap: anywhere;
    text-decoration-line: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 3px;
    box-decoration-break: clone;
    -webkit-box-decoration-break: clone;
  }

  .rich-editor :global(.bible-citation-link:hover) {
    border-color: #93c5fd;
    background: #dbeafe;
  }

  .rich-editor :global(.bible-citation-link:focus-visible) {
    border-radius: 4px;
    outline: 3px solid rgba(37, 99, 235, 0.3);
    outline-offset: 3px;
  }

  .citation-preview {
    padding: 4px 0;
  }

  .citation-preview .citation-source {
    margin-bottom: 14px;
  }

  .citation-preview-reference {
    margin: 0 0 16px;
    color: #1e3a8a;
    font-size: 24px;
    line-height: 31px;
    font-weight: 700;
    letter-spacing: -0.02em;
    overflow-wrap: anywhere;
  }

  .citation-preview-text {
    margin: 0;
    color: #334155;
    font-size: 16px;
    line-height: 1.75;
    white-space: pre-line;
    overflow-wrap: anywhere;
  }

  .citation-preview-empty {
    margin: 0;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    padding: 16px;
    color: #475569;
    background: #f8fafc;
    font-size: 14px;
    line-height: 22px;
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
    width: min(280px, calc(100vw - 24px));
    max-height: calc(100dvh - 24px);
    overflow: auto;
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

  .quick-menu > button:disabled {
    opacity: 0.6;
    cursor: wait;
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
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;
    border-top: 1px solid rgba(255, 255, 255, 0.12);
    margin-top: 5px;
    padding: 7px 5px 1px;
  }

  .quick-styles span {
    grid-column: 1 / -1;
    color: #bfdbfe;
    font-size: 10px;
  }

  .quick-styles button {
    width: 100%;
    height: 44px;
    display: grid;
    place-items: center;
    border: 0;
    border-radius: 7px;
    color: #fff;
    background: rgba(255, 255, 255, 0.08);
    font-weight: 700;
  }

  .quick-styles button:hover {
    background: rgba(255, 255, 255, 0.16);
  }

  .quick-styles button[aria-pressed='true'] {
    color: #172554;
    background: #99f6e4;
    box-shadow: inset 0 0 0 1px rgba(15, 23, 42, 0.12);
  }

  .quick-styles button[aria-pressed='true']:hover {
    background: #5eead4;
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
      max-height: var(--notes-editor-height);
    }
  }

  @media (min-width: 1024px) {
    .notes-layout {
      --notes-editor-height: calc(100dvh - 210px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px));
    }

    .notes-sidebar {
      top: 96px;
    }
  }

  @media (max-height: 600px) {
    .editor-header {
      min-height: 44px;
      padding: 0 12px;
    }

    .editor-meta {
      padding: 0 12px;
    }

    .category-select,
    .manual-save {
      min-height: 40px;
    }

    .editor-footer,
    .reading-meta {
      display: none;
    }

    .editor-body {
      padding: 8px 16px 10px;
    }

    .note-title {
      font-size: 24px;
      line-height: 1.15;
    }

    .rich-editor {
      margin-top: 8px;
    }
  }

  @media (max-height: 420px) {
    .editor-meta {
      display: none;
    }
  }
</style>
