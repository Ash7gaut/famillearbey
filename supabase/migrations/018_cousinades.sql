-- Cousinade : organisation d'une rencontre familiale, de l'idée aux comptes
-- (sondage dates/lieux, présences, choses à apporter, covoiturage, couchages,
-- tâches, programme, annonces, dépenses). Métier et API : docs/COUSINADE.md.
-- Les droits (organisateurs, réponses, fermetures) sont portés par les services
-- cousinade*.ts côté backend (clé service-role), pas par des policies RLS :
-- RLS activée sans policy, comme les autres tables. La base garantit les
-- capacités (triggers en fin de fichier).

CREATE TABLE IF NOT EXISTS cousinades (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title             TEXT NOT NULL,
  description       TEXT,
  status            TEXT NOT NULL DEFAULT 'planning',
  start_date        DATE,
  end_date          DATE,
  start_time        TIME,
  place_name        TEXT,
  place_address     TEXT,
  practical_info    TEXT,
  rsvp_deadline     DATE,
  -- Part d'un enfant dans le partage des frais (adulte = 1).
  child_share       NUMERIC(2,1) NOT NULL DEFAULT 0.5,
  whatsapp_group_id UUID REFERENCES whatsapp_groups(id) ON DELETE SET NULL,
  album_id          UUID REFERENCES albums(id) ON DELETE SET NULL,
  cancel_reason     TEXT,
  created_by        UUID REFERENCES family_members(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT cousinades_title_len CHECK (char_length(title) BETWEEN 1 AND 100),
  CONSTRAINT cousinades_description_len CHECK (description IS NULL OR char_length(description) <= 2000),
  CONSTRAINT cousinades_status_value CHECK (status IN ('planning', 'confirmed', 'cancelled')),
  CONSTRAINT cousinades_dates CHECK (end_date IS NULL OR (start_date IS NOT NULL AND end_date >= start_date)),
  CONSTRAINT cousinades_duration CHECK (end_date - start_date <= 30),
  CONSTRAINT cousinades_confirmed_complete CHECK (
    status <> 'confirmed' OR (start_date IS NOT NULL AND end_date IS NOT NULL AND place_name IS NOT NULL)
  ),
  CONSTRAINT cousinades_place_name_len CHECK (place_name IS NULL OR char_length(place_name) <= 150),
  CONSTRAINT cousinades_place_address_len CHECK (place_address IS NULL OR char_length(place_address) <= 300),
  CONSTRAINT cousinades_practical_info_len CHECK (practical_info IS NULL OR char_length(practical_info) <= 2000),
  CONSTRAINT cousinades_cancel_reason_len CHECK (cancel_reason IS NULL OR char_length(cancel_reason) <= 500),
  CONSTRAINT cousinades_child_share_value CHECK (child_share IN (0, 0.5, 1))
);

CREATE INDEX IF NOT EXISTS idx_cousinades_start_date ON cousinades (start_date);
CREATE INDEX IF NOT EXISTS idx_cousinades_created_by ON cousinades (created_by);
CREATE INDEX IF NOT EXISTS idx_cousinades_whatsapp_group ON cousinades (whatsapp_group_id);
CREATE INDEX IF NOT EXISTS idx_cousinades_album ON cousinades (album_id);

CREATE TABLE IF NOT EXISTS cousinade_organizers (
  cousinade_id UUID NOT NULL REFERENCES cousinades(id) ON DELETE CASCADE,
  member_id    UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  PRIMARY KEY (cousinade_id, member_id)
);

CREATE INDEX IF NOT EXISTS idx_cousinade_organizers_member ON cousinade_organizers (member_id);

-- Sondage : options de dates ou de lieux, un vote par membre et par option.
CREATE TABLE IF NOT EXISTS cousinade_poll_options (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  cousinade_id  UUID NOT NULL REFERENCES cousinades(id) ON DELETE CASCADE,
  kind          TEXT NOT NULL,
  start_date    DATE,
  end_date      DATE,
  place_name    TEXT,
  place_address TEXT,
  created_by    UUID REFERENCES family_members(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT cousinade_poll_options_content CHECK (
    (kind = 'date' AND start_date IS NOT NULL AND (end_date IS NULL OR end_date >= start_date))
    OR (kind = 'place' AND place_name IS NOT NULL)
  ),
  CONSTRAINT cousinade_poll_options_duration CHECK (end_date - start_date <= 30),
  CONSTRAINT cousinade_poll_options_place_name_len CHECK (place_name IS NULL OR char_length(place_name) <= 150),
  CONSTRAINT cousinade_poll_options_place_address_len CHECK (place_address IS NULL OR char_length(place_address) <= 300)
);

CREATE INDEX IF NOT EXISTS idx_cousinade_poll_options_cousinade ON cousinade_poll_options (cousinade_id);
CREATE INDEX IF NOT EXISTS idx_cousinade_poll_options_created_by ON cousinade_poll_options (created_by);

CREATE TABLE IF NOT EXISTS cousinade_poll_votes (
  option_id  UUID NOT NULL REFERENCES cousinade_poll_options(id) ON DELETE CASCADE,
  member_id  UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
  value      TEXT NOT NULL CHECK (value IN ('yes', 'maybe', 'no')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  PRIMARY KEY (option_id, member_id)
);

CREATE INDEX IF NOT EXISTS idx_cousinade_poll_votes_member ON cousinade_poll_votes (member_id);

-- Réponses : un membre de l'arbre OU un invité nommé.
CREATE TABLE IF NOT EXISTS cousinade_attendees (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  cousinade_id UUID NOT NULL REFERENCES cousinades(id) ON DELETE CASCADE,
  member_id    UUID REFERENCES family_members(id) ON DELETE CASCADE,
  guest_name   TEXT,
  status       TEXT NOT NULL CHECK (status IN ('yes', 'maybe', 'no')),
  is_child     BOOLEAN NOT NULL DEFAULT FALSE,
  diet         TEXT,
  nights       INTEGER NOT NULL DEFAULT 0 CHECK (nights BETWEEN 0 AND 30),
  note         TEXT,
  responded_by UUID REFERENCES family_members(id) ON DELETE SET NULL,
  arrived_at   TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT cousinade_attendees_identity CHECK ((member_id IS NULL) <> (guest_name IS NULL)),
  CONSTRAINT cousinade_attendees_guest_name_len CHECK (guest_name IS NULL OR char_length(guest_name) BETWEEN 1 AND 100),
  CONSTRAINT cousinade_attendees_diet_len CHECK (diet IS NULL OR char_length(diet) <= 200),
  CONSTRAINT cousinade_attendees_note_len CHECK (note IS NULL OR char_length(note) <= 300),
  CONSTRAINT cousinade_attendees_member_unique UNIQUE (cousinade_id, member_id)
);

CREATE INDEX IF NOT EXISTS idx_cousinade_attendees_member ON cousinade_attendees (member_id);
CREATE INDEX IF NOT EXISTS idx_cousinade_attendees_responded_by ON cousinade_attendees (responded_by);

-- Qui apporte quoi.
CREATE TABLE IF NOT EXISTS cousinade_items (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  cousinade_id UUID NOT NULL REFERENCES cousinades(id) ON DELETE CASCADE,
  label        TEXT NOT NULL CHECK (char_length(label) BETWEEN 1 AND 120),
  category     TEXT NOT NULL DEFAULT 'other' CHECK (category IN ('savory', 'sweet', 'drinks', 'equipment', 'other')),
  quantity     INTEGER NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 99),
  created_by   UUID REFERENCES family_members(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cousinade_items_cousinade ON cousinade_items (cousinade_id);
CREATE INDEX IF NOT EXISTS idx_cousinade_items_created_by ON cousinade_items (created_by);

CREATE TABLE IF NOT EXISTS cousinade_item_claims (
  item_id    UUID NOT NULL REFERENCES cousinade_items(id) ON DELETE CASCADE,
  member_id  UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
  quantity   INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  PRIMARY KEY (item_id, member_id)
);

CREATE INDEX IF NOT EXISTS idx_cousinade_item_claims_member ON cousinade_item_claims (member_id);

-- Covoiturage (seats = places hors conducteur).
CREATE TABLE IF NOT EXISTS cousinade_rides (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  cousinade_id UUID NOT NULL REFERENCES cousinades(id) ON DELETE CASCADE,
  direction    TEXT NOT NULL CHECK (direction IN ('outbound', 'return')),
  driver_id    UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
  -- Aller : lieu de départ ; retour : destination.
  from_place   TEXT NOT NULL CHECK (char_length(from_place) BETWEEN 1 AND 150),
  ride_date    DATE NOT NULL,
  ride_time    TIME,
  seats        INTEGER NOT NULL CHECK (seats BETWEEN 1 AND 8),
  note         TEXT CHECK (note IS NULL OR char_length(note) <= 300),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cousinade_rides_cousinade ON cousinade_rides (cousinade_id);
CREATE INDEX IF NOT EXISTS idx_cousinade_rides_driver ON cousinade_rides (driver_id);

CREATE TABLE IF NOT EXISTS cousinade_ride_passengers (
  ride_id     UUID NOT NULL REFERENCES cousinade_rides(id) ON DELETE CASCADE,
  attendee_id UUID NOT NULL REFERENCES cousinade_attendees(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  PRIMARY KEY (ride_id, attendee_id)
);

CREATE INDEX IF NOT EXISTS idx_cousinade_ride_passengers_attendee ON cousinade_ride_passengers (attendee_id);

-- Couchages : une personne n'occupe qu'un couchage (PK sur attendee_id).
CREATE TABLE IF NOT EXISTS cousinade_lodgings (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  cousinade_id UUID NOT NULL REFERENCES cousinades(id) ON DELETE CASCADE,
  name         TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  capacity     INTEGER NOT NULL CHECK (capacity BETWEEN 1 AND 200),
  address      TEXT CHECK (address IS NULL OR char_length(address) <= 300),
  note         TEXT CHECK (note IS NULL OR char_length(note) <= 500),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cousinade_lodgings_cousinade ON cousinade_lodgings (cousinade_id);

CREATE TABLE IF NOT EXISTS cousinade_lodging_guests (
  attendee_id UUID PRIMARY KEY REFERENCES cousinade_attendees(id) ON DELETE CASCADE,
  lodging_id  UUID NOT NULL REFERENCES cousinade_lodgings(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cousinade_lodging_guests_lodging ON cousinade_lodging_guests (lodging_id);

CREATE TABLE IF NOT EXISTS cousinade_tasks (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  cousinade_id UUID NOT NULL REFERENCES cousinades(id) ON DELETE CASCADE,
  title        TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 150),
  due_date     DATE,
  assignee_id  UUID REFERENCES family_members(id) ON DELETE SET NULL,
  done_at      TIMESTAMPTZ,
  created_by   UUID REFERENCES family_members(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cousinade_tasks_cousinade ON cousinade_tasks (cousinade_id);
CREATE INDEX IF NOT EXISTS idx_cousinade_tasks_assignee ON cousinade_tasks (assignee_id);
CREATE INDEX IF NOT EXISTS idx_cousinade_tasks_created_by ON cousinade_tasks (created_by);

CREATE TABLE IF NOT EXISTS cousinade_program (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  cousinade_id UUID NOT NULL REFERENCES cousinades(id) ON DELETE CASCADE,
  day          DATE NOT NULL,
  start_time   TIME NOT NULL,
  end_time     TIME,
  title        TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  place        TEXT CHECK (place IS NULL OR char_length(place) <= 150),
  description  TEXT CHECK (description IS NULL OR char_length(description) <= 500),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cousinade_program_cousinade ON cousinade_program (cousinade_id);

CREATE TABLE IF NOT EXISTS cousinade_announcements (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  cousinade_id UUID NOT NULL REFERENCES cousinades(id) ON DELETE CASCADE,
  body         TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  author_id    UUID REFERENCES family_members(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cousinade_announcements_cousinade ON cousinade_announcements (cousinade_id);
CREATE INDEX IF NOT EXISTS idx_cousinade_announcements_author ON cousinade_announcements (author_id);

-- Dépenses et remboursements, montants en centimes.
CREATE TABLE IF NOT EXISTS cousinade_expenses (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  cousinade_id UUID NOT NULL REFERENCES cousinades(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL CHECK (kind IN ('expense', 'reimbursement')),
  label        TEXT NOT NULL CHECK (char_length(label) BETWEEN 1 AND 120),
  amount_cents INTEGER NOT NULL CHECK (amount_cents BETWEEN 1 AND 10000000),
  paid_by      UUID REFERENCES family_members(id) ON DELETE SET NULL,
  paid_to      UUID REFERENCES family_members(id) ON DELETE SET NULL,
  created_by   UUID REFERENCES family_members(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT cousinade_expenses_paid_to CHECK (kind = 'reimbursement' OR paid_to IS NULL)
);

CREATE INDEX IF NOT EXISTS idx_cousinade_expenses_cousinade ON cousinade_expenses (cousinade_id);
CREATE INDEX IF NOT EXISTS idx_cousinade_expenses_paid_by ON cousinade_expenses (paid_by);
CREATE INDEX IF NOT EXISTS idx_cousinade_expenses_paid_to ON cousinade_expenses (paid_to);
CREATE INDEX IF NOT EXISTS idx_cousinade_expenses_created_by ON cousinade_expenses (created_by);

-- updated_at auto (réutilise la fonction créée en 001).
DROP TRIGGER IF EXISTS trg_cousinades_updated ON cousinades;
CREATE TRIGGER trg_cousinades_updated
  BEFORE UPDATE ON cousinades
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ------------------------------------------------------------
-- Capacités. Chaque ajout verrouille la ligne parente (FOR UPDATE) avant de
-- compter : deux demandes simultanées ne peuvent pas prendre la dernière place.
-- Les erreurs CAPACITY_FULL sont traduites en 409 par le backend.
-- ------------------------------------------------------------

-- Présence exigée pour occuper une place. Le verrou sur la réponse empêche un passage à « no »
-- en parallèle et sérialise les déplacements d'une même personne.
CREATE OR REPLACE FUNCTION cousinade_check_attendee(p_attendee UUID, p_cousinade UUID)
RETURNS VOID LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  PERFORM 1 FROM cousinade_attendees
    WHERE id = p_attendee AND cousinade_id = p_cousinade AND status <> 'no'
    FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ATTENDEE_UNAVAILABLE';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION cousinade_ride_passenger_capacity()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_ride cousinade_rides%ROWTYPE;
BEGIN
  SELECT * INTO v_ride FROM cousinade_rides WHERE id = NEW.ride_id FOR UPDATE;
  PERFORM cousinade_check_attendee(NEW.attendee_id, v_ride.cousinade_id);
  IF (SELECT count(*) FROM cousinade_ride_passengers
      WHERE ride_id = NEW.ride_id AND attendee_id <> NEW.attendee_id) >= v_ride.seats THEN
    RAISE EXCEPTION 'CAPACITY_FULL';
  END IF;
  -- Un seul trajet par sens : monter ailleurs déplace (rien n'est retiré si la voiture est pleine).
  DELETE FROM cousinade_ride_passengers p USING cousinade_rides r
    WHERE p.ride_id = r.id AND p.attendee_id = NEW.attendee_id AND r.id <> NEW.ride_id
      AND r.cousinade_id = v_ride.cousinade_id AND r.direction = v_ride.direction;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION cousinade_lodging_guest_capacity()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_lodging cousinade_lodgings%ROWTYPE;
BEGIN
  SELECT * INTO v_lodging FROM cousinade_lodgings WHERE id = NEW.lodging_id FOR UPDATE;
  PERFORM cousinade_check_attendee(NEW.attendee_id, v_lodging.cousinade_id);
  IF (SELECT count(*) FROM cousinade_lodging_guests
      WHERE lodging_id = NEW.lodging_id AND attendee_id <> NEW.attendee_id) >= v_lodging.capacity THEN
    RAISE EXCEPTION 'CAPACITY_FULL';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION cousinade_item_claim_capacity()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_quantity INTEGER;
BEGIN
  SELECT quantity INTO v_quantity FROM cousinade_items WHERE id = NEW.item_id FOR UPDATE;
  IF (SELECT COALESCE(sum(quantity), 0) FROM cousinade_item_claims
      WHERE item_id = NEW.item_id AND member_id <> NEW.member_id) + NEW.quantity > v_quantity THEN
    RAISE EXCEPTION 'CAPACITY_FULL';
  END IF;
  RETURN NEW;
END;
$$;

-- Réduire une capacité sous l'occupé est refusé (la ligne est déjà verrouillée par l'UPDATE).
CREATE OR REPLACE FUNCTION cousinade_capacity_shrink()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_TABLE_NAME = 'cousinade_rides' THEN
    IF NEW.seats < (SELECT count(*) FROM cousinade_ride_passengers WHERE ride_id = NEW.id) THEN
      RAISE EXCEPTION 'CAPACITY_FULL';
    END IF;
  ELSIF TG_TABLE_NAME = 'cousinade_lodgings' THEN
    IF NEW.capacity < (SELECT count(*) FROM cousinade_lodging_guests WHERE lodging_id = NEW.id) THEN
      RAISE EXCEPTION 'CAPACITY_FULL';
    END IF;
  ELSE
    IF NEW.quantity < (SELECT COALESCE(sum(quantity), 0) FROM cousinade_item_claims WHERE item_id = NEW.id) THEN
      RAISE EXCEPTION 'CAPACITY_FULL';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Changer le sens d'un trajet ne doit pas mettre un passager dans deux voitures du même sens.
CREATE OR REPLACE FUNCTION cousinade_ride_direction_check()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.direction <> OLD.direction AND EXISTS (
    SELECT 1 FROM cousinade_ride_passengers mine
      JOIN cousinade_ride_passengers other ON other.attendee_id = mine.attendee_id AND other.ride_id <> NEW.id
      JOIN cousinade_rides r ON r.id = other.ride_id
      WHERE mine.ride_id = NEW.id AND r.cousinade_id = NEW.cousinade_id AND r.direction = NEW.direction
  ) THEN
    RAISE EXCEPTION 'RIDE_CONFLICT';
  END IF;
  RETURN NEW;
END;
$$;

-- Un conducteur qui ne vient plus (réponse « no » ou supprimée) : ses trajets disparaissent.
CREATE OR REPLACE FUNCTION cousinade_drop_driver_rides()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_row cousinade_attendees%ROWTYPE;
BEGIN
  IF TG_OP = 'DELETE' THEN v_row := OLD; ELSE v_row := NEW; END IF;
  DELETE FROM cousinade_rides WHERE cousinade_id = v_row.cousinade_id AND driver_id = v_row.member_id;
  RETURN NULL;
END;
$$;

-- Une personne absente libère sa place (la suppression d'une réponse passe par les CASCADE).
CREATE OR REPLACE FUNCTION cousinade_release_places()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  DELETE FROM cousinade_ride_passengers WHERE attendee_id = NEW.id;
  DELETE FROM cousinade_lodging_guests WHERE attendee_id = NEW.id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cousinade_ride_passengers_capacity ON cousinade_ride_passengers;
CREATE TRIGGER trg_cousinade_ride_passengers_capacity
  BEFORE INSERT OR UPDATE ON cousinade_ride_passengers
  FOR EACH ROW EXECUTE FUNCTION cousinade_ride_passenger_capacity();

DROP TRIGGER IF EXISTS trg_cousinade_lodging_guests_capacity ON cousinade_lodging_guests;
CREATE TRIGGER trg_cousinade_lodging_guests_capacity
  BEFORE INSERT OR UPDATE ON cousinade_lodging_guests
  FOR EACH ROW EXECUTE FUNCTION cousinade_lodging_guest_capacity();

DROP TRIGGER IF EXISTS trg_cousinade_item_claims_capacity ON cousinade_item_claims;
CREATE TRIGGER trg_cousinade_item_claims_capacity
  BEFORE INSERT OR UPDATE ON cousinade_item_claims
  FOR EACH ROW EXECUTE FUNCTION cousinade_item_claim_capacity();

DROP TRIGGER IF EXISTS trg_cousinade_rides_shrink ON cousinade_rides;
CREATE TRIGGER trg_cousinade_rides_shrink
  BEFORE UPDATE OF seats ON cousinade_rides
  FOR EACH ROW EXECUTE FUNCTION cousinade_capacity_shrink();

DROP TRIGGER IF EXISTS trg_cousinade_lodgings_shrink ON cousinade_lodgings;
CREATE TRIGGER trg_cousinade_lodgings_shrink
  BEFORE UPDATE OF capacity ON cousinade_lodgings
  FOR EACH ROW EXECUTE FUNCTION cousinade_capacity_shrink();

DROP TRIGGER IF EXISTS trg_cousinade_items_shrink ON cousinade_items;
CREATE TRIGGER trg_cousinade_items_shrink
  BEFORE UPDATE OF quantity ON cousinade_items
  FOR EACH ROW EXECUTE FUNCTION cousinade_capacity_shrink();

DROP TRIGGER IF EXISTS trg_cousinade_attendees_release ON cousinade_attendees;
CREATE TRIGGER trg_cousinade_attendees_release
  AFTER UPDATE OF status ON cousinade_attendees
  FOR EACH ROW WHEN (NEW.status = 'no') EXECUTE FUNCTION cousinade_release_places();

DROP TRIGGER IF EXISTS trg_cousinade_rides_direction ON cousinade_rides;
CREATE TRIGGER trg_cousinade_rides_direction
  BEFORE UPDATE OF direction ON cousinade_rides
  FOR EACH ROW EXECUTE FUNCTION cousinade_ride_direction_check();

DROP TRIGGER IF EXISTS trg_cousinade_attendees_driver_absent ON cousinade_attendees;
CREATE TRIGGER trg_cousinade_attendees_driver_absent
  AFTER INSERT OR UPDATE OF status ON cousinade_attendees
  FOR EACH ROW WHEN (NEW.status = 'no') EXECUTE FUNCTION cousinade_drop_driver_rides();

DROP TRIGGER IF EXISTS trg_cousinade_attendees_driver_removed ON cousinade_attendees;
CREATE TRIGGER trg_cousinade_attendees_driver_removed
  AFTER DELETE ON cousinade_attendees
  FOR EACH ROW EXECUTE FUNCTION cousinade_drop_driver_rides();

ALTER TABLE cousinades ENABLE ROW LEVEL SECURITY;
ALTER TABLE cousinade_organizers ENABLE ROW LEVEL SECURITY;
ALTER TABLE cousinade_poll_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE cousinade_poll_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE cousinade_attendees ENABLE ROW LEVEL SECURITY;
ALTER TABLE cousinade_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE cousinade_item_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE cousinade_rides ENABLE ROW LEVEL SECURITY;
ALTER TABLE cousinade_ride_passengers ENABLE ROW LEVEL SECURITY;
ALTER TABLE cousinade_lodgings ENABLE ROW LEVEL SECURITY;
ALTER TABLE cousinade_lodging_guests ENABLE ROW LEVEL SECURITY;
ALTER TABLE cousinade_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE cousinade_program ENABLE ROW LEVEL SECURITY;
ALTER TABLE cousinade_announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE cousinade_expenses ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON cousinades, cousinade_organizers, cousinade_poll_options, cousinade_poll_votes,
  cousinade_attendees, cousinade_items, cousinade_item_claims, cousinade_rides,
  cousinade_ride_passengers, cousinade_lodgings, cousinade_lodging_guests, cousinade_tasks,
  cousinade_program, cousinade_announcements, cousinade_expenses
  FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON cousinades, cousinade_organizers, cousinade_poll_options,
  cousinade_poll_votes, cousinade_attendees, cousinade_items, cousinade_item_claims, cousinade_rides,
  cousinade_ride_passengers, cousinade_lodgings, cousinade_lodging_guests, cousinade_tasks,
  cousinade_program, cousinade_announcements, cousinade_expenses
  TO service_role;

REVOKE ALL ON FUNCTION cousinade_check_attendee(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION cousinade_check_attendee(UUID, UUID) TO service_role;
