<script lang="ts">
  import { X } from '@lucide/svelte';
  import type { Snippet } from 'svelte';

  let {
    open = false,
    title,
    onClose,
    children,
    footer,
    wide = false
  }: {
    open?: boolean;
    title: string;
    onClose: () => void;
    children: Snippet;
    footer?: Snippet;
    wide?: boolean;
  } = $props();

  let dialog = $state<HTMLDialogElement>();
  let titleId = `modal-${Math.random().toString(36).slice(2)}`;

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      document.body.style.overflow = 'hidden';
    } else if (!open && dialog.open) {
      dialog.close();
      document.body.style.overflow = '';
    }
  });

  function handleBackdrop(event: MouseEvent) {
    if (event.target === dialog) onClose();
  }
</script>

<dialog
  bind:this={dialog}
  class="modal"
  class:wide
  aria-labelledby={titleId}
  onclose={onClose}
  oncancel={(event) => {
    event.preventDefault();
    onClose();
  }}
  onclick={handleBackdrop}
>
  <div class="modal-panel">
    <header class="modal-header">
      <h2 id={titleId}>{title}</h2>
      <button class="icon-btn" type="button" aria-label="Cerrar" onclick={onClose}>
        <X size={20} />
      </button>
    </header>
    <div class="modal-body">
      {@render children()}
    </div>
    {#if footer}
      <footer class="modal-footer">
        {@render footer()}
      </footer>
    {/if}
  </div>
</dialog>

<style>
  .modal {
    width: min(100%, 520px);
    max-width: calc(100% - 24px);
    max-height: calc(100dvh - 32px);
    margin: auto;
    padding: 0;
    overflow: hidden;
    border: 0;
    border-radius: 24px;
    color: #0f172a;
    background: #fff;
    box-shadow: 0 24px 60px -12px rgba(15, 23, 42, 0.28), 0 8px 20px -8px rgba(15, 23, 42, 0.16);
  }

  .modal.wide {
    width: min(100%, 760px);
  }

  .modal::backdrop {
    background: rgba(15, 23, 42, 0.42);
    backdrop-filter: blur(2px);
  }

  .modal-panel {
    display: flex;
    max-height: calc(100dvh - 32px);
    flex-direction: column;
  }

  .modal-header {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 18px 20px 12px;
  }

  .modal-header h2 {
    margin: 0;
    font-size: 20px;
    line-height: 28px;
    font-weight: 700;
    letter-spacing: -0.02em;
  }

  .modal-body {
    overflow-y: auto;
    padding: 8px 20px 20px;
  }

  .modal-footer {
    display: flex;
    flex: none;
    justify-content: flex-end;
    gap: 10px;
    padding: 14px 20px max(14px, env(safe-area-inset-bottom));
    border-top: 1px solid #e2e8f0;
    background: #fff;
  }

  @media (max-width: 639px) {
    .modal {
      width: 100%;
      max-width: none;
      max-height: calc(100dvh - 20px);
      margin: auto 0 0;
      border-radius: 24px 24px 0 0;
    }

    .modal-panel {
      max-height: calc(100dvh - 20px);
    }
  }
</style>
