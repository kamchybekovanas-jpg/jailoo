-- Jailoo R1 schema. Translatable text lives in per-language rows (table `translations`),
-- so adding a fourth language needs no schema change (§9).

CREATE TABLE settings (
  key         text PRIMARY KEY,
  value       jsonb NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  updated_by  integer
);

CREATE TABLE users (
  id               serial PRIMARY KEY,
  email            text NOT NULL,
  name             text NOT NULL DEFAULT '',
  role             text NOT NULL CHECK (role IN ('owner', 'editor', 'coordinator')),
  password_hash    text,
  totp_secret      text,
  totp_enabled     boolean NOT NULL DEFAULT false,
  totp_last_step   bigint,
  failed_attempts  integer NOT NULL DEFAULT 0,
  locked_until     timestamptz,
  disabled         boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now(),
  last_login_at    timestamptz
);
CREATE UNIQUE INDEX users_email_key ON users (lower(email));

CREATE TABLE user_tokens (
  id          serial PRIMARY KEY,
  user_id     integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  purpose     text NOT NULL CHECK (purpose IN ('invite', 'reset')),
  token_hash  text NOT NULL UNIQUE,
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  id            text PRIMARY KEY,               -- sha256 of the cookie token
  user_id       integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  stage         text NOT NULL CHECK (stage IN ('password', 'active')),
  csrf_token    text NOT NULL,
  ip            text,
  user_agent    text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL,           -- absolute expiry (12 h)
  revoked_at    timestamptz
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

CREATE TABLE audit_log (
  id          bigserial PRIMARY KEY,
  user_id     integer REFERENCES users (id) ON DELETE SET NULL,
  user_email  text,
  action      text NOT NULL,
  entity      text,
  entity_id   text,
  diff        jsonb,
  ip          text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_entity_idx ON audit_log (entity, entity_id);
CREATE INDEX audit_log_created_idx ON audit_log (created_at DESC);

CREATE TABLE translations (
  entity     text NOT NULL,
  entity_id  integer NOT NULL,
  lang       text NOT NULL,
  field      text NOT NULL,
  value      text NOT NULL,
  PRIMARY KEY (entity, entity_id, lang, field)
);

CREATE TABLE regions (
  id          serial PRIMARY KEY,
  slug        text NOT NULL UNIQUE,
  lat         numeric,
  lon         numeric,
  sort_order  integer NOT NULL DEFAULT 0
);

CREATE TABLE places (
  id    serial PRIMARY KEY,
  key   text NOT NULL UNIQUE,
  kind  text NOT NULL DEFAULT 'town',
  lat   numeric NOT NULL,
  lon   numeric NOT NULL
);

CREATE TABLE glossary (
  id    serial PRIMARY KEY,
  key   text NOT NULL UNIQUE,
  note  text
);

CREATE TABLE media (
  id              serial PRIMARY KEY,
  storage_key     text NOT NULL UNIQUE,
  original_name   text,
  mime            text NOT NULL,
  width           integer,
  height          integer,
  bytes           integer,
  variants        jsonb NOT NULL DEFAULT '[]',
  credit          text NOT NULL DEFAULT '',
  licence         text NOT NULL DEFAULT '',
  licence_expiry  date,
  is_placeholder  boolean NOT NULL DEFAULT false,
  created_by      integer REFERENCES users (id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tours (
  id                       serial PRIMARY KEY,
  code                     text UNIQUE,
  slug                     text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  status                   text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  region_id                integer REFERENCES regions (id),
  duration_days            integer NOT NULL DEFAULT 1 CHECK (duration_days BETWEEN 1 AND 60),
  difficulty               text NOT NULL DEFAULT 'moderate' CHECK (difficulty IN ('easy', 'moderate', 'challenging', 'strenuous')),
  max_altitude_m           integer,
  group_max                integer NOT NULL DEFAULT 12,
  season_months            integer[] NOT NULL DEFAULT '{}',
  peak_months              integer[] NOT NULL DEFAULT '{7,8}',
  activities               text[] NOT NULL DEFAULT '{}',
  permit_required          boolean NOT NULL DEFAULT false,
  permit_lead_days         integer,
  hero_media_id            integer REFERENCES media (id) ON DELETE SET NULL,
  gallery_media_ids        integer[] NOT NULL DEFAULT '{}',
  route_places             text[] NOT NULL DEFAULT '{}',
  sort_order               integer NOT NULL DEFAULT 100,
  featured                 boolean NOT NULL DEFAULT false,
  published_data           jsonb,
  published_at             timestamptz,
  has_unpublished_changes  boolean NOT NULL DEFAULT true,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE itinerary_days (
  id           serial PRIMARY KEY,
  tour_id      integer NOT NULL REFERENCES tours (id) ON DELETE CASCADE,
  day_no       integer NOT NULL,
  distance_km  numeric,
  ascent_m     integer,
  overnight    text CHECK (overnight IN ('yurt', 'guesthouse', 'tent', 'hotel')),
  meals        text NOT NULL DEFAULT '',
  UNIQUE (tour_id, day_no)
);

CREATE TABLE price_tiers (
  id                serial PRIMARY KEY,
  tour_id           integer NOT NULL REFERENCES tours (id) ON DELETE CASCADE,
  season            text NOT NULL CHECK (season IN ('peak', 'shoulder')),
  min_pax           integer NOT NULL CHECK (min_pax >= 1),
  max_pax           integer NOT NULL,
  price_usd_cents   integer NOT NULL CHECK (price_usd_cents >= 0),
  valid_from        date,
  valid_to          date,
  CHECK (max_pax >= min_pax)
);

CREATE TABLE supplements (
  id               serial PRIMARY KEY,
  tour_id          integer NOT NULL REFERENCES tours (id) ON DELETE CASCADE,
  type             text NOT NULL CHECK (type IN ('single_room', 'private_transfer', 'extra_horse')),
  price_usd_cents  integer NOT NULL CHECK (price_usd_cents >= 0),
  unit             text NOT NULL DEFAULT 'per_person' CHECK (unit IN ('per_person', 'per_group', 'per_day', 'per_room'))
);

CREATE TABLE departures (
  id                        serial PRIMARY KEY,
  tour_id                   integer NOT NULL REFERENCES tours (id) ON DELETE CASCADE,
  start_date                date NOT NULL,
  end_date                  date NOT NULL,
  seats_total               integer NOT NULL DEFAULT 12,
  seats_held                integer NOT NULL DEFAULT 0,
  status                    text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'guaranteed', 'full', 'cancelled')),
  price_override_usd_cents  integer,
  CHECK (end_date >= start_date)
);

CREATE TABLE experiences (
  id                       serial PRIMARY KEY,
  slug                     text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  status                   text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  region_id                integer REFERENCES regions (id),
  duration_minutes         integer,
  from_price_usd_cents     integer,
  addable_to_tours         integer[] NOT NULL DEFAULT '{}',
  media_id                 integer REFERENCES media (id) ON DELETE SET NULL,
  icon                     text NOT NULL DEFAULT 'mountain',
  sort_order               integer NOT NULL DEFAULT 100,
  published_data           jsonb,
  published_at             timestamptz,
  has_unpublished_changes  boolean NOT NULL DEFAULT true,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE testimonials (
  id              serial PRIMARY KEY,
  status          text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  source          text NOT NULL DEFAULT 'direct',
  author_name     text NOT NULL,
  author_country  text NOT NULL DEFAULT '',
  rating          integer CHECK (rating BETWEEN 1 AND 5),
  review_date     date,
  tour_id         integer REFERENCES tours (id) ON DELETE SET NULL,
  sort_order      integer NOT NULL DEFAULT 100,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE faq_items (
  id          serial PRIMARY KEY,
  status      text NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  group_key   text NOT NULL CHECK (group_key IN ('visas', 'season', 'altitude', 'payment', 'cancellation', 'safety')),
  sort_order  integer NOT NULL DEFAULT 100,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE pages (
  id                       serial PRIMARY KEY,
  key                      text NOT NULL UNIQUE,
  status                   text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  version                  text,
  effective_date           date,
  published_data           jsonb,
  published_at             timestamptz,
  has_unpublished_changes  boolean NOT NULL DEFAULT true,
  updated_at               timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE entity_versions (
  id          bigserial PRIMARY KEY,
  entity      text NOT NULL,
  entity_id   integer NOT NULL,
  data        jsonb NOT NULL,
  note        text,
  created_by  integer REFERENCES users (id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX entity_versions_idx ON entity_versions (entity, entity_id, created_at DESC);

CREATE TABLE reference_counters (
  year  integer PRIMARY KEY,
  last  integer NOT NULL
);

CREATE TABLE enquiries (
  id                 bigserial PRIMARY KEY,
  reference          text NOT NULL UNIQUE,
  type               text NOT NULL CHECK (type IN ('tour', 'experience', 'partner', 'general')),
  status             text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'proposal_sent', 'won', 'lost', 'spam')),
  lost_reason        text,
  name               text NOT NULL,
  email              text NOT NULL,
  phone              text,
  tour_id            integer REFERENCES tours (id) ON DELETE SET NULL,
  departure_id       integer REFERENCES departures (id) ON DELETE SET NULL,
  experience_id      integer REFERENCES experiences (id) ON DELETE SET NULL,
  preferred_month    text,
  travellers         integer,
  single_rooms       integer,
  message            text,
  language           text NOT NULL,
  consent_at         timestamptz NOT NULL,
  policy_version     text,
  estimate_snapshot  jsonb,
  utm                jsonb NOT NULL DEFAULT '{}',
  referrer           text,
  turnstile_status   text,
  idempotency_key    text,
  ip_hash            text,
  assignee_id        integer REFERENCES users (id) ON DELETE SET NULL,
  last_contact_at    timestamptz NOT NULL DEFAULT now(),
  anonymised_at      timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX enquiries_idempotency_key ON enquiries (idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX enquiries_status_idx ON enquiries (status, created_at DESC);
CREATE INDEX enquiries_created_idx ON enquiries (created_at DESC);
CREATE INDEX enquiries_email_idx ON enquiries (lower(email));

CREATE TABLE enquiry_events (
  id          bigserial PRIMARY KEY,
  enquiry_id  bigint NOT NULL REFERENCES enquiries (id) ON DELETE CASCADE,
  type        text NOT NULL,
  payload     jsonb NOT NULL DEFAULT '{}',
  user_id     integer REFERENCES users (id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX enquiry_events_enquiry_idx ON enquiry_events (enquiry_id, created_at);

CREATE TABLE outbox_jobs (
  id            bigserial PRIMARY KEY,
  enquiry_id    bigint REFERENCES enquiries (id) ON DELETE CASCADE,
  kind          text NOT NULL CHECK (kind IN ('telegram', 'staff_email', 'ack_email', 'owner_alert', 'user_email')),
  payload       jsonb NOT NULL DEFAULT '{}',
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'done', 'dead')),
  attempts      integer NOT NULL DEFAULT 0,
  run_at        timestamptz NOT NULL DEFAULT now(),
  locked_until  timestamptz,
  last_error    text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  done_at       timestamptz
);
CREATE INDEX outbox_jobs_due_idx ON outbox_jobs (run_at) WHERE status IN ('pending', 'processing');

CREATE TABLE ops_state (
  key         text PRIMARY KEY,
  value       jsonb NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);
