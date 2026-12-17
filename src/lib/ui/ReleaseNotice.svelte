<script lang="ts">
  import { locale, translate as t } from '$lib/i18n';
  import { onMount } from 'svelte';
  import { resolve } from '$app/paths';
  import { liveQuery } from 'dexie';
  import { db } from '$lib/data/database';
  import { pwa, acceptUpdate } from './pwa.svelte';

  let reminder = $state(false);
  let dismissed = $state(false);
  let confirming = $state(false);
  let updating = $state(false);

  onMount(() => {
    const subscription = liveQuery(() => db.settings.get('preferences')).subscribe({
      next: (preferences) => {
        const interval = preferences?.backupReminderDays;
        if (!interval) { reminder = false; return; }
        const timestamp = Date.parse(preferences.lastBackupAt ?? preferences.backupReminderSince ?? '');
        reminder = Number.isFinite(timestamp) && Date.now() - timestamp >= interval * 86400000;
      },
      error: () => { reminder = false; }
    });
    return () => subscription.unsubscribe();
  });
</script>

{#if pwa.waiting}
  <aside class="release-notice" aria-label={t("Application update", $locale)}>
    <span role="status">{updating ? t("Updating Ruokolo…", $locale) : confirming ? t("Finish editing before reloading into the update.", $locale) : t("A Ruokolo update is ready.", $locale)}</span>
    {#if !updating}
      {#if confirming}
        <button type="button" class="primary" onclick={() => { updating = acceptUpdate(); }}>{t("Reload and update", $locale)}</button>
        <button type="button" class="text-button" onclick={() => { confirming = false; }}>{t("Later", $locale)}</button>
      {:else}
        <button type="button" class="text-button" onclick={() => { confirming = true; }}>{t("Review update", $locale)}</button>
      {/if}
    {/if}
  </aside>
{:else if reminder && !dismissed}
  <aside class="release-notice" aria-label={t("Backup reminder", $locale)}>
    <span>{t("It’s time to prepare a journal backup.", $locale)}</span>
    <a class="button" href={resolve('/settings') + '#data-management'}>{t("Back up", $locale)}</a>
    <button type="button" class="text-button" onclick={() => { dismissed = true; }}>{t("Dismiss", $locale)}</button>
  </aside>
{/if}
