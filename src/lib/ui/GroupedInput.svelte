<script lang="ts">
 import { removeGroupedEntry, type Undo } from '$lib/data/logging';
 import { selectionIds } from '$lib/domain/grouped-input';
 import { convertUnit } from '$lib/domain/units';
 import { onMount } from 'svelte';
 import { db } from '$lib/data/database';
 import { defaultTrackers } from '$lib/domain/catalogue';
 import { groupedInputs } from '$lib/domain/grouped-input';
 import type { TrackerDefinition } from '$lib/domain/trackers';
 import type { LocalDate } from '$lib/domain/local-date';
 import { locale, translate as t } from '$lib/i18n';
 import { groupedOptionLabel } from '$lib/presentation';
 let {tracker,date,close,mutate}:{tracker:TrackerDefinition;date:LocalDate;close:()=>void;mutate:(action:()=>Promise<Undo>,message:string)=>Promise<boolean>}=$props();
 let outdoorMinutes=$state<number>();
 let chosen=$state<Record<string,boolean>>({});let touched=new Set<string>();let satisfaction=$state('');let satisfactionChanged=false;let hasEntry=$state(false);let ready=$state(false);let error=$state('');
 let satisfactionId=$derived(tracker.id==='weather:daily'?'weather:liked-weather':tracker.id==='lifestyle:social-interaction'?'social:satisfaction':undefined);
 onMount(()=>{void db.readDay(date).then(day=>{hasEntry=[...day.observations,...day.events].some(r=>[tracker.id,...selectionIds(tracker.id)].includes(r.trackerId));for(const r of day.observations) {if(r.trackerId===tracker.id&&r.state==='positive'&&r.value?.kind==='number')outdoorMinutes=convertUnit(r.value.amount,r.value.unit,'min');chosen[r.trackerId]=r.state==='positive';if(r.trackerId===satisfactionId)satisfaction=r.state==='positive'?(r.value?.kind==='number'?String(r.value.amount):'yes'):r.state==='negative'?'no':'';}ready=true;});});
 function choose(ids:string[],id:string,multiple:boolean,checked:boolean){for(const key of multiple?[id]:ids){chosen[key]=key===id?checked:false;touched.add(key);}}
 async function save(e:SubmitEvent){e.preventDefault();try{await db.transaction('rw',db.trackers,db.dailyObservations,async()=>{
 if(!await db.trackers.get(tracker.id))await db.trackers.put(tracker);
 for(const id of touched){const definition=defaultTrackers.find(t=>t.id===id)!;if(!await db.trackers.get(id))await db.trackers.put(definition);const previous=await db.getDailyObservation(id,date);await db.setDailyObservation(id,date,{state:chosen[id]?'positive':'negative',note:previous?.note});}
 if(satisfactionId&&satisfactionChanged){const definition=defaultTrackers.find(t=>t.id===satisfactionId)!;if(!await db.trackers.get(satisfactionId))await db.trackers.put(definition);await db.setDailyObservation(satisfactionId,date,!satisfaction?undefined:satisfactionId==='social:satisfaction'?{state:'positive',value:{kind:'number',amount:Number(satisfaction),unit:'score',measure:'rating'}}:{state:satisfaction==='yes'?'positive':'negative'});}
 await db.setDailyObservation(tracker.id,date,{state:'positive',...(tracker.id==='lifestyle:time-outdoors'&&outdoorMinutes!==undefined?{value:{kind:'number' as const,measure:'duration' as const,amount:outdoorMinutes,unit:'min'}}:{}),note:(await db.getDailyObservation(tracker.id,date))?.note});
 });(e.target as HTMLFormElement).dispatchEvent(new CustomEvent('ruokolo:saved',{bubbles:true}));close();}catch{error=t('The tracker could not be saved.',$locale);}}
</script>
{#if ready}<form class="editor grouped-input" onsubmit={save}>
{#if tracker.id==='lifestyle:time-outdoors'}<label>{t("Minutes",$locale)}<input type="number" min="0" step="any" required bind:value={outdoorMinutes}/></label>{/if}
 {#each groupedInputs[tracker.id] as group}<section class="choice-section"><h3>{t(group.label,$locale)}</h3><div class="choice-chips">
 {#each group.ids as id}{@const definition=defaultTrackers.find(t=>t.id===id)!}<label class="choice-chip" class:selected={chosen[id]}><input type={group.multiple?'checkbox':'radio'} name={group.label} checked={chosen[id]??false} onchange={e=>choose(group.ids,id,group.multiple,e.currentTarget.checked)}/><span>{groupedOptionLabel(definition,$locale)}</span></label>{/each}
 </div></section>{/each}
 {#if satisfactionId}<section class="choice-section"><h3>{t(satisfactionId==='weather:liked-weather'?"Did you like today's weather?":'Satisfaction (optional)',$locale)}</h3><div class="choice-chips" role="group" aria-label={t('Satisfaction (optional)',$locale)}>{#each satisfactionId==='social:satisfaction'?['Very low','Low','Moderate','High','Very high']:['Yes','No'] as label,index}{@const value=satisfactionId==='social:satisfaction'?String(index+1):index===0?'yes':'no'}<button type="button" aria-pressed={satisfaction===value} onclick={e=>{satisfaction=satisfaction===value?'':value;satisfactionChanged=true;e.currentTarget.closest('form')?.dispatchEvent(new Event('input',{bubbles:true}));}}>{t(label,$locale)}</button>{/each}</div></section>{/if}
 {#if hasEntry}<details class="grouped-actions"><summary>{t('More options',$locale)}</summary><button type="button" onclick={async()=>{if(await mutate(()=>removeGroupedEntry(tracker.id,date),t('Entry removed.',$locale))){close();requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('.undo-bar button')?.focus());}}}>{t('Remove entry',$locale)}</button></details>{/if}
 <button class="primary">{t('Save',$locale)}</button>{#if error}<p role="status">{error}</p>{/if}
</form>{/if}
