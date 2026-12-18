import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';

test('local notes and test captures cannot be read over the development server', async ({ request }) => {
  for (const dir of ['.devnotes', 'test-results', 'playwright-report']) {
    const file = dir + '/browser-' + randomUUID() + '.txt';
    await mkdir(dir, { recursive: true });
    await writeFile(file, 'local fixture', { flag: 'wx' });
    try {
      const response = await request.get(file);
      expect([403, 404]).toContain(response.status());
      expect(await response.text()).not.toContain('local fixture');
    } finally { await unlink(file); }
  }
});

test('F2 suspends an active five-second round and Escape restores it', async ({ page }) => {
  await page.goto('?scene=timer');
  await expect(page.getByRole('button', { name: 'Challenge starten' })).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Challenge starten' }).click();
  await expect(page.locator('.timer-value')).toHaveAttribute('data-countdown', 'true');
  await page.keyboard.press('F2');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('textbox')).toBeFocused();
  await expect(page.locator('main')).toHaveAttribute('inert', '');
  const timer = await page.locator('.timer-value').textContent();
  await page.getByRole('textbox').fill('Pausentest');
  await page.waitForTimeout(1250);
  await expect(page.locator('.timer-value')).toHaveText(timer!);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('main')).not.toHaveAttribute('inert');
  await expect(page.locator('.timer-value')).not.toHaveText(timer!);
  await expect(page.getByText('Ergebnis-Check')).toBeVisible({ timeout: 6500 });
  await expect(page.getByRole('button', { name: 'Ergebnis bestätigen' })).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Ergebnis bestätigen' }).click();
  await expect(page.getByText('Leo · 3 von 4')).toBeVisible();
  await expect(page.getByText('Team Blitz eröffnet die nächste Runde.')).toBeVisible();
  await expect(page.locator('.score-row').last()).toBeInViewport({ ratio: 1 });
});

test('a short countdown uses the same space from five to one second', async ({ page }) => {
  await page.setViewportSize({ width: 384, height: 832 });
  await page.goto('?scene=timer&device=s25plus');
  const phone = page.frameLocator('iframe');
  await phone.getByRole('button', { name: 'Challenge starten' }).click();
  const timer = phone.locator('.timer-value');
  const plus = phone.getByRole('button', { name: '+1', exact: true });
  await expect(timer.locator('strong')).toHaveText('5 s');
  const before = [await timer.boundingBox(), await plus.boundingBox()];
  await expect(timer.locator('strong')).toHaveText('1 s', { timeout: 5500 });
  expect([await timer.boundingBox(), await plus.boundingBox()]).toEqual(before);
  await expect(timer).toContainText('Timer: 1 Sekunde');
});

test('drawing, opposite orientation, undo, redo, clear and screenshot retry', async ({ page }) => {
  const failures: string[] = [];
  page.on('pageerror', error => failures.push(error.message));
  await page.goto('?scene=drawing-away');
  const board = page.locator('.drawing-board__surface');
  await expect(board).toBeVisible();
  await expect(page.locator('.drawing-challenge')).toHaveClass(/faces-opponent/);
  const box = (await board.boundingBox())!;
  await page.mouse.move(box.x + 25, box.y + 35);
  await page.mouse.down();
  await page.mouse.move(box.x + 70, box.y + 60, { steps: 10 });
  await page.mouse.move(box.x + 100, box.y + 35, { steps: 10 });
  await page.mouse.up();
  const path = board.locator('path');
  await expect(path).toHaveAttribute('d', /^M 9\d\d .*Q/);
  const d = await path.getAttribute('d');
  await page.getByText('Rückgängig').tap();
  await expect(path).toHaveCount(0);
  await page.getByText('Wiederholen').tap();
  await expect(path).toHaveAttribute('d', d!);
  await page.getByText('Alles löschen').tap();
  await expect(path).toHaveCount(1);
  await page.getByText('Wirklich?').tap();
  await expect(path).toHaveCount(0);
  await page.getByText('Rückgängig').tap();
  await page.setViewportSize({ width: 667, height: 375 });
  await expect(path).toHaveAttribute('d', d!);
  await expect(page.getByText('Überspringen')).toBeInViewport();
  await page.keyboard.press('F2');
  await expect(page.getByRole('button', { name: /Senden/ })).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 360, height: 640 });
  let attempts = 0;
  let payload: Record<string, unknown> = {};
  await page.route('**/__devnotes', route => {
    attempts++;
    payload = route.request().postDataJSON();
    return route.fulfill({ status: attempts === 1 ? 429 : 201, json: { id: 'test' } });
  });
  await page.getByRole('button', { name: 'Notiz F2' }).tap();
  const note = page.getByRole('textbox');
  await note.fill('Test mit Stift');
  await note.press('Enter');
  await expect(page.getByText(/Speichern fehlgeschlagen/)).toBeVisible();
  await expect(note).toHaveValue('Test mit Stift');
  await page.getByRole('button', { name: /Senden/ }).click();
  await expect(note).toHaveCount(0);
  expect(attempts).toBe(2);
  expect(payload).toMatchObject({ note: 'Test mit Stift', scene: 'drawing-away', state: { phase: 'challenge', team: 't2', seconds: 60 } });
  expect(payload.image).toMatch(/^data:image\/png;base64,iVBOR/);
  await expect(page.getByRole('button', { name: 'Timer starten' })).toBeVisible();
  expect(failures).toEqual([]);
});

