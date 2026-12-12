import { test, expect } from '@playwright/test';

test('mobile drawer keeps counts, chips and distance ordering in sync', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/search?location=Jabi+Lake+Mall');
  const count = page.getByTestId('result-count');
  await expect(count).toHaveText(/^\d+ results$/);
  const initialCount = parseInt(await count.innerText(), 10);
  await page.getByRole('button', { name: /^Filters/ }).click();
  await page.getByRole('button', { name: 'Distance', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Within 5 km', exact: true }).check();
  const show = page.getByRole('button', { name: /^Show \d+ results$/ });
  const total = Number((await show.innerText()).split(' ')[1]);
  expect(total).toBeGreaterThan(0);
  expect(total).toBeLessThan(initialCount);
  await show.click();
  await expect(count).toContainText(String(total));
  await page.getByLabel('Sort results').selectOption('distance-desc');
  const cards = page.locator('[data-distance-km]');
  await expect(cards).toHaveCount(total);
  const distances = await cards.evaluateAll(nodes => nodes.map(n => Number(n.getAttribute('data-distance-km'))));
  expect(distances.every(d => d <= 5)).toBe(true);
  expect(distances).toEqual([...distances].sort((a, b) => b - a));
  await page.getByRole('button', { name: 'Remove Within 5 km', exact: true }).click();
  await expect(count).toContainText(initialCount + ' results');
});

test('configured filters and nearby recovery paint within two seconds on 3G', async ({
  page,
  context,
}) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1360, height: 900 });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: 200000,
    uploadThroughput: 93750,
    connectionType: 'cellular3g',
  });
  await page.goto('/search?q=pregnancy+scan&price=mid&language=Hausa');
  await expect(page.getByRole('heading', { name: 'Nisa Premier Hospital' })).toBeVisible();
  await page.getByRole('button', { name: 'Provider type', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Hospital', exact: true }).check();
  await expect(page.getByTestId('result-count')).toContainText('1 result');
  await page.getByRole('button', { name: 'Area', exact: true }).click();
  const samples: number[] = [];
  for (let i = 0; i < 20; i++) {
    const empty = i % 2 === 0;
    const control = empty
      ? page.getByRole('checkbox', { name: 'Wuse', exact: true })
      : page.getByRole('button', { name: 'Search Jabi · 1', exact: true });
    await control.evaluate((el) =>
      el.addEventListener('click', () => performance.mark('filter-start'), {
        once: true,
        capture: true,
      }),
    );
    await control.click();
    await expect(page.getByTestId('result-count')).toContainText(empty ? '0 results' : '1 result');
    if (empty)
      await expect(page.getByRole('button', { name: 'Search Jabi · 1', exact: true })).toBeVisible();
    else await expect(page.getByRole('heading', { name: 'Nisa Premier Hospital' })).toBeVisible();
    samples.push(
      await page.evaluate(async () => {
        for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame);
        return performance.measure('filter-to-paint', 'filter-start').duration;
      }),
    );
  }
  samples.sort((a, b) => a - b);
  console.log(
    'Filter and recovery samples',
    samples.length,
    'p95 ms',
    Math.round(samples[18]),
    'max ms',
    Math.round(samples[19]),
  );
  expect(samples[18]).toBeLessThanOrEqual(2000);
});

