<script lang="ts">
  import '@fontsource-variable/inter';
  import '../app.css';
  import { AlertTriangle, ChevronDown, RefreshCw, UserRound } from '@lucide/svelte';
  import { onMount, type Snippet } from 'svelte';
  import { asset, resolve } from '$app/paths';
  import { page } from '$app/state';
  import Navigation from '../lib/components/Navigation.svelte';
  import ProfileMenu from '../lib/components/ProfileMenu.svelte';
  import Toast from '../lib/components/Toast.svelte';
  import { APP_VERSION } from '../lib/app-version';
  import { activeProfile, dbError, initializeApp, ready } from '../lib/stores/app';

  let { children }: { children: Snippet } = $props();
  let profileOpen = $state(false);

  const titles: Record<string, string> = {
    '/': 'Agenda de hoy',
    '/calendario': 'Calendario',
    '/revisitas': 'Revisitas',
    '/estudios': 'Estudios',
    '/mapa': 'Mapa',
    '/notas': 'Notas'
  };

  const routePath = $derived(page.url.pathname.slice(resolve('/').length - 1) || '/');
  let title = $derived(titles[routePath] ?? 'JW Tools');

  onMount(() => {
    void initializeApp();
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      void navigator.serviceWorker.register(asset('sw.js')).catch(() => {
        // The app remains usable online when service workers are unavailable.
      });
    }
  });
</script>

<svelte:head>
  <title>{title} · JW Tools</title>
</svelte:head>

<div class="app-shell">
  <Navigation variant="side" />

  <div class="main-column">
    <header class="app-header">
      <div class="header-brand">
        <a href={resolve('/')} class="mobile-brand" aria-label="JW Tools, agenda de hoy">
          <span class="mobile-mark">JW</span>
          <span class="mobile-version">v{APP_VERSION}</span>
        </a>
        <div>
          <p class="header-product">JW Tools</p>
          <p class="header-page">{title}</p>
        </div>
      </div>
      <button class="profile-button" type="button" onclick={() => (profileOpen = true)} aria-label="Abrir perfil y datos">
        <span class="profile-avatar" style={`background:${$activeProfile?.color ?? '#1E3A8A'}14;color:${$activeProfile?.color ?? '#1E3A8A'}`}>
          {#if $activeProfile}{$activeProfile.name.slice(0, 1).toUpperCase()}{:else}<UserRound size={18} />{/if}
        </span>
        <span class="profile-name">{$activeProfile?.name ?? 'Cargando…'}</span>
        <ChevronDown size={16} class="text-slate-400" />
      </button>
    </header>

    <main class="app-content">
      {#if !$ready}
        <div class="loading-state" role="status">
          <span class="loading-mark">JW</span>
          <p>Abriendo tu espacio local…</p>
        </div>
      {:else if $dbError}
        <div class="error-state" role="alert">
          <AlertTriangle size={28} />
          <h1>No se pudo abrir el almacenamiento</h1>
          <p>{$dbError}</p>
          <p>Comprueba que el navegador permite datos locales y que no estás usando una ventana privada restrictiva.</p>
          <button class="btn btn-primary" type="button" onclick={() => window.location.reload()}><RefreshCw size={17} />Reintentar</button>
        </div>
      {:else}
        {@render children()}
      {/if}
    </main>
  </div>

  <Navigation variant="bottom" />
  <ProfileMenu open={profileOpen} onClose={() => (profileOpen = false)} />
  <Toast />
</div>

<style>
  .main-column {
    min-height: 100vh;
  }

  .app-header {
    position: sticky;
    top: 0;
    z-index: 25;
    min-height: 68px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: max(10px, env(safe-area-inset-top)) 16px 10px;
    border-bottom: 1px solid rgba(226, 232, 240, 0.9);
    background: rgba(248, 250, 252, 0.94);
    backdrop-filter: blur(12px);
  }

  .header-brand,
  .profile-button {
    display: flex;
    align-items: center;
  }

  .header-brand {
    gap: 10px;
  }

  .mobile-brand {
    display: none;
    text-decoration: none;
  }

  .mobile-mark {
    width: 34px;
    height: 34px;
    display: grid;
    place-items: center;
    border-radius: 10px;
    color: #fff;
    background: #1e3a8a;
    font-size: 11px;
    font-weight: 700;
  }

  .mobile-version {
    color: #64748b;
    font-size: 9px;
    font-variant-numeric: tabular-nums;
    font-weight: 600;
    line-height: 12px;
    white-space: nowrap;
  }

  .header-product,
  .header-page {
    margin: 0;
  }

  .header-product {
    font-size: 17px;
    line-height: 22px;
    font-weight: 700;
    letter-spacing: -0.02em;
  }

  .header-page {
    margin-top: 1px;
    color: #64748b;
    font-size: 11px;
    line-height: 15px;
  }

  .profile-button {
    min-height: 44px;
    gap: 8px;
    border: 0;
    border-radius: 12px;
    padding: 4px 7px 4px 4px;
    color: #0f172a;
    background: transparent;
  }

  .profile-button:hover {
    background: #f1f5f9;
  }

  .profile-avatar {
    width: 36px;
    height: 36px;
    display: grid;
    flex: none;
    place-items: center;
    border: 1px solid rgba(148, 163, 184, 0.25);
    border-radius: 50%;
    font-size: 13px;
    font-weight: 700;
  }

  .profile-name {
    max-width: 130px;
    overflow: hidden;
    font-size: 12px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .loading-state,
  .error-state {
    min-height: 60vh;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
  }

  .loading-mark {
    width: 54px;
    height: 54px;
    display: grid;
    place-items: center;
    border-radius: 16px;
    color: #fff;
    background: #1e3a8a;
    font-size: 15px;
    font-weight: 700;
    animation: loading-pulse 1.4s ease-in-out infinite alternate;
  }

  .loading-state p {
    margin: 16px 0 0;
    color: #64748b;
    font-size: 14px;
  }

  .error-state {
    border: 1px solid #fecaca;
    border-radius: 20px;
    padding: 32px 20px;
    color: #991b1b;
    background: #fff;
  }

  .error-state h1 {
    margin: 16px 0 0;
    font-size: 22px;
    line-height: 30px;
  }

  .error-state p {
    max-width: 54ch;
    margin: 10px 0 0;
    color: #64748b;
    font-size: 14px;
    line-height: 21px;
  }

  .error-state .btn {
    margin-top: 20px;
  }

  @keyframes loading-pulse {
    from { opacity: 0.65; transform: scale(0.96); }
    to { opacity: 1; transform: scale(1); }
  }

  @media (max-width: 1023px) {
    .mobile-brand {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
    }

    .header-product {
      display: none;
    }

    .header-page {
      margin: 0;
      color: #0f172a;
      font-size: 16px;
      font-weight: 700;
      letter-spacing: -0.01em;
    }
  }

  @media (min-width: 1024px) {
    .main-column {
      padding-left: 244px;
    }

    .app-header {
      min-height: 76px;
      padding: 14px 32px;
    }

    .header-product {
      display: none;
    }

    .header-page {
      margin: 0;
      color: #0f172a;
      font-size: 20px;
      line-height: 28px;
      font-weight: 700;
      letter-spacing: -0.02em;
    }
  }

  @media (max-width: 389px) {
    .profile-name {
      display: none;
    }
  }
</style>
