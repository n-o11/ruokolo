<script lang="ts">
  import { locale, translate as t } from '$lib/i18n';
  import { pwa, installRuokolo } from './pwa.svelte';
  let error = $state(false);
  async function install() {
    try { await installRuokolo(); }
    catch { error = true; }
  }
</script>

<section class="settings-section install-section" id="install">
  <h2>{t("Install Ruokolo", $locale)}</h2>
  {#if pwa.standalone}
    <p role="status">{t("Ruokolo is open as an installed app.", $locale)}</p>
  {:else if pwa.installAvailable && pwa.ready && !pwa.scopeConflict}
    <button class="primary" type="button" onclick={install}>{t("Install Ruokolo", $locale)}</button>
  {/if}
  {#if error}<p role="status">{t("The browser could not open the installation prompt. You can try its menu.", $locale)}</p>{/if}
  <dl class="install-platforms">
    <div><dt>{t("iPhone or iPad", $locale)}</dt><dd>{t("Open Ruokolo in Safari. Tap Share, choose Add to Home Screen, then tap Add.", $locale)}</dd></div>
    <div><dt>{t("Android", $locale)}</dt><dd>{t("Open the browser menu and look for Install app or Add to Home screen.", $locale)}</dd></div>
    <div><dt>{t("Desktop", $locale)}</dt><dd>{t("In a browser that supports installation, look for the install icon in the address bar or the installation option in the browser menu.", $locale)}</dd></div>
  </dl>
  <p>{t("After the first successful online load, the app can open offline. Entries stay in this browser profile. Keep backups before changing devices, browser profiles, or site addresses.", $locale)}</p>
  <p role="status">{pwa.scopeConflict ? t("Another service worker controls this app path. Use a separate site address or app path to enable offline access.", $locale) :
    pwa.ready ? t("The app is cached and ready to open offline.", $locale) :
    pwa.error ? t("Offline setup could not finish. Open the production app online and reload to try again.", $locale) :
    t("The production app prepares offline access during its first online visit.", $locale)}</p>
</section>