test('district recovery, removable filters, distances and device permission', async ({
  page,
  context,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1360, height: 900 });
  await page.goto('/search?q=pregnancy+scan&location=Wuse');
  await expect(page.getByText('No healthcare providers found')).toBeVisible();
  await page.getByRole('button', { name: 'Search Jabi · 1', exact: true }).click();
  const count = page.getByTestId('result-count');
  await expect(count).toContainText('1 result');
  await expect(page.getByRole('heading', { name: 'Nisa Premier Hospital' })).toBeVisible();
  await page.getByRole('button', { name: 'Provider gender', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Female', exact: true }).check();
  await page.getByRole('button', { name: 'Language', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Hausa', exact: true }).check();
  await page.getByRole('button', { name: 'Price range', exact: true }).click();
  await page.getByRole('checkbox', { name: /10,001/ }).check();
  await expect(count).toContainText('1 result');
  await page.reload();
  await expect(page.getByRole('button', { name: /Remove ₦10,001/ })).toBeVisible();
  await page.getByRole('button', { name: 'Remove Hausa', exact: true }).click();
  await expect(page).not.toHaveURL(/language=/);
  await page.goto('/search?location=Wuse&hmo=Hygeia+HMO');
  await expect(page.getByRole('button', { name: 'Remove Hygeia HMO', exact: true })).toBeVisible();
  await expect(page.locator('[data-distance-km]').first()).toBeVisible();
  await page.goto('/search?location=Jabi+Lake+Mall&sort=distance-asc');
  const distances = page.locator('[data-distance-km]');
  await expect(distances.first()).toBeVisible({timeout:15000});
  const values = await distances.evaluateAll((cards) =>
    cards.map((c) => Number(c.getAttribute('data-distance-km') || Infinity)),
  );
  expect(values.length).toBeGreaterThan(10);
  expect(values).toEqual([...values].sort((a, b) => a - b));
  await page.getByLabel('Search location').fill('26 Monrovia Street');
  await page.getByLabel('Search location').press('Enter');
  await expect(distances.first()).toContainText('Bethel Dental Clinic');
  await expect(distances.first()).toHaveAttribute('data-distance-km', '0');
  await context.grantPermissions(['geolocation'], { origin: baseURL });
  await context.setGeolocation({ latitude: 9.062, longitude: 7.431 });
  await page.getByRole('button', { name: 'Use my location', exact: true }).click();
  await expect(page).toHaveURL(/location=Near\+me/);
  await expect(distances.first()).toContainText('Nisa Premier Hospital');
  await expect(distances.first()).toHaveAttribute('data-distance-km', '0');
  expect(page.url()).not.toContain('7.431');
});

test('Supabase configuration, opening hours and live appointment availability', async ({ page }) => {
  const configuration = page.waitForResponse(r => r.url().includes('/rest/v1/patient_search_config?'));
  const directory = page.waitForResponse(r => r.url().includes('/rest/v1/clinics?') && r.url().includes('search_signals'));
  await page.goto('/search?q=blood+test&price=low&home=yes&gender=Male&language=English');
  const config = await (await configuration).json();
  expect((Array.isArray(config) ? config[0] : config).filters.length).toBeGreaterThanOrEqual(10);
  const rows = await (await directory).json();
  const nisa = rows.find(row => row.practitioner_name === 'Nisa Premier Hospital');
  expect(nisa.search_offerings.some(o => o.key === 'blood' && o.home)).toBe(true);
  expect(nisa.appointment_slots.some(s => s.search_offering_key === 'scan')).toBe(true);
  expect(nisa.search_signals).toHaveProperty('requests');
  const heading = page.getByRole('heading', { name: 'Nisa Premier Hospital' });
  await expect(heading).toBeVisible();
  const now = Date.now();
  const lagos = new Date(now + 3600000);
  const day = lagos.toISOString().slice(0,10);
  const midnight = Date.parse(day + 'T00:00:00+01:00');
  const weekday = lagos.toLocaleDateString('en-US', { timeZone:'UTC', weekday:'long' });
  const time = lagos.toISOString().slice(11,19);
  const open = nisa.clinic_operating_hours.some(h => h.day === weekday && h.is_open && h.open_time <= time && time < h.close_time);
  const slots = nisa.appointment_slots.filter(s => s.search_offering_key === 'blood')
    .map(s => Date.parse(s.slot_date + 'T' + s.slot_time + '+01:00')).filter(t => t > now);
  expect(slots.length).toBeGreaterThan(0);
  for (const when of ['today','week']) {
    const days = when === 'today' ? 1 : 7 - (lagos.getUTCDay() + 6) % 7;
    const available = slots.some(t => t < midnight + days * 86400000);
    await page.goto('/search?q=blood+test&price=low&home=yes&gender=Male&language=English&when=' + when);
    await expect(page.getByTestId('result-count')).toContainText(available ? '1 result' : '0 results');
    console.log(when, 'available', available);
  }
  await page.goto('/search?q=Nisa+Premier+Hospital&open=now');
  await expect(page.getByTestId('result-count')).toContainText(open ? '1 result' : '0 results');
  console.log('open now', open);
});

test('permission denial preserves manual location search', async ({ page, context, baseURL }) => {
  await context.grantPermissions([], { origin: baseURL });
  await page.goto('/search');
  await page.getByRole('button', { name: 'Use my location' }).click();
  await expect(page.getByText('Device location unavailable. Enter an address or district.')).toBeVisible();
  await page.getByLabel('Search location').fill('15/21 Alex Ekwueme Way');
  await page.getByLabel('Search location').press('Enter');
  await page.getByLabel('Sort results').selectOption('distance-asc');
  await expect(page.locator('[data-distance-km]').first()).toContainText('Nisa Premier Hospital');
});
