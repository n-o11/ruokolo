<script module lang="ts">
 let openSheets=0;let savedOverflow="";
</script>
<script lang="ts">
  import { locale, translate as t } from '$lib/i18n';
  import { onMount, type Snippet } from 'svelte';
  import { X } from './icons';

  let { title, close, children, done = false, preventClose = false, placement = 'default' }: { title: string; close: () => void; children: Snippet; done?: boolean; preventClose?: boolean; placement?: 'default'|'viewport' } = $props();
  const dirtyForms = new Set<HTMLFormElement>();
  function requestClose() {
    if (preventClose) return;
    if ([...dirtyForms].some(form => form.isConnected) && !confirm(t('Discard unsaved changes?', $locale))) return;
    dialog.close();
  }
  let dialog: HTMLDialogElement;
  const titleId = $props.id();

  onMount(() => {
    const opener = document.activeElement;
    const sheet = dialog;
    const saved = (event: Event) => { if (event.target instanceof HTMLFormElement) dirtyForms.delete(event.target); };
    sheet.addEventListener('ruokolo:saved', saved);
    if(openSheets===0)savedOverflow=document.body.style.overflow;openSheets++;document.body.style.overflow="hidden";
    sheet.showModal();
    return () => {
      openSheets--;if(openSheets===0)document.body.style.overflow=savedOverflow;
      if (sheet.open) sheet.close();
      sheet.removeEventListener('ruokolo:saved', saved);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({preventScroll:placement==='viewport'});
    };
  });
</script>

<dialog bind:this={dialog} aria-labelledby={titleId} onclose={close} oncancel={(event) => {
  event.preventDefault(); requestClose();
}} onclick={event => {
  if(event.target===dialog && !preventClose) { const r=dialog.getBoundingClientRect(); if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)requestClose(); }
}} oninput={e => {
  const form = (e.target as HTMLElement).closest('form');
  if (form && !(e.target instanceof HTMLInputElement && e.target.type === 'search')) dirtyForms.add(form);
}} class="sheet" class:viewport-sheet={placement==='viewport'}>
  <header class="sheet-header">
    <h2 id={titleId}>{title}</h2>
    {#if done}
      <button type="button" class="text-button" disabled={preventClose} onclick={requestClose}>{t("Done", $locale)}</button>
    {:else}
      <button type="button" class="icon-button" aria-label={t("Close dialog", $locale)} disabled={preventClose} onclick={requestClose}><X size={20} /></button>
    {/if}
  </header>
  <div class="sheet-body">{@render children()}</div>
</dialog>

<style>
 .viewport-sheet {
   position:fixed;inset:auto 0 calc(var(--nav-height) + env(safe-area-inset-bottom) + 8px);
   margin:0 auto;width:calc(100% - 24px);max-width:32rem;
   max-height:calc(100dvh - var(--nav-height) - env(safe-area-inset-bottom) - 24px);
   border-radius:1rem;overflow:auto;
 }
 @media(min-width:768px){
   .viewport-sheet{inset:0;margin:auto;width:calc(100% - 48px);max-height:calc(100dvh - 48px);}
 }
</style>
