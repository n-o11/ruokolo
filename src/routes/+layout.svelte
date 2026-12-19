<script lang="ts">
  import '../app.css';
  import '$lib/ui/journal-ui.css';
  import { weekStart, unitSystem, iconStyle, locale, translate as t } from '$lib/i18n';
  import { base, resolve } from '$app/paths';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import { liveQuery } from 'dexie';
  import {repairWellbeingDefaults} from '$lib/data/wellbeing-defaults';
  import { db } from '$lib/data/database';
  import { initializeTheme } from '$lib/ui/theme.svelte';
  import { BookOpen, CalendarDays, ChartNoAxesColumn, Flag, Settings2 } from '$lib/ui/icons';
  import { initializePwa } from '$lib/ui/pwa.svelte';
  import ReleaseNotice from '$lib/ui/ReleaseNotice.svelte';

  import {readGarden,refreshGarden} from '$lib/garden/store';
  let { children } = $props();
  let hasChallenges = $state(false);

  onMount(() => {
    let languageInitialized = false;
    const language = liveQuery(() => db.settings.get('preferences')).subscribe(preferences => {
      if(preferences?.onboardingComplete&&!preferences.wellbeingDefaultsInitialized)void repairWellbeingDefaults(db).catch(()=>undefined);
      const selected = preferences?.language ?? (navigator.language.toLowerCase().startsWith('de') ? 'de' : 'en');
      locale.set(selected);
      weekStart.set(preferences?.weekStart ?? 0);
      unitSystem.set(preferences?.unitSystem ?? 'metric');
      iconStyle.set(preferences?.iconStyle ?? 'line');
      document.documentElement.lang = selected;
      if (!preferences?.language && !languageInitialized) {
        languageInitialized = true;
        void db.updatePreferences({ language: selected }).catch(() => undefined);
      }
    });
    const gardenProgress=liveQuery(readGarden).subscribe(()=>{void refreshGarden().catch(()=>undefined);});
    const stopTheme = initializeTheme();
    const stopPwa = initializePwa();
    const challenges = liveQuery(() => db.challenges.count()).subscribe({
      next: (count) => { hasChallenges = count > 0; },
      error: () => { hasChallenges = false; }
    });
    return () => { gardenProgress.unsubscribe(); stopTheme(); stopPwa(); challenges.unsubscribe(); language.unsubscribe(); };
  });

  const navigation = [
    { route: '/', label: 'Today', icon: BookOpen },
    { route: '/calendar', label: 'Calendar', icon: CalendarDays },
    { route: '/insights', label: 'Insights', icon: ChartNoAxesColumn },
    { route: '/challenges', label: 'Challenges', icon: Flag },
    { route: '/settings', label: 'Settings', icon: Settings2 }
  ] as const;
</script>

<a class="skip" href="#main">{t("Skip to content", $locale)}</a>
<header class="shell">
  <a class="wordmark" href={resolve('/')} aria-label={t("Ruokolo", $locale)}><img src={base + '/eatpattern.svg'} width="25" height="25" alt="" /> {t("ruokolo", $locale)}</a>
  <nav aria-label={t("Primary", $locale)}>
    {#each navigation as { route, label, icon: Icon } (route)}
      <a href={resolve(route)} aria-current={page.route.id === route ? 'page' : undefined}>
        <Icon size={20} strokeWidth={1.75} /><span>{t(label, $locale)}</span>
      </a>
    {/each}
  </nav>
</header>
<main id="main" tabindex="-1">
  <ReleaseNotice />
  {#key $locale}{@render children()}{/key}
</main>