test('all shortcuts load real views and score changes work', async ({ page }) => {
  await page.goto('?scene=tie');
  await expect(page.getByRole('heading', { name: 'Unentschieden' })).toBeVisible();
  const scenes = page.getByLabel('Spielzustand');
  for (const [value, text] of [
    ['winner', 'Team Fuchs gewinnt'], ['score', 'Runde ausgewertet'], ['bidding', 'Passen'],
    ['secret', 'Begriff anzeigen'], ['timeout', 'Ergebnis-Check'], ['duration', 'Challenge starten'],
    ['mime', 'Pantomime'], ['flags', 'Flaggen'],
  ]) {
    await scenes.selectOption(value);
    await expect(page.locator('main')).toContainText(text);
  }
  await page.getByRole('button', { name: 'Challenge starten' }).click();
  await page.getByRole('button', { name: 'Antwort abgegeben' }).tap();
  await page.keyboard.press('F2');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Lösung ansehen' })).toBeVisible();
  await expect(page.getByText('Zeit pausiert').first()).toBeVisible();
});

test('drawing handoff and bounded reading break work through F2 and the score correction', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 1261 });
  await page.goto('?scene=secret&device=s25plus');
  const phone = page.frameLocator('iframe');
  const button = (name: string) => phone.getByRole('button', { name, exact: true });
  await button('Begriff anzeigen').click();
  const word = phone.getByLabel('Geheimer Zeichenbegriff');
  const original = await word.innerText();
  await button('Begriff tauschen · 1×').click();
  await expect(word).not.toHaveText(original);
  await button('Verdecken & Countdown starten').click();
  await expect(word).toHaveCount(0);
  await expect(phone.getByRole('timer')).toBeVisible();
  await page.keyboard.press('F2');
  await expect(phone.getByRole('dialog')).toBeVisible();
  const countdown = phone.locator('.drawing-countdown strong');
  const before = await countdown.innerText();
  await page.waitForTimeout(1100);
  await expect(countdown).toHaveText(before);
  await page.keyboard.press('Escape');
  await button('Sofort loszeichnen').click();
  await expect(phone.getByLabel('Zeichenzeit: 60 Sekunden')).toHaveCount(2);
  await button('Überspringen').click();
  await expect(phone.getByRole('status')).toContainText('Lesepause 1/4');
  await button('Begriff anzeigen').click();
  await button('Verdecken & weiterzeichnen').click();
  await expect(phone.getByLabel('Zeichenzeit: 59 Sekunden')).toHaveCount(2);
  await page.getByLabel('Spielzustand').selectOption('sketch-result');
  await expect(phone.getByText('1 Treffer fehlt')).toBeVisible();
  await button('Erraten +1').click();
  await expect(phone.getByText('Ziel erreicht')).toBeVisible();
  await button('Ergebnis bestätigen').click();
  await expect(phone.getByText('Team Fuchs bekommt 1 Punkt.')).toBeVisible();
});

