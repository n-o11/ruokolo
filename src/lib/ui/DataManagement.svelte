<script lang="ts">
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
    days: 'Days with notes or review records', groups: 'Saved groups', settings: 'Preference records',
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
      status = persistent ? 'The browser marked this site’s storage as persistent.' : 'The browser did not grant persistent storage.';
    }, 'The browser could not check storage persistence.');
  }
</script>

<section class="settings-section data-section" id="data-management">
  <h2>Data management</h2>
  <div class="data-grid">
    <section class="data-panel">
      <h3>Backup and restore</h3>
      <p>JSON and CSV exports are readable files and may contain sensitive health information. Store them securely. A JSON backup includes the full journal, settings and saved patterns.</p>
      <div class="actions">
        <button type="button" class="primary" disabled={busy} onclick={backup}>Download JSON backup</button>
        <label class="button file-control"><span>Choose backup file</span><input aria-label="Choose backup file" type="file"
          accept=".json,application/json" disabled={busy} onchange={previewFile} /></label>
      </div>
      <p>Last backup prepared: {preferences?.lastBackupAt ? new Date(preferences.lastBackupAt).toLocaleString() : 'None yet'}</p>
      <label class="journal-field">Local backup reminder
        <select disabled={busy || !installedPreferences} value={String(preferences?.backupReminderDays ?? 0)}
          onchange={(event) => reminder(event.currentTarget.value)}>
          <option value="0">Off</option><option value="7">Every 7 days</option><option value="30">Every 30 days</option><option value="90">Every 90 days</option>
        </select>
      </label>
    </section>
    <section class="data-panel">
      <h3>CSV exports</h3>
      <p>Download individual tables for analysis. Use JSON for a full backup and restore.</p>
      <label class="journal-field">Export records
        <select bind:value={exportKind}>
          {#each Object.entries(csvExports) as [value, label]}<option value={value}>{label}</option>{/each}
        </select>
      </label>
      <button type="button" disabled={busy} onclick={csv}>Download CSV</button>
    </section>
    <section class="data-panel">
      <h3>Storage and privacy</h3>
      <p>Ruokolo stores your journal and saved patterns on this browser profile and site address. Pattern calculations run on this device. A different origin, including a move from localhost to a published site, requires backup and restore.</p>
      <p>IndexedDB storage has no application-level encryption. Scripts and apps on the same origin may access it even when their URL paths differ.</p>
      <p>Browser-data deletion, storage eviction or device loss can remove the journal. Keep a backup. Deleting the journal leaves downloaded files in place. The hosting provider may receive technical access information when serving the app.</p>
      <p>Storage persistence: {persistent === undefined ? 'Unavailable or not checked yet' : persistent ? 'Granted' : 'Not granted'}</p>
      {#if canPersist && !persistent}
        <button type="button" disabled={busy} onclick={requestPersistence}>Request persistent storage</button>
      {/if}
    </section>
    <section class="data-panel">
      <h3>Delete local data</h3>
      <p>Clear this journal’s observations, settings, plants and challenges. The default tracker catalogue will be restored.</p>
      <button type="button" disabled={busy} onclick={() => { panel = 'delete'; confirmation = ''; error = ''; }}>Delete local data</button>
    </section>
  </div>
  {#if status}<p role="status">{status}</p>{/if}
  {#if error && !panel}<p role="alert">{error}</p>{/if}
</section>

{#if panel}
  <Sheet title={panel === 'restore' ? 'Restore preview' : 'Delete local journal'} {close} preventClose={busy}>
    {#if panel === 'restore' && preview}
      <p>Backup from {new Date(preview.exportedAt).toLocaleString()} · App version {preview.appVersion}</p>
      {#if preview.appVersion !== appVersion}<p>This file was exported by a different app version. Its backup format passed validation.</p>{/if}
      <dl class="backup-counts">
        {#each Object.entries(counts) as [key, label]}
          <div><dt>{label}</dt><dd>{preview.data[key as keyof typeof counts].length}</dd></div>
        {/each}
      </dl>
      <p>Restoring replaces all existing Ruokolo data at this site address. Download a backup first if you need to keep your current journal. Close other Ruokolo tabs before continuing.</p>
      <label class="journal-field">Type REPLACE to confirm <input autocomplete="off" bind:value={confirmation} /></label>
      <button type="button" class="primary" disabled={confirmation !== 'REPLACE' || busy} onclick={restore}>Replace journal from backup</button>
    {:else}
      <p>This permanently clears the local journal in this browser profile. Keep a JSON backup if you may want to restore it. Close other Ruokolo tabs before continuing.</p>
      <label class="journal-field">Type DELETE to confirm <input autocomplete="off" bind:value={confirmation} /></label>
      <button type="button" class="primary" disabled={confirmation !== 'DELETE' || busy} onclick={erase}>Permanently delete journal</button>
    {/if}
    {#if error}<p role="alert">{error}</p>{/if}
  </Sheet>
{/if}
