// Public JSON API under /api/v1 (§12 "API contract").
import { validate } from '../../public/js/shared/validate.js';
import { quoteSchema } from '../../public/js/shared/schemas.js';
import { quote } from '../lib/pricing.js';
import { t, formatUsd, formatKgs, formatDate } from '../lib/i18n.js';
import { tr, trList } from '../services/i18n-content.js';
import { getCatalogue } from '../services/catalogue.js';
import { getSettings } from '../services/settings.js';
import { submitEnquiry, EnquiryRejected } from '../services/enquiries.js';
import { filterTours } from '../web/pages.js';
import { errorMessage } from '../web/enquiry-form.js';
import { config, LANGS } from '../config.js';
import { mediaUrl } from '../web/ui.js';

const langOf = (ctx) => (LANGS.includes(ctx.query.lang) ? ctx.query.lang : 'en');
const money = (cents) => (cents === null || cents === undefined ? null : { amount_cents: cents, currency: 'USD' });

function imageOut(m, lang) {
  if (!m) return null;
  const jpg = (m.variants || []).filter((v) => v.format === 'jpg').sort((a, b) => a.w - b.w);
  return { url: jpg.length ? `${config.publicBaseUrl}${mediaUrl((jpg.find((v) => v.w >= 960) || jpg[jpg.length - 1]).key)}` : null, alt: tr(m.i18n, lang, 'alt'), credit: m.credit };
}

function tourSummary(x, lang) {
  return {
    slug: x.slug,
    code: x.code,
    title: tr(x.i18n, lang, 'title'),
    summary: tr(x.i18n, lang, 'summary'),
    region: x.region ? { slug: x.region.slug, name: tr(x.region.i18n, lang, 'name') } : null,
    duration_days: x.duration_days,
    difficulty: x.difficulty,
    max_altitude_m: x.max_altitude_m,
    group_max: x.group_max,
    season_months: x.season_months,
    activities: x.activities,
    from_price: money(x.from_price_cents),
    url: `${config.publicBaseUrl}/${lang}/tours/${x.slug}`,
    image: imageOut(x.hero, lang),
  };
}

export function quoteDisplay(est, lang, settings) {
  if (est.custom_quote) {
    return { label: t(lang, 'pricing.custom_quote', { n: est.custom_quote_over }), note: t(lang, 'pricing.custom_quote_text'), disclaimer: t(lang, 'pricing.disclaimer') };
  }
  return {
    label: t(lang, 'plan.estimate_label'),
    basis: est.basis === 'from' ? t(lang, 'plan.estimate_from') : '',
    total: formatUsd(lang, est.total_cents),
    per_person: t(lang, 'plan.estimate_pp', { price: formatUsd(lang, est.per_person_cents), n: est.travellers }),
    singles: est.singles ? t(lang, 'plan.estimate_singles', { price: formatUsd(lang, est.single_supplement_cents), n: est.singles }) : null,
    tier: t(lang, 'plan.estimate_tier', { season: t(lang, `season.${est.tier.season}`), min: est.tier.min_pax, max: est.tier.max_pax }),
    kgs: est.kgs && settings.show_kgs ? `${formatKgs(lang, est.kgs.total)} · ${t(lang, 'plan.kgs_note', { date: formatDate(lang, est.kgs.rate_date) })}` : null,
    disclaimer: t(lang, 'pricing.disclaimer'),
  };
}

