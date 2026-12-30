# Module Cousinade — métier et plan d'implantation

Organiser une cousinade de l'idée jusqu'aux comptes d'après-fête. Placé avant Secret Santa dans la navigation (`/cousinade`).

## Métier

| Étape | Questions | Réponse du module |
|-------|-----------|-------------------|
| Idée | Quand ? Où ? | Sondage dates / lieux (oui, si besoin, non), l'organisateur retient une option |
| Préparation | Qui vient ? | Réponses pour soi, ses proches sans compte et des invités ; enfants, régimes, nuits |
| | Qui apporte quoi ? | Liste avec quantités, « Je m'en occupe » |
| | Comment venir ? | Covoiturage aller / retour, places restantes |
| | Où dormir ? | Couchages avec capacité |
| | Qui fait quoi ? | Tâches assignées, échéance |
| | Combien ça coûte ? | Dépenses, partage, remboursements |
| Jour J | Que se passe-t-il ? | Programme « maintenant / ensuite », pointage des arrivées, itinéraire, téléphone des organisateurs, annonces |
| Après | Et ensuite ? | Album photo lié, solde des comptes |

### Phases

`status` stocké : `planning` | `confirmed` | `cancelled`. `phase` calculée (jour courant Europe/Paris) :
`cancelled` si annulée ; `past` si `end_date` (ou `start_date` sans `end_date`) < aujourd'hui, confirmée ou non ; `planning` si non confirmée ; `live` si aujourd'hui est entre `start_date` et `end_date` ; sinon `confirmed`.
Confirmer exige date de début, date de fin et lieu. Modifier une cousinade confirmée ne peut pas vider ces champs.

### Droits

