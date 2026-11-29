import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

export async function auditFlow(mobile, base, output) {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH }
    : { channel: 'chrome' });
  const viewport = mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 };
  const context = await browser.newContext({
    viewport, isMobile: mobile, hasTouch: mobile,
    timezoneId: mobile ? 'America/Los_Angeles' : 'Asia/Tokyo',
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() >= 500) errors.push(r.status() + ' ' + r.url()); });
  const phase = name => page.waitForFunction(value => document.body.dataset.phase === value, name);
  try {
    await mkdir(output, { recursive: true });
    await page.goto(base);
    await page.locator('#day-number').filter({ hasText: /\d/ }).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), 'el');
    await page.screenshot({ path: output + '/home.png' });
    await page.locator('#guide-btn').click();
    await page.getByRole('heading', { name: 'Πώς παίζεται το Abyssos' }).waitFor();
    await page.locator('#close-guide').click();
    await page.locator(mobile ? '#practice-btn' : '#start-btn').click();
    const answers = ['Τζια', 'ΦΕΤΑ', 'Ζάρι', 'Άγγελος Χαριστέας', 'Δημήτρης Διαμαντίδης', 'Ιβήρων', 'έψιλον'];
    for (const [i, answer] of answers.entries()) {
      await phase('answering');
      assert.equal(await page.locator('#prompt-number').textContent(), `Γύρος ${i+1} από 7`);
      if (i === 0) {
        await page.locator('#menu-btn').click();
        await page.locator('[data-action="settings"]').click();
        await page.waitForFunction(() => JSON.parse(window.render_game_to_text()).paused);
        await page.getByRole('button', { name: 'Κλείσιμο ρυθμίσεων' }).click();
        await page.waitForFunction(() => !JSON.parse(window.render_game_to_text()).paused);
        await page.locator('#answer').fill('Κέρκυρα');
        await page.locator('#submit-btn').click();
        await page.locator('#answer-status').filter({ hasText: 'Δοκίμασε ξανά' }).waitFor();
      }
      if (mobile && i === 6) {
        await page.setViewportSize({ width: 390, height: 480 });
        const card = await page.locator('#prompt-card').boundingBox();
        const hud = await page.locator('.hud').boundingBox();
        const dock = await page.locator('#answer-form').boundingBox();
        assert.ok(card.y >= hud.y + hud.height && card.y + card.height < dock.y);
        await page.screenshot({ path: output + '/short-viewport.png' });
        await page.setViewportSize(viewport);
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.locator('#answer').fill(answer);
      await page.locator('#answer').press('Enter');
      if (i === 0) {
        await page.locator('#answer-status.correction').waitFor();
        assert.equal(await page.locator('#answer').inputValue(), 'Κέα');
        await page.locator('#submit-btn').click();
      }
      await phase('landed');
      await page.locator('#next-btn').click();
    }
    await phase('done');
    const state = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
    assert.deepEqual(state.results.map(r => r.score), [60,10,10,10,10,30,30]);
    assert.equal(state.score, 160);
    await page.screenshot({ path: output + '/results.png' });
    await page.locator('[data-review="6"]').click();
    const list = page.locator('.review-expanded').last();
    await list.locator('.you').waitFor();
    assert.equal(await list.locator('.review-list li').count(), 11);
    await page.locator('#copy-result').click();
    assert.match(await page.evaluate(() => navigator.clipboard.readText()), /Abyssos.*\n160\/700/);
    await page.getByRole('button', { name: '5 από 5' }).click();
    await page.locator('#rating-status').filter({ hasText: 'αποθηκεύτηκε τοπικά' }).waitFor();
    await page.reload();
    await phase('done');
    assert.equal(await page.evaluate(() => JSON.parse(window.render_game_to_text()).score), 160);
    assert.deepEqual(errors, []);
    const report = { viewport, mode: state.mode, rounds: 7, score: state.score, errors };
    await writeFile(output + '/report.json', JSON.stringify(report, null, 2));
    console.log(report);
  } finally {
    await browser.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await auditFlow(false, process.argv[2] || 'http://localhost:3051', process.argv[3] || 'output/abyssos-desktop');
}
