import { test, expect, type Page } from '@playwright/test';
import {
  STORAGE_FILE,
  apiCall,
  apiRaw,
  answerCousinade,
  attendeeIdOf,
  createConfirmedCousinade,
  createCousinade,
  cousinadeInput,
  deleteCousinade,
  getCousinade,
  parisDate,
  readUsers,
  setCousinadeStatus,
} from './helpers';

// Cousinades créées pendant un test : supprimées en afterEach (par l'admin, créateur).
const created: string[] = [];

function track<T extends { id: string }>(detail: T): T {
  created.push(detail.id);
  return detail;
}

test.afterEach(async () => {
  for (const id of created.splice(0)) {
    await deleteCousinade(readUsers().admin.token, id);
  }
});

/** Ouvre une section (ou l'accueil) d'une cousinade via la liste, comme un utilisateur. */
async function openFromList(page: Page, id: string, section?: string) {
  await page.goto('/cousinade');
  await page.getByTestId(`cousinade-card-${id}`).click();
  await expect(page.getByTestId('cousinade-header')).toBeVisible();
  if (section) await page.getByTestId(`cousinade-tile-${section}`).click();
}

test.describe('Cousinade : navigation', () => {
  test.use({ storageState: STORAGE_FILE.admin });

  test('1. Cousinade est juste avant Santa, en desktop', async ({ page }) => {
    await page.goto('/groupes');
    await expect(page.getByTestId('nav-cousinade-link')).toBeVisible();
    const ids = await page.getByTestId('nav-desktop').locator('a').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
    expect(ids.indexOf('nav-cousinade-link')).toBe(ids.indexOf('nav-secret-santa-link') - 1);
  });

  test('1b. barre mobile 360x740 : Cousinade juste avant Santa, page sans débordement horizontal', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/cousinade');
    await expect(page.getByTestId('cousinade-list-page')).toBeVisible();
    const ids = await page.getByTestId('nav-mobile').locator('a').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
    expect(ids.indexOf('mobile-nav-cousinade-link')).toBe(ids.indexOf('mobile-nav-secret-santa-link') - 1);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
      .toBeLessThanOrEqual(0);
  });
});

