<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { X } from './icons';

  let { title, close, children, preventClose = false }: { title: string; close: () => void; children: Snippet; preventClose?: boolean } = $props();
  let dialog: HTMLDialogElement;
  const titleId = $props.id();

  onMount(() => {
    const opener = document.activeElement;
    const sheet = dialog;
    sheet.showModal();
    return () => {
      if (sheet.open) sheet.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  });
</script>

<dialog bind:this={dialog} aria-labelledby={titleId} onclose={close} oncancel={(event) => {
  if (preventClose) event.preventDefault();
}} class="sheet">
  <header class="sheet-header">
    <h2 id={titleId}>{title}</h2>
    <button type="button" class="icon-button" aria-label="Close dialog" disabled={preventClose} onclick={() => dialog.close()}><X size={20} /></button>
  </header>
  <div class="sheet-body">{@render children()}</div>
</dialog>
