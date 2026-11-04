-- Simplified release for the course demo: no legal pages and no consent checkbox.
ALTER TABLE enquiries ALTER COLUMN consent_at DROP NOT NULL;
DELETE FROM translations WHERE entity = 'page' AND entity_id IN (SELECT id FROM pages WHERE key IN ('privacy', 'terms', 'cookies'));
DELETE FROM entity_versions WHERE entity = 'page' AND entity_id IN (SELECT id FROM pages WHERE key IN ('privacy', 'terms', 'cookies'));
DELETE FROM pages WHERE key IN ('privacy', 'terms', 'cookies');
