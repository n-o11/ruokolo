<script lang="ts">
  import { base, resolve } from '$app/paths';
  import TrackerSettings from '$lib/ui/TrackerSettings.svelte';
  import { liveQuery } from 'dexie';
  import { db } from '$lib/data/database';
  import type { Preferences, Theme } from '$lib/data/database';
  import { appearance, setPalette, setTheme } from '$lib/ui/theme.svelte';
  import DataManagement from '$lib/ui/DataManagement.svelte';
  import InstallGuidance from '$lib/ui/InstallGuidance.svelte';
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
<h1>Settings</h1>
<div class="view-switch actions" role="navigation" aria-label="Settings sections">
  <a class="button" href="#trackers">My trackers</a>
  <a class="button" href="#catalogue">Catalogue</a>
  <a class="button" href="#preferences">Preferences</a>
  <a class="button" href="#data-management">Data</a>
  <a class="button" href="#install">Install</a>
</div>
<TrackerSettings>
  <h3>Journal features</h3>
  <div class="actions"><a class="button" href={resolve('/challenges')}>Challenges</a></div>
  {#if preferencesLoaded}
  <label class="inline-field"><input type="checkbox" checked={preferences?.advancedControls ?? false}
    onchange={(event) => savePreference({ advancedControls: event.currentTarget.checked })} /> Show advanced controls</label>
  <label class="inline-field"><input type="checkbox" checked={preferences?.showPlantLogging ?? false}
    onchange={(event) => savePreference({ showPlantLogging: event.currentTarget.checked })} /> Show plant logging (plant diversity)</label>
  {/if}
  {#if error}<p role="alert">{error}</p>{/if}
  <h3>Appearance</h3>
  <div class="actions appearance-fields">
    <div>
      <label for="colour-palette">Colour palette</label>
      <select id="colour-palette" value={appearance.palette} onchange={(event) => setPalette(event.currentTarget.value === 'botanical' ? 'botanical' : 'teal')}>
        <option value="teal">Modern Teal</option>
        <option value="botanical">Botanical</option>
      </select>
    </div>
    <div>
      <label for="theme">Theme</label>
      <select id="theme" value={appearance.theme} disabled={appearance.status === 'loading' || appearance.status === 'saving'}
        onchange={(event) => void setTheme(event.currentTarget.value as Theme)}>
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </div>
  </div>
  {#if appearance.status === 'error'}
    <p role="status">Browser storage could not be accessed for your theme preference.</p>
  {/if}
</TrackerSettings>
<InstallGuidance />
<DataManagement />

<section class="settings-section" aria-labelledby="about-ruokolo">
  <h2 id="about-ruokolo">About Ruokolo</h2>
  <p>Source-available under the <a href={base + '/LICENSE'} data-sveltekit-reload>PolyForm Strict License 1.0.0</a>.</p>
  <p><a href={base + '/THIRD-PARTY-NOTICES.md'} data-sveltekit-reload>Third-party notices</a></p>
</section>
