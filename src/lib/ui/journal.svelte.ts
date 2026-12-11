import { onMount } from 'svelte';
import { liveQuery } from 'dexie';
import { readJournal } from '$lib/data/journal';
import { toLocalDate, type LocalDate } from '$lib/domain/local-date';

export function useJournal() {
  let data = $state.raw<Awaited<ReturnType<typeof readJournal>>>();
  let today = $state<LocalDate>();
  let error = $state(false);
  onMount(() => {
    today = toLocalDate();
    const subscription = liveQuery(readJournal).subscribe({
      next: (value) => { data = value; },
      error: () => { error = true; }
    });
    return () => subscription.unsubscribe();
  });
  return { get data() { return data; }, get today() { return today; }, get error() { return error; } };
}
