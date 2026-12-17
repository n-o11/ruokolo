<script lang="ts">
  import { locale, translate as t } from '$lib/i18n';
  import { onMount } from 'svelte';
  import { liveQuery } from 'dexie';
  import { appVersion, collectBackup, eraseJournal, restoreBackup } from '$lib/data/backup';
  import { db, type Preferences } from '$lib/data/database';
  import { maxBackupBytes, validateBackup, type Backup } from '$lib/domain/backup';
  import { csvExports, exportCsv, type CsvExport } from '$lib/domain/csv';
  import { toLocalDate } from '$lib/domain/local-date';
  import Sheet from './Sheet.svelte';

  const counts = {
    trackers: 'Tracker definitions', dailyObservations: 'Daily observations', logEntries: 'Repeat events',
    days: 'Day records', groups: 'Saved groups', settings: 'Preference records',
    challenges: 'Challenges', challengeProgress: 'Manual progress records', plants: 'Custom plants', plantAliases: 'Aliases', patterns: 'Saved patterns'
  } as const;

  let preferences = $state<Preferences>();
  let preview = $state<Backup>();
  let panel = $state<'restore' | 'delete'>();
  let confirmation = $state('');
  let exportKind = $state<CsvExport>('daily');
  let status = $state('');
  let error = $state('');
  let busy = $state(false);
  let persistent = $state<boolean>();
  let canPersist = $state(false);
  let installedPreferences = $state(false);

  onMount(() => {
    const subscription = liveQuery(() => db.settings.get('preferences')).subscribe({
      next: (value) => { preferences = value; installedPreferences = true; },
      error: () => { error = 'Local preferences could not be loaded.'; }
    });
    canPersist = typeof navigator.storage?.persist === 'function';
    if (typeof navigator.storage?.persisted === 'function') {
      void navigator.storage.persisted().then((value) => { persistent = value; }).catch(() => undefined);
    }
    return () => subscription.unsubscribe();
  });

  function download(name: string, type: string, content: string) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function run(action: () => Promise<void>, fallback: string) {
    if (busy) return;
    busy = true;
    status = '';
    error = '';
    try { await action(); }
    catch (issue) { error = issue instanceof Error ? issue.message : fallback; }
    finally { busy = false; }
  }

  function backup() {
    void run(async () => {
      const prepared = await collectBackup();
      download('Ruokolo-' + toLocalDate() + '.json', 'application/json;charset=utf-8', JSON.stringify(prepared, null, 2));
      await db.updatePreferences({ lastBackupAt: prepared.exportedAt });
      status = 'Backup prepared. Check your browser’s downloads.';
    }, 'The backup could not be prepared.');
  }

  function csv() {
    void run(async () => {
      const snapshot = await collectBackup();
      download('Ruokolo-' + exportKind + '-' + toLocalDate() + '.csv', 'text/csv;charset=utf-8', exportCsv(snapshot.data, exportKind, toLocalDate()));
      status = 'CSV prepared. Check your browser’s downloads.';
    }, 'The CSV could not be prepared.');
  }

  function previewFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    void run(async () => {
      if (file.size > maxBackupBytes) {
        throw new Error('This backup exceeds 128 MiB. It was not opened and your journal is unchanged.');
      }
      let decoded: unknown;
      try { decoded = JSON.parse((await file.text()).replace(/^\uFEFF/, '')); }
      catch { throw new Error('The selected file is not valid JSON. Your journal is unchanged.'); }
      preview = validateBackup(decoded);
      confirmation = '';
      panel = 'restore';
    }, 'The backup could not be read.');
  }

  function close() {
    if (busy) return;
    panel = undefined;
    preview = undefined;
    confirmation = '';
  }

  function restore() {
    if (confirmation !== 'REPLACE' || !preview) return;
    const snapshot = $state.snapshot(preview);
    void run(async () => {
      await restoreBackup(snapshot);
      panel = undefined;
      preview = undefined;
      confirmation = '';
      status = 'Backup restored.';
    }, 'Restore failed. Your previous journal is unchanged.');
  }

  function erase() {
    if (confirmation !== 'DELETE') return;
    void run(async () => {
      await eraseJournal();
      panel = undefined;
      confirmation = '';
      status = 'Local journal data deleted. The default catalogue has been reset.';
    }, 'The journal could not be deleted.');
  }

  function reminder(value: string) {
    const selected = Number(value);
    const interval = selected === 7 || selected === 30 || selected === 90 ? selected : undefined;
    void run(async () => {
      await db.updatePreferences({ backupReminderDays: interval, backupReminderSince: interval ? new Date().toISOString() : undefined });
    }, 'The backup reminder could not be saved.');
  }

  function requestPersistence() {
    void run(async () => {
      persistent = await navigator.storage.persist();
      status = persistent ? t("The browser marked this site’s storage as persistent.", $locale) : t("The browser did not grant persistent storage.", $locale);
    }, 'The browser could not check storage persistence.');
  }
</script>