test('drawing intro shows the shared topic on both sides without disclosing a prompt', async ({ page }) => {
  await page.setViewportSize({ width: 384, height: 876 });
  await page.goto('?scene=drawing-intro');
  await expect(page.locator('.intro-topic')).toHaveText(['Tiere', 'Tiere']);
  await expect(page.getByRole('heading', { name: 'Tiere' })).toHaveCount(1);
  await expect(page.getByText('Team Fuchs beginnt')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Frage überspringen' })).toHaveCount(0);
  await expect(page.locator('main')).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Einsatzrunde starten' }).tap();
  await expect(page.locator('.drawing-round-category')).toContainText('Tiere');
  await expect(page.locator('[aria-label="Geheimer Zeichenbegriff"]')).toHaveCount(0);
});

test('food drawing keeps the topic through bidding and counts only prompts that reached the canvas', async ({ page }) => {
  await page.goto('?scene=drawing-food');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(page.getByRole('heading', { name: 'Essen' })).toBeVisible();
  await button('Einsatzrunde starten').tap();
  await expect(page.locator('.drawing-round-category')).toContainText('Essen');
  await button('Passen').tap();
  await button('Begriff anzeigen').tap();
  const prompt = page.getByLabel('Geheimer Zeichenbegriff');
  const first = await prompt.innerText();
  await button('Begriff tauschen · 1×').tap();
  await expect(prompt).not.toHaveText(first);
  await button('Verdecken & Countdown starten').tap();
  await button('Sofort loszeichnen').tap();
  await button('Zeichenregeln öffnen').tap();
  await button('Zeichnen beenden & prüfen').tap();
  await button('Erraten +1').tap();
  await expect(button('Erraten +1')).toBeDisabled();
  await expect(page.getByText('Ziel erreicht')).toBeVisible();
});

test('airport scoring and corrections stay in reach on a small phone with a joker', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('?scene=intro-rules');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  for (const step of ['Einsatzrunde starten', 'Einsatz +1', 'Risikojoker', 'Weitergeben', 'Passen']) {
    await button(step).tap();
  }
  await expect(page.getByRole('heading', { name: /braucht 2 Punkte/ })).toBeVisible();
  await expect(page.locator('.question-answer-rule')).toContainText('höchstens 2 Punkte');
  await button('Challenge starten').tap();
  await expect(page.locator('.challenge-panel')).toBeInViewport({ ratio: 1 });
  await button('Vollständiger Name +2').tap();
  await button('Auswertung prüfen').tap();
  await expect(page.locator('.challenge-panel')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.challenge-review__score')).toHaveText('2 / 2');
  await page.setViewportSize({ width: 667, height: 375 });
  await expect(page.locator('.challenge-panel')).toBeInViewport({ ratio: 1 });
  const rules = page.locator('.answer-rules summary');
  await rules.tap();
  await expect(page.locator('.answer-rules__content')).toContainText('höchstens 2 Punkte');
  await rules.tap();
  await button('-1 Punkt').tap();
  await expect(page.locator('.challenge-review__score')).toHaveText('1 / 2');
  await button('+1 Punkt').tap();
  await button('Ergebnis bestätigen').tap();
  await expect(page.getByText('Team Blitz bekommt 2 Punkte.')).toBeVisible();
});

test('both sides can check a scoring rule and the team that starts gets the controls', async ({ page }) => {
  await page.setViewportSize({ width: 384, height: 876 });
  await page.goto('?scene=intro-rules');
  const stage = page.locator('.round-preview');
  await expect(stage).toBeInViewport({ ratio: 1 });
  await expect(stage.locator('.intro-start')).toHaveText('Team Blitz beginnt');
  await expect(stage.locator('.question-example strong')).toHaveText(['„Berlin Brandenburg (BER)“', '„Berlin Brandenburg (BER)“']);
  await expect(stage.locator('.question-example__rule').last()).toContainText('Schon vorgegeben, daher keine Punkte.');
  const start = page.getByRole('button', { name: 'Einsatzrunde starten' });
  const before = await start.boundingBox();
  expect(before!.y).toBeLessThan(200);
  for (const [index, flipped] of [false, true].entries()) {
    const side = stage.locator('.intro-face').nth(index);
    await side.getByRole('button', { name: /Was zählt/ }).tap();
    const modal = page.getByRole('dialog');
    await expect(modal).toContainText('vollständiger Flughafenname');
    expect(await modal.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).a < 0)).toBe(flipped);
    await modal.getByRole('button', { name: 'Zurück zur Frage' }).tap();
  }
  await page.getByRole('button', { name: 'Frage überspringen' }).tap();
  await expect(stage.locator('.intro-question').last()).not.toContainText('Flughäfen');
  expect(await start.boundingBox()).toEqual(before);
  await start.tap();
  await expect(page.locator('.is-opponent .table-side-actions')).toBeInViewport({ ratio: 1 });
});

