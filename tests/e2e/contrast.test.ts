import { expect, test, type Page } from '@playwright/test';

// Check the browser's resolved colours, including light-dark(), nested transparent
// controls, custom colours and color-mix(). Use 4.5:1 even for large headings.
async function checkContrast(page: Page, view: string) {
  const failures = await page.evaluate(() => {
    const root = document.documentElement;
    const original = { palette: root.dataset.palette, theme: root.dataset.theme };
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const values = new Map<string, number>();
    function luminance(color: string) {
      if (!values.has(color)) {
        canvas.fillStyle = color;
        canvas.fillRect(0, 0, 1, 1);
        const channels = [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3).map(c => c / 255);
        values.set(color, channels.reduce((sum, s, i) => sum + [0.2126, 0.7152, 0.0722][i] *
          (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4), 0));
      }
      return values.get(color)!;
    }
    const errors = new Set<string>();
    function check(fg: string, bg: string, label: string, minimum = 4.5) {
      const a = luminance(fg), b = luminance(bg);
      const ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
      if (ratio < minimum) errors.add([root.dataset.palette, root.dataset.theme, label, fg, bg, ratio.toFixed(2)].join(' '));
    }
    function background(node: Element): string {
      const bg = getComputedStyle(node).backgroundColor;
      return bg === 'rgba(0, 0, 0, 0)' && node.parentElement ? background(node.parentElement) : bg;
    }
    for (const palette of ['teal', 'botanical']) for (const theme of ['light', 'dark']) {
      Object.assign(root.dataset, { palette, theme });
      for (const el of document.querySelectorAll<HTMLElement>('body *')) {
        if (!(el instanceof HTMLElement) || !el.getClientRects().length || el.matches('.sr-only, option, input[type=file], .date-picker input')) continue;
        const style = getComputedStyle(el);
        const label = el.tagName + '.' + el.className;
        if (el.matches('select,textarea,input:not([type=checkbox],[type=color])') ||
            [...el.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent?.trim())) {
          check(style.color, background(el), label);
          if (el.hasAttribute('placeholder')) check(getComputedStyle(el, '::placeholder').color, background(el), label + ' placeholder');
          if (style.opacity !== '1') errors.add(label + ' fades text');
        }
        if (el.matches('.tracker-switch, .settings-home input[type=checkbox], .challenge-editor input[type=checkbox]')) {
          check(getComputedStyle(el, '::before').backgroundColor, background(el), 'switch thumb', 3);
          check(background(el), background(el.parentElement!), 'switch track', 3);
        }
        if (el.matches(':focus-visible') && style.outlineStyle !== 'none') {
          check(style.outlineColor, background(el.parentElement!), 'focus ring', 3);
        }
      }
    }
    Object.assign(root.dataset, original);
    return [...errors];
  });
  expect(failures, view).toEqual([]);
}

