<script lang="ts">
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
  <aside class="release-notice" aria-label="Application update">
    <span role="status">{updating ? 'Updating Ruokolo…' : confirming ? 'Finish editing before reloading into the update.' : 'A Ruokolo update is ready.'}</span>
    {#if !updating}
      {#if confirming}
        <button type="button" class="primary" onclick={() => { updating = acceptUpdate(); }}>Reload and update</button>
        <button type="button" class="text-button" onclick={() => { confirming = false; }}>Later</button>
      {:else}
        <button type="button" class="text-button" onclick={() => { confirming = true; }}>Review update</button>
      {/if}
    {/if}
  </aside>
{:else if reminder && !dismissed}
  <aside class="release-notice" aria-label="Backup reminder">
    <span>It’s time to prepare a journal backup.</span>
    <a class="button" href={resolve('/settings') + '#data-management'}>Back up</a>
    <button type="button" class="text-button" onclick={() => { dismissed = true; }}>Dismiss</button>
  </aside>
{/if}
