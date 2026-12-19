<script lang="ts">
  import {ChevronRight} from './icons';
  let {name}:{name:string}=$props();
</script>

<span class="tracker-detail-name"><span>{name}</span><ChevronRight size={16} aria-hidden="true" /></span>

<style>
  .tracker-detail-name{display:inline-flex;align-items:center;gap:4px;max-width:100%;}
  .tracker-detail-name :global(svg){flex:none;margin:0;color:var(--muted);}
</style>
