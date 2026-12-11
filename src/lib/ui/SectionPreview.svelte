<script lang="ts">
  let { title, description }: { title: string; description: string } = $props();
</script>

<svelte:head><title>{title} · Ruokolo</title></svelte:head>
<h1>{title}</h1>
<p>{description}</p>
