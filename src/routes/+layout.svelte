<script lang="ts">
  import '../app.css';
  import { base, resolve } from '$app/paths';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import { liveQuery } from 'dexie';
  import { db } from '$lib/data/database';
  import { initializeTheme } from '$lib/ui/theme.svelte';
  import { BookOpen, CalendarDays, ChartNoAxesColumn, Flag, Settings2 } from '$lib/ui/icons';
  import { initializePwa } from '$lib/ui/pwa.svelte';
  import ReleaseNotice from '$lib/ui/ReleaseNotice.svelte';

  let { children } = $props();
  let hasChallenges = $state(false);

  onMount(() => {
    const stopTheme = initializeTheme();
    const stopPwa = initializePwa();
    const challenges = liveQuery(() => db.challenges.count()).subscribe({
      next: (count) => { hasChallenges = count > 0; },
      error: () => { hasChallenges = false; }
    });
    return () => { stopTheme(); stopPwa(); challenges.unsubscribe(); };
  });

  const navigation = [
    { route: '/', label: 'Today', icon: BookOpen },
    { route: '/calendar', label: 'Calendar', icon: CalendarDays },
    { route: '/insights', label: 'Insights', icon: ChartNoAxesColumn },
    { route: '/challenges', label: 'Challenges', icon: Flag },
    { route: '/settings', label: 'Settings', icon: Settings2 }
  ] as const;
</script>

<a class="skip" href="#main">Skip to content</a>
<header class="shell">
  <a class="wordmark" href={resolve('/')} aria-label="Ruokolo"><img src={base + '/eatpattern.svg'} width="25" height="25" alt="" /> ruokolo</a>
  <nav aria-label="Primary">
    {#each navigation.filter(({ route }) => route !== '/challenges' || hasChallenges || page.route.id === route) as { route, label, icon: Icon } (route)}
      <a href={resolve(route)} aria-current={page.route.id === route ? 'page' : undefined}>
        <Icon size={20} strokeWidth={1.75} /><span>{label}</span>
      </a>
    {/each}
  </nav>
</header>
<main id="main" tabindex="-1">
  <ReleaseNotice />
  {@render children()}
</main>
