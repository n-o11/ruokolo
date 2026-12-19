<script lang="ts">
  import {browser} from '$app/environment';
  import { locale, translate as t } from '$lib/i18n';
  import WhyItMatters from '$lib/ui/WhyItMatters.svelte';
  import {changeGardenWeekStart} from '$lib/garden/store';
  import CircleHelp from 'lucide-svelte/icons/circle-help';
  import {settingsExplanation} from '$lib/garden/editorial';
  import { base, resolve } from '$app/paths';
  import TrackerSettings from '$lib/ui/TrackerSettings.svelte';
  import { liveQuery } from 'dexie';
  import { db } from '$lib/data/database';
  import { appVersion } from '$lib/data/backup';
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
  async function savePreference(patch: { gardenEnabled?: boolean; unitSystem?: 'metric' | 'us'; weekStart?: 0 | 5 | 6; advancedControls?: boolean; showPlantLogging?: boolean; language?: 'en' | 'de'; iconStyle?: 'line' | 'emoji' | 'none' }) {
    try { if(patch.weekStart!==undefined)await changeGardenWeekStart(patch.weekStart);else await db.updatePreferences(patch); error = ''; }
    catch { error = 'Your preference could not be saved.'; }
  }
  let shared = $state('');
  async function share() {
    const url='https://n-o11.github.io/ruokolo/';
    if(navigator.share) {
      try { await navigator.share({title:'Ruokolo',url}); return; }
      catch(e) { if(e instanceof DOMException && e.name==='AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); shared=t('Link copied', $locale); }
    catch { shared=url; }
  }
</script>

<svelte:head><title>{t("Settings · Ruokolo", $locale)}</title></svelte:head>
{#if ['trackers', 'catalogue', 'data-management', 'install', 'about'].includes(section)}
  <a class="settings-back" href={resolve('/settings')}><ChevronLeft size={18} /> {t("Settings", $locale)}</a>
{/if}
{#if browser&&page.url.searchParams.get('from')==='garden'}<a class="settings-back garden-return" href={resolve('/garden')}>{t('Back to garden',$locale)}</a>{/if}
{#if section === 'trackers' || section === 'catalogue'}
  <TrackerSettings>
    <label class="inline-field"><input type="checkbox" checked={preferences?.advancedControls ?? false}
      onchange={(event) => savePreference({ advancedControls: event.currentTarget.checked })} /> {t("Show advanced controls", $locale)}</label>
  </TrackerSettings>
{:else if section === 'install'}
  <InstallGuidance />
{:else if section === 'data-management'}
  <DataManagement />
{:else if section === 'about'}
<section class="settings-section" aria-labelledby="about-ruokolo">
  <h2 id="about-ruokolo">{t("About Ruokolo", $locale)}</h2>
  <p class="app-version">{t('Version', $locale)} {appVersion}</p>
  <p>{t("Understand how your lifestyle affects your health.", $locale)}</p>
  <h3>{t('Why Ruokolo?', $locale)}</h3><WhyItMatters expanded />
  <p><a href={resolve('/help')}>{t("Help & FAQ",$locale)}</a></p>
  <button onclick={share}>{t('Share Ruokolo', $locale)}</button>
  {#if shared}<p role="status">{shared}</p>{/if}
  <p><a href="https://github.com/n-o11/ruokolo/releases" target="_blank" rel="noreferrer">{t("What's new", $locale)}</a></p>
  <p>{t("Explore patterns in your lifestyle and health journal. Associations alone cannot establish cause.", $locale)}</p>
  <p>{t("Source-available under the", $locale)} <a href={base + '/LICENSE'} data-sveltekit-reload>{t("PolyForm Strict License 1.0.0", $locale)}</a>.</p>
  <p><a href={base + '/THIRD-PARTY-NOTICES.md'} data-sveltekit-reload>{t("Third-party notices", $locale)}</a></p>
</section>

{:else}
  <h1>{t("Settings", $locale)}</h1>
  <div class="settings-home" id="preferences">
    <label><span>{t("Language", $locale)}</span><select aria-label={t("Language", $locale)} value={preferences?.language ?? $locale} onchange={event => savePreference({ language: event.currentTarget.value as 'en' | 'de' })}><option value="en">{t("English", $locale)}</option><option value="de">{t("Deutsch", $locale)}</option></select></label>
    <label><span>{t('Week starts on', $locale)}</span><select value={preferences?.weekStart ?? 0} onchange={e => savePreference({weekStart:Number(e.currentTarget.value) as 0|5|6})}><option value={0}>{t('Monday', $locale)}</option><option value={5}>{t('Saturday', $locale)}</option><option value={6}>{t('Sunday', $locale)}</option></select></label>
    <label id="units"><span>{t('Unit system',$locale)}</span><select aria-label={t('Unit system',$locale)} value={preferences?.unitSystem ?? 'metric'} onchange={e=>savePreference({unitSystem:e.currentTarget.value as 'metric'|'us'})}><option value="metric">{t('Metric',$locale)}</option><option value="us">{t('US customary',$locale)}</option></select></label>
    <section class="garden-preferences" aria-label={t("My garden",$locale)}>
      <label><span>{t('My garden',$locale)}<small>{settingsExplanation[$locale]}</small></span><input type="checkbox" aria-label={t('My garden',$locale)} checked={preferences?.gardenEnabled??false} onchange={e=>savePreference({gardenEnabled:e.currentTarget.checked})}/></label>
    {#if preferences?.gardenEnabled}<a class="garden-open" href={resolve('/garden')}><Leaf size={20}/><span>{t('Open garden',$locale)}</span><ChevronRight size={18}/></a>{/if}
    </section>
    <h2 class="settings-subheading">{t("Appearance", $locale)}</h2>
    <label><span>{t("Tracker icons", $locale)}</span><select aria-label={t("Tracker icons", $locale)} value={preferences?.iconStyle ?? 'line'} onchange={event => savePreference({ iconStyle: event.currentTarget.value as 'line' | 'emoji' | 'none' })}><option value="line">{t("Line icons", $locale)}</option><option value="emoji">{t("Emojis", $locale)}</option><option value="none">{t("No icons", $locale)}</option></select></label>
    <a id="trackers" href="#trackers"><Settings2 size={20}/><span>{t("My trackers", $locale)}</span><small>{active} {t("active", $locale)}</small><ChevronRight size={18}/></a>
    {#if preferencesLoaded}
      <label><Leaf size={20}/><span>{t("Show plant logging", $locale)}</span>
        <input type="checkbox" checked={preferences?.showPlantLogging ?? false}
          onchange={(event) => savePreference({ showPlantLogging: event.currentTarget.checked })} />
      </label>
    {/if}
    <label><Sun size={20}/><span>{t("Theme", $locale)}</span>
      <select aria-label={t("Theme", $locale)} value={appearance.theme} disabled={appearance.status === 'loading' || appearance.status === 'saving'}
        onchange={(event) => void setTheme(event.currentTarget.value as Theme)}>
        <option value="system">{t("System", $locale)}</option><option value="light">{t("Light", $locale)}</option><option value="dark">{t("Dark", $locale)}</option>
      </select>
    </label>
    <label><Palette size={20}/><span>{t("Palette", $locale)}</span>
      <select aria-label={t("Colour palette", $locale)} value={appearance.palette} onchange={(event) => setPalette(event.currentTarget.value === 'botanical' ? 'botanical' : 'teal')}>
        <option value="teal">{t("Modern Teal", $locale)}</option><option value="botanical">{t("Botanical", $locale)}</option>
      </select>
    </label>
    <a class="data-link" id="data-management" href="#data-management"><Database size={20}/><span>{t("Data & backups", $locale)}</span><ChevronRight size={18}/></a>
    <a id="install" href="#install"><Download size={20}/><span>{t("Install & offline", $locale)}</span><ChevronRight size={18}/></a>
    <a href={resolve('/help')}><CircleHelp size={20}/><span>{t("Help & FAQ",$locale)}</span><ChevronRight size={18}/></a>
    <a id="about" href="#about"><Info size={20}/><span>{t("About Ruokolo", $locale)}</span><ChevronRight size={18}/></a>
  </div>
  {#if appearance.status === 'error'}<p role="status">{t("Browser storage could not be accessed for your theme preference.", $locale)}</p>{/if}
{/if}
{#if error}<p role="alert">{t(error, $locale)}</p>{/if}

<style>
 .settings-home>.garden-preferences{display:block;border-top:1px solid var(--line);margin-top:24px;padding-top:16px;padding-bottom:16px;}
 .garden-preferences label{display:flex;align-items:center;gap:12px;min-height:44px;}
 .garden-preferences label span{display:flex;flex-direction:column;gap:12px;}
 .garden-preferences small{line-height:1.55;}
 .settings-home .garden-preferences .garden-open{display:flex;align-items:center;gap:12px;min-height:44px;margin:16px 0 0;padding:12px;}
 .garden-return{margin-bottom:12px;}
</style>
