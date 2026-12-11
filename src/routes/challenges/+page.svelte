<script lang="ts">
  import { onMount } from 'svelte';
  import { liveQuery } from 'dexie';
  import { changeChallengeStatus, readChallenges } from '$lib/data/challenges';
  import type { Challenge, ChallengeStatus } from '$lib/domain/challenges';
  import { toLocalDate, type LocalDate } from '$lib/domain/local-date';
  import { templates, type Template } from '$lib/domain/templates';
  import ChallengeCard from '$lib/ui/ChallengeCard.svelte';
  import ChallengeEditor from '$lib/ui/ChallengeEditor.svelte';
  import Sheet from '$lib/ui/Sheet.svelte';
  import { BookOpen, ChevronRight, Plus } from '$lib/ui/icons';
  import { templateIcon } from '$lib/ui/challenge-icons';

  let board = $state.raw<Awaited<ReturnType<typeof readChallenges>>>();
  let today = $state<LocalDate>();
  let tab = $state<'active' | 'templates' | 'archived'>('active');
  let dialog = $state<{ template?: Template; challenge?: Challenge }>();
  let error = $state('');
  const sections = [...new Set(templates.map(({ section }) => section))];

  onMount(() => {
    today = toLocalDate();
    const subscription = liveQuery(readChallenges).subscribe({
      next: (value) => { board = value; },
      error: () => { error = 'Your challenges could not be loaded.'; }
    });
    return () => subscription.unsubscribe();
  });

  async function setStatus(id: string, status: ChallengeStatus) {
    if (!today) return;
    try {
      await changeChallengeStatus(id, status, today);
    } catch { error = 'The challenge status could not be saved.'; }
  }
</script>

<svelte:head><title>Challenges · Ruokolo</title></svelte:head>
<div class="section-heading">
  <h1>Challenges</h1>
  <button type="button" class="primary" disabled={!board} onclick={() => { dialog = {}; }}><Plus size={18} /> New challenge</button>
</div>
<div class="view-switch actions" role="group" aria-label="Challenge views">
  <button type="button" aria-pressed={tab === 'active'} onclick={() => { tab = 'active'; }}>Active</button>
  <button type="button" aria-pressed={tab === 'templates'} onclick={() => { tab = 'templates'; }}>Templates</button>
  <button type="button" aria-pressed={tab === 'archived'} onclick={() => { tab = 'archived'; }}>Archived</button>
</div>
{#if error}<p role="alert">{error}</p>{/if}
{#if board && today}
  {#if tab === 'templates'}
    <p class="journal-key"><BookOpen size={17} /> Templates are editable examples for your own journal.</p>
    {#each sections as section (section)}
      <section class="journal-panel">
        <h2>{section}</h2>
        <div class="template-grid">
          {#each templates.filter((template) => template.section === section) as template (template.id)}
            {@const Icon = templateIcon(template, board.trackers)}
            <button type="button" class="template-choice" onclick={() => { dialog = { template }; }}>
              <span class="template-symbol"><Icon size={22} /></span>
              <span class="template-text"><strong>{template.name}</strong><small>{template.description}</small></span><ChevronRight size={17} />
            </button>
          {/each}
        </div>
      </section>
    {/each}
  {:else}
    {@const challenges = board.challenges.filter(({ status }) => tab === 'archived' ? status === 'archived' : status !== 'archived')}
    {#if challenges.length}
      <div class="challenge-grid">
        {#each challenges as challenge (challenge.id)}
          <ChallengeCard {challenge} {today} history={board.history} records={board.manual.get(challenge.id) ?? new Map()}
            plants={board.plants} trackers={board.trackers} edit={() => { dialog = { challenge }; }}
            changeStatus={(status) => { void setStatus(challenge.id, status); }} />
        {/each}
      </div>
    {:else}
      <section class="panel">
        <h2>{tab === 'active' ? 'No active challenges' : 'No archived challenges'}</h2>
        {#if tab === 'active'}<button type="button" onclick={() => { tab = 'templates'; }}>Browse templates</button>{/if}
      </section>
    {/if}
  {/if}
  {#if dialog}
    <Sheet title={dialog.challenge ? 'Edit challenge' : dialog.template?.name ?? 'New challenge'} close={() => { dialog = undefined; }}>
      <ChallengeEditor challenge={dialog.challenge} template={dialog.template} trackers={board.trackers} {today}
        close={(saved) => {
          if (saved && dialog?.challenge?.status !== 'archived') tab = 'active';
          dialog = undefined;
        }} />
    </Sheet>
  {/if}
{:else if !error}
  <p>Loading challenges…</p>
{/if}
