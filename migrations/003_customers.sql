-- Customer (traveller) accounts: registration, sign-in and "My enquiries".
CREATE TABLE customers (
  id               serial PRIMARY KEY,
  email            text NOT NULL,
  name             text NOT NULL,
  phone            text,
  password_hash    text NOT NULL,
  language         text NOT NULL DEFAULT 'en',
  failed_attempts  integer NOT NULL DEFAULT 0,
  locked_until     timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  last_login_at    timestamptz
);
CREATE UNIQUE INDEX customers_email_key ON customers (lower(email));

CREATE TABLE customer_sessions (
  id            text PRIMARY KEY,               -- sha256 of the cookie token
  customer_id   integer NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  csrf_token    text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL,
  revoked_at    timestamptz
);
CREATE INDEX customer_sessions_customer_idx ON customer_sessions (customer_id);

ALTER TABLE enquiries ADD COLUMN customer_id integer REFERENCES customers (id) ON DELETE SET NULL;
CREATE INDEX enquiries_customer_idx ON enquiries (customer_id, created_at DESC);
