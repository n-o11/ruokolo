<script lang="ts">
  import { pwa, installRuokolo } from './pwa.svelte';
  let error = $state(false);
  async function install() {
    try { await installRuokolo(); }
    catch { error = true; }
  }
</script>

<section class="settings-section install-section" id="install">
  <h2>Install Ruokolo</h2>
  {#if pwa.standalone}
    <p role="status">Ruokolo is open as an installed app.</p>
  {:else if pwa.installAvailable && pwa.ready && !pwa.scopeConflict}
    <button class="primary" type="button" onclick={install}>Install Ruokolo</button>
  {/if}
  {#if error}<p role="status">The browser could not open the installation prompt. You can try its menu.</p>{/if}
  <dl class="install-platforms">
    <div><dt>iPhone or iPad</dt><dd>Open Ruokolo in Safari. Tap Share, choose Add to Home Screen, then tap Add.</dd></div>
    <div><dt>Android</dt><dd>Open the browser menu and look for Install app or Add to Home screen.</dd></div>
    <div><dt>Desktop</dt><dd>In a browser that supports installation, look for the install icon in the address bar or the installation option in the browser menu.</dd></div>
  </dl>
  <p>After the first successful online load, the app can open offline. Entries stay in this browser profile. Keep backups before changing devices, browser profiles, or site addresses.</p>
  <p role="status">{pwa.scopeConflict ? 'Another service worker controls this app path. Use a separate site address or app path to enable offline access.' :
    pwa.ready ? 'The app is cached and ready to open offline.' :
    pwa.error ? 'Offline setup could not finish. Open the production app online and reload to try again.' :
    'The production app prepares offline access during its first online visit.'}</p>
</section>