test.describe('Cousinade : préparation (organisateur)', () => {
  test.use({ storageState: STORAGE_FILE.admin });

  test('2. création par formulaire, sondage date + lieu, vote, « Retenir », « Confirmer »', async ({ page, browser }) => {
    const title = `E2E Cousinade sondage ${Date.now()}`;
    await page.goto('/cousinade');
    await page.getByTestId('cousinade-create-button').click();
    await page.getByTestId('cousinade-form-title-input').fill(title);
    await page.getByTestId('cousinade-form-submit-button').click();
    await expect(page).toHaveURL(/\/cousinade\/[0-9a-f-]{36}$/);
    const id = page.url().split('/').pop()!;
    created.push(id);

    // Sondage : une date et un lieu proposés par l'organisateur
    await page.getByTestId('cousinade-tile-sondage').click();
    await page.getByTestId('cousinade-poll-add-date-button').click();
    await page.getByTestId('cousinade-poll-form-start-input').fill(parisDate(30));
    await page.getByTestId('cousinade-poll-form-end-input').fill(parisDate(31));
    await page.getByTestId('cousinade-poll-form-submit-button').click();
    await page.getByTestId('cousinade-poll-add-place-button').click();
    await page.getByTestId('cousinade-poll-form-name-input').fill('Chez Mamie');
    await page.getByTestId('cousinade-poll-form-submit-button').click();
    const dateOption = page.getByTestId('cousinade-poll-date-list').locator('[data-testid^="cousinade-poll-option-"]');
    await expect(dateOption).toHaveCount(1);

    // Un membre vote « oui » sur la date (autre session, même cousinade)
    const detail = await getCousinade(readUsers().admin.token, id);
    const dateId = detail.poll_options.find((o) => o.kind === 'date')!.id;
    const placeId = detail.poll_options.find((o) => o.kind === 'place')!.id;
    const memberCtx = await browser.newContext({ storageState: STORAGE_FILE.member });
    try {
      const memberPage = await memberCtx.newPage();
      await openFromList(memberPage, id, 'sondage');
      await memberPage.getByTestId(`cousinade-poll-vote-yes-${dateId}`).click();
      await expect(memberPage.getByTestId(`cousinade-poll-count-yes-${dateId}`)).toContainText('1');
    } finally {
      await memberCtx.close();
    }

    // L'organisateur retient la date et le lieu, puis confirme
    await page.getByTestId(`cousinade-poll-choose-button-${dateId}`).click();
    await page.getByTestId(`cousinade-poll-choose-button-${placeId}`).click();
    await page.getByTestId('cousinade-confirm-button').click();
    await page.getByTestId('cousinade-confirm-button-confirm').click();
    await expect.poll(async () => (await getCousinade(readUsers().admin.token, id)).status).toBe('confirmed');
  });

  test('3. réponse « oui » en un tap, puis proche enfant avec régime, totaux corrects', async ({ page }) => {
    const cousinade = track(await createConfirmedCousinade(`E2E Cousinade proches ${Date.now()}`));
    const member = readUsers().member;

    await openFromList(page, cousinade.id);
    await page.getByTestId('cousinade-answer-yes-button').click();
    await expect(page.getByTestId('cousinade-add-relatives-button')).toBeVisible();

    await page.getByTestId('cousinade-add-relatives-button').click();
    await page.getByTestId('cousinade-relatives-guest-input').fill('Léo');
    await page.getByTestId('cousinade-relatives-guest-child-input').check();
    await page.getByTestId('cousinade-relatives-guest-add-button').click();
    await page.getByTestId('cousinade-relatives-submit-button').click();
    await expect(page.getByTestId('cousinade-relatives-modal')).toBeHidden();

    const leoId = attendeeIdOf(await getCousinade(member.token, cousinade.id), { guestName: 'Léo' });
    await page.getByTestId('cousinade-tile-presents').click();
    await page.getByTestId(`cousinade-attendee-edit-button-${leoId}`).click();
    await page.getByTestId('cousinade-attendee-form-diet-input').fill('sans gluten');
    await page.getByTestId('cousinade-attendee-form-submit-button').click();

    await expect(page.getByTestId(`cousinade-diet-${leoId}`)).toContainText('sans gluten');
    await expect(page.getByTestId('cousinade-attendees-total-adults')).toContainText('1');
    await expect(page.getByTestId('cousinade-attendees-total-children')).toContainText('1');
  });

  test('4. apporter : « Je m\'en occupe », retirer, article complet', async ({ page }) => {
    const cousinade = track(await createConfirmedCousinade(`E2E Cousinade apporter ${Date.now()}`));
    const admin = readUsers().admin;
    await apiCall(admin.token, 'POST', `/cousinades/${cousinade.id}/items`, { label: 'Tarte aux pommes', category: 'sweet', quantity: 1 });
    const itemId = (await getCousinade(admin.token, cousinade.id)).items[0].id;

    await openFromList(page, cousinade.id, 'apporter');
    await page.getByTestId(`cousinade-item-claim-button-${itemId}`).click();
    await expect(page.getByTestId(`cousinade-item-status-${itemId}`)).toContainText('Complet');
    await expect(page.getByTestId(`cousinade-item-unclaim-button-${itemId}`)).toBeVisible();

    await page.getByTestId(`cousinade-item-unclaim-button-${itemId}`).click();
    await expect(page.getByTestId(`cousinade-item-claim-button-${itemId}`)).toBeVisible();
  });

  test('5. trajet : proposer, monter ; plein => 409 ; passer à « non » libère la place', async ({ page, browser }) => {
    const cousinade = track(await createConfirmedCousinade(`E2E Cousinade trajet ${Date.now()}`));
    const { admin, member, member2 } = readUsers();
    for (const u of [admin, member, member2]) {
      await answerCousinade(u.token, cousinade.id, { member_id: u.memberId, status: 'yes' });
    }
    const detail = await getCousinade(admin.token, cousinade.id);
    const member2Attendee = attendeeIdOf(detail, { memberId: member2.memberId });
    const adminAttendee = attendeeIdOf(detail, { memberId: admin.memberId });

    // Le membre (conducteur) propose un trajet d'une place
    const driverCtx = await browser.newContext({ storageState: STORAGE_FILE.member });
    try {
      const driverPage = await driverCtx.newPage();
      await openFromList(driverPage, cousinade.id, 'trajets');
      await driverPage.getByTestId('cousinade-rides-add-button').click();
      await driverPage.getByTestId('cousinade-ride-form-place-input').fill('Rennes');
      await driverPage.getByTestId('cousinade-ride-form-date-input').fill(parisDate(30));
      // Seulement une place : 3 par défaut, on descend à 1 (le conducteur n'est pas compté)
      await driverPage.getByTestId('cousinade-ride-form-seats-minus-button').click();
      await driverPage.getByTestId('cousinade-ride-form-seats-minus-button').click();
      await driverPage.getByTestId('cousinade-ride-form-submit-button').click();
      await expect(driverPage.getByTestId('cousinade-ride-form-modal')).toBeHidden();
    } finally {
      await driverCtx.close();
    }
    const rideId = (await getCousinade(admin.token, cousinade.id)).rides[0].id;

    // Un autre membre monte : la voiture est complète
    const member2Ctx = await browser.newContext({ storageState: STORAGE_FILE.member2 });
    try {
      const page2 = await member2Ctx.newPage();
      await openFromList(page2, cousinade.id, 'trajets');
      await page2.getByTestId(`cousinade-ride-${rideId}-add-${member2Attendee}`).click();
      await expect(page2.getByTestId(`cousinade-ride-seats-${rideId}`)).toContainText('Voiture complète');
    } finally {
      await member2Ctx.close();
    }

    // Une place de plus demandée par l'API : 409 CAPACITY_FULL
    const full = await apiRaw(admin.token, 'PUT', `/cousinades/${cousinade.id}/rides/${rideId}/passengers/${adminAttendee}`);
    expect(full.status).toBe(409);
    expect(full.text).toContain('CAPACITY_FULL');

    // Le passager passe à « non » : la place est libérée
    await answerCousinade(member2.token, cousinade.id, { member_id: member2.memberId, status: 'no' });
    await expect.poll(async () => (await getCousinade(admin.token, cousinade.id)).rides[0].passenger_ids.length).toBe(0);
    const freed = await apiRaw(admin.token, 'PUT', `/cousinades/${cousinade.id}/rides/${rideId}/passengers/${adminAttendee}`);
    expect(freed.status).toBe(200);
  });

  test('6a. couchage : créer un lieu avec capacité', async ({ page }) => {
    const cousinade = track(await createConfirmedCousinade(`E2E Cousinade couchage ${Date.now()}`));
    await openFromList(page, cousinade.id, 'couchages');
    await page.getByTestId('cousinade-lodgings-add-button').click();
    await page.getByTestId('cousinade-lodging-form-name-input').fill('Gîte du lac');
    await page.getByTestId('cousinade-lodging-form-capacity-input').fill('4');
    await page.getByTestId('cousinade-lodging-form-submit-button').click();
    await expect(page.getByTestId('cousinade-lodging-form-modal')).toBeHidden();
    const lodging = (await getCousinade(readUsers().admin.token, cousinade.id)).lodgings[0];
    await expect(page.getByTestId(`cousinade-lodging-${lodging.id}`)).toContainText('Gîte du lac');
  });

  test('6b. tâche : créée et assignée, cochée par l\'assigné', async ({ page, browser }) => {
    const cousinade = track(await createConfirmedCousinade(`E2E Cousinade tâche ${Date.now()}`));
    const { admin, member } = readUsers();
    await openFromList(page, cousinade.id, 'taches');
    await page.getByTestId('cousinade-tasks-add-button').click();
    await page.getByTestId('cousinade-task-form-title-input').fill('Acheter le pain');
    await page.getByTestId('cousinade-task-form-assignee-input').selectOption(member.memberId);
    await page.getByTestId('cousinade-task-form-submit-button').click();
    await expect(page.getByTestId('cousinade-task-form-modal')).toBeHidden();
    const taskId = (await getCousinade(admin.token, cousinade.id)).tasks[0].id;

    const memberCtx = await browser.newContext({ storageState: STORAGE_FILE.member });
    try {
      const memberPage = await memberCtx.newPage();
      await openFromList(memberPage, cousinade.id, 'taches');
      await memberPage.getByTestId(`cousinade-task-toggle-${taskId}`).click();
      await expect(memberPage.getByTestId(`cousinade-task-toggle-${taskId}`)).toHaveAttribute('aria-checked', 'true');
    } finally {
      await memberCtx.close();
    }
  });

  test('6c. programme : entrée ajoutée et visible', async ({ page }) => {
    const cousinade = track(await createConfirmedCousinade(`E2E Cousinade programme ${Date.now()}`));
    await openFromList(page, cousinade.id, 'programme');
    await page.getByTestId('cousinade-program-add-button').click();
    await page.getByTestId('cousinade-program-form-title-input').fill('Pique-nique');
    await page.getByTestId('cousinade-program-form-day-input').fill(parisDate(30));
    await page.getByTestId('cousinade-program-form-start-input').fill('12:30');
    await page.getByTestId('cousinade-program-form-submit-button').click();
    await expect(page.getByTestId('cousinade-program-list')).toContainText('Pique-nique');
  });

  test('7. budget : parts (demi-part, enfant entier), montants et soldes exacts, « Marquer comme remboursé »', async ({ page, browser }) => {
    const cousinade = track(await createConfirmedCousinade(`E2E Cousinade budget ${Date.now()}`));
    const { admin, member } = readUsers();
    await answerCousinade(admin.token, cousinade.id, { member_id: admin.memberId, status: 'yes' });
    await answerCousinade(admin.token, cousinade.id, { guest_name: 'Emma', status: 'yes', is_child: true, share: 1 });
    await answerCousinade(member.token, cousinade.id, { member_id: member.memberId, status: 'yes' });

    // Le membre passe à une demi-part depuis l'interface (sa fiche dans « Qui vient ? »)
    const memberCtx = await browser.newContext({ storageState: STORAGE_FILE.member });
    try {
      const memberPage = await memberCtx.newPage();
      await openFromList(memberPage, cousinade.id, 'presents');
      const memberAttendee = attendeeIdOf(await getCousinade(member.token, cousinade.id), { memberId: member.memberId });
      await memberPage.getByTestId(`cousinade-attendee-edit-button-${memberAttendee}`).click();
      await memberPage.getByTestId('cousinade-attendee-form-share-0.5').click();
      await memberPage.getByTestId('cousinade-attendee-form-submit-button').click();
      await expect(memberPage.getByTestId('cousinade-attendee-form-modal')).toBeHidden();
    } finally {
      await memberCtx.close();
    }

    // Dépense de 60,50 € payée par l'organisateur, puis contrôle de l'API.
    // Parts : organisateur 1 + Emma (enfant, portée par l'organisatrice) 1 + membre 0,5 = 2,5 parts.
    // Part entière = 6050 × 2 / 5 = 2420 ; organisateur 4840, membre 1210 (exacts).
    await openFromList(page, cousinade.id, 'budget');
    await page.getByTestId('cousinade-budget-add-button').click();
    await page.getByTestId('cousinade-expense-form-label-input').fill('Courses');
    await page.getByTestId('cousinade-expense-form-amount-input').fill('60,50');
    await page.getByTestId('cousinade-expense-form-submit-button').click();
    await expect(page.getByTestId('cousinade-expense-form-modal')).toBeHidden();

    const budget = (await getCousinade(admin.token, cousinade.id)).budget;
    expect(budget.total_cents).toBe(6050);
    expect(budget.total_shares).toBe(2.5);
    expect(budget.full_share_cents).toBe(2420);
    const balanceOf = (id: string) => budget.balances.find((b) => b.member.id === id)!;
    expect(balanceOf(admin.memberId).balance_cents).toBe(1210);
    expect(balanceOf(member.memberId).share_cents).toBe(1210);
    expect(balanceOf(member.memberId).balance_cents).toBe(-1210);
    await expect(page.getByTestId('cousinade-budget-total')).toContainText('60,50');
    await expect(page.getByTestId('cousinade-budget-share')).toContainText('24,20');
    await expect(page.getByTestId('cousinade-budget-share')).toContainText('2,5 parts');

    // Le membre voit son solde et le virement à faire
    const memberCtx2 = await browser.newContext({ storageState: STORAGE_FILE.member });
    try {
      const memberPage = await memberCtx2.newPage();
      await openFromList(memberPage, cousinade.id, 'budget');
      await expect(memberPage.getByTestId('cousinade-budget-my-balance')).toContainText('12,10');
    } finally {
      await memberCtx2.close();
    }

    // L'organisateur marque le remboursement (bouton à double tap)
    const transfer = page.locator('[data-testid^="cousinade-budget-transfer-"]').first();
    await expect(transfer).toContainText('12,10');
    await page.locator('[data-testid^="cousinade-budget-reimburse-button-"]').first().click();
    await page.locator('[data-testid^="cousinade-budget-reimburse-button-"][data-testid$="-confirm"]').click();
    await expect(page.locator('[data-testid^="cousinade-budget-transfer-"]')).toHaveCount(0);
  });

  test('7b. une part des frais hors 0 / 0,5 / 1 est refusée (400)', async () => {
    const cousinade = track(await createConfirmedCousinade(`E2E Cousinade part invalide ${Date.now()}`));
    const { member } = readUsers();
    const res = await apiRaw(member.token, 'PUT', `/cousinades/${cousinade.id}/attendees`, {
      attendees: [{ member_id: member.memberId, status: 'yes', share: 0.7 }],
    });
    expect(res.status).toBe(400);
  });
});

