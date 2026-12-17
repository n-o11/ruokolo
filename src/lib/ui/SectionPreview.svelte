<script lang="ts">
  import { locale, translate as t } from '$lib/i18n';
  let { title, description }: { title: string; description: string } = $props();
</script>

<svelte:head><title>{t(title, $locale)} {t("· Ruokolo", $locale)}</title></svelte:head>
<h1>{t(title, $locale)}</h1>
<p>{description}</p>
