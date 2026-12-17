<script lang="ts">
  import { iconStyle } from '$lib/i18n';
  import type { TrackerDefinition } from '$lib/domain/trackers';
  import { trackerIcon } from './icons';
  let { tracker, size = 20 }: { tracker: TrackerDefinition; size?: number } = $props();
  let Icon = $derived(trackerIcon(tracker));
  let symbolId = $derived(tracker.goal?.source ?? tracker.sourceId ?? tracker.id);
  let symbol = $derived(symbolId==='lifestyle:energy-level' ? '⚡' : symbolId==='lifestyle:mood' ? '🙂' : symbolId==='lifestyle:stress-level' ? '〰️' : /alcohol/.test(symbolId) ? '🍷' : /lactose|dairy/.test(symbolId) ? '🥛' : /energy-drinks/.test(symbolId) ? '⚡' : /fatigue|sleep|nap|nighttime/.test(symbolId) ? '🛏️' : /concentrat|brain-fog|mental:/.test(symbolId) ? '🧠' : /breakouts/.test(symbolId) ? '○' : '');
  const specific: [RegExp,string][] = [[/caffeine/,'☕'],[/water/,'💧'],[/vegetable/,'🥦'],[/grain/,'🌾'],[/nuts|seeds/,'🥜'],[/legume/,'🫘'],[/egg/,'🥚'],[/poultry/,'🍗'],[/meat/,'🥩'],[/fish/,'🐟'],[/candy|liquorice|sweets/,'🍬'],[/baked/,'🥐'],[/juice|smoothie/,'🧃'],[/walking|steps/,'👣'],[/running|cardio/,'🏃'],[/cycling/,'🚴'],[/swimming/,'🏊'],[/yoga|meditation/,'🧘'],[/workout|strength/,'💪'],[/danc/,'💃'],[/hik/,'🥾'],[/team-sports/,'⚽']];
  const emojis: Record<string, string> = { mental:'🧠', connection:'🤝', social:'👥', sleep:'🛏️', substances:'🧪', work:'💼', weather:'🌦️', food: '🍎', meals: '🍽️', symptoms: '🩺', medication: '💊', lifestyle: '🌿', menstruation: '🌙', abstinence: '○', travel: '🧳', digital: '📱' };
</script>
{#if $iconStyle !== 'none'}<span class="tracker-glyph">
{#if tracker.emoji}
  <span aria-hidden="true">{tracker.emoji}</span>
{:else if $iconStyle === 'line'}
  <Icon {size} strokeWidth={1.7} style={tracker.color ? 'color:' + tracker.color : undefined} aria-hidden="true" />
{:else if $iconStyle === 'emoji'}
  <span aria-hidden="true">{tracker.emoji || symbol || specific.find(([pattern])=>pattern.test(symbolId))?.[1] || (Object.hasOwn(emojis, tracker.groupId) ? emojis[tracker.groupId] : '') || '🌿'}</span>
{/if}

</span>{/if}
