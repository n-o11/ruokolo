<script lang="ts">
 import {locale,translate as t} from '$lib/i18n';
 import type {Explanation} from '$lib/domain/explanations';
 let {explanation,expanded=false}:{explanation?:Explanation;expanded?:boolean}=$props();
</script>
{#snippet content()}<p>{t(explanation!.text,$locale)}</p>{#if explanation?.source}<a href={explanation.source.url} target="_blank" rel="noreferrer">{t(explanation.source.name,$locale)}</a>{/if}{/snippet}
{#if explanation}{#if expanded}<div class="template-explanation">{@render content()}</div>{:else}<details><summary>{t('Why this matters',$locale)}</summary>{@render content()}</details>{/if}{/if}