- Tout utilisateur connecté voit toutes les cousinades et peut en créer une.
- **Organisateurs** (créateur + co-organisateurs) et admins : fiche, statut, sondage (options, choix), programme, annonces, couchages, tâches, pointage, réponses de tout le monde, et modération de tout contenu. Le créateur reste toujours organisateur. Suppression : créateur ou admin.
- **Tout utilisateur** : voter ; répondre pour lui, pour un membre qui n'a pas répondu lui-même, ou pour un invité ; ajouter un besoin et s'en occuper ; proposer un trajet, y monter ; prendre un couchage ; cocher une tâche qui lui est assignée, prendre une tâche libre ; ajouter une dépense. Il modifie/supprime ce qu'il a créé.
- Quelqu'un qui a répondu lui-même (`responded_by = member_id`) : seuls lui et les organisateurs modifient sa réponse.
- Cousinade annulée : lecture seule, sauf budget (acomptes à rembourser), réactivation et suppression. Cousinade passée : réponses, votes, trajets et couchages fermés (409 `CLOSED`), sauf pour les organisateurs ; budget et album restent ouverts.
- Date limite de réponse : indicative (affichée, non bloquante).
- Précisions : la réponse d'un invité n'est modifiable que par `responded_by` ou un organisateur ; une réponse n'est supprimable que par la personne, `responded_by` ou un organisateur ; `responded_by` reste le premier répondant, sauf si la personne répond elle-même, ou si l'un de ses parents (arbre) enregistre la réponse d'un enfant : le parent devient alors `responded_by` et porte sa part, même après un pré-remplissage par un organisateur ; création et suppression de tâches réservées aux organisateurs, l'assigné peut rendre la sienne ; le conducteur ne peut pas être passager de son trajet ; un seul trajet par sens et par personne (monter dans un autre = déplacement, l'ancienne place est gardée si le nouveau est plein) ; les trajets d'un conducteur dont la réponse passe à `no` ou est supprimée sont supprimés ; une cousinade ou une option de dates couvre au plus 30 jours d'écart.

### Partage des frais

Montants en centimes entiers. Chaque personne présente (`yes`) pèse sa `share` : 0 (aucune), 0.5 (demie) ou 1 (entière, défaut), qu’elle soit adulte ou enfant. `full_share_cents` = montant d’une part entière, `total_shares` = somme des parts. Un adulte membre de l'arbre porte sa part ; un enfant ou un invité est porté par `responded_by`. Solde = payé + remboursements versés − part − remboursements reçus. Arrondi au plus fort reste (la somme des soldes vaut 0). `transfers` = virements minimaux conseillés (glouton : plus gros débiteur vers plus gros créancier). Aucune part (personne de présent, ou tous à 0) : pas de partage, `transfers` vide.

## Données — `supabase/migrations/018_cousinades.sql`

RLS activée sans policy + `REVOKE ALL … FROM PUBLIC, anon, authenticated` (comme 016) ; index sur les clés étrangères ; CHECK de longueurs et valeurs ; FK `cousinade_id` en CASCADE.

- `cousinades` : title(100), description(2000), status, start_date, end_date, start_time, place_name(150), place_address(300), practical_info(2000), rsvp_deadline, whatsapp_group_id (SET NULL), album_id (SET NULL), cancel_reason(500), created_by, timestamps
- `cousinade_organizers` (cousinade_id, member_id)
- `cousinade_poll_options` : kind `date|place`, start_date, end_date, place_name, place_address, created_by ; `cousinade_poll_votes` (option_id, member_id, value `yes|maybe|no`)
- `cousinade_attendees` : member_id **ou** guest_name(100), status `yes|maybe|no`, is_child, diet(200), nights (0–30), note(300), responded_by, arrived_at, share (0, 0.5 ou 1 ; défaut 1) ; unique (cousinade_id, member_id)
- `cousinade_items` : label(120), category `savory|sweet|drinks|equipment|other`, quantity (1–99), created_by ; `cousinade_item_claims` (item_id, member_id, quantity)
- `cousinade_rides` : direction `outbound|return`, driver_id, from_place(150) (aller : départ ; retour : destination), ride_date, ride_time, seats (1–8, hors conducteur), note(300) ; `cousinade_ride_passengers` (ride_id, attendee_id)
- `cousinade_lodgings` : name(120), capacity (1–200), address(300), note(500) ; `cousinade_lodging_guests` (lodging_id, attendee_id, unique par attendee)
- `cousinade_tasks` : title(150), due_date, assignee_id, done_at, created_by
- `cousinade_program` : day, start_time, end_time, title(120), place(150), description(500)
- `cousinade_announcements` : body(1000), author_id, created_at
- `cousinade_expenses` : kind `expense|reimbursement`, label(120), amount_cents (1–10 000 000), paid_by, paid_to (remboursement), created_by, created_at

Capacités (trajets, couchages, quantités) garanties par triggers qui verrouillent la ligne parente (`FOR UPDATE`) et lèvent `CAPACITY_FULL` → 409.

## API — `/api/v1/cousinades` (connexion requise)

Réponse `{ data }`. **Toute écriture renvoie le `CousinadeDetail` à jour** (sauf `DELETE /:id` → 204). Dates `YYYY-MM-DD`, heures `HH:MM`. Erreurs : 400 `VALIDATION_ERROR`, 403 `FORBIDDEN`, 404 `NOT_FOUND`, 409 `CLOSED` / `CAPACITY_FULL`.

| Méthode | Route | Corps |
|---|---|---|
| GET | `/` | → `CousinadeSummary[]` |
| POST | `/` | champs de la fiche + `organizer_ids?` |
| GET / PATCH / DELETE | `/:id` | champs de la fiche (partiel), `organizer_ids?`, `whatsapp_group_id?`, `album_id?` |
| PUT | `/:id/status` | `{ status, cancel_reason? }` |
| POST, DELETE | `/:id/poll-options[/:optionId]` | `{ kind, start_date?, end_date?, place_name?, place_address? }` |
| PUT | `/:id/poll-options/:optionId/vote` | `{ value }` (`null` = retirer) |
| POST | `/:id/poll-options/:optionId/choose` | copie l'option dans la fiche |
| PUT | `/:id/attendees` | `{ attendees: [{ id?, member_id?, guest_name?, status, is_child?, diet?, nights?, note?, share? }] }` (création ou mise à jour en lot ; `share` absent = inchangée, 1 à la création) |
| DELETE | `/:id/attendees/:attendeeId` | |
| PUT | `/:id/attendees/:attendeeId/arrival` | `{ arrived }` (organisateurs, ou soi / ses proches) |
| POST, PATCH, DELETE | `/:id/items[/:itemId]` | `{ label, category, quantity }` |
| PUT | `/:id/items/:itemId/claim` | `{ quantity }` (0 = retirer) |
| POST, PATCH, DELETE | `/:id/rides[/:rideId]` | `{ direction, from_place, ride_date, ride_time, seats, note }` |
| PUT, DELETE | `/:id/rides/:rideId/passengers/:attendeeId` | |
| POST, PATCH, DELETE | `/:id/lodgings[/:lodgingId]` | `{ name, capacity, address, note }` |
| PUT, DELETE | `/:id/lodgings/:lodgingId/guests/:attendeeId` | changer de couchage = déplacement |
| POST, PATCH, DELETE | `/:id/tasks[/:taskId]` | `{ title, due_date, assignee_id, done? }` |
| POST, PATCH, DELETE | `/:id/program[/:entryId]` | `{ day, start_time, end_time, title, place, description }` |
| POST, DELETE | `/:id/announcements[/:announcementId]` | `{ body }` |
| POST, DELETE | `/:id/expenses[/:expenseId]` | `{ kind, label, amount_cents, paid_by?, paid_to? }` |

`GET /calendar?from=&to=` renvoie en plus `cousinades: { id, title, status, start_date, end_date, place_name }[]` (datées, non annulées).

### Types partagés (identiques back et front, `types/cousinade.ts`)

```ts
type CousinadePhase = 'planning' | 'confirmed' | 'live' | 'past' | 'cancelled';
type Answer = 'yes' | 'maybe' | 'no';
interface PersonRef { id: string; first_name: string; last_name: string; photo_url: string | null }

interface CousinadeBase {
  id: string; title: string; description: string | null;
  status: 'planning' | 'confirmed' | 'cancelled'; phase: CousinadePhase;
  start_date: string | null; end_date: string | null; start_time: string | null;
  place_name: string | null; place_address: string | null;
  created_by: string | null;
}
interface CousinadeSummary extends CousinadeBase {
  yes_count: number; my_status: Answer | null; can_manage: boolean;
}
interface CousinadeDetail extends CousinadeBase {
  practical_info: string | null; rsvp_deadline: string | null; cancel_reason: string | null;
  whatsapp_group_id: string | null; album_id: string | null;
  can_manage: boolean; can_delete: boolean;
  organizers: (PersonRef & { phone: string | null })[];
  poll_options: PollOption[]; attendees: Attendee[]; items: Item[]; rides: Ride[];
  lodgings: Lodging[]; tasks: Task[]; program: ProgramEntry[]; announcements: Announcement[];
  expenses: Expense[]; budget: Budget;
}
interface PollOption { id: string; kind: 'date' | 'place'; start_date: string | null; end_date: string | null;
  place_name: string | null; place_address: string | null; votes: { member: PersonRef; value: Answer }[]; my_vote: Answer | null }
interface Attendee { id: string; member: PersonRef | null; guest_name: string | null; status: Answer; is_child: boolean;
  diet: string | null; nights: number; note: string | null; responded_by: PersonRef | null; arrived_at: string | null; share: number; can_edit: boolean }
interface Item { id: string; label: string; category: 'savory' | 'sweet' | 'drinks' | 'equipment' | 'other'; quantity: number;
  claimed: number; claims: { member: PersonRef; quantity: number }[]; my_quantity: number; can_edit: boolean }
interface Ride { id: string; direction: 'outbound' | 'return'; driver: PersonRef; from_place: string; ride_date: string;
  ride_time: string | null; seats: number; note: string | null; passenger_ids: string[]; can_edit: boolean }   // attendee ids
interface Lodging { id: string; name: string; capacity: number; address: string | null; note: string | null; guest_ids: string[] } // attendee ids
interface Task { id: string; title: string; due_date: string | null; assignee: PersonRef | null; done: boolean; can_edit: boolean; can_toggle: boolean }
interface ProgramEntry { id: string; day: string; start_time: string; end_time: string | null; title: string; place: string | null; description: string | null }
interface Announcement { id: string; body: string; author: PersonRef | null; created_at: string }
interface Expense { id: string; kind: 'expense' | 'reimbursement'; label: string; amount_cents: number;
  paid_by: PersonRef | null; paid_to: PersonRef | null; created_at: string; can_edit: boolean }
interface Budget { total_cents: number; adults: number; children: number; full_share_cents: number; total_shares: number;
  balances: { member: PersonRef; paid_cents: number; share_cents: number; balance_cents: number }[];
  transfers: { from: PersonRef; to: PersonRef; amount_cents: number }[] }
```

## Interface (mobile d'abord)

- `/cousinade` : prochaine cousinade en grand (compte à rebours, ma réponse), à venir, passées, bouton créer.
- `/cousinade/:id` : accueil. En-tête (titre, phase, dates, lieu, Itinéraire, Ajouter à l'agenda `.ics`, Partager), bloc « À faire pour toi » (répondre, voter, mes tâches, ce que j'apporte), dernière annonce, tuiles vers les rubriques avec leur résumé. En phase `live` : le bloc Jour J (maintenant / ensuite, arrivés, téléphones) passe en premier ; en `past` : album et comptes en premier.
- `/cousinade/:id/:section` : `sondage`, `presents`, `apporter`, `programme`, `trajets`, `couchages`, `taches`, `budget`, `annonces`.

## Découpage

1. Migration 018 + revue base (`supabase-expert`)
2. Backend : types, `cousinadeService` (découpé par domaine), `cousinadeBudget` (pur), contrôleur, routes, calendrier
3. Frontend : store, pages, composants `components/cousinade/`, navigation, calendrier
4. Tests e2e `e2e/cousinade.spec.ts`, captures mobiles
5. Documentation

## Hors périmètre

Notifications automatiques (push retiré de l'appli : relance par « Partager »), paiement en ligne, accès des invités sans compte.
