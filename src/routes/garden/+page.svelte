<script lang="ts">
 import {onMount,tick} from 'svelte';
 import {base,resolve} from '$app/paths';
 import {goto} from '$app/navigation';
 import {liveQuery} from 'dexie';
 import {locale} from '$lib/i18n';
 import {db} from '$lib/data/database';
 import Sheet from '$lib/ui/Sheet.svelte';
 import CircleHelp from 'lucide-svelte/icons/circle-help';
 import type {TrackerDefinition} from '$lib/domain/trackers';
 import {companions,themeDays,dayHour,nightHour,stageAt,backgroundAt,emptyGarden,gardens,qualifyingTrackers,type CompanionId,type GardenState} from '$lib/garden/config';
 import {growthText} from '$lib/garden/growth';
 import {companionPlacement} from '$lib/garden/placement';
 import {gardenAvailability,companionStatus} from '$lib/garden/availability';
 import {companionCopy,helpParagraphs,remainingTopicText} from '$lib/garden/editorial';
 import {knowledge} from '$lib/garden/knowledge';
 import GardenCards from '$lib/garden/GardenCards.svelte';
 import {openKnowledge} from '$lib/garden/store';
 import {readGarden,refreshGarden,chooseCompanion,toggleCompanion,chooseGarden,reviewCompanions} from '$lib/garden/store';
 import {prepareGardenAssets} from '$lib/garden/assets';
 import {displayName} from '$lib/presentation';

 let enabled=$state(false),loading=$state(true),gardenState=$state<GardenState>(emptyGarden());
 let days=$state(0),counts=$state<Record<string,number>>({}),trackers=$state<TrackerDefinition[]>([]),hour=$state(12);
 let selected=$state<CompanionId>(),entry=$state(0),info=$state(false),tab=$state<'companions'|'gardens'>('companions');
 let error=$state(''),assetsError=$state(''),offlineReady=$state(false),busy=$state(false),camera=$state(66);
 let viewport=$state<HTMLDivElement>(),collection=$state<HTMLElement>(),collectionVisible=$state(false),overflow=$state(false);
 let dragX=0,moved=false,restoringCamera=false,dialogCamera=66,measuredRange=0,measuredWidth=0;
 let offeredIds=$state<string[]>([]),knowledgeLoading=$state(false);
 const words=(en:string,de:string)=>$locale==='de'?de:en;
 const dayLabel=(n:number)=>words(n===1?'day with a journal entry':'days with journal entries',n===1?'Tag mit Einträgen':'Tage mit Einträgen');
 let stage=$derived(stageAt(gardenState.highDays)),availability=$derived(gardenAvailability(gardenState));
 let animal=$derived(companions.find(c=>c.id===selected));
 let activeGarden=$derived(gardens.find(g=>g.id===gardenState.currentGarden&&g.ready&&g.asset)??gardens[0]);
 let currentCompanions=$derived(companions.filter(c=>c.gardenId===activeGarden.id));
 let background=$derived(base+'/garden/backgrounds/'+(activeGarden.id==='forest'?backgroundAt(stage,hour):activeGarden.asset));

 function measure(){
  const el=viewport,scene=el?.querySelector('.garden-scene');
  if(!el||!scene){overflow=false;return;}
  measuredRange=Math.max(0,el.scrollWidth-el.clientWidth);measuredWidth=el.clientWidth;
  overflow=Math.max(measuredRange,scene.getBoundingClientRect().width-el.getBoundingClientRect().width)>1;
  if(overflow)el.scrollLeft=measuredRange*camera/100;
 }
 function position(){
  const el=viewport;if(!el)return;
  if(el.clientWidth!==measuredWidth||Math.abs(el.scrollWidth-el.clientWidth-measuredRange)>1){measure();return;}
  // Browsers can round the actual scroll limit to a fractional CSS pixel.
  if(overflow&&measuredRange>1)camera=el.scrollLeft<=1?0:measuredRange-el.scrollLeft<=1?100:Math.max(0,Math.min(100,100*el.scrollLeft/measuredRange));
 }
 function pan(value:number){camera=Math.max(0,Math.min(100,value));if(viewport&&overflow)viewport.scrollLeft=measuredRange*camera/100;}
 async function images(){offlineReady=false;assetsError='';try{await prepareGardenAssets(background);offlineReady=true;}catch{assetsError=words('Some garden images are not available offline yet. You can try again.','Einige Gartenbilder sind noch nicht offline verfügbar. Du kannst es erneut versuchen.');}finally{measure();}}
 async function details(id:CompanionId,reveal=false){
  dialogCamera=camera;const c=companions.find(c=>c.id===id);
  if(reveal&&viewport&&overflow&&c&&gardenState.owned.includes(id))pan((viewport.scrollWidth*companionPlacement(activeGarden.id,id).centerX/100-viewport.clientWidth/2)/measuredRange*100);
  selected=id;entry=0;offeredIds=[];
  if(gardenState.owned.includes(id)){
   knowledgeLoading=true;
   try{const p=await openKnowledge(id);if(selected===id&&p){offeredIds=p.offeredIds;entry=Math.max(0,knowledge[id].filter(a=>offeredIds.includes(a.id)).findIndex(a=>a.id===p.currentId));}}
   catch{error=words('The article could not be opened. Please try again.','Der Beitrag konnte nicht geöffnet werden. Bitte versuche es erneut.');}
   finally{knowledgeLoading=false;}
  }
 }
 function closeCompanion(){restoringCamera=true;selected=undefined;void tick().then(()=>{pan(dialogCamera);restoringCamera=false;});}
 function article(index:number){entry=index;}
 async function choose(id:CompanionId){if(busy)return;busy=true;try{await chooseCompanion(id);gardenState=(await readGarden()).state;await details(id);}catch{error=words('This companion is not ready yet.','Dieser Begleiter ist noch nicht bereit.');}finally{busy=false;}}
 async function selectGarden(id:string){if(busy)return;busy=true;try{await chooseGarden(id);}catch{error=words('This garden is not available yet.','Dieser Garten ist noch nicht verfügbar.');}finally{busy=false;}}
 onMount(()=>{
  let timer:ReturnType<typeof setTimeout>;
  function schedule(){hour=new Date().getHours();void refreshGarden().catch(()=>undefined);clearTimeout(timer);const now=new Date(),boundary=new Date(now),h=now.getHours();boundary.setHours(h<dayHour?dayHour:h<nightHour?nightHour:24,0,0,0);timer=setTimeout(schedule,Math.max(1,boundary.getTime()-now.getTime()));}
  schedule();const resume=()=>{if(!document.hidden)schedule();};
  document.addEventListener('visibilitychange',resume);window.addEventListener('focus',resume);
  const prefs=liveQuery(()=>db.settings.get('preferences')).subscribe(p=>{enabled=p?.gardenEnabled??false;});
  const progress=liveQuery(readGarden).subscribe({next:p=>{gardenState=p.state;days=p.days;counts=p.counts;trackers=p.trackers;loading=false;void refreshGarden().catch(()=>{error=words('Garden progress could not be saved.','Der Gartenfortschritt konnte nicht gespeichert werden.');});},error:()=>{loading=false;error=words('The garden could not be loaded.','Der Garten konnte nicht geladen werden.');}});
  return()=>{clearTimeout(timer);prefs.unsubscribe();progress.unsubscribe();document.removeEventListener('visibilitychange',resume);window.removeEventListener('focus',resume);};
 });
 $effect(()=>{
  if(!viewport||stage===0)return;
  const el=viewport,observer=new ResizeObserver(measure);observer.observe(el);
  const scene=el.querySelector('.garden-scene');if(scene)observer.observe(scene);
  window.addEventListener('resize',measure);window.addEventListener('orientationchange',measure);document.addEventListener('fullscreenchange',measure);window.visualViewport?.addEventListener('resize',measure);el.addEventListener('load',measure,true);
  void tick().then(measure);
  return()=>{observer.disconnect();window.removeEventListener('resize',measure);window.removeEventListener('orientationchange',measure);document.removeEventListener('fullscreenchange',measure);window.visualViewport?.removeEventListener('resize',measure);el.removeEventListener('load',measure,true);};
 });
 $effect(()=>{if(enabled&&!loading)void images();});
 $effect(()=>{
  if(!collection)return;const observer=new IntersectionObserver(entries=>{collectionVisible=entries.some(e=>e.isIntersecting);},{threshold:.05});observer.observe(collection);return()=>observer.disconnect();
 });
 $effect(()=>{if(enabled&&!loading&&tab==='companions'&&collectionVisible&&availability.unseen.length)void reviewCompanions().catch(()=>undefined);});