test('both table edges and the main actions fit on phones', async ({ page }) => {
  await page.goto('?scene=intro');
  const scenes = page.getByLabel('Spielzustand');
  for (const [width, height] of [[384, 876], [360, 640], [667, 375]]) {
    await page.setViewportSize({ width, height });
    for (const value of ['intro', 'drawing-intro', 'intro-rules', 'bidding']) {
      await scenes.selectOption(value);
      await expect(page.getByRole('main')).toBeInViewport({ ratio: 1 });
      await expect(page.locator('.is-opponent')).toBeInViewport({ ratio: 1 });
      await expect(page.locator(value === 'bidding' ? '.table-side-controls' : '.round-intro-actions').last()).toBeInViewport({ ratio: 1 });
    }
    for (const value of ['flags', 'mime', 'describe', 'sketch-result', 'secret']) {
      await scenes.selectOption(value);
      if (value === 'secret') await page.getByText('Begriff anzeigen').click();
      const content = page.locator('.card-challenge, .table-result, .drawing-secret');
      await expect(content).toBeVisible();
      expect(await content.evaluate(el => el.scrollHeight - el.clientHeight), width + ' ' + value).toBeLessThanOrEqual(1);
      await expect(content.getByRole('button').last()).toBeInViewport({ ratio: 1 });
    }
  }
});

test('S25+ party mix plays all five games and three questions through to the finale', async ({page}) => {
  await page.setViewportSize({ width: 740, height: 1261 });
  await page.goto('?scene=setup&device=s25plus');
  const phone = page.frameLocator('iframe');
  const button = (name: string) => phone.getByRole('button', { name, exact: true });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await expect(phone.getByText('Rundenmix')).toHaveCount(0);
  await expect(button('8 Runden')).toHaveAttribute('aria-pressed', 'true');
  const joker = phone.getByRole('switch', { name: 'Risikojoker' });
  await expect(joker).toBeChecked();
  await joker.click();
  await expect(joker).not.toBeChecked();
  await phone.locator('.joker-setting summary').click();
  await expect(phone.getByText('1× pro Team und Partie.', { exact: false })).toBeVisible();
  await expect(button('Teams erstellen')).toBeInViewport({ ratio: 1 });
  await joker.click();
  await expect(button('Teams erstellen')).toBeInViewport({ ratio: 1 });
  await button('Teams erstellen').click();
  await button('Spiel starten').click();
  const categories: string[] = [];
  for (let i = 0; i < 8; i++) {
    const category = await phone.locator('.intro-meta strong').first().innerText();
    categories.push(category);
    await button('Einsatzrunde starten').click();
    if (category === 'Umschreiben') {
      await button('Einsatz +1').click();
      await button('Risikojoker').click();
      await button('Weitergeben').click();
    }
    await button('Passen').click();
    if (category === 'Zeichnen') {
      await button('Begriff anzeigen').click();
      await button('Verdecken & Countdown starten').click();
      await button('Sofort loszeichnen').click();
      await button('Zeichenregeln öffnen').click();
      await button('Zeichnen beenden & prüfen').click();
    } else if (['Flaggen', 'Pantomime', 'Umschreiben'].includes(category)) {
      if (category === 'Umschreiben') await expect(phone.getByText('Risikojoker · 2 Punkte')).toBeVisible();
      await button('Challenge starten').click();
      if (category === 'Umschreiben') {
        await expect(phone.locator('.describe-round li')).toHaveCount(3);
        await expect(phone.locator('.describe-round h2')).toBeInViewport({ ratio: 1 });
        await expect(phone.locator('.card-challenge__metrics')).toHaveCount(1);
        await button('Regelverstoß').click();
        await button('Richtig +1').click();
        await expect(phone.getByLabel('1 von 2 Treffern').first()).toBeVisible();
      }
      await button('Spielinfo für aktive Person').click();
      await button('Beenden & prüfen').click();
    } else {
      const mode = await phone.locator('.challenge-panel').getAttribute('data-challenge-type');
      if (mode === 'streak') await button('Verfehlt').click();
      else {
        await button('Challenge starten').click();
        if (mode !== 'duration') await button('Auswertung prüfen').click();
      }
    }
    await button('Ergebnis bestätigen').click();
    if (i < 7) await button('Nächste Runde').click();
  }
  for (const mode of ['Flaggen', 'Pantomime', 'Umschreiben', 'Zeichnen', 'Körperliche Challenges']) {
    expect(categories.filter(label => label === mode)).toHaveLength(1);
  }
  await expect(button('Nochmal spielen')).toBeVisible();
  expect(errors).toEqual([]);
});

