<script lang="ts">
 import {locale,translate as t} from '$lib/i18n';
 let {expanded=false}:{expanded?:boolean}=$props();
</script>
{#snippet introduction()}
  <p><strong>{t("Your body doesn't reset at midnight.", $locale)}</strong></p>
  <p>{t("What you ate or did yesterday, or even two days ago, may still affect how you feel today.", $locale)}</p>
  <p>{t("Some effects of your daily habits become noticeable quickly. Others develop over weeks, months or years.", $locale)}</p>
  <p>{t("Have you ever wondered…", $locale)}</p>
  <ul><li>{t("Could fast food be causing my breakouts?", $locale)}</li><li>{t("Could my restless legs at night be related to my alcohol consumption?", $locale)}</li><li>{t("Could my restless sleep be related to my sugar intake?", $locale)}</li><li>{t("Could lactose be behind my bloating?", $locale)}</li><li>{t("Could being more physically active help reduce my headaches?", $locale)}</li></ul>
  <p>{t("By recording your habits alongside your symptoms and wellbeing, you can explore possible connections over time.", $locale)}</p>
  <p><strong>{t("Get curious about yourself.", $locale)}</strong></p>
{/snippet}
{#if expanded}<div class="why-it-matters">{@render introduction()}</div>{:else}<details class="why-it-matters"><summary>{t('Why this matters',$locale)}</summary>{@render introduction()}</details>{/if}
