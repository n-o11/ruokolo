<script lang="ts">
 import {locale,translate as t} from '$lib/i18n';
 import type {Explanation} from '$lib/domain/explanations';
 let {explanation,expanded=false,heading=false}:{explanation?:Explanation;expanded?:boolean;heading?:boolean}=$props();
</script>
{#snippet content()}<p>{t(explanation!.text,$locale)}</p>{#if explanation?.source}<a href={explanation.source.url} target="_blank" rel="noreferrer">{t(explanation.source.name,$locale)}</a>{/if}{/snippet}
{#if explanation}{#if expanded}<div class="template-explanation" class:tracker-explanation={heading}>{#if heading}<h3>{t('Why this matters',$locale)}</h3>{/if}{@render content()}</div>{:else}<details><summary>{t('Why this matters',$locale)}</summary>{@render content()}</details>{/if}{/if}

<style>
 .tracker-explanation{border-top:1px solid var(--line);margin-top:24px;padding-top:16px;}
 .tracker-explanation h3{font-size:1rem;margin:0 0 8px;}
</style>