test('raising a drawing bid and setting the joker keep the question, token and controls stationary', async ({ page }) => {
  for (const [width, height] of [[740, 1060], [320, 568], [667, 375]]) {
    const preview = width === 740;
    await page.setViewportSize({ width, height });
    await page.goto('?scene=drawing-food' + (preview ? '&device=s25plus' : ''));
    const game = preview ? page.frameLocator('iframe') : page;
    const button = (name: string) => game.getByRole('button', { name, exact: true });
    await button('Einsatzrunde starten').tap();
    const geometry = () => game.locator('.bid-question, .bid-token, .bid-holder, .bid-stakes, .table-side-actions')
      .evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
    await expect(game.locator('.bid-stage')).toBeInViewport({ ratio: 1 });
    const before = await geometry();
    expect(before).toHaveLength(5);
    await expect(button('Risikojoker')).toHaveCount(0);
    await button('Einsatz +1').tap();
    await expect(button('Risikojoker')).toBeVisible();
    expect(await geometry()).toEqual(before);
    await button('Risikojoker').tap();
    await expect(button('Risikojoker')).toHaveAttribute('aria-pressed', 'true');
    expect(await geometry()).toEqual(before);
    await button('Einsatz +1').tap();
    expect(await geometry()).toEqual(before);
  }
});

test('countering a nine-answer joker keeps both choices in reach and hands over to the opposite side', async ({ page }) => {
  await page.goto('?scene=bid-counter');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const stage = page.locator('.bid-stage');
  const actions = stage.locator('.table-side-actions button');
  for (const [width, height] of [[384, 876], [360, 640], [667, 375]]) {
    await page.setViewportSize({ width, height });
    await page.getByLabel('Spielzustand').selectOption('bid-counter');
    await expect(stage).toBeInViewport({ ratio: 1 });
    await expect(stage.locator('h2')).toHaveText('Wie viele Bands kann dein Buddy nennen?');
    await expect(stage.locator('.question-example')).toContainText('Beispielantwort „Queen“');
    await expect(stage.locator('.question-example__rule')).toContainText('Schon vorgegeben, daher kein Treffer.');
    await expect(stage.locator('.bid-token strong')).toHaveText('9');
    await expect(stage.locator('.table-bid-unit')).toHaveText('Antworten');
    await expect(stage.locator('.bid-counter')).toContainText('Risikojoker · 2 Punkte');
    await expect(actions).toHaveText(['Einsatz +1', 'Passen']);
    const raise = button('Einsatz +1');
    const before = await raise.boundingBox();
    expect(before!.height).toBeGreaterThanOrEqual(48);
    await raise.tap();
    await expect(stage.locator('.bid-token strong')).toHaveText('10');
    await expect(stage.locator('.bid-counter')).toHaveCount(0);
    await expect(button('Risikojoker')).toHaveAttribute('aria-pressed', 'false');
    await expect(actions).toHaveText(['Einsatz +1', 'Weitergeben']);
    await expect(stage).toBeInViewport({ ratio: 1 });
    expect(await raise.boundingBox()).toEqual(before);
    await button('Weitergeben').tap();
    await expect(stage.locator('.is-opponent .table-side-actions')).toBeInViewport({ ratio: 1 });
    await expect(stage.locator('.table-center-question')).toHaveClass(/faces-opponent/);
    await expect(actions).toHaveText(['Einsatz +1', 'Passen']);
  }
});

