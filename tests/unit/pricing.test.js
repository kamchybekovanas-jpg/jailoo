import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quote, fromPriceCents, tierForPax, kgsFromCents, seasonForMonth } from '../../src/lib/pricing.js';

const tour = {
  slug: 'ala-kul-pass-trek',
  peak_months: [7, 8],
  tiers: [
    { season: 'peak', min_pax: 2, max_pax: 3, price_usd_cents: 118000, valid_from: '2026-01-01', valid_to: '2030-12-31' },
    { season: 'peak', min_pax: 4, max_pax: 6, price_usd_cents: 96000, valid_from: '2026-01-01', valid_to: '2030-12-31' },
    { season: 'peak', min_pax: 7, max_pax: 12, price_usd_cents: 89000, valid_from: '2026-01-01', valid_to: '2030-12-31' },
    { season: 'shoulder', min_pax: 2, max_pax: 12, price_usd_cents: 80000, valid_from: '2026-01-01', valid_to: '2030-12-31' },
  ],
  supplements: [{ type: 'single_room', price_usd_cents: 12000, unit: 'per_person' }],
  departures: [
    { id: 1, start_date: '2027-07-14', end_date: '2027-07-20', status: 'open', price_override_usd_cents: null },
    { id: 2, start_date: '2027-08-14', end_date: '2027-08-20', status: 'open', price_override_usd_cents: 100000 },
    { id: 3, start_date: '2027-09-10', end_date: '2027-09-16', status: 'open', price_override_usd_cents: null },
  ],
};

test('worked example §9: peak, 4 travellers, 1 single room = USD 3,960', () => {
  const q = quote(tour, { travellers: 4, singles: 1, departureId: 1 });
  assert.equal(q.total_cents, 396000);
  assert.equal(q.per_person_cents, 96000);
  assert.equal(q.basis, 'estimate');
  assert.equal(q.season, 'peak');
});

test('no date chosen → peak tier labelled "from" (rule 1)', () => {
  const q = quote(tour, { travellers: 4, singles: 1 });
  assert.equal(q.basis, 'from');
  assert.equal(q.total_cents, 396000);
});

test('tier boundaries: 1 → smallest tier, 12 → 7–12, 13–20 → custom quote (PRC-04)', () => {
  assert.equal(quote(tour, { travellers: 1 }).tier.min_pax, 2);
  assert.equal(quote(tour, { travellers: 3 }).per_person_cents, 118000);
  assert.equal(quote(tour, { travellers: 12 }).per_person_cents, 89000);
  for (const n of [13, 17, 20]) {
    const q = quote(tour, { travellers: n });
    assert.equal(q.custom_quote, true);
    assert.equal(q.total_cents, null);
    assert.equal(q.custom_quote_over, 12);
  }
});

test('departure price override replaces the tier price (rule 3)', () => {
  const q = quote(tour, { travellers: 2, departureId: 2 });
  assert.equal(q.per_person_cents, 100000);
  assert.equal(q.price_override, true);
});

test('shoulder season selected from the departure month', () => {
  assert.equal(seasonForMonth(tour, 9), 'shoulder');
  const q = quote(tour, { travellers: 2, departureId: 3 });
  assert.equal(q.season, 'shoulder');
  assert.equal(q.per_person_cents, 80000);
  const m = quote(tour, { travellers: 2, month: '2027-07' });
  assert.equal(m.season, 'peak');
});

test('"from" price is the lowest tier valid today (rule 4)', () => {
  assert.equal(fromPriceCents(tour, '2027-01-01'), 80000);
  const expired = { tiers: [{ season: 'peak', min_pax: 1, max_pax: 2, price_usd_cents: 50000, valid_to: '2020-01-01' }, { season: 'peak', min_pax: 3, max_pax: 4, price_usd_cents: 70000, valid_to: '2099-01-01' }] };
  assert.equal(fromPriceCents(expired, '2027-01-01'), 70000);
});

test('KGS display rounds to the nearest 100 (rule 6)', () => {
  assert.equal(kgsFromCents(396000, 87.45), 346300);
  assert.equal(kgsFromCents(100, 87.45), 100);
  assert.equal(kgsFromCents(100, 0), null);
  const q = quote(tour, { travellers: 4, singles: 1 }, { kgsRate: 87.45, kgsRateDate: '2026-11-04' });
  assert.deepEqual(q.kgs, { total: 346300, rate: 87.45, rate_date: '2026-11-04' });
});

test('tierForPax handles gaps by using the next tier up', () => {
  const tiers = [{ min_pax: 1, max_pax: 2, price_usd_cents: 1 }, { min_pax: 5, max_pax: 8, price_usd_cents: 2 }];
  assert.equal(tierForPax(tiers, 3).min_pax, 5);
  assert.equal(tierForPax(tiers, 9), null);
});
