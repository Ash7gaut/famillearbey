import { test, expect, type Page } from '@playwright/test';
import { STORAGE_FILE, apiCall, apiRaw, parisDate, readUsers } from './helpers';

// Mois de l'an prochain, un par test : les données des tests parallèles ne se mélangent pas.
const NEXT_YEAR = Number(parisDate().slice(0, 4)) + 1;
const day = (month: string, d: number) => `${NEXT_YEAR}-${month}-${String(d).padStart(2, '0')}`;

interface EventDto {
  id: string;
  title: string;
  start_date: string;
  end_date: string;
}

const created: string[] = [];

async function createEvent(token: string, title: string, start: string, end?: string): Promise<string> {
  const { id } = await apiCall<{ id: string }>(token, 'POST', '/events', { title, start_date: start, end_date: end });
  created.push(id);
  return id;
}

async function findEvent(title: string, iso: string): Promise<EventDto> {
  const data = await apiCall<{ events: EventDto[] }>(readUsers().admin.token, 'GET', `/calendar?from=${iso}&to=${iso}`);
  const found = data.events.find((e) => e.title === title);
  if (!found) throw new Error(`Événement introuvable : ${title}`);
  return found;
}

test.afterEach(async () => {
  for (const id of created.splice(0)) await apiRaw(readUsers().admin.token, 'DELETE', `/events/${id}`);
});

async function fillEventForm(page: Page, title: string) {
  await expect(page.getByTestId('event-form-modal')).toBeVisible();
  await page.getByTestId('event-title-input').fill(title);
  await page.getByTestId('event-form-submit-button').click();
  await expect(page.getByTestId('event-form-modal')).toBeHidden();
}