export function registerPublicApi(router, { limiter }) {
  router.get('/api/v1/tours', async (ctx) => {
    const lang = langOf(ctx);
    const cat = await getCatalogue();
    const list = filterTours(cat.tours, { region: ctx.query.region, month: ctx.query.month, difficulty: ctx.query.difficulty, duration: ctx.query.duration, activity: ctx.query.activity, sort: ctx.query.sort });
    ctx.header('cache-control', 'public, max-age=0, s-maxage=30');
    ctx.json(200, { items: list.map((x) => tourSummary(x, lang)), next_cursor: null });
  });

  router.get('/api/v1/tours/:slug', async (ctx) => {
    const lang = langOf(ctx);
    const cat = await getCatalogue();
    const x = cat.toursBySlug.get(ctx.params.slug);
    if (!x) return ctx.problem(404, 'Not Found', 'No published tour with this slug');
    ctx.header('cache-control', 'public, max-age=0, s-maxage=30');
    ctx.json(200, {
      ...tourSummary(x, lang),
      start_point: tr(x.i18n, lang, 'start_point'),
      overview: tr(x.i18n, lang, 'overview'),
      highlights: trList(x.i18n, lang, 'highlights'),
      included: trList(x.i18n, lang, 'included'),
      excluded: trList(x.i18n, lang, 'excluded'),
      permit_required: x.permit_required,
      permit_lead_days: x.permit_lead_days,
      itinerary: x.days.map((d) => ({ day: d.day_no, title: tr(d.i18n, lang, 'title'), description: tr(d.i18n, lang, 'description'), distance_km: d.distance_km, ascent_m: d.ascent_m, overnight: d.overnight, meals: d.meals ? d.meals.split(',') : [] })),
      price_tiers: x.tiers.map((r) => ({ season: r.season, min_pax: r.min_pax, max_pax: r.max_pax, price: money(r.price_usd_cents), valid_from: r.valid_from, valid_to: r.valid_to })),
      supplements: x.supplements.map((s) => ({ type: s.type, label: tr(s.i18n, lang, 'label'), price: money(s.price_usd_cents), unit: s.unit })),
      departures: x.departures.map((d) => ({ id: d.id, start_date: d.start_date, end_date: d.end_date, status: d.status, seats_left: d.seats_left, price_override: money(d.price_override_usd_cents) })),
    });
  });

  router.get('/api/v1/quote', async (ctx) => {
    const rl = limiter.hit(`quote:${ctx.ip}`, 60, 60_000);
    if (!rl.allowed) {
      ctx.header('retry-after', String(Math.ceil((rl.resetAt - Date.now()) / 1000)));
      return ctx.problem(429, 'Too Many Requests');
    }
    const lang = langOf(ctx);
    const { valid, errors, value } = validate(quoteSchema, ctx.query);
    if (!valid) return ctx.problem(422, 'Unprocessable Content', 'Invalid quote parameters', { errors: errors.map((e) => ({ ...e, message: errorMessage(lang, e) })) });
    const cat = await getCatalogue();
    const tour = cat.toursBySlug.get(value.tour);
    if (!tour) return ctx.problem(404, 'Not Found', 'No published tour with this slug');
    const settings = await getSettings();
    const est = quote(tour, { travellers: value.travellers, singles: value.singles || 0, departureId: value.departure, month: value.month }, { kgsRate: settings.show_kgs ? Number(settings.kgs_rate) : null, kgsRateDate: settings.kgs_rate_date });
    ctx.header('cache-control', 'no-store');
    ctx.json(200, { ...est, disclaimer: t(lang, 'pricing.disclaimer'), display: quoteDisplay(est, lang, settings) });
  });

  router.post('/api/v1/enquiries', async (ctx) => {
    const rl = limiter.hit(`enquiry:${ctx.ip}`, 5, 10 * 60_000);
    if (!rl.allowed) {
      ctx.header('retry-after', String(Math.ceil((rl.resetAt - Date.now()) / 1000)));
      return ctx.problem(429, 'Too Many Requests', 'Rate limit: 5 enquiries per 10 minutes');
    }
    const body = await ctx.body({ limit: 32 * 1024 });
    if (!body || typeof body !== 'object' || Buffer.isBuffer(body)) return ctx.problem(415, 'Unsupported Media Type');
    const lang = LANGS.includes(body.lang) ? body.lang : langOf(ctx);
    try {
      const r = await submitEnquiry(body, {
        ip: ctx.ip,
        idempotencyKey: ctx.headers['idempotency-key'] || body.idempotency_key,
        lang,
        turnstileToken: body['cf-turnstile-response'],
        referrer: ctx.headers.referer,
        customerId: ctx.state.customer?.id,
      });
      ctx.header('location', `/api/v1/enquiries/${r.reference}`);
      ctx.json(r.created ? 201 : 200, {
        reference: r.reference,
        created: r.created,
        thank_you_url: `/${lang}/plan-your-trip/thank-you?ref=${r.reference}&type=${encodeURIComponent(body.type || 'tour')}${body.tour && /^[a-z0-9-]{1,80}$/.test(body.tour) ? `&tour=${body.tour}` : ''}`,
      });
    } catch (err) {
      if (err instanceof EnquiryRejected) {
        return ctx.problem(422, 'Unprocessable Content', err.reason, { reason: err.reason, errors: err.errors.map((e) => ({ ...e, message: errorMessage(lang, e) })) });
      }
      throw err;
    }
  });
}
