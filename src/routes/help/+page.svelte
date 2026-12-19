<script lang="ts">
 import {locale,translate as t} from '$lib/i18n';
 import {resolve} from '$app/paths';
 import faq from '$lib/garden/faq.json';
 import {spots,themeDays,gardenMilestones} from '$lib/garden/config';
 function answer(body:string){
  return body.replace(/\{first\}/g,String(spots[0])).replace(/\{second\}/g,String(spots[1])).replace(/\{third\}/g,String(spots[2])).replace(/\{fourth\}/g,String(spots[3])).replace(/\{fifth\}/g,String(spots[4])).replace(/\{garden\}/g,String(gardenMilestones[0])).replace(/\{interval\}/g,String(gardenMilestones[1]-gardenMilestones[0])).replace(/\{topic\}/g,themeDays===7?($locale==='de'?'sieben':'seven'):String(themeDays));
 }
</script>
<svelte:head><title>{t('Help & FAQ',$locale)} · Ruokolo</title></svelte:head>
<a href={resolve('/settings')}>{t('Settings',$locale)}</a>
<h1>{t('Help & FAQ',$locale)}</h1>
<div class="faq-list">{#each faq as item}<details id={item.id}><summary>{item.title[$locale]}</summary><p>{answer(item.body[$locale])}</p></details>{/each}</div>
<style>.faq-list{display:grid;gap:12px;}.faq-list details{border-bottom:1px solid var(--line);padding-block:12px;scroll-margin-top:80px;}.faq-list summary{font-weight:600;min-height:44px;align-content:center;cursor:pointer;}.faq-list p{line-height:1.65;}</style>
