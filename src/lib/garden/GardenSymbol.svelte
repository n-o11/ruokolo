<script lang="ts">let {name}:{name:string}=$props();</script>
<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
 {#if name==='palm'}<path d="M29 56q9-22 4-38M33 18Q15 0 7 23q16-10 26-5Q43 1 57 13q-16-2-24 5Q54 13 57 32q-13-14-24-14M19 57h28"/>
 {:else if name==='flower'}<path d="M32 25C10 0 1 27 22 34C1 47 25 65 32 43C40 65 63 47 43 34C65 26 54 1 32 25Z"/><circle cx="32" cy="34" r="5"/>
 {:else if name==='mountain'}<path d="m4 53 24-39 14 24 6-10 13 25ZM20 27l8 5 7-5"/>
 {:else if name==='desert'}<path d="M30 54V15a5 5 0 0 1 10 0v39M30 36H19a6 6 0 0 1-6-6V20a4 4 0 0 1 8 0v8h9M40 43h8a6 6 0 0 0 6-6V26a4 4 0 0 0-8 0v9h-6M7 56h50"/>
 {:else if name==='branch'}<path d="M13 55 48 10M23 42Q3 36 11 22q17 0 12 20ZM34 28Q18 19 28 8q14 6 6 20ZM31 33q22-4 23-19-19 0-23 19ZM18 49q22 3 29-10-19-7-29 10Z"/>
 {:else if name==='arch'}<path d="M9 55V28Q9 13 32 5q23 8 23 23v27M20 55V30q0-9 12-15 12 6 12 15v25M5 55h54"/>
 {:else if name==='house'}<path d="m6 29 26-22 26 22M14 24v32h36V24M27 56V39h10v17M20 29h7v7h-7M38 29h7v7h-7"/>
 {:else if name==='waterfall'}<path d="M4 20h19v23q0 12 12 12h24M4 10h33v28q0 7 8 7h14M29 20v20M43 13h16M49 24h10M10 44h7M5 54h14"/>
 {:else if name==='pine'}<path d="m32 5-15 19h8L12 39h12L9 52h46L40 39h12L39 24h8ZM32 52v9"/>
 {:else}<path d="M32 58V32M23 38q-21 1-17-14 0-8 11-11Q20 1 32 6q14-5 17 10 13 5 9 16-5 10-19 6M22 28l10 9 12-13"/>{/if}
</svg>