</script>
<svelte:head><title>{words('My garden · Ruokolo','Mein Garten · Ruokolo')}</title></svelte:head>
<div class="garden-heading">
 <button onclick={()=>{if(history.length>1)history.back();else void goto(resolve('/'));}}>{words('Back','Zurück')}</button>
 <h1>{words('My garden','Mein Garten')}</h1>
 <button class="garden-help" aria-label={words('How does the garden work?','Wie funktioniert der Garten?')} aria-haspopup="dialog" onclick={()=>info=true}><CircleHelp size={25}/></button>
</div>
{#if loading}<p>{words('Loading…','Wird geladen…')}</p>
{:else if !enabled}<p>{words('You can turn on your garden in Settings.','Du kannst deinen Garten in den Einstellungen einschalten.')}</p><a href={resolve('/settings')}>{words('Settings','Einstellungen')}</a>
{:else}
 <p class="garden-progress">{#if stage>0}{days} {dayLabel(days)}{' · '}{/if}{growthText(gardenState.highDays,$locale)}</p>
 {#if stage===0}<p><a href={resolve('/')}>{words('Go to journal','Zum Tagebuch')}</a></p>{/if}
 <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (Keyboard-scrollable region with an alternative position slider.) -->
 <div class="garden-camera" class:empty={stage===0} bind:this={viewport} onscroll={position} role="region" aria-roledescription={words('Scrollable garden','Verschiebbarer Garten')} aria-label={words('Forest Garden. Use the arrow keys or position slider to explore.','Waldgarten. Nutze die Pfeiltasten oder den Positionsregler zum Erkunden.')} tabindex={overflow?0:undefined} onkeydown={e=>{if(e.target===viewport&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();pan(camera+(e.key==='ArrowRight'?8:-8));}}}>
  {#if stage>0}<div class="garden-scene" style:background-image={'url("'+background+'")'}>
   {#each currentCompanions.filter(c=>gardenState.owned.includes(c.id)&&!gardenState.hidden.includes(c.id)) as companion}
    {@const placement=companionPlacement(activeGarden.id,companion.id)}
    <button class="garden-animal" style:left={placement.centerX+'%'} style:top={placement.footY+'%'} style:width={placement.hitWidth+'%'} style:height={placement.visibleHeight+'%'} aria-label={companion.name[$locale]} aria-haspopup="dialog" onfocus={e=>{if(!restoringCamera&&!selected)e.currentTarget.scrollIntoView({block:'nearest',inline:'nearest'});}} onpointerdown={e=>{dragX=e.clientX;moved=false;}} onpointermove={e=>{if((e.buttons||e.pointerType==='touch')&&Math.abs(e.clientX-dragX)>8)moved=true;}} onpointercancel={()=>moved=true} onclick={e=>{if(e.detail===0||!moved)details(companion.id);}}><img src={base+'/garden/animals/'+companion.id+'.webp'} style:width={placement.imageWidth+'%'} style:left={placement.imageLeft+'%'} style:top={placement.imageTop+'%'} alt="" draggable="false"/></button>
   {/each}
  </div>{/if}
 </div>
 {#if stage>0&&overflow}<label class="garden-position">{words('View position','Bildausschnitt')}<input type="range" min="0" max="100" step="any" value={camera} style:--garden-position={camera+'%'} oninput={e=>pan(Number(e.currentTarget.value))}/></label>{/if}
 {#if error}<p role="status">{error}</p>{/if}{#if assetsError}<p role="status">{assetsError}</p>{/if}
 {#if !offlineReady}<button onclick={images}>{words('Prepare images for offline use','Bilder für Offline-Nutzung vorbereiten')}</button>{/if}
 <div class="actions garden-tabs" role="group" aria-label={words('Garden collection','Gartensammlung')}>
  <button aria-pressed={tab==='companions'} onclick={()=>tab='companions'}>{words('My companions','Meine Begleiter')}</button>
  <button aria-pressed={tab==='gardens'} onclick={()=>tab='gardens'}>{words('My gardens','Meine Gärten')}</button>
 </div>
 {#if tab==='companions'}
  <section aria-label={words('My companions','Meine Begleiter')} bind:this={collection}>
   {#if availability.free&&availability.candidates.length}{@const n=Math.min(availability.free,availability.candidates.length)}<p>{words('You can welcome '+n+' '+(n===1?'companion':'companions')+' now.',n===1?'Du kannst jetzt einen Begleiter in deinen Garten holen.':'Du kannst jetzt '+n+' Begleiter in deinen Garten holen.')}</p>{/if}
   <div class="companion-collection">{#each currentCompanions as companion}
    <button onclick={()=>details(companion.id,true)} aria-haspopup="dialog"><img class:locked={!gardenState.owned.includes(companion.id)} src={base+'/garden/animals/'+companion.id+'.webp'} alt=""/><strong>{companion.name[$locale]}</strong><span>{gardenState.owned.includes(companion.id)?gardenState.hidden.includes(companion.id)?words('Hidden in garden','Im Garten ausgeblendet'):words('Collected','Gesammelt'):words('Locked','Gesperrt')}</span></button>
   {/each}</div>
  </section>
 {:else}
  <section aria-label={words('My gardens','Meine Gärten')}><GardenCards state={gardenState} {busy} {hour} choose={selectGarden}/></section>
 {/if}
{/if}
{#if animal}
 <Sheet title={animal.name[$locale]} placement="viewport" close={closeCompanion}>
  <div class="companion-detail">
   <img class:locked={!gardenState.owned.includes(animal.id)} src={base+'/garden/animals/'+animal.id+'.webp'} alt=""/>
   <h3>{animal.topic[$locale]}</h3>
   {#if gardenState.owned.includes(animal.id)}
    {@const articles=knowledge[animal.id].filter(a=>offeredIds.includes(a.id))}{@const text=articles[Math.min(entry,articles.length-1)]}
    {#if knowledgeLoading}<p>{words('Loading…','Wird geladen…')}</p>
    {:else if !articles.length}<p class="companion-introduction">{companionCopy[animal.id].introduction[$locale]}</p>
    {:else}
     <details class="companion-introduction"><summary>{words('About me','Über mich')}</summary><p>{companionCopy[animal.id].introduction[$locale]}</p></details>
     <article class="knowledge-article" aria-live="polite" aria-atomic="true"><h4>{text.title[$locale]}</h4><p>{text.body[$locale]}</p>
      {#if text.references?.length}<details><summary>{words('Source','Quelle')}</summary><ul>{#each text.references as source}<li><a href={source.url} target="_blank" rel="noopener noreferrer">{source.name}</a></li>{/each}</ul></details>{/if}
     </article>
     {#if articles.length>1}<nav class="actions knowledge-navigation" aria-label={words('Knowledge articles','Wissensartikel')}><button disabled={entry===0} onclick={()=>article(entry-1)}>{words('Previous','Zurück')}</button><span>{entry+1} / {articles.length}</span><button disabled={entry===articles.length-1} onclick={()=>article(entry+1)}>{words('Next','Weiter')}</button></nav>{/if}
    {/if}
    <button onclick={()=>toggleCompanion(animal.id)}>{gardenState.hidden.includes(animal.id)?words('Show in garden','Im Garten anzeigen'):words('Hide in garden','Im Garten ausblenden')}</button>
   {:else}
    {@const status=companionStatus(gardenState,counts,days,animal.id)}
    <p>{companionCopy[animal.id].unlock[$locale]}</p>
    <p id={'topic-progress-'+animal.id} class="topic-count">{Math.min(themeDays,status.count)} {words('of','von')} {themeDays} {words('days','Tagen')}</p>
    <progress value={Math.min(themeDays,status.count)} max={themeDays} aria-labelledby={'topic-progress-'+animal.id}></progress>
    {#if status.ready}<p class="companion-readiness">{companionCopy[animal.id].nominative[$locale]} {words('is ready to move into your garden.','kann jetzt in deinen Garten einziehen.')}</p>
    {:else if status.complete}<p>{words('You have met the topic requirement for '+companionCopy[animal.id].accusative.en+'.','Du hast die thematische Voraussetzung für '+companionCopy[animal.id].accusative.de+' erfüllt.')}</p><p>{words('After '+status.remainingDays+' more '+(status.remainingDays===1?'day':'days')+' with journal entries, you can choose your next companion.','In '+status.remainingDays+' '+(status.remainingDays===1?'weiterem Tag':'weiteren Tagen')+' mit Tagebucheinträgen kannst du deinen nächsten Begleiter auswählen.')}</p>
    {:else}<p>{remainingTopicText(animal.theme,status.remainingTopic,$locale)}</p>{#if !availability.free}<p>{words('Your next companion becomes available after '+status.remainingDays+' more '+(status.remainingDays===1?'day':'days')+' with journal entries.','In '+status.remainingDays+' '+(status.remainingDays===1?'weiterem Tag':'weiteren Tagen')+' mit Tagebucheinträgen kannst du deinen nächsten Begleiter auswählen.')}</p>{/if}{/if}
    {#if status.complete&&status.count<themeDays}<p>{words('You already completed this topic requirement. It stays completed when you correct entries.','Diese Voraussetzung hast du schon erfüllt. Sie bleibt auch erhalten, wenn du Einträge korrigierst.')}</p>{/if}
    <details class="qualifying-trackers"><summary>{words('Which trackers count?','Welche Tracker zählen?')}</summary>
     <p>{words('One qualifying entry per day is enough, and you can switch trackers. No and explicitly recorded unknown answers count too.','Ein passender Eintrag pro Tag genügt. Du kannst zwischen Trackern wechseln; auch Nein und bewusst gespeichertes „Ich weiß es nicht“ zählen.')}</p>
     <p>{words('Custom trackers in this category count too.','Auch selbst angelegte Tracker in diesem Bereich zählen.')}</p>
     <ul>{#each qualifyingTrackers(animal.theme,trackers) as tracker}<li>{displayName(tracker,$locale)} <small>({tracker.id==='food:identified-plants'?words('plant logging','Pflanzenerfassung'):tracker.enabled&&!tracker.archived?words('enabled','aktiviert'):words('disabled','deaktiviert')})</small></li>{/each}</ul>
     <a class="button" href={resolve('/settings')+'?from=garden#trackers'}>{words('Manage trackers','Tracker verwalten')}</a>
    </details>
    {#if status.ready}<button class="primary" disabled={busy} onclick={()=>choose(animal.id)}>{words('Welcome to my garden','In meinen Garten holen')}</button>{/if}
   {/if}
  </div>
 </Sheet>
{/if}
{#if info}<Sheet title={words('How do I unlock companions?','Wie bekomme ich Begleiter?')} placement="viewport" close={()=>info=false}><div class="garden-help-copy">{#each helpParagraphs($locale,gardenState.owned.length>=currentCompanions.length) as paragraph}<p>{paragraph}</p>{/each}<a href={resolve('/help')+'#growth'}>{words('Help & FAQ','Hilfe & FAQ')}</a></div></Sheet>{/if}
<style>
 :global(main:has(.garden-heading)){width:min(100%,1200px);}
 :global(html[data-theme=dark]) .locked{filter:brightness(0) invert(1);}
 .garden-tabs{margin-top:24px;margin-bottom:16px;}
 .garden-heading{display:flex;align-items:center;gap:12px}.garden-heading h1{flex:1;font-size:1.5rem}.garden-help{display:grid;place-items:center;min-width:44px;min-height:44px;padding:8px;}
 .garden-progress{font-size:.9rem}
 .garden-camera{overflow-x:auto;overscroll-behavior-x:contain;touch-action:pan-x pan-y pinch-zoom;border-radius:20px;max-width:100%;scrollbar-width:none;}
 .garden-camera::-webkit-scrollbar{display:none;width:0;height:0;}
 .garden-camera.empty{display:none}
 .garden-scene{position:relative;width:100%;aspect-ratio:1670/942;background-size:100% 100%;background-repeat:no-repeat}
 .garden-animal{position:absolute;transform:translate(-50%,-100%);padding:0;border:0;background:transparent;min-height:0;touch-action:pan-x pan-y pinch-zoom}
 .garden-animal img{position:absolute;height:auto;max-width:none;display:block;pointer-events:none}.garden-animal:focus-visible{outline:3px solid white;outline-offset:3px;box-shadow:0 0 0 6px #17372d}
 .garden-position{display:flex;gap:12px;align-items:center}.garden-position input{flex:1;min-width:0;touch-action:pan-y;appearance:none;height:44px;min-height:44px;padding:0;margin:0;border:0;background:transparent;accent-color:var(--accent);cursor:ew-resize;}
 .garden-position input::-webkit-slider-runnable-track{height:6px;border-radius:3px;background:linear-gradient(to right,var(--accent) 0%,var(--accent) var(--garden-position),var(--field-line) var(--garden-position),var(--field-line) 100%);}
 .garden-position input::-moz-range-track{height:6px;border-radius:3px;background:var(--field-line);}
 .garden-position input::-moz-range-progress{height:6px;border-radius:3px;background:var(--accent);}
 .garden-position input::-webkit-slider-thumb{appearance:none;width:22px;height:22px;margin-top:-8px;border:2px solid var(--surface);border-radius:50%;background:var(--accent);box-shadow:0 0 0 1px var(--accent);}
 .garden-position input::-moz-range-thumb{width:18px;height:18px;border:2px solid var(--surface);border-radius:50%;background:var(--accent);box-shadow:0 0 0 1px var(--accent);}
 .companion-collection{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:12px}.companion-collection button{display:flex;flex-direction:column;align-items:center;gap:8px}.companion-collection img{height:110px;width:100%;object-fit:contain}
 .locked{filter:brightness(0);opacity:.55}.companion-detail>img{display:block;width:160px;height:160px;object-fit:contain;margin:auto}
 .companion-detail p,.garden-help-copy p{line-height:1.6;margin-block:.8rem;}.companion-detail{overflow-wrap:anywhere;}.knowledge-article p{white-space:pre-line;}.knowledge-navigation{flex-wrap:wrap;}
 .companion-detail progress{width:100%;accent-color:var(--accent);}.topic-count{font-weight:600;}.companion-readiness{font-weight:600;}.qualifying-trackers{margin-block:1rem;}.qualifying-trackers li{margin-block:.45rem;}.qualifying-trackers small{color:var(--muted);}
 @media(max-width:700px){.garden-scene{width:max(100%,calc(max(420px,65svh) * 1670 / 942));height:auto;aspect-ratio:1670/942}.garden-heading h1{font-size:1.25rem}}
 @media(prefers-color-scheme:dark){:global(html:not([data-theme=light])) .locked{filter:brightness(0) invert(1)}}
</style>
