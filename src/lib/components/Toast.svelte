<script lang="ts">
  import { CheckCircle2, CircleAlert, Info, X } from '@lucide/svelte';
  import { toast } from '../stores/app';

  function close() {
    toast.set(null);
  }
</script>

{#if $toast}
  <div class="toast" class:error={$toast.type === 'error'} class:info={$toast.type === 'info'} role="status" aria-live="polite">
    <span class="toast-icon">
      {#if $toast.type === 'error'}
        <CircleAlert size={19} />
      {:else if $toast.type === 'info'}
        <Info size={19} />
      {:else}
        <CheckCircle2 size={19} />
      {/if}
    </span>
    <span>{$toast.message}</span>
    <button type="button" aria-label="Cerrar aviso" onclick={close}><X size={16} /></button>
  </div>
{/if}

<style>
  .toast {
    position: fixed;
    left: 50%;
    bottom: calc(92px + var(--safe-bottom));
    z-index: 100;
    width: max-content;
    max-width: calc(100% - 32px);
    display: flex;
    align-items: center;
    gap: 10px;
    transform: translateX(-50%);
    border: 1px solid #99f6e4;
    border-radius: 14px;
    padding: 12px 12px 12px 15px;
    color: #115e59;
    background: #f0fdfa;
    box-shadow: 0 12px 28px -8px rgba(15, 23, 42, 0.2);
    font-size: 13px;
    line-height: 18px;
    font-weight: 600;
    animation: toast-in 220ms ease-out both;
  }

  .toast.error {
    color: #991b1b;
    border-color: #fecaca;
    background: #fef2f2;
  }

  .toast.info {
    color: #1e3a8a;
    border-color: #bfdbfe;
    background: #eff6ff;
  }

  .toast-icon {
    flex: none;
  }

  .toast button {
    width: 28px;
    height: 28px;
    display: grid;
    flex: none;
    place-items: center;
    border: 0;
    border-radius: 8px;
    color: inherit;
    background: transparent;
  }

  .toast button:hover {
    background: rgba(15, 23, 42, 0.06);
  }

  @keyframes toast-in {
    from {
      opacity: 0;
      transform: translate(-50%, 10px);
    }
    to {
      opacity: 1;
      transform: translate(-50%, 0);
    }
  }

  @media (min-width: 1024px) {
    .toast {
      left: calc(50% + 122px);
      bottom: 24px;
    }
  }
</style>