test.describe('Calendrier', () => {
  test.use({ storageState: STORAGE_FILE.member });

  test('1. créer, modifier puis supprimer un événement', async ({ page }) => {
    const title = `E2E Agenda ${Date.now()}`;
    const iso = day('02', 10);
    await page.goto(`/calendrier?date=${iso}`);
    await page.getByTestId('calendar-day-new-event-button').click();
    await expect(page.getByTestId('event-start-date-input')).toHaveValue(iso);
    await fillEventForm(page, title);

    const { id } = await findEvent(title, iso);
    created.push(id);
    await expect(page.getByTestId(`event-title-${id}`)).toHaveText(title);
    await expect(page.getByTestId(`calendar-item-${iso}-e-${id}`)).toBeVisible();

    await page.getByTestId(`event-edit-button-${id}`).click();
    await fillEventForm(page, `${title} modifié`);
    await expect(page.getByTestId(`event-title-${id}`)).toHaveText(`${title} modifié`);

    await page.getByTestId(`event-delete-button-${id}`).click();
    await page.getByTestId(`event-delete-button-${id}-confirm`).click();
    await expect(page.getByTestId(`event-${id}`)).toHaveCount(0);
    await expect(page.getByTestId('calendar-day-empty')).toBeVisible();
  });

  test('2. plusieurs jours : saisie, barre et dates sans décalage', async ({ page }) => {
    const title = `E2E Weekend ${Date.now()}`;
    // Lundi de la deuxième semaine de mars : trois jours dans la même ligne.
    const monday = [8, 9, 10, 11, 12, 13, 14].find((d) => new Date(`${day('03', d)}T00:00:00Z`).getUTCDay() === 1)!;
    const start = day('03', monday);
    const end = day('03', monday + 2);
    await page.goto(`/calendrier?date=${start}`);
    await page.getByTestId('calendar-new-event-button').click();
    await page.getByTestId('event-multiday-toggle').check();
    await page.getByTestId('event-end-date-input').fill(end);
    await fillEventForm(page, title);

    const event = await findEvent(title, start);
    created.push(event.id);
    expect([event.start_date, event.end_date]).toEqual([start, end]);
    await expect(page.getByTestId(`calendar-item-${start}-e-${event.id}`)).toHaveCount(1);
    await expect(page.getByTestId(`event-${event.id}`)).toContainText(`Du ${monday} au ${monday + 2} mars`);
    await page.getByTestId(`calendar-day-${end}`).click();
    await expect(page.getByTestId(`event-${event.id}`)).toBeVisible();
  });

  test('3. les filtres masquent puis réaffichent', async ({ page }) => {
    const iso = day('04', 14);
    const id = await createEvent(readUsers().member.token, `E2E Filtre ${Date.now()}`, iso);
    await page.goto(`/calendrier?date=${iso}`);
    await expect(page.getByTestId(`event-${id}`)).toBeVisible();

    await page.getByTestId('calendar-filter-event').click();
    await expect(page.getByTestId('calendar-filter-event')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId(`event-${id}`)).toHaveCount(0);
    await expect(page.getByTestId(`calendar-item-${iso}-e-${id}`)).toHaveCount(0);

    await page.getByTestId('calendar-filter-event').click();
    await expect(page.getByTestId(`event-${id}`)).toBeVisible();
  });

  test('4. navigation entre les mois, ?date= et jour hors mois', async ({ page }) => {
    await page.goto(`/calendrier?date=${day('05', 15)}`);
    await expect(page.getByTestId('calendar-month-label')).toContainText(`Mai ${NEXT_YEAR}`);

    await page.getByTestId('calendar-next-month-button').click();
    await expect(page).toHaveURL(new RegExp(`date=${NEXT_YEAR}-06$`));
    await expect(page.getByTestId('calendar-day-panel-title')).toContainText('En juin');

    await page.getByTestId('calendar-month-label').click();
    await page.getByTestId(`calendar-picker-month-${NEXT_YEAR}-05`).click();
    await expect(page.getByTestId('calendar-month-label')).toContainText(`Mai ${NEXT_YEAR}`);

    // Premier jour de la grille d'un autre mois (les mois commençant un lundi n'en ont pas).
    const month = ['05', '06', '07'].find((m) => new Date(`${day(m, 1)}T00:00:00Z`).getUTCDay() !== 1)!;
    const before = new Date(Date.parse(`${day(month, 1)}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    await page.goto(`/calendrier?date=${day(month, 15)}`);
    await page.getByTestId(`calendar-day-${before}`).click();
    await expect(page).toHaveURL(new RegExp(`date=${before}$`));
    await expect(page.getByTestId(`calendar-day-${before}`)).toBeFocused();

    await page.getByTestId('calendar-today-button').click();
    await expect(page).toHaveURL(new RegExp(`date=${parisDate()}$`));
  });

  test('5. mobile 390px : toucher un jour, créer, sans débordement', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const title = `E2E Mobile ${Date.now()}`;
    const iso = day('08', 25);
    await page.goto(`/calendrier?date=${NEXT_YEAR}-08`);
    await page.getByTestId(`calendar-day-${iso}`).click();
    await expect(page.getByTestId('calendar-day-panel-title')).toBeInViewport();
    await page.getByTestId('calendar-day-new-event-button').click();
    await fillEventForm(page, title);

    const { id } = await findEvent(title, iso);
    created.push(id);
    await expect(page.getByTestId(`event-${id}`)).toBeVisible();
    await expect(page.getByTestId('calendar-filter-event')).toBeHidden();
    await page.getByTestId('calendar-filter-button').click();
    await expect(page.getByTestId('calendar-filter-event')).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
      .toBeLessThanOrEqual(0);
  });

  test('6. modification et suppression refusées à qui n\'est pas créateur', async ({ page }) => {
    const iso = day('09', 9);
    const id = await createEvent(readUsers().member2.token, `E2E Autrui ${Date.now()}`, iso);
    const { token } = readUsers().member;
    const patch = await apiRaw(token, 'PATCH', `/events/${id}`, { title: 'Pirate', start_date: iso });
    expect(patch.status).toBe(403);
    expect((await apiRaw(token, 'DELETE', `/events/${id}`)).status).toBe(403);

    await page.goto(`/calendrier?date=${iso}`);
    await expect(page.getByTestId(`event-${id}`)).toBeVisible();
    await expect(page.getByTestId(`event-edit-button-${id}`)).toHaveCount(0);
    await expect(page.getByTestId(`event-delete-button-${id}`)).toHaveCount(0);
  });

  test('7. validation serveur', async () => {
    const { token } = readUsers().member;
    const iso = day('10', 10);
    for (const body of [
      { title: '  ', start_date: iso },
      { start_date: iso },
      { title: 'x', start_date: `${NEXT_YEAR}-02-30` },
      { title: 'x', start_date: iso, end_date: day('10', 9) },
    ]) {
      const res = await apiRaw(token, 'POST', '/events', body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.text).toContain('VALIDATION_ERROR');
    }
    expect((await apiRaw(token, 'GET', `/calendar?from=${iso}&to=${day('10', 9)}`)).status).toBe(400);
    expect((await apiRaw(token, 'GET', '/calendar?from=1900-01-01&to=2100-01-01')).status).toBe(400);
  });

  test('8. erreur de chargement puis « Réessayer »', async ({ page }) => {
    await page.route('**/api/v1/calendar?*', (route) => route.fulfill({ status: 500, body: '{}' }));
    await page.goto('/calendrier');
    await expect(page.getByTestId('calendar-error')).toBeVisible();
    await expect(page.getByTestId('calendar-day-empty')).toHaveCount(0);

    await page.unroute('**/api/v1/calendar?*');
    await page.getByTestId('error-retry-button').click();
    await expect(page.getByTestId('calendar-day-panel')).toBeVisible();
  });
});
