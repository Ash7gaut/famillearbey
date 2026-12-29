import { randomUUID } from 'node:crypto';
import { test, expect, type Page, type Request as HttpRequest } from '@playwright/test';
import { API_URL, STORAGE_FILE, apiCall, readUsers } from './helpers';

/**
 * Albums : liste (filtres, recherche, années), création, envoi de photos, visionneuse, suppression.
 * Les photos ne passent pas par la stack de dev (pas de Storage) : l'API photos et l'upload
 * sont simulés en mémoire par `mockPhotos`. Les albums, eux, sont réels.
 */

// Albums créés pendant un test : supprimés en afterEach (par l'admin, créateur).
const created: string[] = [];

interface AlbumDto {
  id: string;
  title: string;
}

interface FakePhoto {
  id: string;
  album_id: string;
  uploaded_by: null;
  storage_path: string;
  url: string;
  caption: string | null;
  created_at: string;
  can_delete: boolean;
}

// Image 1x1 : suffisant pour que les vignettes et la visionneuse s'affichent.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

function uniq(prefix: string): string {
  return `${prefix} ${Math.random().toString(36).slice(2, 8)}`;
}

function createAlbum(token: string, input: { title: string; event_date?: string; visibility?: 'family' | 'close_family' }) {
  return apiCall<AlbumDto>(token, 'POST', '/albums', input).then((album) => {
    created.push(album.id);
    return album;
  });
}

test.afterEach(async () => {
  const token = readUsers().admin.token;
  for (const id of created.splice(0)) {
    await apiCall(token, 'DELETE', `/albums/${id}`).catch(() => undefined);
  }
});

function corsHeaders(req: HttpRequest): Record<string, string> {
  return {
    'access-control-allow-origin': req.headers().origin ?? '*',
    'access-control-allow-headers': req.headers()['access-control-request-headers'] ?? 'authorization,content-type',
    'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
  };
}

/**
 * Faux API photos + upload Storage. `failSize` : le premier envoi (upload-url) d'un fichier
 * de cette taille échoue, les suivants passent (test de reprise).
 */
async function mockPhotos(page: Page, failSize?: number) {
  const photos: FakePhoto[] = [];
  let failing = failSize;

  const makePhoto = (albumId: string, storagePath: string, caption: string | null = null): FakePhoto => {
    const photo = {
      id: randomUUID(),
      album_id: albumId,
      uploaded_by: null,
      storage_path: storagePath,
      url: PNG,
      caption,
      created_at: new Date().toISOString(),
      can_delete: true,
    };
    photos.push(photo);
    return photo;
  };

  await page.route('**/api/v1/photos/**', async (route) => {
    const req = route.request();
    const headers = corsHeaders(req);
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const reply = (status: number, data?: unknown) =>
      route.fulfill({
        status,
        headers,
        contentType: 'application/json',
        body: data === undefined ? '' : JSON.stringify({ data }),
      });

    const parts = new URL(req.url()).pathname.split('/api/v1/photos/')[1].split('/');
    if (parts[0] === 'album') {
      const albumId = parts[1];
      if (req.method() === 'GET') return reply(200, photos.filter((p) => p.album_id === albumId));
      if (req.method() === 'POST' && parts[2] === 'upload-url') {
        const { size } = req.postDataJSON() as { size: number };
        if (size === failing) {
          failing = undefined;
          return reply(500);
        }
        return reply(200, { path: `${albumId}/${randomUUID()}.png`, token: 'fake-token' });
      }
      if (req.method() === 'POST') {
        const { path, caption } = req.postDataJSON() as { path: string; caption?: string };
        return reply(201, makePhoto(albumId, path, caption ?? null));
      }
    }
    if (req.method() === 'DELETE') {
      const index = photos.findIndex((p) => p.id === parts[0]);
      if (index >= 0) photos.splice(index, 1);
      return reply(204);
    }
    return reply(404);
  });

  await page.route('**/storage/v1/object/upload/sign/**', (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: corsHeaders(req) });
    return route.fulfill({
      status: 200,
      headers: corsHeaders(req),
      contentType: 'application/json',
      body: '{"Key":"albums/fake"}',
    });
  });

  return {
    photos,
    add: (albumId: string) => makePhoto(albumId, `${albumId}/${randomUUID()}.png`),
  };
}

