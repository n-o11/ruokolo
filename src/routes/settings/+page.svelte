<script lang="ts">
  import { base, resolve } from '$app/paths';
  import TrackerSettings from '$lib/ui/TrackerSettings.svelte';
  import { liveQuery } from 'dexie';
  import { db } from '$lib/data/database';
  import type { Preferences, Theme } from '$lib/data/database';
  import { appearance, setPalette, setTheme } from '$lib/ui/theme.svelte';
  import DataManagement from '$lib/ui/DataManagement.svelte';
  import InstallGuidance from '$lib/ui/InstallGuidance.svelte';
  import { page } from '$app/state';
  import { ChevronLeft, ChevronRight, Flag, Leaf, Settings2 } from '$lib/ui/icons';
  import Database from 'lucide-svelte/icons/database';
  import Download from 'lucide-svelte/icons/download';
  import Info from 'lucide-svelte/icons/info';
  import Palette from 'lucide-svelte/icons/palette';
  import Sun from 'lucide-svelte/icons/sun';
  let section = $derived(page.url.hash.slice(1));
  let active = $state(0);
  let challenges = $state(0);
  $effect(() => {
    const sub = liveQuery(async () => ({
      active: (await db.trackers.toArray()).filter(t => t.enabled && !t.archived).length,
      goals: await db.challenges.count()
    })).subscribe(({ active: count, goals }) => { active = count; challenges = goals; });
    return () => sub.unsubscribe();
  });
  let preferences = $state<Preferences>();
  let preferencesLoaded = $state(false);
  let error = $state('');
  $effect(() => {
    const subscription = liveQuery(() => db.settings.get('preferences')).subscribe({
      next: (value) => { preferences = value; preferencesLoaded = true; },
      error: () => { error = 'Your preferences could not be loaded.'; }
    });
    return () => subscription.unsubscribe();
  });
  async function savePreference(patch: { advancedControls?: boolean; showPlantLogging?: boolean }) {
    try { await db.updatePreferences(patch); error = ''; }
    catch { error = 'Your preference could not be saved.'; }
  }
</script>

<svelte:head><title>Settings · Ruokolo</title></svelte:head>
{#if ['trackers', 'catalogue', 'data-management', 'install', 'about'].includes(section)}
  <a class="settings-back" href={resolve('/settings')}><ChevronLeft size={18} /> Settings</a>
{/if}
{#if section === 'trackers' || section === 'catalogue'}
  <TrackerSettings>
    <label class="inline-field"><input type="checkbox" checked={preferences?.advancedControls ?? false}
      onchange={(event) => savePreference({ advancedControls: event.currentTarget.checked })} /> Show advanced controls</label>
  </TrackerSettings>
{:else if section === 'install'}
  <InstallGuidance />
{:else if section === 'data-management'}
  <DataManagement />
{:else if section === 'about'}
<section class="settings-section" aria-labelledby="about-ruokolo">
  <h2 id="about-ruokolo">About Ruokolo</h2>
  <p>Understand how your lifestyle affects your health.</p>
  <p>Explore patterns in your lifestyle and health journal. Associations alone cannot establish cause.</p>
  <p>Source-available under the <a href={base + '/LICENSE'} data-sveltekit-reload>PolyForm Strict License 1.0.0</a>.</p>
  <p><a href={base + '/THIRD-PARTY-NOTICES.md'} data-sveltekit-reload>Third-party notices</a></p>
</section>

{:else}
  <h1>Settings</h1>
  <div class="settings-home" id="preferences">
    <a id="trackers" href="#trackers"><Settings2 size={20}/><span>My trackers</span><small>{active} active</small><ChevronRight size={18}/></a>
    {#if preferencesLoaded}
      <label><Leaf size={20}/><span>Show plant logging</span>
        <input type="checkbox" checked={preferences?.showPlantLogging ?? false}
          onchange={(event) => savePreference({ showPlantLogging: event.currentTarget.checked })} />
      </label>
    {/if}
    <label><Sun size={20}/><span>Theme</span>
      <select aria-label="Theme" value={appearance.theme} disabled={appearance.status === 'loading' || appearance.status === 'saving'}
        onchange={(event) => void setTheme(event.currentTarget.value as Theme)}>
        <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
      </select>
    </label>
    <label><Palette size={20}/><span>Palette</span>
      <select aria-label="Colour palette" value={appearance.palette} onchange={(event) => setPalette(event.currentTarget.value === 'botanical' ? 'botanical' : 'teal')}>
        <option value="teal">Modern Teal</option><option value="botanical">Botanical</option>
      </select>
    </label>
    {#if !challenges}<a href={resolve('/challenges')}><Flag size={20}/><span>Challenges</span><ChevronRight size={18}/></a>{/if}
    <a class="data-link" id="data-management" href="#data-management"><Database size={20}/><span>Data &amp; backups</span><ChevronRight size={18}/></a>
    <a id="install" href="#install"><Download size={20}/><span>Install &amp; offline</span><ChevronRight size={18}/></a>
    <a id="about" href="#about"><Info size={20}/><span>About Ruokolo</span><ChevronRight size={18}/></a>
  </div>
  {#if appearance.status === 'error'}<p role="status">Browser storage could not be accessed for your theme preference.</p>{/if}
{/if}
{#if error}<p role="alert">{error}</p>{/if}
