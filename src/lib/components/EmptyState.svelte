<script lang="ts">
  import { Inbox } from '@lucide/svelte';

  let {
    title,
    description,
    actionLabel,
    onAction
  }: {
    title: string;
    description: string;
    actionLabel?: string;
    onAction?: () => void;
  } = $props();
</script>

<div class="empty-state">
  <span class="empty-icon"><Inbox size={25} strokeWidth={1.6} /></span>
  <h3>{title}</h3>
  <p>{description}</p>
  {#if actionLabel && onAction}
    <button class="btn btn-primary" type="button" onclick={onAction}>{actionLabel}</button>
  {/if}
</div>

<style>
  .empty-state {
    display: flex;
    min-height: 220px;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    border: 1px dashed #cbd5e1;
    border-radius: 16px;
    padding: 28px 20px;
    text-align: center;
    background: rgba(255, 255, 255, 0.6);
  }

  .empty-icon {
    width: 52px;
    height: 52px;
    display: grid;
    place-items: center;
    border-radius: 16px;
    color: #1e3a8a;
    background: #eff6ff;
  }

  h3 {
    margin: 16px 0 0;
    font-size: 16px;
    line-height: 22px;
    font-weight: 600;
  }

  p {
    max-width: 42ch;
    margin: 7px 0 0;
    color: #64748b;
    font-size: 13px;
    line-height: 19px;
  }

  .empty-state :global(.btn) {
    margin-top: 18px;
  }
</style>