test('S25+ keeps a drawing stake public and locked, then applies the corrected result', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 1261 });
  await page.goto('?scene=joker&device=s25plus');
  const phone = page.frameLocator('iframe');
  const button = (name: string) => phone.getByRole('button', { name, exact: true });
  await button('Risikojoker').click();
  await button('Weitergeben').click();
  await expect(phone.getByText('Überbieten hebt den Joker auf')).toBeVisible();
  await expect(button('Risikojoker')).toHaveCount(0);
  await button('Passen').click();
  await expect(phone.getByText('Risikojoker · 2 Punkte')).toBeVisible();
  await expect(button('Begriff anzeigen')).toBeInViewport({ ratio: 1 });
  await expect(phone.getByLabel('Geheimer Zeichenbegriff')).toHaveCount(0);
  await page.keyboard.press('F2');
  await expect(phone.getByRole('dialog')).toContainText('Risikojoker ×2');
  await page.keyboard.press('Escape');
  await button('Begriff anzeigen').click();
  await button('Verdecken & Countdown starten').click();
  await button('Sofort loszeichnen').click();
  for (let i = 0; i < 3; i++) {
    await button('Erraten +1').click();
    await button('Begriff anzeigen').click();
    await button('Verdecken & weiterzeichnen').click();
  }
  await button('Zeichenregeln öffnen').click();
  await button('Zeichnen beenden & prüfen').click();
  await expect(phone.getByText('Joker · +2 für Team Blitz')).toBeVisible();
  await expect(phone.getByLabel('3 von 4 Begriffen erraten')).toBeVisible();
  await button('Erraten +1').click();
  await expect(button('Erraten +1')).toBeDisabled();
  await expect(phone.getByText('Joker · +2 für Team Fuchs')).toBeVisible();
  await button('Ergebnis bestätigen').click();
  await expect(phone.getByText('Team Fuchs bekommt 2 Punkte.')).toBeVisible();
  await expect(phone.locator('[data-team-id="t1"] .score-joker')).toHaveText('Joker verbraucht');
  await expect(phone.locator('[data-team-id="t2"] .score-joker')).toHaveText('Joker frei');
});

test('with four teams an overbid releases the joker and the new leader can stake theirs', async ({ page }) => {
  await page.setViewportSize({ width: 384, height: 876 });
  await page.goto('?scene=joker-four');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(button('Weitergeben')).toBeInViewport({ ratio: 1 });
  await expect(button('Passen')).toHaveCount(0);
  await button('Risikojoker').click();
  await button('Weitergeben').click();
  await expect(button('Passen')).toBeInViewport({ ratio: 1 });
  await expect(button('Weitergeben')).toHaveCount(0);
  await button('Einsatz +1').click();
  await expect(button('Risikojoker')).toHaveAttribute('aria-pressed', 'false');
  await button('Risikojoker').click();
  await button('Weitergeben').click();
  for (let i = 0; i < 3; i++) await button('Passen').click();
  await expect(page.getByText('Team Fuchs zählt mit')).toBeVisible();
  await button('Challenge starten').click();
  await button('Auswertung prüfen').click();
  await button('Ergebnis bestätigen').click();
  await expect(page.locator('.score-delta')).toHaveText(['+2', '+2', '+2']);
  await expect(page.locator('[data-team-id="t1"] .score-joker')).toHaveText('Joker frei');
  await expect(page.locator('[data-team-id="t2"] .score-joker')).toHaveText('Joker verbraucht');
  await expect(page.locator('.score-row').last()).toBeInViewport({ ratio: 1 });
});

test('optional tie puzzle pauses with F2 and replays only for equal distances', async ({ page }) => {
  await page.goto('?scene=tie');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Stechen spielen').click();
  await button('Punkte zeigen · 3 s').click();
  const dots = page.locator('.tie-board .is-dot');
  const target = await dots.count();
  expect(target).toBeGreaterThan(10);
  await page.keyboard.press('F2');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog')).toContainText(/Stechen · Punktfeld · [1-3] s/);
  await page.waitForTimeout(3050);
  await page.keyboard.press('Escape');
  await expect(dots).toHaveCount(target);
  async function lockGuess(team: string, value: number) {
    await expect(page.getByRole('heading', { name: 'Handy an ' + team })).toBeVisible();
    await button('Tipp eingeben').click();
    const field = page.getByLabel('Tipp für ' + team);
    await expect(field).toHaveValue('');
    await field.fill(String(value));
    await button('Tipp verdeckt abgeben').click();
    await expect(page.locator('.tie-breaker input')).toHaveCount(0);
    await expect(page.locator('.tie-breaker')).not.toContainText(String(value));
  }
  await lockGuess('Team Fuchs', target - 1);
  await lockGuess('Team Blitz', target + 1);
  await button('Auflösen').click();
  await button('Noch einmal · 3 s').click();
  const answer = await dots.count();
  await lockGuess('Team Fuchs', answer);
  await lockGuess('Team Blitz', 1);
  await button('Auflösen').click();
  await expect(page.locator('.tie-results .tie-best')).toHaveText(/Team Fuchs.*Exakt!/);
  await button('Zum Endstand').click();
  await expect(page.getByRole('heading', { name: 'Team Fuchs gewinnt' })).toBeVisible();
  await expect(page.locator('.finale-score-line')).toHaveText('4 : 3');
});

