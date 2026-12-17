<script lang="ts">
 import {selectionIds} from '$lib/domain/grouped-input';
 import type {TrackerDefinition} from '$lib/domain/trackers';
 import type {DaySnapshot} from '$lib/domain/daily';
 import {displayName} from '$lib/presentation';
 import {locale,translate as t} from '$lib/i18n';
 let {parent,trackers,days}:{parent:string;trackers:TrackerDefinition[];days:DaySnapshot[]}=$props();
 let rows=$derived(selectionIds(parent).map(id=>({tracker:trackers.find(t=>t.id===id),records:days.flatMap(day=>[...day.observations,...day.events].filter(r=>r.trackerId===id))})).filter(row=>row.tracker&&row.records.length));
</script>
{#if rows.length}<li class="grouped-summary"><details><summary>{displayName(trackers.find(t=>t.id===parent),$locale) ?? t('Details',$locale)}</summary><dl>{#each rows as row}<div><dt>{displayName(row.tracker!,$locale)}</dt><dd>{row.records.map(r=>r.state==='positive'?(r.value?.kind==='number'?String(r.value.amount):t('Yes',$locale)):t(r.state==='negative'?'No':'Unknown',$locale)).join(' · ')}{#each row.records.filter(r=>r.note) as record}<p class="preserve-lines">{record.note}</p>{/each}</dd></div>{/each}</dl></details></li>{/if}