test.describe('Albums (admin créateur)', () => {
  test.use({ storageState: STORAGE_FILE.admin });

  test('1. filtres repliés, Échap ferme le panneau, puce retirable', async ({ page }) => {
    await page.goto('/albums');
    await expect(page.getByTestId('albums-back-link')).toHaveCount(0);
    await expect(page.getByTestId('albums-filter-panel')).toHaveCount(0);

    await page.getByTestId('albums-filter-button').click();
    await expect(page.getByTestId('albums-filter-panel')).toBeVisible();
    await page.getByTestId('album-visibility-filter-close_family').click();
    await expect(page.getByTestId('albums-active-filter-visibility')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page.getByTestId('albums-filter-panel')).toBeHidden();

    await page.getByTestId('albums-active-filter-visibility').click();
    await expect(page.getByTestId('albums-active-filter-visibility')).toHaveCount(0);
  });

  test('2. recherche sans accents, aucun résultat puis réinitialisation ; album rangé par année', async ({ page }) => {
    const title = uniq('Fête de Hélène');
    const tag = title.split(' ').pop();
    const album = await createAlbum(readUsers().admin.token, { title, event_date: '2019-01-01' });

    await page.goto('/albums');
    await expect(page.getByTestId('albums-year-2019').getByTestId(`album-card-${album.id}`)).toBeVisible();

    await page.getByTestId('albums-search-input').fill(`helene ${tag}`);
    await expect(page.getByTestId(`album-card-${album.id}`)).toBeVisible();

    await page.getByTestId('albums-search-input').fill(`introuvable ${tag}`);
    await expect(page.getByTestId('albums-filtered-empty')).toBeVisible();

    await page.getByTestId('albums-reset-filters-button').click();
    await expect(page.getByTestId('albums-filtered-empty')).toBeHidden();
    await expect(page.getByTestId(`album-card-${album.id}`)).toBeVisible();
  });

  test('3. création d\'un album : modale puis page de l\'album vide', async ({ page }) => {
    const title = uniq('Album E2E');
    await page.goto('/albums');
    await page.getByTestId('albums-new-button').click();
    await expect(page.getByTestId('album-form-modal')).toBeVisible();
    await page.getByTestId('album-title-input').fill(title);
    await page.getByTestId('album-form-submit-button').click();

    await expect(page).toHaveURL(/\/albums\/[0-9a-f-]{36}$/);
    created.push(new URL(page.url()).pathname.split('/').pop()!);
    await expect(page.getByTestId('album-detail-title')).toHaveText(title);
    await expect(page.getByTestId('album-photos-empty')).toBeVisible();
  });

  test('4. envoi de 3 photos dont une en échec, puis reprise réussie', async ({ page }) => {
    const album = await createAlbum(readUsers().admin.token, { title: uniq('Envoi E2E') });
    await mockPhotos(page, 2000);

    await page.goto(`/albums/${album.id}`);
    await page.getByTestId('album-photo-upload-input').setInputFiles([
      { name: 'a.png', mimeType: 'image/png', buffer: Buffer.alloc(1000, 1) },
      { name: 'b.png', mimeType: 'image/png', buffer: Buffer.alloc(2000, 2) },
      { name: 'c.png', mimeType: 'image/png', buffer: Buffer.alloc(3000, 3) },
    ]);

    const list = page.getByTestId('photo-list');
    await expect(page.getByTestId('album-photo-upload-error')).toBeVisible();
    await expect(list.getByTestId(/^photo-open-button-/)).toHaveCount(2);

    await page.getByTestId('album-upload-retry-button').click();
    await expect(list.getByTestId(/^photo-open-button-/)).toHaveCount(3);
    await expect(page.getByTestId('album-photo-upload-error')).toBeHidden();
  });

  test('5. visionneuse mobile : suivant, commentaires, retour arrière, suppression', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    page.on('dialog', (dialog) => void dialog.accept());
    const album = await createAlbum(readUsers().admin.token, { title: uniq('Visionneuse E2E') });
    const store = await mockPhotos(page);
    const first = store.add(album.id);
    const second = store.add(album.id);

    await page.goto(`/albums/${album.id}`);
    await page.getByTestId(`photo-open-button-${first.id}`).click();
    await expect(page.getByTestId('lightbox')).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`[?&]photo=${first.id}`));

    await page.getByTestId('lightbox-next-button').click();
    await expect(page).toHaveURL(new RegExp(`[?&]photo=${second.id}`));

    await page.getByTestId('lightbox-comments-button').click();
    await expect(page.getByTestId('comments-panel')).toBeVisible();

    await page.goBack();
    await expect(page.getByTestId('lightbox')).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`/albums/${album.id}$`));

    await page.getByTestId(`photo-open-button-${first.id}`).click();
    await page.getByTestId('lightbox-delete-button').click();
    await expect(page.getByTestId(`photo-open-button-${first.id}`)).toHaveCount(0);
    await expect(page.getByTestId(`photo-open-button-${second.id}`)).toBeVisible();
  });

  test.describe('au doigt', () => {
    test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

    test('5b. balayage gauche/droite, petit mouvement ignoré, flèches masquées', async ({ page }) => {
      const album = await createAlbum(readUsers().admin.token, { title: uniq('Balayage E2E') });
      const store = await mockPhotos(page);
      const first = store.add(album.id);
      const second = store.add(album.id);

      await page.goto(`/albums/${album.id}`);
      await page.getByTestId(`photo-open-button-${first.id}`).click();
      await expect(page.getByTestId('lightbox-image')).toBeVisible();
      await expect(page.getByTestId('lightbox-next-button')).toHaveCSS('width', '1px');

      const cdp = await page.context().newCDPSession(page);
      const swipe = async (dx: number) => {
        const x = 195;
        const y = 420;
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (let step = 1; step <= 5; step++) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * step) / 5, y }] });
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      };

      // La photo suit le doigt, et revient en place si le geste est annulé.
      const imageX = async () => (await page.getByTestId('lightbox-image').boundingBox())!.x;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 250, y: 420 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 150, y: 420 }] });
      await expect.poll(imageX).toBeLessThan(-80);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      await expect.poll(imageX).toBe(0);

      await swipe(-200);
      await expect(page).toHaveURL(new RegExp(`[?&]photo=${second.id}`));
      await expect(page.getByTestId('lightbox-position')).toHaveText('2 / 2');

      await swipe(200);
      await expect(page).toHaveURL(new RegExp(`[?&]photo=${first.id}`));

      await swipe(-15);
      await expect(page.getByTestId('lightbox-position')).toHaveText('1 / 2');
      await expect(page).toHaveURL(new RegExp(`[?&]photo=${first.id}`));
      await expect(page.getByTestId('lightbox-image')).toHaveCount(1);
    });
  });

  test('6. le créateur supprime l\'album depuis le menu et revient à la liste', async ({ page }) => {
    page.on('dialog', (dialog) => void dialog.accept());
    const album = await createAlbum(readUsers().admin.token, { title: uniq('Suppression E2E') });

    await page.goto(`/albums/${album.id}`);
    await page.getByTestId('album-menu-button').click();
    await page.getByTestId('album-delete-button').click();

    await expect(page).toHaveURL(/\/albums$/);
    await expect(page.getByTestId(`album-card-${album.id}`)).toHaveCount(0);
  });
});

test.describe('Albums (membre non créateur)', () => {
  test.use({ storageState: STORAGE_FILE.member });

  test('6b. un membre non créateur voit l\'album sans menu de gestion', async ({ page }) => {
    const album = await createAlbum(readUsers().admin.token, { title: uniq('Lecture E2E') });

    await page.goto(`/albums/${album.id}`);
    await expect(page.getByTestId('album-detail-title')).toBeVisible();
    await expect(page.getByTestId('album-menu-button')).toHaveCount(0);
  });
});