test('four teams narrow down to the two closest guesses before awarding a single point', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 1261 });
  await page.goto('?scene=tie-four&device=s25plus');
  const phone = page.frameLocator('iframe');
  const button = (name: string) => phone.getByRole('button', { name, exact: true });
  const dots = phone.locator('.tie-board .is-dot');
  async function guess(team: string, value: number) {
    await expect(phone.getByRole('heading', { name: 'Handy an ' + team })).toBeVisible();
    await button('Tipp eingeben').click();
    await phone.getByLabel('Tipp für ' + team).fill(String(value));
    await button('Tipp verdeckt abgeben').click();
  }
  await button('Stechen spielen').click();
  await button('Punkte zeigen · 3 s').click();
  const target = await dots.count();
  await guess('Team Fuchs', target + 5);
  await guess('Team Blitz', target - 1);
  await guess('Team Welle', target + 1);
  await guess('Team Stern', target - 4);
  await button('Auflösen').click();
  await expect(phone.locator('.tie-results tbody th')).toHaveText(['Team Blitz', 'Team Welle', 'Team Stern', 'Team Fuchs']);
  await expect(phone.locator('.tie-results .tie-best th')).toHaveText(['Team Blitz', 'Team Welle']);
  await expect(button('Unentschieden behalten')).toBeInViewport({ ratio: 1 });
  await button('Noch einmal · 3 s').click();
  const secondTarget = await dots.count();
  await guess('Team Blitz', secondTarget);
  await guess('Team Welle', secondTarget + 1);
  await button('Auflösen').click();
  await button('Zum Endstand').click();
  await expect(phone.locator('.finale-score-line')).toHaveText('2 : 3 : 2 : 2');
});

test('flag review edits the actual cards and awards the corrected result once', async ({ page }) => {
  await page.setViewportSize({ width: 384, height: 876 });
  await page.goto('?scene=flags');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Challenge starten').click();
  for (let turn = 0; turn < 4; turn++) {
    await button('Antwort abgegeben').tap();
    await button('Lösung ansehen').focus();
    await page.keyboard.press('Space');
    await button(turn ? 'Richtig +1' : 'Falsch').tap();
  }
  await button('Spielinfo für aktive Person').tap();
  await button('Beenden & prüfen').tap();
  await page.getByText('Flaggen und Länder prüfen').tap();
  const entries = page.locator('.played-cards button');
  // Four submitted answers and the fifth flag visible at the end.
  await expect(entries).toHaveCount(5);
  await expect(entries.first()).toContainText('Falsch');
  await expect(page.getByText('1 Treffer fehlt')).toBeVisible();
  await entries.first().tap();
  await expect(page.getByText('Ziel erreicht')).toBeVisible();
  await expect(entries.first()).toHaveAttribute('aria-pressed', 'true');
  for (const [width, height] of [[360, 640], [667, 375], [384, 876]]) {
    await page.setViewportSize({ width, height });
    await expect(button('Ergebnis bestätigen')).toBeInViewport({ ratio: 1 });
  }
  await button('Ergebnis bestätigen').tap();
  await expect(page.getByText('Team Fuchs bekommt 1 Punkt.')).toBeVisible();
});

test('pantomime hides scenes, counts once and keeps unrevealed scenes out of the review', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 1261 });
  await page.goto('?scene=mime&device=s25plus');
  const phone = page.frameLocator('iframe');
  const button = (name: string) => phone.getByRole('button', { name, exact: true });
  const scene = phone.getByLabel('Geheime Szene');
  await expect(scene).toHaveCount(0);
  await expect(button('Challenge starten')).toBeInViewport({ ratio: 1 });
  await button('Challenge starten').click();
  await expect(scene).toBeVisible();
  const first = await scene.innerText();
  await expect(button('Richtig +1')).toBeDisabled();
  await button('Verdecken & vormachen').click();
  await expect(phone.getByText(first, { exact: true })).toHaveCount(0);
  await button('Richtig +1').click();
  await expect(button('Richtig +1')).toBeDisabled();
  await expect(scene).toHaveCount(0);
  await button('Spielinfo für aktive Person').click();
  await button('Beenden & prüfen').click();
  await phone.getByText('Gespielte Szenen prüfen').click();
  await expect(phone.locator('.played-cards li')).toHaveCount(1);
  await expect(phone.locator('.played-cards')).toContainText(first);
  await expect(phone.getByLabel('1 von 4 Treffern')).toBeVisible();
  const hit = button('Treffer für ' + first);
  await expect(hit).toHaveAttribute('aria-pressed', 'true');
  await hit.tap();
  await expect(phone.getByLabel('0 von 4 Treffern')).toBeVisible();
  await hit.tap();
  await expect(phone.getByLabel('1 von 4 Treffern')).toBeVisible();
  await expect(button('Treffer +1')).toHaveCount(0);
});

