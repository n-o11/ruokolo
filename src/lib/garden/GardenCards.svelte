<script lang="ts">
 import {base} from '$app/paths';
 import {locale} from '../i18n';
 import {gardens,gardenChoices,gardenMilestones,stageAt,backgroundAt,type GardenState} from './config';
 import {completionText} from './growth';
 import GardenSymbol from './GardenSymbol.svelte';
 let {state,busy,choose,hour}:{state:GardenState;busy:boolean;choose:(id:string)=>void;hour:number}=$props();
 const words=(en:string,de:string)=>$locale==='de'?de:en;
 let selected=$derived(gardens.filter(g=>state.selectedGardens.includes(g.id)&&g.ready&&g.asset));
 let choices=$derived(gardenChoices(state));
 let upcoming=$derived([...choices,...gardens.filter(g=>!g.ready&&!state.selectedGardens.includes(g.id))].slice(0,2));
 let later=$derived(gardens.filter(g=>!selected.includes(g)&&!upcoming.includes(g)));
 let target=$derived(gardenMilestones[state.selectedGardens.length-1]);
</script>
<div class="garden-cards">
 {#each selected as garden}<article class="garden-card"><div class="garden-motif" class:planned={garden.id==='forest'&&stageAt(state.highDays)===0}>{#if garden.id==='forest'&&stageAt(state.highDays)===0}<GardenSymbol name={garden.symbol}/>{:else}<img src={base+'/garden/backgrounds/'+(garden.id==='forest'?backgroundAt(stageAt(state.highDays),hour):garden.asset)} alt=""/>{/if}</div><h2>{garden.name[$locale]}</h2><p>{garden.id===state.currentGarden?words('Current garden','Aktueller Garten'):words('Unlocked','Freigeschaltet')}</p></article>{/each}
 {#each upcoming as garden}<article class="garden-card"><div class="garden-motif planned"><GardenSymbol name={garden.symbol}/></div><h2>{garden.name[$locale]}</h2><p>{garden.ready?words('Locked','Gesperrt'):words('In preparation','In Vorbereitung')}</p>
  {#if garden.ready&&garden.asset&&target&&state.highDays>=target}<button disabled={busy} onclick={()=>choose(garden.id)}>{words('Choose this garden','Diesen Garten auswählen')}</button>{/if}
 </article>{/each}
</div>
{#if state.currentGarden==='forest'&&state.highDays>0}<p class="garden-completion">{completionText(state.highDays,$locale)}</p>{/if}
{#if target}
 <div class="next-garden"><h3>{words('Next garden','Nächster Garten')}</h3>
 <p id="garden-unlock-progress">{Math.min(state.highDays,target)} {words('of','von')} {target} {words('days with journal entries','Tagen mit Einträgen')}</p>
 <progress aria-labelledby="garden-unlock-progress" value={Math.min(state.highDays,target)} max={target}></progress>
 {#if state.highDays<target}<p>{words((target-state.highDays)+' more '+(target-state.highDays===1?'day':'days')+' until your next garden unlock.','Noch '+(target-state.highDays)+' '+(target-state.highDays===1?'Tag':'Tage')+' bis zur nächsten Gartenfreischaltung.')}</p>
  {#if choices.length===0}<p>{words('The next gardens are still in preparation. Your journal days already count towards unlocking them.','Die nächsten Gärten sind noch in Arbeit. Du sammelst schon jetzt die Tage für ihre Freischaltung.')}</p>{/if}
 {:else if choices.length===0}<p>{words("You've reached the requirement for your next garden. You'll be able to choose when new gardens are available.",'Du hast die Voraussetzung für deinen nächsten Garten erfüllt. Du kannst ihn auswählen, sobald neue Gärten verfügbar sind.')}</p>
 {:else}<p>{words('You can choose one new garden. The other remains available for a later choice.','Du kannst einen neuen Garten auswählen. Der andere bleibt für eine spätere Auswahl verfügbar.')}</p>{/if}
 </div>
{/if}
{#if later.length}<details class="planned-gardens"><summary>{words('More planned gardens','Weitere geplante Gärten')}</summary><p>{words('A preview of planned worlds. Their order does not determine future choices.','Eine Vorschau auf geplante Welten. Die Reihenfolge legt die spätere Auswahl nicht fest.')}</p><div class="garden-cards">{#each later as garden}<article class="garden-card"><div class="garden-motif planned"><GardenSymbol name={garden.symbol}/></div><h2>{garden.name[$locale]}</h2><p>{words('In preparation','In Vorbereitung')}</p></article>{/each}</div></details>{/if}
<style>
 .garden-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:12px;}.garden-card{border:1px solid var(--line);border-radius:12px;padding:12px;text-align:center;background:var(--surface);display:flex;flex-direction:column;align-items:center;gap:8px;}.garden-card h2{font-size:1rem;margin:0;}.garden-card p{margin:0;}.garden-motif{width:100%;aspect-ratio:1670/942;display:grid;place-items:center;overflow:hidden;border-radius:8px;}.garden-motif img{width:100%;height:100%;object-fit:cover;}.planned :global(svg){height:80%;max-height:110px;width:80%;}.next-garden{margin-block:20px;}.next-garden progress{width:100%;accent-color:var(--accent);}.planned-gardens{margin-top:24px;}.planned-gardens summary{padding-block:10px;}
</style>
