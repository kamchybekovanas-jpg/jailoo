-- "Continue with Google": accounts may have no password; Google's stable user id is stored.
ALTER TABLE customers ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE customers ADD COLUMN google_sub text;
CREATE UNIQUE INDEX customers_google_sub_key ON customers (google_sub) WHERE google_sub IS NOT NULL;