<section class="settings-section data-section" id="data-management">
  <h2>{t("Data management", $locale)}</h2>
  <div class="data-grid">
    <section class="data-panel">
      <h3>{t("Backup and restore", $locale)}</h3>
      <p>{t("JSON and CSV exports are readable files and may contain sensitive health information. Store them securely. A JSON backup includes the full journal, settings and saved patterns.", $locale)}</p>
      <div class="actions">
        <button type="button" class="primary" disabled={busy} onclick={backup}>{t("Download JSON backup", $locale)}</button>
        <label class="button file-control"><span>{t("Choose backup file", $locale)}</span><input aria-label={t("Choose backup file", $locale)} type="file"
          accept=".json,application/json" disabled={busy} onchange={previewFile} /></label>
      </div>
      <p>{t("Last backup prepared:", $locale)} {preferences?.lastBackupAt ? new Date(preferences.lastBackupAt).toLocaleString($locale) : t("None yet", $locale)}</p>
      <label class="journal-field">{t("Local backup reminder", $locale)}
        <select disabled={busy || !installedPreferences} value={String(preferences?.backupReminderDays ?? 0)}
          onchange={(event) => reminder(event.currentTarget.value)}>
          <option value="0">{t("Off", $locale)}</option><option value="7">{t("Every 7 days", $locale)}</option><option value="30">{t("Every 30 days", $locale)}</option><option value="90">{t("Every 90 days", $locale)}</option>
        </select>
      </label>
    </section>
    <section class="data-panel">
      <h3>{t("CSV exports", $locale)}</h3>
      <p>{t("Download individual tables for analysis. Use JSON for a full backup and restore.", $locale)}</p>
      <label class="journal-field">{t("Export records", $locale)}
        <select bind:value={exportKind}>
          {#each Object.entries(csvExports) as [value, label]}<option value={value}>{t(label, $locale)}</option>{/each}
        </select>
      </label>
      <button type="button" disabled={busy} onclick={csv}>{t("Download CSV", $locale)}</button>
    </section>
    <section class="data-panel">
      <h3>{t("Storage and privacy", $locale)}</h3>
      <p>{t("Your journal and saved patterns stay in this browser profile at this site address. Calculations run on your device. To move to another browser or site address, download a backup and restore it there.", $locale)}</p>
      <p>{t("Ruokolo does not encrypt the journal stored in your browser. Other apps served from the same web address (domain and port) may be able to access it.", $locale)}</p>
      <p>{t("Clearing browser data, automatic browser cleanup or losing your device can remove your journal. Keep a backup. Deleting the journal does not delete downloaded files. The hosting provider may receive technical connection information when loading the app.", $locale)}</p>
      <p>{t("Storage persistence:", $locale)} {persistent === undefined ? t("Unavailable or not checked yet", $locale) : persistent ? t("Granted", $locale) : t("Not granted", $locale)}</p>
      {#if canPersist && !persistent}
        <button type="button" disabled={busy} onclick={requestPersistence}>{t("Request persistent storage", $locale)}</button>
      {/if}
    </section>
    <section class="data-panel">
      <h3>{t("Delete local data", $locale)}</h3>
      <p>{t("Clear this journal’s observations, settings, plants and challenges. The default tracker catalogue will be restored.", $locale)}</p>
      <button type="button" disabled={busy} onclick={() => { panel = 'delete'; confirmation = ''; error = ''; }}>{t("Delete local data", $locale)}</button>
    </section>
  </div>
  {#if status}<p role="status">{t(status, $locale)}</p>{/if}
  {#if error && !panel}<p role="alert">{t(error, $locale)}</p>{/if}
</section>

{#if panel}
  <Sheet title={panel === 'restore' ? t("Restore preview", $locale) : t("Delete local journal", $locale)} {close} preventClose={busy}>
    {#if panel === 'restore' && preview}
      <p>{t("Backup from", $locale)} {new Date(preview.exportedAt).toLocaleString($locale)} {t("· App version", $locale)} {preview.appVersion}</p>
      {#if preview.appVersion !== appVersion}<p>{t("This file was exported by a different app version. Its backup format passed validation.", $locale)}</p>{/if}
      <dl class="backup-counts">
        {#each Object.entries(counts) as [key, label]}
          <div><dt>{t(label, $locale)}</dt><dd>{preview.data[key as keyof typeof counts].length}</dd></div>
        {/each}
      </dl>
      <p>{t("Restoring replaces all existing Ruokolo data at this site address. Download a backup first if you need to keep your current journal. Close other Ruokolo tabs before continuing.", $locale)}</p>
      <label class="journal-field">{t("Type REPLACE to confirm", $locale)} <input autocomplete="off" bind:value={confirmation} /></label>
      <button type="button" class="primary" disabled={confirmation !== 'REPLACE' || busy} onclick={restore}>{t("Replace journal from backup", $locale)}</button>
    {:else}
      <p>{t("This permanently clears the local journal in this browser profile. Keep a JSON backup if you may want to restore it. Close other Ruokolo tabs before continuing.", $locale)}</p>
      <label class="journal-field">{t("Type DELETE to confirm", $locale)} <input autocomplete="off" bind:value={confirmation} /></label>
      <button type="button" class="primary" disabled={confirmation !== 'DELETE' || busy} onclick={erase}>{t("Permanently delete journal", $locale)}</button>
    {/if}
    {#if error}<p role="alert">{t(error, $locale)}</p>{/if}
  </Sheet>
{/if}
