<script lang="ts">
  import { locale, translate as t, formatNumber } from '$lib/i18n';
  import { displayName, displayDescription } from '$lib/presentation';
  import { toggleDaily, deleteChallenge, saveManualProgress } from '$lib/data/challenges';
  import { answerPresence, type Undo } from '$lib/data/logging';
  import AnswerPair from './AnswerPair.svelte';
  import { completionState, completedDays, lifetimeProgress, ongoingDaily, quickDaily, scheduleLabel } from '$lib/domain/challenges';
  import { resolve } from '$app/paths';
  import { journalFragment } from '$lib/domain/journal-navigation';
  import { displayNumber, type History } from '$lib/domain/analytics';
  import { sameRules, challengeKinds, challengePeriods, challengeResult, progressLabels, type Challenge, type ChallengeStatus, type ManualProgress } from '$lib/domain/challenges';
  import type { LocalDate } from '$lib/domain/local-date';
  import { dayCount, formatDate, formatRange } from '$lib/domain/periods';
  import { plantCategories, type Plant } from '$lib/domain/plants';
  import type { TrackerDefinition } from '$lib/domain/trackers';
  import ChallengeVisual from './ChallengeVisual.svelte';
  import ManualChallengeEditor from './ManualChallengeEditor.svelte';
  import Sheet from './Sheet.svelte';
  import VeganWeek from './VeganWeek.svelte';
  import QuickPlantLog from './QuickPlantLog.svelte';
  import { Check, ChevronRight, Ellipsis, Plus, trackerIcon } from './icons';
  import { challengeSymbolIcons } from './challenge-icons';

  let { challenge, today, history, records, plants, trackers, edit, changeStatus }: {
    challenge: Challenge; today: LocalDate; history: History; records: Map<LocalDate, ManualProgress>;
    plants: Plant[]; trackers: TrackerDefinition[]; edit: () => void; changeStatus: (status: ChallengeStatus) => void;
  } = $props();

  let shownStart = $state<LocalDate>();
  let logDate = $state<LocalDate>();
  let loggingPlants = $state(false);
  let expanded = $state(false);
  let actionsOpen = $state(false);
  let periods = $derived.by(() => {
    const inactiveFrom = challenge.status !== 'active' ? challenge.breaks.at(-1)?.start : undefined;
    return [...challengePeriods(challenge.revisions, today)].filter(({ start }) => !inactiveFrom || start < inactiveFrom);
  });
  let actual = $derived(periods.find((period) => period.start <= today && (!period.end || period.end >= today)) ??
    periods.find((period) => period.start > today) ?? periods.at(-1));
  let period = $derived(periods.find(({ start }) => start === shownStart) ?? actual);
  let rows = $derived(periods.map((slot) => ({ period: slot, result: challengeResult(challenge, slot, today, history, records, plants) })));
  let row = $derived(rows.find((item) => item.period.start === period?.start));
  let plantWeeks = $derived(rows.filter((item) => item.period.rules.source.kind === 'plants' && item.period.rules.recurrence === 'week' && item.result.closed));
  let measuredWeeks = $derived(plantWeeks.filter(({ result }) => result.total > 0));
  let veganWeeks = $derived(rows.filter(({ period }) => period.rules.source.kind === 'dietary' &&
    period.rules.source.trackerId === 'abstinence:vegan-day' && period.rules.recurrence === 'week'));
  let source = $derived(period?.rules.source);
  let linked = $derived(source && 'trackerId' in source ? trackers.find(({ id }) => id === source.trackerId) : undefined);
  let Icon = $derived(linked && ['circle','square','water'].includes(challenge.symbol) ? trackerIcon(linked) : challengeSymbolIcons[challenge.symbol]);
  let pending = $derived(challenge.revisions.find((revision, index) => index > 0 && revision.effective > today &&
    !sameRules(revision.rules, challenge.revisions[index - 1].rules)));

  let error = $state('');
  let lifetime = $derived(period && lifetimeProgress(rows, period.rules));

  let reverse = $state<Undo>();
  async function answer(value: 'positive' | 'negative') {
    if (!period) return;
    error = '';
    const mapped=completionState(period.rules)==='negative'?(value==='positive'?'negative':'positive'):value;
    try {
      if(linked)reverse = (await answerPresence(linked.id, today, mapped)).undo;
      else if(source?.kind==='manual'){
        const previous=records.get(today);
        if(previous&&(previous.amount!==undefined||previous.items))throw new Error('Review the existing details before changing this answer.');
        await saveManualProgress(challenge.id,today,today,previous?.state===mapped?undefined:{state:mapped});
      }
    }
    catch (issue) { error = issue instanceof Error ? issue.message : t("Review this entry in the journal.", $locale); }
  }

  async function undoAnswer() {
    try {
      if (reverse && !await reverse()) error = 'This entry has changed. Review it in your journal.';
      reverse = undefined;
    } catch { error = 'Review the latest entry before undoing.'; }
  }

  async function toggle(date: LocalDate) {
    error = '';
    try { await toggleDaily(challenge.id, date, today); }
    catch (issue) { error = issue instanceof Error ? issue.message : t("Could not update progress.", $locale); }
  }

  async function remove() {
    actionsOpen = false;
    if (!confirm(t("Permanently delete \"", $locale) + displayName(challenge, $locale) + '"' + t(' and its manual progress and history? Journal entries and trackers will be kept.', $locale))) return;
    try { await deleteChallenge(challenge.id); }
    catch { error = 'Could not delete the challenge.'; }
  }

  function selectDay(date: LocalDate) {
    if (period && quickDaily(period.rules)) void toggle(date);
    else logDate = date;
  }

  function label(slot: NonNullable<typeof period>) {
    return slot.end ? formatRange({ start: slot.start, end: slot.end }) : t("Since ", $locale) + formatDate(slot.start);
  }
