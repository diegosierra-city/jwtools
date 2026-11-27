<script lang="ts">
  import { BookOpen, CalendarDays, MapPinned, NotebookPen, UsersRound } from '@lucide/svelte';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { APP_VERSION } from '../app-version';

  let { variant = 'bottom' }: { variant?: 'side' | 'bottom' } = $props();

  const items = [
    { href: '/calendario', label: 'Calendario', icon: CalendarDays, matches: ['/', '/calendario'] },
    { href: '/revisitas', label: 'Revisitas', icon: UsersRound, matches: ['/revisitas'] },
    { href: '/estudios', label: 'Estudios', icon: BookOpen, matches: ['/estudios'] },
    { href: '/mapa', label: 'Mapa', icon: MapPinned, matches: ['/mapa'] },
    { href: '/notas', label: 'Notas', icon: NotebookPen, matches: ['/notas'] }
  ] as const;

  const routePath = $derived(page.url.pathname.slice(resolve('/').length - 1) || '/');

  function isActive(matches: readonly string[]) {
    return matches.some((match) => match === '/' ? routePath === '/' : routePath.startsWith(match));
  }
</script>

{#if variant === 'side'}
  <aside class="side-nav" aria-label="Navegación principal">
    <a class="brand" href={resolve('/')} aria-label="JW Tools, agenda de hoy">
      <span class="brand-mark">JW</span>
      <span>
        <strong>JW Tools</strong>
        <small>Tu espacio de organización</small>
        <small class="brand-version">v{APP_VERSION}</small>
      </span>
    </a>
    <nav>
      {#each items as item (item.href)}
        <a href={resolve(item.href)} class:active={isActive(item.matches)} aria-current={isActive(item.matches) ? 'page' : undefined}>
          <item.icon size={21} strokeWidth={1.75} />
          <span>{item.label}</span>
        </a>
      {/each}
    </nav>
    <div class="local-note">
      <span class="status-dot"></span>
      <span>Datos guardados en este dispositivo</span>
    </div>
  </aside>
{:else}
  <nav class="bottom-nav" aria-label="Navegación principal">
    {#each items as item (item.href)}
      <a href={resolve(item.href)} class:active={isActive(item.matches)} aria-current={isActive(item.matches) ? 'page' : undefined}>
        <span class="nav-icon"><item.icon size={22} strokeWidth={1.75} /></span>
        <span>{item.label}</span>
      </a>
    {/each}
  </nav>
{/if}

<style>
  .brand {
    display: flex;
    align-items: center;
    gap: 12px;
    color: #0f172a;
    text-decoration: none;
  }

  .brand-mark {
    width: 40px;
    height: 40px;
    display: grid;
    flex: none;
    place-items: center;
    border-radius: 12px;
    color: #fff;
    background: #1e3a8a;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: -0.02em;
  }

  .brand strong,
  .brand small {
    display: block;
  }

  .brand strong {
    font-size: 18px;
    line-height: 24px;
    letter-spacing: -0.02em;
  }

  .brand small {
    margin-top: 2px;
    color: #64748b;
    font-size: 11px;
    line-height: 16px;
  }

  .brand .brand-version {
    margin-top: 4px;
    font-size: 10px;
    font-variant-numeric: tabular-nums;
    font-weight: 600;
    line-height: 14px;
  }

  .side-nav {
    position: fixed;
    inset: 0 auto 0 0;
    z-index: 30;
    width: 244px;
    display: flex;
    flex-direction: column;
    padding: 28px 18px 22px;
    border-right: 1px solid #e2e8f0;
    background: #fff;
  }

  .side-nav > .brand {
    padding: 0 8px;
  }

  .side-nav nav {
    display: grid;
    gap: 6px;
    margin-top: 38px;
  }

  .side-nav nav a {
    min-height: 48px;
    display: flex;
    align-items: center;
    gap: 12px;
    border-radius: 12px;
    padding: 11px 14px;
    color: #475569;
    font-size: 14px;
    font-weight: 600;
    text-decoration: none;
    transition: color 160ms ease-out, background-color 160ms ease-out;
  }

  .side-nav nav a:hover {
    color: #1e3a8a;
    background: #f8fafc;
  }

  .side-nav nav a.active {
    color: #1e3a8a;
    background: #eff6ff;
  }

  .local-note {
    display: flex;
    align-items: flex-start;
    gap: 9px;
    margin-top: auto;
    border-radius: 12px;
    padding: 12px;
    color: #475569;
    background: #f8fafc;
    font-size: 11px;
    line-height: 16px;
  }

  .status-dot {
    width: 8px;
    height: 8px;
    flex: none;
    margin-top: 4px;
    border-radius: 50%;
    background: #0d9488;
    box-shadow: 0 0 0 3px #ccfbf1;
  }

  .bottom-nav {
    position: fixed;
    inset: auto 0 0;
    z-index: 40;
    height: calc(76px + var(--safe-bottom));
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    padding: 6px 8px var(--safe-bottom);
    border-top: 1px solid #e2e8f0;
    background: rgba(255, 255, 255, 0.98);
  }

  .bottom-nav a {
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    border-radius: 12px;
    color: #64748b;
    font-size: 10px;
    line-height: 14px;
    font-weight: 500;
    text-decoration: none;
  }

  .nav-icon {
    width: 52px;
    height: 30px;
    display: grid;
    place-items: center;
    border-radius: 10px;
    transition: background-color 160ms ease-out;
  }

  .bottom-nav a.active {
    color: #1e3a8a;
    font-weight: 700;
  }

  .bottom-nav a.active .nav-icon {
    background: #eff6ff;
  }

  @media (min-width: 1024px) {
    .bottom-nav {
      display: none;
    }
  }

  @media (max-width: 1023px) {
    .side-nav {
      display: none;
    }
  }
</style>
