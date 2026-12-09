-- E-mail confirmation and password reset for customer accounts.
ALTER TABLE customers ADD COLUMN email_verified_at timestamptz;

CREATE TABLE customer_tokens (
  id           text PRIMARY KEY,               -- sha256 of the token in the link
  customer_id  integer NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  purpose      text NOT NULL CHECK (purpose IN ('verify', 'reset')),
  expires_at   timestamptz NOT NULL,
  used_at      timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX customer_tokens_customer_idx ON customer_tokens (customer_id, purpose);