test('AA text contrast across palettes, themes and control states', async ({ page }) => {
  test.setTimeout(60_000);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.goto('./');
  await expect(button('Digital Habits')).toBeVisible();
  await checkContrast(page, 'unselected interests');
  for (const name of ['Food & Drinks', 'Physical Activity', 'Sleep & Rest', 'Travel', 'Digital Habits']) {
    await button(name).press('Space');
    await expect(button(name)).toHaveAttribute('aria-pressed', 'true');
  }
  await button('Get started').hover();
  await checkContrast(page, 'selected interests and hover');
  await page.mouse.down();
  await checkContrast(page, 'active primary');
  await page.mouse.up();
  await page.keyboard.press('Enter');
  await expect(button('Yes: Fruit')).toBeVisible();
  await page.goto('settings/');
  await page.getByLabel('Show plant logging').check();
  await expect.poll(() => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {const r=indexedDB.open('eatpattern');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    try {return await new Promise<boolean>((resolve,reject)=>{const r=db.transaction('settings').objectStore('settings').get('preferences');r.onsuccess=()=>resolve(r.result?.showPlantLogging===true);r.onerror=()=>reject(r.error);});} finally {db.close();}
  })).toBe(true);
  await page.goto('./');
  await button('Yes: Fruit').click();
  await page.keyboard.press('Tab');
  await checkContrast(page, 'journal, keyboard focus, selected answer and undo');
  await button('Dismiss update').click();
  await button('Add tracker').click();
  await page.getByRole('searchbox').fill('Yoga');
  await button('Add Yoga').click();
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('Yoga added');
  await button('Close dialog').click();
  await expect(page.locator('.group-toggle').first()).toBeVisible();
  await expect(page.locator('.plant-summary')).toContainText('0 logged today');
  await button('Add plants').click();
  await page.getByRole('searchbox').fill('couscous');
  await expect(button('Add ingredients')).toBeDisabled();
  await checkContrast(page, 'disabled action, placeholder and search');
  await page.getByRole('searchbox').fill('Oats');
  await button('Add plant Oats').click();
  await button('Done').click();
  await expect(page.locator('.plant-summary')).toContainText('1 logged today');
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const dimensions = await page.evaluate(() => {
      const heading = getComputedStyle(document.querySelector('.group-toggle')!);
      const label = getComputedStyle(document.querySelector('.log-group .tracker-copy strong')!);
      const plants = document.querySelector('.plant-launch')!;
      const style = getComputedStyle(plants);
      const bounds = [...plants.children].map(element => element.getBoundingClientRect())
        .filter(bounds => bounds.height > 0).sort((a, b) => a.top - b.top);
      const rows: { top: number; bottom: number }[] = [];
      for (const child of bounds) {
        const row = rows.at(-1);
        if (row && child.top < row.bottom - 1) row.bottom = Math.max(row.bottom, child.bottom);
        else rows.push({ top: child.top, bottom: child.bottom });
      }
      // The approved flex layout can wrap to two rows with Linux fonts.
      // Bound its height by the actual rows and theme spacing, not one font's pixel total.
      const contentHeight = rows.reduce((sum, row) => sum + row.bottom - row.top, 0);
      const spacing = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) +
        parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth) +
        Math.max(0, rows.length - 1) * parseFloat(style.rowGap);
      return {
        legible: parseFloat(heading.fontSize) >= 14,
        heavier: Number(heading.fontWeight) > Number(label.fontWeight),
        compact: rows.length <= 2 && plants.getBoundingClientRect().height <= contentHeight + spacing + 1,
        touchTargets: [...plants.querySelectorAll('button')].every(button => button.getBoundingClientRect().height >= 43.999),
        fits: plants.scrollWidth <= plants.clientWidth
      };
    });
    expect(dimensions).toEqual({ legible: true, heavier: true, compact: true, touchTargets: true, fits: true });
    await checkContrast(page, 'journal groups and plant entry at ' + width);
  }
  await page.goto('settings/');
  await expect(page.getByLabel('Show plant logging')).toBeChecked();
  await checkContrast(page, 'settings');
  await page.getByRole('link', { name: /My trackers/ }).click();
  await page.locator('#catalogue summary').first().click();
  await checkContrast(page, 'catalogue switches');
  await page.goto('calendar/');
  await expect(page.locator('.month-grid').first()).toBeVisible();
  await checkContrast(page, 'calendar, selected and future days');
  // Exercise sparse states and the extremes of the user-selectable colours,
  // even when the current month's journal doesn't happen to contain them.
  await page.evaluate(() => {
    const samples = document.createElement('div');
    for (const token of ['background', 'surface', 'surface-muted', 'selected']) {
      const row = document.createElement('div');
      row.style.backgroundColor = 'var(--' + token + ')';
      for (const ink of ['text', 'muted', 'accent', 'unknown-ink']) {
        const label = document.createElement('span');
        label.style.color = 'var(--' + ink + ')';
        label.textContent = ink;
        row.append(label);
      }
      samples.append(row);
    }
    for (const color of ['#000000', '#ffffff', '#b6ecc2']) {
      for (const state of ['positive', 'negative', 'unknown', 'missing', 'future']) {
        const mark = document.createElement('span');
        mark.className = 'day-mark';
        mark.dataset.state = state;
        mark.style.setProperty('--tracker-colour', color);
        mark.textContent = state;
        samples.append(mark);
        if (state === 'positive') for (let level = 1; level <= 5; level++) {
          const rating = mark.cloneNode(true) as HTMLElement;
          rating.dataset.level = String(level);
          samples.append(rating);
        }
      }
    }
    document.body.append(samples);
  });
  await checkContrast(page, 'state colours, ratings and custom tracker colours');
  await page.goto('insights/');
  await button('Overview').click();
  await expect(page.locator('.insight-tile').first()).toBeVisible();
  await checkContrast(page, 'insight summaries');
  await button('Patterns').click();
  await expect(page.locator('.pattern-panel')).toBeVisible();
  await checkContrast(page, 'Patterns');
  await page.goto('challenges/');
  await button('New challenge').click();
  await checkContrast(page, 'challenge templates');
  await page.getByRole('button', { name: /^Daily meditation/ }).click();
  await checkContrast(page, 'schedule and frequency');
  await button('Start challenge').click();
  const goal=page.getByRole('article',{name:'Daily meditation',exact:true});await goal.locator('.challenge-heading h2 button').click();await goal.locator('.challenge-menu summary').click();await goal.getByRole('button',{name:'Edit Daily meditation'}).click();await page.getByText('Advanced settings').click();
  for (const value of ['#000000', '#ffffff', '#c4f1cf']) {
    await page.locator('input[type=color]').fill(value);
    await checkContrast(page, 'challenge preview ' + value);
  }
  await button('Save challenge').click();
  await button('Yes: Meditation').hover();
  await checkContrast(page, 'challenge action hover');
  await button('Yes: Meditation').click();
  await expect(button('Yes: Meditation')).toHaveAttribute('aria-pressed', 'true');
  await checkContrast(page, 'challenge answered');
});
