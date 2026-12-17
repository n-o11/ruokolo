<script lang="ts">
  import { locale, translate as t } from '$lib/i18n';
  import { onMount, type Snippet } from 'svelte';
  import { X } from './icons';

  let { title, close, children, done = false, preventClose = false }: { title: string; close: () => void; children: Snippet; done?: boolean; preventClose?: boolean } = $props();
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
    sheet.showModal();
    return () => {
      if (sheet.open) sheet.close();
      sheet.removeEventListener('ruokolo:saved', saved);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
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
}} class="sheet">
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
