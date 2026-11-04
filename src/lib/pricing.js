// Pricing engine (§9). Pure functions over a published tour snapshot, so the card,
// the tour page and the estimate always read the same numbers (PRC-01).
//
//   Estimate = P_tier(n, s) × n + S_single × r + Σ other supplements
//
// All money is integer US cents. Amounts shown to people are whole dollars.

export const DISCLAIMER_KEY = 'pricing.disclaimer';

const isoToday = () => new Date().toISOString().slice(0, 10);

function validOn(tier, date) {
  return (!tier.valid_from || tier.valid_from <= date) && (!tier.valid_to || tier.valid_to >= date);
}

export function seasonForMonth(tour, month) {
  return (tour.peak_months || []).includes(month) ? 'peak' : 'shoulder';
}

/** Tiers usable on `date` for `season`, falling back sensibly when data is incomplete. */
export function tiersFor(tour, season, date) {
  const all = tour.tiers || [];
  const pick = (pred) => all.filter(pred).sort((a, b) => a.min_pax - b.min_pax);
  let list = pick((t) => t.season === season && validOn(t, date));
  if (!list.length) list = pick((t) => t.season === season && validOn(t, isoToday()));
  if (!list.length) list = pick((t) => t.season === 'peak' && validOn(t, date));
  if (!list.length) list = pick((t) => t.season === season);
  if (!list.length) list = pick((t) => t.season === 'peak');
  if (!list.length) list = pick(() => true);
  return list;
}

/** The tier for n travellers, or null when n exceeds the largest tier (custom quote). */
export function tierForPax(tiers, n) {
  if (!tiers.length) return null;
  const max = Math.max(...tiers.map((t) => t.max_pax));
  if (n > max) return null;
  const exact = tiers.find((t) => n >= t.min_pax && n <= t.max_pax);
  if (exact) return exact;
  // Fewer travellers than the smallest tier (e.g. a solo traveller): smallest-group price.
  if (n < tiers[0].min_pax) return tiers[0];
  // A gap between tiers: use the next tier up.
  return tiers.find((t) => t.min_pax >= n) || null;
}

export function largestTierPax(tour) {
  const tiers = tour.tiers || [];
  return tiers.length ? Math.max(...tiers.map((t) => t.max_pax)) : 0;
}

/** Lowest published tier price valid today, for "from USD X / person" (§9 rule 4). */
export function fromPriceCents(tour, today = isoToday()) {
  const tiers = (tour.tiers || []).filter((t) => validOn(t, today));
  const list = tiers.length ? tiers : tour.tiers || [];
  if (!list.length) return null;
  return Math.min(...list.map((t) => t.price_usd_cents));
}

export function kgsFromCents(cents, rate) {
  if (!rate || !(rate > 0)) return null;
  return Math.round(((cents / 100) * rate) / 100) * 100;
}

/**
 * Compute an estimate.
 * @param {object} tour published snapshot (tiers, supplements, departures, peak_months)
 * @param {object} input { travellers, singles, departureId, month: 'YYYY-MM' }
 * @param {object} opts { kgsRate, kgsRateDate, today }
 */
export function quote(tour, input, opts = {}) {
  const n = input.travellers;
  const r = input.singles || 0;
  const today = opts.today || isoToday();

  let departure = null;
  if (input.departureId) {
    departure = (tour.departures || []).find((d) => d.id === Number(input.departureId) && d.status !== 'cancelled') || null;
  }

  let basis = 'estimate';
  let season;
  let date;
  if (departure) {
    date = departure.start_date;
    season = seasonForMonth(tour, Number(date.slice(5, 7)));
  } else if (input.month) {
    date = `${input.month}-01`;
    season = seasonForMonth(tour, Number(input.month.slice(5, 7)));
  } else {
    // No date chosen: peak-season tier, labelled "from" (§9 rule 1).
    basis = 'from';
    season = 'peak';
    date = today;
  }

  const tiers = tiersFor(tour, season, date);
  const tier = tierForPax(tiers, n);
  const largest = tiers.length ? Math.max(...tiers.map((t) => t.max_pax)) : 0;

  const base = {
    tour: tour.slug,
    currency: 'USD',
    travellers: n,
    singles: r,
    season,
    basis,
    departure_id: departure ? departure.id : null,
    month: input.month || (departure ? departure.start_date.slice(0, 7) : null),
    disclaimer_key: DISCLAIMER_KEY,
  };

  if (!tier) {
    return { ...base, custom_quote: true, custom_quote_over: largest, per_person_cents: null, total_cents: null, tier: null };
  }

  let perPerson = tier.price_usd_cents;
  let overridden = false;
  if (departure && departure.price_override_usd_cents != null) {
    perPerson = departure.price_override_usd_cents; // §9 rule 3
    overridden = true;
  }
  const single = (tour.supplements || []).find((s) => s.type === 'single_room');
  const singleCents = single ? single.price_usd_cents : 0;
  // Amounts are whole dollars (§9 rule 5): round each component to dollars, carry cents.
  const roundDollars = (c) => Math.round(c / 100) * 100;
  const singlesTotal = roundDollars(singleCents) * r;
  const total = roundDollars(perPerson) * n + singlesTotal;

  const result = {
    ...base,
    custom_quote: false,
    per_person_cents: roundDollars(perPerson),
    single_supplement_cents: roundDollars(singleCents),
    singles_total_cents: singlesTotal,
    total_cents: total,
    tier: { season: tier.season, min_pax: tier.min_pax, max_pax: tier.max_pax, price_usd_cents: tier.price_usd_cents },
    price_override: overridden,
  };
  const kgs = kgsFromCents(total, opts.kgsRate);
  if (kgs !== null) result.kgs = { total: kgs, rate: opts.kgsRate, rate_date: opts.kgsRateDate || null };
  return result;
}