</script>

<article class="challenge-card" aria-label={displayName(challenge, $locale)} style:--challenge-color={challenge.color}>
  <header class="challenge-heading">
    <h2><button class="text-button" aria-expanded={expanded} onclick={() => { expanded = !expanded; }}>
      <span class="challenge-symbol"><Icon size={20} aria-hidden="true" /></span> {displayName(challenge, $locale)} <ChevronRight size={16} />
    </button></h2>
    <div class="actions">
      {#if challenge.status !== 'active'}<span class="challenge-status">{t(progressLabels[challenge.status], $locale)}</span>{/if}
      {#if expanded}<details class="challenge-menu" bind:open={actionsOpen}>
        <summary class="icon-button" aria-label={t("Actions for ", $locale) + displayName(challenge, $locale)}><Ellipsis size={21} /></summary>
        <div class="menu-items">
          <button type="button" aria-label={t("Edit ", $locale) + displayName(challenge, $locale)} onclick={() => { actionsOpen = false; edit(); }}>{t("Edit", $locale)}</button>
          {#if challenge.status === 'active'}
            <button type="button" onclick={() => { actionsOpen = false; changeStatus('paused'); }}>{t("Pause", $locale)}</button>
            <button type="button" onclick={() => { actionsOpen = false; changeStatus('archived'); }}>{t("Archive", $locale)}</button>
          {:else}
            <button type="button" onclick={() => { actionsOpen = false; changeStatus('active'); }}>{challenge.status === 'archived' ? t("Restore", $locale) : t("Resume", $locale)}</button>
            {#if challenge.status === 'paused'}<button type="button" onclick={() => { actionsOpen = false; changeStatus('archived'); }}>{t("Archive", $locale)}</button>{/if}
          {/if}
          <button type="button" onclick={remove}>{t("Delete", $locale)}</button>
        </div>
      </details>{/if}
    </div>
  </header>
  {#if error}<p role="alert">{t(error, $locale)}</p>{/if}
  {#if row && period}
    {@const { result } = row}
    {@const kind = period.rules.kind}
    {@const overall = period.rules}
    {@const cumulative = ongoingDaily(period)}
    <p class="challenge-period">{t(scheduleLabel(period), $locale)} · {label(period)}</p>
    {@const current = result.cells.find(cell => cell.date === today)}
    {@const actionable = current && challenge.status === 'active'}
    {@const largeVisual = challenge.style === 'calendar'
      ? (period.end ? dayCount({ start: period.start, end: period.end }) : result.cells.length) > 7
      : challenge.style !== 'bar' && result.target > 7 && kind !== 'limit'}
    <div class="challenge-numbers">
      {#if cumulative}
        <strong>{t(completedDays(result.total), $locale)}</strong>
      {:else}
        <strong>{displayNumber(result.total)} <span>/ {displayNumber(result.target)}{period.rules.unit && kind !== 'minimum' ? ' ' + period.rules.unit : ''}</span></strong>
      {/if}
      {#if actionable && quickDaily(period.rules) && !linked?.archived}
        {@const state=completionState(period.rules)==='negative'?(current?.state==='positive'?'negative':current?.state==='negative'?'positive':current?.state):current?.state}
        <AnswerPair name={kind==='abstinence'||!linked?displayName(challenge,$locale):displayName(linked,$locale)} {state} {answer} yesLabel={kind==='abstinence'||!linked?'Met':'Yes'} noLabel={kind==='abstinence'||!linked?'Not met':'No'} describedBy={'challenge-answer-'+challenge.id}/>
      {:else if actionable && linked}
        <a class="text-button" href={resolve('/') + journalFragment(today, linked.id)}>{t("Log", $locale)} {displayName(linked, $locale)}</a>
      {:else if actionable && source?.kind === 'plants'}
        <button type="button" class="primary" onclick={() => { loggingPlants = true; }}><Plus size={17} /> {t("Add plants", $locale)}</button>
      {:else if actionable && source?.kind === 'manual'}
        <button type="button" class="primary" onclick={() => { logDate = today; }}>{t("Record progress", $locale)}</button>
      {:else if challenge.status === 'active'}
        <span class="challenge-status">{t(progressLabels[result.status], $locale)}</span>
      {/if}
    </div>
    {#if !expanded && !cumulative}
      <div class="progress-track"><span style:width={Math.min(100, 100 * result.total / Math.max(1, result.target)) + '%'}></span></div>
    {/if}
    {#if lifetime && (overall.recurrence === 'week' || rows.length > 1)}
      <small class="challenge-source lifetime">
        {t("Lifetime ·", $locale)} {displayNumber(lifetime.total)} {lifetime.unit}
        {#if overall.recurrence === 'week' || lifetime.weeksReached}
          {' · '}{lifetime.weeksReached} {t("weekly", $locale)} {lifetime.weeksReached === 1 ? t("target", $locale) : t("targets", $locale)} {t("met", $locale)}{/if}
      </small>
    {/if}
    {#if !expanded}
      {#if linked}<small class="challenge-source">{#if kind === 'abstinence' && source?.kind === 'tracker'}{t("Saves No for", $locale)} {displayName(linked, $locale)} {t("in your journal", $locale)}{:else}{displayName(linked, $locale)} {t("· From journal", $locale)}{/if}</small>{/if}
    {/if}
    <span class="sr-only" id={'challenge-answer-'+challenge.id}>{t("✓ means you've met this challenge today.",$locale)} {t('Tap the selected answer again to remove your check-in. Detailed journal entries are kept.',$locale)}</span>
    {#if reverse}<button class="text-button" onclick={undoAnswer}>{t("Undo answer", $locale)}</button>{/if}
    {#if error && linked}<a class="button" href={resolve('/') + journalFragment(today, linked.id)}>{linked.id === 'food:alcohol' ? t("Review alcohol entry", $locale) : t("Review ", $locale) + displayName(linked, $locale)}</a>{/if}
    {#if expanded}
    {#if source?.kind === 'dietary' && source.trackerId === 'abstinence:vegan-day' && period.rules.recurrence === 'week'}
      <VeganWeek start={period.start} {today} {history} />
    {:else if largeVisual}
      <meter min="0" max={Math.max(result.target, result.total, 1)} value={result.total} aria-label={t("Progress toward target", $locale)}></meter>
    {:else}
      <ChallengeVisual {challenge} {period} {result} {today} edit={selectDay} />
    {/if}
    <div class="challenge-details">
      {#if quickDaily(period.rules)}<p>{t("✓ means you've met this challenge today.",$locale)}</p>{/if}
      {#if kind==='abstinence'&&linked?.id==='food:alcohol'}<p>{t("An alcohol-free day counts when you haven't drunk any alcohol.",$locale)}</p>{:else if kind==='abstinence'&&linked?.id==='food:processed-meat'}<p>{t("A day without processed meat counts when you haven't eaten any processed meat.",$locale)}</p>{/if}

      {#if largeVisual}
        <ChallengeVisual {challenge} {period} {result} {today} edit={selectDay} />
      {/if}
      <p class="journal-key">{t(progressLabels[result.status], $locale)}</p>
      {#if overall.recurrence !== 'once'}
        <p class="journal-key">{t("Overall ·", $locale)} {formatDate(overall.start)} &ndash; {overall.end ? formatDate(overall.end) : t("Open-ended", $locale)}</p>
      {/if}
      {#if pending}<p class="journal-key">{t("Next change takes effect", $locale)} {formatDate(pending.effective)}.</p>{/if}
      {#if linked && current && challenge.status === 'active' && quickDaily(period.rules)}
        <a class="text-button" href={resolve('/') + journalFragment(today, linked.id)}>{t("Open", $locale)} {displayName(linked, $locale)} {t("in journal", $locale)}</a>
      {/if}
      {#if source?.kind === 'manual' && period.start <= today}
        <button type="button" class="text-button" onclick={() => { logDate = period.end && period.end < today ? period.end : today; }}>{t("Record or correct progress", $locale)}</button>
      {/if}
    {#if challenge.description}<p class="challenge-description">{displayDescription(challenge, $locale)}</p>{/if}
    <p class="journal-key">{t(challengeKinds[kind], $locale)}</p>
    {#if kind === 'minimum'}<p class="journal-key">{t("Days reaching", $locale)} {formatNumber(period.rules.target, $locale)} {period.rules.unit} {t("per day", $locale)}</p>{/if}
    {#if kind === 'limit'}
      <p class="journal-key">{result.covered} {t("of", $locale)} {result.eligible} {t("elapsed days have adequate coverage. A limit is confirmed only after the period closes with adequate tracking.", $locale)}</p>
    {:else if source?.kind !== 'plants'}
      <p class="journal-key">{result.covered} {t("of", $locale)} {result.eligible} {t("elapsed days have known evidence.", $locale)}</p>
    {/if}
    {#if linked}
      <p class="journal-key">{t("Linked to", $locale)} {displayName(linked, $locale)}{linked.archived ? t(" (archived)", $locale) : linked.enabled ? '' : t(" (disabled)", $locale)}</p>
    {/if}

    {#if source?.kind === 'plants'}
      <section class="plant-results" aria-label={t("Plant diversity", $locale)}>
        <h3>{t("Counted plants", $locale)}</h3>
        <p class="journal-key">{t("Each identified source, including edible fungi, counts once per period. Products from the same source count together.", $locale)}</p>
        <p class="journal-key">{t("Each identified plant counts once per period, including herbs and spices. This is Ruokolo’s counting convention.", $locale)}</p>
        {#if result.diversity.length}
          <p class="journal-key">
            {#each plantCategories as category}
              {@const count = result.diversity.filter(({ plant }) => plant.category === category).length}
              {#if count}<span>{category}: {count}</span>{/if}
            {/each}
          </p>
          <ul class="plain-list plant-breakdown">
            {#each result.diversity as { plant, sources } (plant.id)}
              <li><details><summary><strong>{displayName(plant, $locale)}</strong> · {t(plant.category, $locale)} · {sources.length} {sources.length === 1 ? t("entry", $locale) : t("entries", $locale)}</summary>
                <ul>
                  {#each sources as sourceEntry (sourceEntry.eventId)}
                    <li><a href={resolve('/') + journalFragment(sourceEntry.date, sourceEntry.trackerId)}>
                      {formatDate(sourceEntry.date)} · {sourceEntry.label || displayName(trackers.find(({ id }) => id === sourceEntry.trackerId), $locale) || 'Journal event'}
                    </a></li>
                  {/each}
                </ul>
              </details></li>
            {/each}
          </ul>
        {:else}
          <p>{t("Log the plants you ate to see them here.", $locale)}</p>
        {/if}
        <p class="journal-key">{t("Weekly average:", $locale)} {measuredWeeks.length ? displayNumber(measuredWeeks.reduce((sum, item) => sum + item.result.total, 0) / measuredWeeks.length) : '—'}
          {t("· Highest weekly diversity:", $locale)} {Math.max(0, ...rows.filter(({ period }) => period.rules.source.kind === 'plants' && period.rules.recurrence === 'week').map(({ result }) => result.total))}
        </p>
        <p class="journal-key">{t("The average uses", $locale)} {measuredWeeks.length} {t("completed", $locale)} {measuredWeeks.length === 1 ? t("week", $locale) : t("weeks", $locale)} {t("with identified plants.", $locale)}</p>
      </section>
    {/if}
    {#if source?.kind === 'dietary' && source.trackerId === 'abstinence:vegan-day'}
      <section class="plant-results" aria-label={t("Vegan days", $locale)}>
        <h3>{t("Confirmed vegan days", $locale)}</h3>
        {#if result.cells.some(({ achieved }) => achieved)}
          <ul class="plain-list vegan-dates">
            {#each result.cells.filter(({ achieved }) => achieved) as cell (cell.date)}
              <li><a href={resolve('/') + journalFragment(cell.date, 'abstinence:vegan-day')}>{formatDate(cell.date)}</a></li>
            {/each}
          </ul>
        {:else}<p>{t("No confirmed vegan days in this period.", $locale)}</p>{/if}
        <p class="journal-key">{veganWeeks.reduce((sum, item) => sum + item.result.total, 0)} {t("confirmed vegan days across weekly periods", $locale)}</p>
      </section>
    {/if}
    </div>
    {/if}
  {/if}

  {#if expanded && rows.length > 1}
    <details class="journal-picker challenge-history">
      <summary>{t("Challenge history", $locale)}</summary>
      <ul class="plain-list">
        {#each [...rows].reverse() as entry (entry.period.start)}
          <li><button type="button" aria-pressed={period?.start === entry.period.start}
            onclick={() => { shownStart = entry.period.start; }}>
            <span>{label(entry.period)}</span><strong>{ongoingDaily(entry.period) ? completedDays(entry.result.total) : displayNumber(entry.result.total) + ' / ' + displayNumber(entry.result.target)}</strong>
            <small>{t(progressLabels[entry.result.status], $locale)}</small>
          </button></li>
        {/each}
      </ul>
    </details>
  {/if}
</article>

{#if loggingPlants}
  <Sheet title={t("Add plants", $locale)} done close={() => { loggingPlants = false; }}>
    <QuickPlantLog {today} close={() => { loggingPlants = false; }} />
  </Sheet>
{/if}

{#if logDate && period}
  <Sheet title={t("Progress · ", $locale) + displayName(challenge, $locale)} close={() => { logDate = undefined; }}>
    <ManualChallengeEditor {challenge} {period} date={logDate} {today} {records} close={() => { logDate = undefined; }} />
  </Sheet>
{/if}
