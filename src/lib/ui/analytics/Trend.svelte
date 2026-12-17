<script lang="ts">
  import { locale, translate as t } from '$lib/i18n';
  import { displayName } from '$lib/presentation';
  import { buckets, formatDate, formatRange, type DateRange } from '$lib/domain/periods';
  import { displayNumber, summarizeTracker, type History } from '$lib/domain/analytics';
  import type { LocalDate } from '$lib/domain/local-date';
  import type { TrackerDefinition } from '$lib/domain/trackers';

  let { history, range, today, trackers }: {
    history: History; range: DateRange; today: LocalDate; trackers: TrackerDefinition[];
  } = $props();

  let trackerId = $state('');
  let grain = $state<'week' | 'month'>('week');
  let metric = $state('positive');
  let tracker = $derived(trackers.find(({ id }) => id === trackerId) ?? trackers[0]);
  let intervals = $derived(tracker ? buckets(range, grain).map((interval) => ({
    ...interval, summary: summarizeTracker(history, tracker, interval, today)
  })) : []);
  let measurements = $derived(tracker ? summarizeTracker(history, tracker, range, today).values : []);

  function key(value: (typeof measurements)[number]) {
    return JSON.stringify([value.source, value.measure, value.unit]);
  }

  let selectedMetric = $derived(metric === 'positive' || metric === 'events' || measurements.some((value) => key(value) === metric) ? metric : 'positive');
  let numeric = $derived(selectedMetric !== 'positive' && selectedMetric !== 'events');
  let graph = $derived(intervals.map(({ start, end, summary }) => {
    const measurement = summary.values.find((value) => key(value) === selectedMetric);
    return {
      start, end, observed: summary.observed, days: summary.days, samples: measurement?.samples,
      value: selectedMetric === 'positive' ? (summary.days > summary.missing ? summary.positive : undefined) :
        selectedMetric === 'events' ? (summary.events || undefined) : measurement?.average
    };
  }));
  let plotted = $derived(graph.slice(-16));
  let scale = $derived(Math.max(1, ...plotted.map(({ value }) => Math.abs(value ?? 0))));
  let metricName = $derived(selectedMetric === 'positive' ? (tracker?.kind === 'presence' ? t("Yes days", $locale) : t("Days with values", $locale)) : selectedMetric === 'events' ? t("Recorded events", $locale) :
    t("Average ", $locale) + (measurements.find((value) => key(value) === selectedMetric)?.unit || 'value'));
</script>

{#if tracker}
  <section class="journal-panel">
    <h2>{t("Trends", $locale)}</h2>
    <div class="journal-fields">
      <label class="journal-field">{t("Trend tracker", $locale)}
        <select value={tracker.id} onchange={(event) => { trackerId = event.currentTarget.value; metric = 'positive'; }}>
          {#each trackers as option (option.id)}<option value={option.id}>{displayName(option, $locale)}</option>{/each}
        </select>
      </label>
      <label class="journal-field">{t("Interval", $locale)}
        <select bind:value={grain}><option value="week">{t("Weekly", $locale)}</option><option value="month">{t("Monthly", $locale)}</option></select>
      </label>
      <label class="journal-field">{t("Measure", $locale)}
        <select value={selectedMetric} onchange={(event) => { metric = event.currentTarget.value; }}>
          <option value="positive">{tracker.kind === 'presence' ? t("Yes days", $locale) : t("Days with values", $locale)}</option><option value="events">{t("Recorded events", $locale)}</option>
          {#each measurements as value (key(value))}
            <option value={key(value)}>{t("Average", $locale)} {t(value.measure, $locale)} · {value.unit || t("unit unspecified", $locale)} · {t(value.source, $locale)}</option>
          {/each}
        </select>
      </label>
    </div>
    <figure class="trend-figure">
      <figcaption>{displayName(tracker, $locale)} · {t(metricName, $locale)}{graph.length > plotted.length ? t(" · Last ", $locale) + plotted.length + t(" intervals shown", $locale) : ''}</figcaption>
      <div class="trend-scale" aria-hidden="true"><span>{displayNumber(scale)}</span><span>0</span></div>
      <div class="trend-chart" aria-hidden="true" style:--tracker-colour={tracker.color}>
        {#each plotted as point (point.start)}
          <div class="trend-column">
            <span>{point.value === undefined ? t("No data", $locale) : displayNumber(point.value)}</span>
            <div class="trend-track" class:missing={point.value === undefined}>
              <div class="trend-bar" class:empty={point.value === undefined}
                style:--height={(point.value === undefined ? 0 : Math.max(3, Math.abs(point.value) / scale * 100)) + '%'}
                title={formatRange(point)}></div>
            </div>
            <small>{formatDate(point.start, { month: 'short', day: 'numeric' })}</small>
          </div>
        {/each}
      </div>
    </figure>
    <details class="journal-picker">
      <summary>{t("Trend data table", $locale)}</summary>
      <table class="trend-table">
        <caption>{displayName(tracker, $locale)} · {t(metricName, $locale)}</caption>
        <thead><tr><th scope="col">{t("Interval", $locale)}</th><th scope="col">{t("Value", $locale)}</th><th scope="col">{t("Days recorded", $locale)}</th>
          {#if numeric}<th scope="col">{t("Samples", $locale)}</th>{/if}</tr></thead>
        <tbody>
          {#each graph as point (point.start)}
            <tr><th scope="row">{formatRange(point)}</th><td>{point.value === undefined ? t("No data", $locale) : displayNumber(point.value)}</td>
              <td>{point.observed}/{point.days}</td>{#if numeric}<td>{point.samples ?? 0}</td>{/if}</tr>
          {/each}
        </tbody>
      </table>
    </details>
  </section>
{/if}