test('Galaxy S25+ keeps a full 384 × 832 viewport and captures only the game', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 740, height: 1261 });
  const response = await page.goto('?scene=drawing&device=s25plus');
  expect(response?.headers()['x-frame-options']).toBe('DENY');
  const phone = page.frameLocator('iframe[title="Galaxy S25+"]');
  const main = phone.getByRole('main');
  const scenes = page.getByLabel('Spielzustand');
  await expect(page.getByText('384 × 832 CSS-px · 100 %', { exact: false })).toBeVisible();
  await expect(main).toBeInViewport({ ratio: 1 });
  expect(await main.boundingBox()).toMatchObject({ width: 384, height: 832 });
  await expect(phone.getByLabel('Entwicklung')).toHaveCount(0);
  await scenes.focus();
  await page.keyboard.press('F2');
  const photo = phone.getByAltText('Aufnahme der Spielansicht');
  await expect(photo).toBeVisible();
  await expect(photo).toHaveJSProperty('naturalWidth', 384);
  await expect(photo).toHaveJSProperty('naturalHeight', 832);
  await expect(phone.getByRole('dialog')).toContainText('384×832');
  await expect(page.locator('nav')).toHaveAttribute('inert', '');
  await page.keyboard.press('Escape');
  await expect(main).toBeVisible();
  await page.setViewportSize({ width: 360, height: 640 });
  await expect(page.locator('iframe')).toBeInViewport({ ratio: 0.99 });
  expect(await main.evaluate(el => {
    const view = el.ownerDocument.defaultView!;
    return [view.innerWidth, view.innerHeight, el.clientWidth, el.clientHeight];
  })).toEqual([384, 832, 384, 832]);
  await phone.locator('.drawing-board__surface').tap();
  await page.keyboard.press('F2');
  await expect(photo).toHaveJSProperty('naturalHeight', 832);
  await page.keyboard.press('Escape');
  await scenes.selectOption('tie');
  await expect(main).toContainText('Unentschieden');
  await expect(page).toHaveURL(/scene=tie&device=s25plus/);
  await page.reload();
  await expect(main).toContainText('Unentschieden');
  await expect(page.getByRole('button', { name: 'Galaxy S25+' })).toHaveAttribute('aria-pressed', 'true');
  await scenes.selectOption('home');
  await expect(main).toContainText('Spiel starten');
  const toggle = page.getByRole('button', { name: 'Galaxy S25+' });
  await toggle.click();
  await expect(page.getByRole('main')).toContainText('Spiel starten');
  await expect(page.locator('iframe')).toHaveCount(0);
  await toggle.click();
  await expect(main).toContainText('Spiel starten');
  expect(errors).toEqual([]);
});

test('production ignores scene links, has no F2 or note endpoint and works offline', async ({ page, context }) => {
  const prod = 'http://127.0.0.1:4187/bet-buddy/';
  const unexpectedRequests = new Set<string>();
  context.on('request', request => {
    if (!request.url().startsWith(prod) || request.method() !== 'GET') {
      unexpectedRequests.add(request.method() + ' ' + new URL(request.url()).origin);
    }
  });
  const response = await page.goto(prod + '?scene=tie&device=s25plus');
  expect(response?.headers()['x-frame-options']).toBe('DENY');
  await expect(page.locator('iframe')).toHaveCount(0);
  await expect(page.getByText('Spiel starten')).toBeVisible();
  await expect(page.getByLabel('Spielzustand')).toHaveCount(0);
  await page.keyboard.press('F2');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect((await page.request.post(prod + '__devnotes', { data: {} })).ok()).toBeFalsy();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await context.setOffline(true);
  await page.reload();
  await page.getByText('Spiel starten').click();
  await expect(page.getByText('Spieleranzahl', { exact: false }).first()).toBeVisible();
  expect([...unexpectedRequests]).toEqual([]);
});