test.describe('Cousinade : phases et droits', () => {
  test.use({ storageState: STORAGE_FILE.admin });

  test('8a. phase live : bloc Jour J et pointage', async ({ browser }) => {
    const cousinade = track(
      await createConfirmedCousinade(`E2E Cousinade live ${Date.now()}`, { start_date: parisDate(-1), end_date: parisDate(1) }),
    );
    const member = readUsers().member;
    await answerCousinade(member.token, cousinade.id, { member_id: member.memberId, status: 'yes' });
    const attendeeId = attendeeIdOf(await getCousinade(member.token, cousinade.id), { memberId: member.memberId });

    const memberCtx = await browser.newContext({ storageState: STORAGE_FILE.member });
    try {
      const page = await memberCtx.newPage();
      await openFromList(page, cousinade.id);
      await expect(page.getByTestId('cousinade-day-block')).toBeVisible();
      await page.getByTestId(`cousinade-day-arrival-button-${attendeeId}`).click();
      await expect(page.getByTestId('cousinade-day-arrived')).toContainText('1');
    } finally {
      await memberCtx.close();
    }
  });

  test('8b. phase passée : réponse fermée (409 CLOSED), comptes ouverts', async ({ page }) => {
    const cousinade = track(
      await createConfirmedCousinade(`E2E Cousinade passée ${Date.now()}`, { start_date: parisDate(-10), end_date: parisDate(-9) }),
    );
    const member = readUsers().member;
    const res = await apiRaw(member.token, 'PUT', `/cousinades/${cousinade.id}/attendees`, {
      attendees: [{ member_id: member.memberId, status: 'yes' }],
    });
    expect(res.status).toBe(409);
    expect(res.text).toContain('CLOSED');

    await openFromList(page, cousinade.id);
    await expect(page.getByTestId('cousinade-past-budget-link')).toBeVisible();
    await page.getByTestId('cousinade-past-budget-link').click();
    await expect(page.getByTestId('cousinade-budget-add-button')).toBeEnabled();
  });

  test('8d. planning aux dates dépassées : phase passée, réponse refusée (409 CLOSED)', async () => {
    const { admin, member } = readUsers();
    const cousinade = track(
      await createCousinade(admin.token, cousinadeInput(`E2E Cousinade non confirmée passée ${Date.now()}`, { start_date: parisDate(-10), end_date: parisDate(-9) })),
    );
    expect((await getCousinade(admin.token, cousinade.id)).phase).toBe('past');
    const res = await apiRaw(member.token, 'PUT', `/cousinades/${cousinade.id}/attendees`, {
      attendees: [{ member_id: member.memberId, status: 'yes' }],
    });
    expect(res.status).toBe(409);
    expect(res.text).toContain('CLOSED');
  });

  test('8c. annulée : bannière, écriture refusée', async ({ page }) => {
    const cousinade = track(await createConfirmedCousinade(`E2E Cousinade annulée ${Date.now()}`));
    const admin = readUsers().admin;
    await setCousinadeStatus(admin.token, cousinade.id, 'cancelled');

    await openFromList(page, cousinade.id);
    await expect(page.getByTestId('cousinade-cancelled-banner')).toBeVisible();
    const res = await apiRaw(readUsers().member.token, 'PUT', `/cousinades/${cousinade.id}/attendees`, {
      attendees: [{ member_id: readUsers().member.memberId, status: 'yes' }],
    });
    expect(res.status).toBe(409);
    expect(res.text).toContain('CLOSED');
  });

  test('9. droits : un non-organisateur ne voit pas la gestion et reçoit 403 ; sous-ressource d\'une autre cousinade = 404', async ({ browser }) => {
    const mine = track(await createConfirmedCousinade(`E2E Cousinade droits ${Date.now()}`));
    const other = track(await createConfirmedCousinade(`E2E Cousinade autre ${Date.now()}`));
    const { admin, member } = readUsers();
    await apiCall(admin.token, 'POST', `/cousinades/${other.id}/tasks`, { title: 'Tâche de l\'autre', assignee_id: null });
    const otherTaskId = (await getCousinade(admin.token, other.id)).tasks[0].id;

    // Côté UI, en tant que membre (non organisateur)
    const memberCtx = await browser.newContext({ storageState: STORAGE_FILE.member });
    try {
      const memberPage = await memberCtx.newPage();
      await openFromList(memberPage, mine.id);
      await expect(memberPage.getByTestId('cousinade-manage-block')).toHaveCount(0);
    } finally {
      await memberCtx.close();
    }

    // Côté API
    const forbidden = await apiRaw(member.token, 'POST', `/cousinades/${mine.id}/tasks`, { title: 'Pas le droit', assignee_id: null });
    expect(forbidden.status).toBe(403);
    const crossed = await apiRaw(admin.token, 'PATCH', `/cousinades/${mine.id}/tasks/${otherTaskId}`, { done: true });
    expect(crossed.status).toBe(404);
  });

  test('10. calendrier : la cousinade confirmée apparaît', async ({ page }) => {
    const cousinade = track(
      await createConfirmedCousinade(`E2E Cousinade agenda ${Date.now()}`, { start_date: parisDate(1), end_date: parisDate(2) }),
    );
    // ?date= : le lendemain peut être absent de la grille du mois courant.
    await page.goto(`/calendrier?date=${parisDate(1)}`);
    await page.getByTestId(`calendar-day-${parisDate(1)}`).click();
    await expect(page.getByTestId(`calendar-cousinade-${cousinade.id}`)).toBeVisible();
  });
});
