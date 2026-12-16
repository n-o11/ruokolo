<script lang="ts">
  import Apple from 'lucide-svelte/icons/apple';
  import HeartPulse from 'lucide-svelte/icons/heart-pulse';
  import BedDouble from 'lucide-svelte/icons/bed-double';
  import Footprints from 'lucide-svelte/icons/footprints';
  import Leaf from 'lucide-svelte/icons/leaf';
  import { Check } from './icons';
  import { db } from '$lib/data/database';
  import { initialTrackers, type Interest } from '$lib/domain/first-experience';
  import type { TrackerDefinition } from '$lib/domain/trackers';

  let { trackers }: { trackers: TrackerDefinition[] } = $props();
  const options = [
    { id: 'food', name: 'Food', description: 'Understand your eating habits', icon: Apple },
    { id: 'wellbeing', name: 'Wellbeing', description: 'Track how you feel', icon: HeartPulse },
    { id: 'sleep', name: 'Sleep & energy', description: 'Discover your daily rhythm', icon: BedDouble },
    { id: 'movement', name: 'Movement', description: 'Keep track of your activities', icon: Footprints },
    { id: 'plants', name: 'Plant diversity', description: 'Explore a more varied diet', icon: Leaf }
  ] as const;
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
  <h1>What matters to you?</h1>
  <p>Understand how your lifestyle affects your health.</p>
  <div class="interest-grid" role="group" aria-label="Interests">
    {#each options as { id, name, description, icon: Icon } (id)}
      <button type="button" class="interest-choice" aria-label={name} aria-describedby={'interest-' + id}
        aria-pressed={interests.includes(id)} disabled={busy}
        onclick={() => { interests = interests.includes(id) ? interests.filter((value) => value !== id) : [...interests, id]; }}>
        <span class="interest-icon"><Icon size={20} strokeWidth={1.8} /></span>
        <span><strong>{name}</strong><small id={'interest-' + id}>{description}</small></span>
        <span class="interest-mark" aria-hidden="true">{#if interests.includes(id)}<Check size={16} strokeWidth={3} />{/if}</span>
      </button>
    {/each}
  </div>
  <div class="actions first-experience-actions">
    <button class="primary" type="button" disabled={busy} onclick={() => complete(interests)}>Get started</button>
    <button class="text-button" type="button" disabled={busy} onclick={() => complete([])}>Skip setup</button>
  </div>
  {#if error}<p role="alert">{error}</p>{/if}
</section>
