<script lang="ts">
  import { locale, translate as t } from '$lib/i18n';
  import { displayName } from '$lib/presentation';
  import { resolve } from '$app/paths';
  import { onMount } from 'svelte';
  import { liveQuery } from 'dexie';
  import { changeChallengeStatus, readChallenges } from '$lib/data/challenges';
  import type { Challenge, ChallengeStatus } from '$lib/domain/challenges';
  import { toLocalDate, type LocalDate } from '$lib/domain/local-date';
  import { templates, type Template } from '$lib/domain/templates';
  import ChallengeCard from '$lib/ui/ChallengeCard.svelte';
  import ChallengeEditor from '$lib/ui/ChallengeEditor.svelte';
  import Sheet from '$lib/ui/Sheet.svelte';
  import { ChartNoAxesColumn, ChevronRight, Plus } from '$lib/ui/icons';
  import { templateIcon } from '$lib/ui/challenge-icons';

  let board = $state.raw<Awaited<ReturnType<typeof readChallenges>>>();
  let today = $state<LocalDate>();
  let tab = $state<ChallengeStatus>('active');
  let choosing = $state(false);
  const featured = ['alcohol-days', 'meditation', 'water', 'plants', 'exercise'];
  let dialog = $state<{ template?: Template; challenge?: Challenge }>();
  let error = $state('');
  const choices = templates.filter(({ id }) => id !== 'custom' && !featured.includes(id));
  const sections = [...new Set(choices.map(({ section }) => section))];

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
      if (status === 'paused') tab = 'paused';
    } catch { error = 'The challenge status could not be saved.'; }
  }
</script>

<svelte:head><title>{t("Challenges · Ruokolo", $locale)}</title></svelte:head>
<div class="section-heading">
  <h1>{t("Challenges", $locale)}</h1>
  <button type="button" class="text-button" disabled={!board} onclick={() => choosing = true}><Plus size={18} /> {t("New challenge", $locale)}</button>
</div>
<div class="view-switch actions" role="group" aria-label={t("Challenge status", $locale)}>
  {#each ['active','paused','archived'] as status}
    <button type="button" aria-pressed={tab === status} onclick={() => tab = status as ChallengeStatus}>
      {t(status.charAt(0).toUpperCase() + status.slice(1),$locale)}
    </button>
  {/each}
</div>
{#if error}<p role="alert">{t(error, $locale)}</p>{/if}
{#if board && today}
    {@const challenges = board.challenges.filter(({ status }) => status === tab)}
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
        <h2>{t(tab==='active'?'No active challenges':tab==='paused'?'No paused challenges':'No archived challenges',$locale)}</h2>

      </section>
    {/if}
  <a class="patterns-link" href={resolve('/insights') + '#patterns'}><ChartNoAxesColumn size={18}/> {t("Explore patterns in Insights", $locale)}</a>
  {#if choosing}
    <Sheet title={t("New challenge", $locale)} close={() => choosing = false}>
      <div class="challenge-picker">
        <h2>{t("What would you like to do?", $locale)}</h2>
        <p>{t("Choose a habit to explore in your journal.", $locale)}</p>
        <button type="button" class="template-choice primary" onclick={() => { choosing = false; dialog = {}; }}>
          <Plus size={20} /><span class="template-text"><strong>{t("Custom challenge", $locale)}</strong><small>{t("Link a habit to a tracker or log it yourself", $locale)}</small></span><ChevronRight size={17} />
        </button>
        {#snippet choice(template: Template)}
          {@const Icon = templateIcon(template, board!.trackers)}
          <button type="button" class="template-choice" onclick={() => { choosing = false; dialog = { template }; }}>
            <span class="template-symbol"><Icon size={20} /></span>
            <span class="template-text"><strong>{displayName(template, $locale)}</strong><small>{t(template.description, $locale)}</small></span><ChevronRight size={17} />
          </button>
        {/snippet}
        {#each featured as id}
          {@render choice(templates.find(template => template.id === id)!)}
        {/each}
        <details class="journal-picker">
          <summary>{t("More challenges", $locale)}</summary>
          {#each sections as section}
            <h3>{t(section, $locale)}</h3>
            {#each choices.filter(template => template.section === section) as template (template.id)}
              {@render choice(template)}
            {/each}
          {/each}
        </details>
      </div>
    </Sheet>
  {:else if dialog}
    <Sheet title={dialog.challenge ? t("Edit challenge", $locale) : displayName(dialog.template, $locale) ?? t('New challenge', $locale)} close={() => { dialog = undefined; }}>
      <ChallengeEditor challenge={dialog.challenge} template={dialog.template} trackers={board.trackers} {today}
        close={(saved) => {
          if (saved) tab = dialog?.challenge?.status ?? 'active';
          dialog = undefined;
        }} />
    </Sheet>
  {/if}
{:else if !error}
  <p>{t("Loading challenges…", $locale)}</p>
{/if}
