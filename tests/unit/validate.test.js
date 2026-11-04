import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate } from '../../public/js/shared/validate.js';
import { enquirySchema, quoteSchema } from '../../public/js/shared/schemas.js';

const ok = { type: 'tour', name: 'Anna Keller', email: 'anna@example.com', travellers: '4', single_rooms: '1', consent: 'true' };

test('a valid enquiry passes and is coerced', () => {
  const r = validate(enquirySchema, ok);
  assert.equal(r.valid, true, JSON.stringify(r.errors));
  assert.equal(r.value.travellers, 4);
  assert.equal(r.value.consent, true);
});

test('consent must be ticked', () => {
  const r = validate(enquirySchema, { ...ok, consent: '' });
  assert.deepEqual(r.errors.map((e) => [e.field, e.keyword]), [['consent', 'const']]);
});

test('required fields and form-order errors', () => {
  const r = validate(enquirySchema, { type: 'tour', consent: 'true' });
  assert.deepEqual(r.errors.map((e) => e.field), ['name', 'email', 'travellers']);
});

test('travellers 1–20 integers only; singles ≤ travellers', () => {
  for (const v of ['0', '21', '2.5', 'x']) assert.equal(validate(enquirySchema, { ...ok, travellers: v }).valid, false, v);
  assert.equal(validate(enquirySchema, { ...ok, travellers: '20', single_rooms: '0' }).valid, true);
  assert.equal(validate(enquirySchema, { ...ok, travellers: '2', single_rooms: '3' }).errors[0].keyword, 'maxField');
});

test('travellers only required for tour and experience enquiries', () => {
  const { travellers, single_rooms, ...rest } = ok;
  assert.equal(validate(enquirySchema, { ...rest, type: 'partner' }).valid, true);
  assert.equal(validate(enquirySchema, { ...rest, type: 'general' }).valid, true);
  assert.equal(validate(enquirySchema, { ...rest, type: 'experience' }).valid, false);
});

test('phone must be international, email must be valid, message ≤ 2000', () => {
  assert.equal(validate(enquirySchema, { ...ok, phone: '+49 151 2345 6789' }).valid, true);
  assert.equal(validate(enquirySchema, { ...ok, phone: '0555 123 456' }).errors[0].params.format, 'phone');
  assert.equal(validate(enquirySchema, { ...ok, email: 'not-an-email' }).errors[0].keyword, 'format');
  assert.equal(validate(enquirySchema, { ...ok, message: 'x'.repeat(2001) }).errors[0].keyword, 'maxLength');
  assert.equal(validate(enquirySchema, { ...ok, message: 'ж'.repeat(2000) }).valid, true);
});

test('quote schema rejects 0, 21 and 2.5 travellers (AT-05)', () => {
  for (const v of ['0', '21', '2.5']) assert.equal(validate(quoteSchema, { tour: 'a', travellers: v }).valid, false);
  assert.equal(validate(quoteSchema, { tour: 'a', travellers: '13' }).valid, true);
});
