<script lang="ts">
  import { lifestyleCategories } from '$lib/domain/categories';
  import Users from 'lucide-svelte/icons/users';
  import HandHeart from 'lucide-svelte/icons/hand-heart';
  import CloudSun from 'lucide-svelte/icons/cloud-sun';
  import Utensils from 'lucide-svelte/icons/utensils';
  import { locale, translate as t } from '$lib/i18n';
  import Pill from 'lucide-svelte/icons/pill';
  import Smartphone from 'lucide-svelte/icons/smartphone';
  import Plane from 'lucide-svelte/icons/plane';
  import Apple from 'lucide-svelte/icons/apple';
  import HeartPulse from 'lucide-svelte/icons/heart-pulse';
  import BedDouble from 'lucide-svelte/icons/bed-double';
  import Footprints from 'lucide-svelte/icons/footprints';
  import Wine from 'lucide-svelte/icons/wine';
  import WhyItMatters from './WhyItMatters.svelte';
  import { Check } from './icons';
  import { db } from '$lib/data/database';
  import { initialTrackers, type Interest } from '$lib/domain/first-experience';
  import type { TrackerDefinition } from '$lib/domain/trackers';

  let { trackers }: { trackers: TrackerDefinition[] } = $props();
  const icons={apple:Apple,utensils:Utensils,wine:Wine,pill:Pill,footprints:Footprints,'bed-double':BedDouble,smartphone:Smartphone,'hand-heart':HandHeart,users:Users,'cloud-sun':CloudSun,plane:Plane};
  const options=lifestyleCategories.map(category=>({id:category.interest as Interest,name:category.name,icon:icons[category.icon]}));
  let interests = $state<Interest[]>([]);
  let error = $state('');
  let busy = $state(false);

  async function complete(selection: readonly Interest[]) {
    if (busy) return;
    busy = true;
    error = '';
    try {
      await db.transaction('rw', db.trackers, db.settings, async () => {
        const preferences = await db.settings.get('preferences');
        if (preferences?.onboardingComplete || await db.trackers.filter(({ enabled, archived }) => enabled && !archived).first()) return;
        for (const id of initialTrackers(selection)) {
          const tracker = await db.trackers.get(id) ?? trackers.find((item) => item.id === id);
          if (tracker && !tracker.archived) await db.trackers.put({ ...tracker, enabled: true });
        }
        await db.updatePreferences({ onboardingComplete: true,
          showPlantLogging: preferences?.showPlantLogging || selection.includes('plants') });
      });
    } catch {
      error = 'Setup could not be saved. Try again.';
    } finally {
      busy = false;
    }
  }
</script>

<section class="onboarding first-experience">
  <h1>{t("Welcome to Ruokolo", $locale)}</h1>
  <p><strong>{t("Understand how your lifestyle affects your health.", $locale)}</strong></p>
  <p>{t("What you eat, how you sleep, how much you move and what you do every day can influence how you feel — today, tomorrow and in the long run.", $locale)}</p>
  <p>{t("Ruokolo helps you discover patterns you might otherwise miss.", $locale)}</p>
  <WhyItMatters />
  <h2>{t("Choose what you'd like to track.", $locale)}</h2>
  <div class="interest-grid" role="group" aria-label={t("Interests", $locale)}>
    {#each options as { id, name, icon: Icon } (id)}
      <button type="button" class="interest-choice" aria-label={t(name, $locale)}
        aria-pressed={interests.includes(id)} disabled={busy}
        onclick={() => { interests = interests.includes(id) ? interests.filter((value) => value !== id) : [...interests, id]; }}>
        <span class="interest-icon"><Icon size={20} strokeWidth={1.8} /></span>
        <span><strong>{t(name, $locale)}</strong></span>
        <span class="interest-mark" aria-hidden="true">{#if interests.includes(id)}<Check size={16} strokeWidth={3} />{/if}</span>
      </button>
    {/each}
  </div>
  <p class="included-wellbeing"><HeartPulse size={24} /> {t("Your wellbeing is always included. You can adjust individual trackers later.", $locale)}</p>
  <div class="actions first-experience-actions">
    <button class="primary" type="button" disabled={busy} onclick={() => complete(interests)}>{t("Get started", $locale)}</button>
  </div>
  {#if error}<p role="alert">{t(error, $locale)}</p>{/if}
</section>
