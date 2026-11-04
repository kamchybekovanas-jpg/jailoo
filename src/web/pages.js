// Public pages (§7). Every page exists at /{lang}/{slug} and is server-rendered.
import { html, raw, paragraphs, lines } from '../lib/html.js';
import { markdown } from '../lib/markdown.js';
import { t, formatUsd, formatDate, formatDateRange, formatNumber, monthName, seasonLabel, formatKgs } from '../lib/i18n.js';
import { tr, trList } from '../services/i18n-content.js';
import { config } from '../config.js';
import { page, breadcrumbs, breadcrumbJsonLd } from './layout.js';
import { icon, picture, tourCard, factStrip, schematicMap, priceFrom, tourUrl, stars, assetUrl, mediaUrl } from './ui.js';
import { enquiryForm } from './enquiry-form.js';
import { fromPriceCents, kgsFromCents } from '../lib/pricing.js';

const pc = (cat, key, lang, field) => tr(cat.pages[key]?.i18n, lang, field);

function orgJsonLd(settings) {
  return {
    '@context': 'https://schema.org',
    '@type': 'TravelAgency',
    name: 'Jailoo',
    url: `${config.publicBaseUrl}/`,
    logo: `${config.publicBaseUrl}${assetUrl('/img/logo.png')}`,
    email: settings.contact_email,
    telephone: settings.phone,
    address: { '@type': 'PostalAddress', addressLocality: 'Bishkek', addressCountry: 'KG', streetAddress: settings.address },
    areaServed: 'Kyrgyzstan',
    sameAs: [settings.instagram_url].filter((u) => u && /instagram\.com\/.+/.test(u)),
  };
}

function ogImageFor(media) {
  if (!media) return null;
  const jpg = (media.variants || []).filter((v) => v.format === 'jpg').sort((a, b) => a.w - b.w);
  const best = jpg.find((v) => v.w >= 1200) || jpg[jpg.length - 1];
  return best ? `${config.publicBaseUrl}${mediaUrl(best.key)}` : null;
}

// ------------------------------------------------------------------ home

export function homePage({ ctx, lang, cat, settings }) {
  const P = (f) => pc(cat, 'home', lang, f);
  const featured = cat.tours.filter((x) => x.featured).slice(0, 4);
  const signature = [...featured, ...cat.tours.filter((x) => !x.featured)].slice(0, 4);
  const hero = signature[0]?.hero || cat.tours[0]?.hero;
  const reviews = cat.testimonials.slice(0, 3);
  const proofs = [
    ['users', P('proof_1_title'), P('proof_1_text')],
    ['pin', P('proof_2_title'), P('proof_2_text')],
    ['shield', P('proof_3_title'), P('proof_3_text')],
  ];
  const body = html`
  <section class="hero">
    <div class="hero__media">${picture(hero, lang, { sizes: '100vw', eager: true })}</div>
    <div class="hero__inner wrap">
      <p class="label hero__kicker">${t(lang, 'brand.descriptor')}</p>
      <h1 class="display">${P('hero_title')}</h1>
      <p class="hero__lead">${P('hero_lead')}</p>
      <p><a class="btn btn--primary btn--lg" href="/${lang}/tours">${t(lang, 'common.explore_tours')} ${icon('arrow', { size: 20 })}</a></p>
    </div>
    ${hero && tr(hero.i18n, lang, 'caption') ? html`<p class="hero__caption small">${tr(hero.i18n, lang, 'caption')}${hero.is_placeholder ? html` · ${t(lang, 'common.placeholder_image')}` : ''}</p>` : ''}
  </section>

  <section class="section wrap" aria-labelledby="h-tours">
    <div class="section__head">
      <h2 id="h-tours" class="h1">${P('tours_title')}</h2>
      <p class="lead">${P('tours_lead')}</p>
    </div>
    <div class="cards">${signature.map((x) => tourCard(x, lang))}</div>
    <p class="section__next"><a class="link-arrow" href="/${lang}/tours">${t(lang, 'home.see_all_tours')} ${icon('arrow', { size: 18 })}</a></p>
  </section>

  <section class="section section--dark" aria-labelledby="h-proof">
    <div class="wrap">
      <p class="label">${t(lang, 'home.proof_label')}</p>
      <h2 id="h-proof" class="h1">${P('proof_title')}</h2>
      <div class="proofs">
        ${proofs.map(([ic, title, text]) => html`<div class="proof">${icon(ic, { size: 32 })}<h3 class="h3">${title}</h3><p>${text}</p></div>`)}
      </div>
      <p class="section__next"><a class="btn btn--light" href="/${lang}/about">${t(lang, 'nav.about')} ${icon('arrow', { size: 18 })}</a></p>
    </div>
  </section>

  <section class="section wrap" aria-labelledby="h-exp">
    <div class="section__head">
      <h2 id="h-exp" class="h1">${P('experiences_title')}</h2>
      <p class="lead">${P('experiences_lead')}</p>
    </div>
    <ul class="exp-strip">
      ${cat.experiences.map(
        (x) => html`<li><a class="exp-chip" href="/${lang}/experiences#${x.slug}">${icon(x.icon)}<span>${tr(x.i18n, lang, 'title')}</span></a></li>`,
      )}
    </ul>
    <p class="section__next"><a class="link-arrow" href="/${lang}/experiences">${t(lang, 'home.see_all_experiences')} ${icon('arrow', { size: 18 })}</a></p>
  </section>

  <section class="section section--tint" aria-labelledby="h-map">
    <div class="wrap map-section">
      <div>
        <h2 id="h-map" class="h1">${P('map_title')}</h2>
        <p class="lead">${P('map_lead')}</p>
        <ul class="region-list">
          ${cat.regions.map((r) => {
            const n = cat.tours.filter((x) => x.region?.slug === r.slug).length;
            return n
              ? html`<li><a href="/${lang}/tours?region=${r.slug}">${tr(r.i18n, lang, 'name')}</a> <span class="muted">· ${t(lang, 'tours.count', { count: n })}</span></li>`
              : '';
          })}
        </ul>
      </div>
      ${schematicMap(cat.places, lang, { highlight: cat.places.map((p) => p.key) })}
    </div>
  </section>

  ${reviews.length
    ? html`<section class="section wrap" aria-labelledby="h-reviews">
    <h2 id="h-reviews" class="h1">${P('reviews_title')}</h2>
    <div class="reviews">
      ${reviews.map(
        (r) => html`<figure class="review">
        ${r.rating ? stars(r.rating, lang) : ''}
        <blockquote><p>${tr(r.i18n, lang, 'quote')}</p></blockquote>
        <figcaption class="small">${r.author_name}${r.author_country ? `, ${r.author_country}` : ''}${r.review_date ? html` · ${formatDate(lang, r.review_date, { month: 'long', year: 'numeric' })}` : ''}</figcaption>
      </figure>`,
      )}
    </div>
  </section>`
    : ''}

  <section class="section wrap partner-teaser" aria-labelledby="h-partner">
    <div>
      <h2 id="h-partner" class="h2">${P('partner_teaser_title')}</h2>
      <p>${P('partner_teaser_text')}</p>
    </div>
    <p><a class="btn btn--secondary" href="/${lang}/partners">${t(lang, 'home.partner_cta')}</a></p>
  </section>

  <section class="section section--cta">
    <div class="wrap cta">
      <h2 class="h1">${P('cta_title')}</h2>
      <p class="lead">${P('cta_text')}</p>
      <p><a class="btn btn--primary btn--lg" href="/${lang}/plan-your-trip">${t(lang, 'nav.plan')}</a></p>
    </div>
  </section>`;

  return page({ ctx, lang, settings, title: P('seo_title') || 'Jailoo', description: P('seo_description'), body, overHero: true, pageName: 'home', jsonld: [orgJsonLd(settings)], ogImage: ogImageFor(hero) });
}

// ------------------------------------------------------------------ tours catalogue

const DURATIONS = {
  short: (d) => d <= 5,
  medium: (d) => d >= 6 && d <= 7,
  long: (d) => d >= 8,
};

export function filterTours(tours, f) {
  let list = tours.filter((x) => {
    if (f.region && x.region?.slug !== f.region) return false;
    if (f.duration && DURATIONS[f.duration] && !DURATIONS[f.duration](x.duration_days)) return false;
    if (f.difficulty && x.difficulty !== f.difficulty) return false;
    if (f.month && !(x.season_months || []).includes(Number(f.month))) return false;
    if (f.activity && !(x.activities || []).includes(f.activity)) return false;
    return true;
  });
  if (f.sort === 'price') list = [...list].sort((a, b) => (a.from_price_cents ?? 1e12) - (b.from_price_cents ?? 1e12));
  else if (f.sort === 'duration') list = [...list].sort((a, b) => a.duration_days - b.duration_days || a.sort_order - b.sort_order);
  return list;
}

export function toursPage({ ctx, lang, cat, settings }) {
  const P = (f) => pc(cat, 'tours', lang, f);
  const f = {
    region: cat.regions.some((r) => r.slug === ctx.query.region) ? ctx.query.region : '',
    duration: DURATIONS[ctx.query.duration] ? ctx.query.duration : '',
    difficulty: ['easy', 'moderate', 'challenging', 'strenuous'].includes(ctx.query.difficulty) ? ctx.query.difficulty : '',
    month: /^([1-9]|1[0-2])$/.test(ctx.query.month || '') ? ctx.query.month : '',
    activity: /^[a-z-]{2,30}$/.test(ctx.query.activity || '') ? ctx.query.activity : '',
    sort: ['price', 'duration'].includes(ctx.query.sort) ? ctx.query.sort : '',
  };
  const activities = [...new Set(cat.tours.flatMap((x) => x.activities || []))].sort();
  const list = filterTours(cat.tours, f);
  const anyFilter = f.region || f.duration || f.difficulty || f.month || f.activity;
  const sel = (name, options) => html`<div class="field field--compact">
    <label class="field__label small" for="flt-${name}">${t(lang, name === 'difficulty' ? 'difficulty.label' : name === 'activity' ? 'activity.label' : `tours.${name}`)}</label>
    <select id="flt-${name}" name="${name}" data-filter>
      <option value="">${t(lang, 'tours.any')}</option>
      ${options.map(([val, label]) => html`<option value="${val}"${f[name] === String(val) ? raw(' selected') : ''}>${label}</option>`)}
    </select>
  </div>`;
  const countText = list.length === 0 ? t(lang, 'tours.count.zero') : t(lang, 'tours.count', { count: list.length });
  const crumbs = [
    { name: t(lang, 'nav.home'), href: `/${lang}/` },
    { name: t(lang, 'nav.tours'), href: `/${lang}/tours` },
  ];
  const body = html`
  <div class="page-head wrap">
    ${breadcrumbs(lang, crumbs)}
    <h1 class="h1">${P('title')}</h1>
    <p class="lead">${P('lead')}</p>
  </div>
  <div class="wrap">
    <form class="filters" method="get" action="/${lang}/tours" role="search" aria-label="${t(lang, 'tours.filters')}" data-filters>
      ${sel('region', cat.regions.filter((r) => cat.tours.some((x) => x.region?.slug === r.slug)).map((r) => [r.slug, tr(r.i18n, lang, 'name')]))}
      ${sel('duration', [['short', t(lang, 'tours.duration_short')], ['medium', t(lang, 'tours.duration_medium')], ['long', t(lang, 'tours.duration_long')]])}
      ${sel('difficulty', ['easy', 'moderate', 'challenging', 'strenuous'].filter((d) => cat.tours.some((x) => x.difficulty === d)).map((d) => [d, t(lang, `difficulty.${d}`)]))}
      ${sel('month', [5, 6, 7, 8, 9, 10].map((m) => [String(m), monthName(lang, m)]))}
      ${sel('activity', activities.map((a) => [a, t(lang, `activity.${a}`)]))}
      <div class="field field--compact">
        <label class="field__label small" for="flt-sort">${t(lang, 'tours.sort')}</label>
        <select id="flt-sort" name="sort" data-filter>
          <option value="">${t(lang, 'tours.sort_recommended')}</option>
          <option value="price"${f.sort === 'price' ? raw(' selected') : ''}>${t(lang, 'tours.sort_price')}</option>
          <option value="duration"${f.sort === 'duration' ? raw(' selected') : ''}>${t(lang, 'tours.sort_duration')}</option>
        </select>
      </div>
      <div class="filters__actions">
        <button class="btn btn--secondary" type="submit" data-filter-submit>${t(lang, 'tours.apply')}</button>
        ${anyFilter ? html`<a class="link small" href="/${lang}/tours">${t(lang, 'tours.reset')}</a>` : ''}
      </div>
    </form>
    <div id="results" data-results>
      <p class="result-count" id="result-count" role="status" aria-live="polite" aria-atomic="true">${countText}</p>
      ${list.length
        ? html`<div class="cards cards--grid">${list.map((x, i) => tourCard(x, lang, { eager: i < 2 }))}</div>`
        : html`<div class="empty">
          <h2 class="h2">${t(lang, 'tours.empty_title')}</h2>
          <p>${t(lang, 'tours.empty_text')}</p>
          <p><a class="btn btn--primary" href="/${lang}/plan-your-trip?type=general">${t(lang, 'tours.empty_cta')}</a> <a class="link" href="/${lang}/tours">${t(lang, 'tours.reset')}</a></p>
        </div>`}
    </div>
  </div>`;
  return page({ ctx, lang, settings, title: P('seo_title'), description: P('seo_description'), body, canonicalPath: `/${lang}/tours`, pageName: 'tours', jsonld: [breadcrumbJsonLd(crumbs)] });
}

// ------------------------------------------------------------------ tour detail

function itinerary(tour, lang) {
  return html`<ol class="itinerary">
    ${tour.days.map(
      (d) => html`<li class="day">
      <details class="day__details" ${d.day_no === 1 ? raw('open') : ''}>
        <summary class="day__summary">
          <span class="day__no label">${t(lang, 'tour.day', { n: d.day_no })}</span>
          <span class="day__title h3">${tr(d.i18n, lang, 'title')}</span>
          ${icon('chevron', { cls: 'icon day__chev' })}
        </summary>
        <div class="day__body">
          ${paragraphs(tr(d.i18n, lang, 'description'))}
          <dl class="day__facts small">
            ${d.distance_km ? html`<div><dt>${t(lang, 'tour.distance')}</dt><dd>${t(lang, 'common.km', { value: formatNumber(lang, Number(d.distance_km)) })}</dd></div>` : ''}
            ${d.ascent_m ? html`<div><dt>${t(lang, 'tour.ascent')}</dt><dd>${t(lang, 'common.m', { value: formatNumber(lang, d.ascent_m) })}</dd></div>` : ''}
            ${d.overnight ? html`<div><dt>${t(lang, 'tour.overnight')}</dt><dd>${t(lang, `overnight.${d.overnight}`)}</dd></div>` : ''}
            <div><dt>${t(lang, 'meals.label')}</dt><dd>${d.meals ? d.meals.split(',').filter(Boolean).map((m) => t(lang, `meals.${m.trim()}`)).join(', ') : t(lang, 'meals.none')}</dd></div>
          </dl>
        </div>
      </details>
    </li>`,
    )}
  </ol>`;
}

function priceTable(tour, lang, settings) {
  const seasons = ['peak', 'shoulder'].filter((s) => tour.tiers.some((x) => x.season === s));
  const today = new Date().toISOString().slice(0, 10);
  const valid = tour.tiers.filter((x) => !x.valid_to || x.valid_to >= today);
  const tiers = valid.length ? valid : tour.tiers;
  const validFrom = tiers.map((x) => x.valid_from).filter(Boolean).sort()[0];
  const validTo = tiers.map((x) => x.valid_to).filter(Boolean).sort().pop();
  const peakMonths = (tour.peak_months || []).filter((m) => (tour.season_months || []).includes(m));
  const shoulderMonths = (tour.season_months || []).filter((m) => !peakMonths.includes(m));
  return html`<div class="price-tables">
    ${seasons.map((s) => {
      const rows = tiers.filter((x) => x.season === s).sort((a, b) => a.min_pax - b.min_pax);
      const months = s === 'peak' ? peakMonths : shoulderMonths;
      return html`<table class="table price-table">
        <caption>${t(lang, `season.${s}`)}${months.length ? html` <span class="muted">· ${months.map((m) => monthName(lang, m, 'short').replace('.', '')).join(', ')}</span>` : ''}</caption>
        <thead><tr><th scope="col">${t(lang, 'tour.group_size')}</th><th scope="col" class="num">${t(lang, 'tour.price_pp')}</th></tr></thead>
        <tbody>
          ${rows.map((r) => {
            const kgs = settings.show_kgs ? kgsFromCents(r.price_usd_cents, Number(settings.kgs_rate)) : null;
            return html`<tr><th scope="row">${r.min_pax === r.max_pax ? t(lang, 'tour.pax_single', { min: r.min_pax }) : t(lang, 'tour.pax_range', { min: r.min_pax, max: r.max_pax })}</th>
              <td class="num"><strong>${formatUsd(lang, r.price_usd_cents)}</strong>${kgs ? html`<br><span class="small muted">${formatKgs(lang, kgs)}</span>` : ''}</td></tr>`;
          })}
        </tbody>
      </table>`;
    })}
    ${tour.supplements.length
      ? html`<table class="table price-table">
      <caption>${t(lang, 'tour.supplements')}</caption>
      <tbody>${tour.supplements.map((s) => html`<tr><th scope="row">${tr(s.i18n, lang, 'label') || t(lang, `tour.supplement_${s.type}`)}</th><td class="num"><strong>${formatUsd(lang, s.price_usd_cents)}</strong> <span class="small muted">${t(lang, `tour.unit_${s.unit}`)}</span></td></tr>`)}</tbody>
    </table>`
      : ''}
    ${validFrom && validTo ? html`<p class="small muted">${t(lang, 'tour.valid', { from: formatDate(lang, validFrom), to: formatDate(lang, validTo) })}${settings.show_kgs ? html` · ${t(lang, 'plan.kgs_note', { date: formatDate(lang, settings.kgs_rate_date) })}` : ''}</p>` : ''}
    <p class="small muted">${t(lang, 'pricing.disclaimer')}</p>
  </div>`;
}

function departuresList(tour, lang) {
  if (!tour.departures.length) return html`<p>${t(lang, 'tour.no_departures')}</p>`;
  return html`<ul class="departures">
    ${tour.departures.map(
      (d) => html`<li class="departure${d.status === 'full' ? ' is-full' : ''}">
      <span class="departure__dates">${formatDateRange(lang, d.start_date, d.end_date)}</span>
      <span class="departure__status badge badge--${d.status}">${t(lang, `tour.status_${d.status}`)}</span>
      <span class="departure__seats small">${d.status === 'full' ? '' : t(lang, 'common.seats_left', { count: d.seats_left })}</span>
      ${d.price_override_usd_cents != null ? html`<span class="small"><strong>${formatUsd(lang, d.price_override_usd_cents)}</strong> ${t(lang, 'common.per_person')}</span>` : html`<span></span>`}
      ${d.status === 'full' ? html`<span></span>` : html`<a class="btn btn--secondary btn--sm" href="/${lang}/plan-your-trip?tour=${tour.slug}&departure=${d.id}">${t(lang, 'tour.request_date')}</a>`}
    </li>`,
    )}
  </ul>`;
}

function tourJsonLd(tour, lang, settings) {
  return {
    '@context': 'https://schema.org',
    '@type': 'TouristTrip',
    name: tr(tour.i18n, lang, 'title'),
    description: tr(tour.i18n, lang, 'summary'),
    url: `${config.publicBaseUrl}${tourUrl(lang, tour.slug)}`,
    touristType: t(lang, `difficulty.${tour.difficulty}`),
    image: ogImageFor(tour.hero) || undefined,
    itinerary: {
      '@type': 'ItemList',
      numberOfItems: tour.days.length,
      itemListElement: tour.days.map((d) => ({ '@type': 'ListItem', position: d.day_no, name: tr(d.i18n, lang, 'title') })),
    },
    provider: { '@type': 'TravelAgency', name: 'Jailoo', url: `${config.publicBaseUrl}/` },
    offers: tour.from_price_cents != null
      ? {
          '@type': 'Offer',
          price: Math.round(tour.from_price_cents / 100),
          priceCurrency: 'USD',
          availability: tour.departures.some((d) => d.status !== 'full') ? 'https://schema.org/InStock' : 'https://schema.org/PreOrder',
          url: `${config.publicBaseUrl}/${lang}/plan-your-trip?tour=${tour.slug}`,
          seller: { '@type': 'TravelAgency', name: settings.company_name },
        }
      : undefined,
  };
}

export function tourPage({ ctx, lang, cat, settings, tour, preview = false }) {
  const T = (f) => tr(tour.i18n, lang, f);
  const region = tour.region ? tr(tour.region.i18n, lang, 'name') : '';
  const related = cat.tours.filter((x) => x.slug !== tour.slug).sort((a, b) => (b.region?.slug === tour.region?.slug) - (a.region?.slug === tour.region?.slug)).slice(0, 3);
  const faq = cat.faq.filter((f) => ['altitude', 'safety'].includes(f.group)).slice(0, 4);
  const images = [tour.hero, ...tour.gallery].filter(Boolean);
  const enquireHref = `/${lang}/plan-your-trip?tour=${tour.slug}`;
  const from = tour.from_price_cents ?? fromPriceCents(tour);
  const crumbs = [
    { name: t(lang, 'nav.home'), href: `/${lang}/` },
    { name: t(lang, 'nav.tours'), href: `/${lang}/tours` },
    { name: T('title'), href: tourUrl(lang, tour.slug) },
  ];
  const body = html`
  <article class="tour" data-tour="${tour.slug}">
    <div class="wrap tour__head">
      ${breadcrumbs(lang, crumbs)}
      ${region ? html`<p class="label">${region} · ${t(lang, 'facts.start')} ${T('start_point')}</p>` : ''}
      <h1 class="display display--tour">${T('title')}</h1>
      <p class="lead">${T('summary')}</p>
    </div>
    <section class="wrap gallery" aria-label="${t(lang, 'tour.gallery')}">
      <div class="gallery__main">${picture(images[0], lang, { sizes: '(min-width: 960px) 66vw, 100vw', eager: true, withCaption: true })}</div>
      ${images.length > 1 ? html`<div class="gallery__side">${images.slice(1, 3).map((m) => picture(m, lang, { sizes: '(min-width: 960px) 33vw, 50vw', withCaption: true }))}</div>` : ''}
    </section>
    <div class="wrap">${factStrip(tour, lang)}</div>

    <div class="wrap tour__layout">
      <div class="tour__main">
        <section class="tour__section" aria-labelledby="h-overview">
          <h2 id="h-overview" class="h2">${t(lang, 'tour.overview')}</h2>
          <div class="prose">${paragraphs(T('overview'))}</div>
          <h3 class="h3">${t(lang, 'tour.highlights')}</h3>
          <ul class="ticks">${trList(tour.i18n, lang, 'highlights').map((h) => html`<li>${icon('check', { size: 20 })}<span>${h}</span></li>`)}</ul>
        </section>

        <section class="tour__section" aria-labelledby="h-itinerary">
          <h2 id="h-itinerary" class="h2">${t(lang, 'tour.itinerary')}</h2>
          ${itinerary(tour, lang)}
          <p class="no-print"><button type="button" class="link small" data-print>${icon('printer', { size: 18 })} ${t(lang, 'common.print')}</button></p>
        </section>

        ${tour.route_places?.length
          ? html`<section class="tour__section" aria-labelledby="h-route">
          <h2 id="h-route" class="h2">${t(lang, 'tour.route')}</h2>
          ${schematicMap(cat.places, lang, { route: tour.route_places, title: `${t(lang, 'tour.route')}: ${T('title')}` })}
          <p class="small muted">${t(lang, 'tour.route_note')}</p>
        </section>`
          : ''}

        <section class="tour__section" aria-labelledby="h-prices" id="prices">
          <h2 id="h-prices" class="h2">${t(lang, 'tour.prices')}</h2>
          ${priceTable(tour, lang, settings)}
          <div class="incl">
            <div><h3 class="h3">${t(lang, 'tour.included')}</h3><ul class="ticks">${trList(tour.i18n, lang, 'included').map((x) => html`<li>${icon('check', { size: 20 })}<span>${x}</span></li>`)}</ul></div>
            <div><h3 class="h3">${t(lang, 'tour.excluded')}</h3><ul class="ticks ticks--minus">${trList(tour.i18n, lang, 'excluded').map((x) => html`<li>${icon('minus', { size: 20 })}<span>${x}</span></li>`)}</ul></div>
          </div>
        </section>

        <section class="tour__section" aria-labelledby="h-departures" id="departures">
          <h2 id="h-departures" class="h2">${t(lang, 'tour.departures')}</h2>
          ${departuresList(tour, lang)}
        </section>

        <section class="tour__section" aria-labelledby="h-fitness">
          <h2 id="h-fitness" class="h2">${t(lang, 'tour.fitness')}</h2>
          <div class="prose">${paragraphs(T('fitness_note'))}</div>
          ${tour.permit_required ? html`<p class="notice">${icon('shield', { size: 20 })} ${t(lang, 'tour.permit', { days: tour.permit_lead_days || 30 })}</p>` : ''}
        </section>

        <section class="tour__section" aria-labelledby="h-bring">
          <h2 id="h-bring" class="h2">${t(lang, 'tour.bring')}</h2>
          <div class="prose">${paragraphs(T('what_to_bring'))}</div>
        </section>

        ${faq.length
          ? html`<section class="tour__section" aria-labelledby="h-faq">
          <h2 id="h-faq" class="h2">${t(lang, 'tour.faq')}</h2>
          <div class="faq-list">${faq.map((f) => html`<details class="faq"><summary>${tr(f.i18n, lang, 'question')}</summary><div class="prose">${paragraphs(tr(f.i18n, lang, 'answer'))}</div></details>`)}</div>
          <p><a class="link-arrow" href="/${lang}/faq">${t(lang, 'nav.faq')} ${icon('arrow', { size: 18 })}</a></p>
        </section>`
          : ''}
      </div>

      <aside class="tour__aside no-print" aria-label="${t(lang, 'common.enquire')}">
        <div class="enquire-box">
          ${from != null ? html`<p class="enquire-box__price"><span class="small muted">${t(lang, 'common.from')}</span> <strong class="num">${formatUsd(lang, from)}</strong> <span class="small muted">/ ${t(lang, 'common.per_person')}</span></p>` : ''}
          <p class="small">${t(lang, 'common.days', { count: tour.duration_days })} · ${t(lang, `difficulty.${tour.difficulty}`)} · ${seasonLabel(lang, tour.season_months)}</p>
          <a class="btn btn--primary btn--block" href="${enquireHref}">${t(lang, 'common.enquire')}</a>
          <p class="small muted">${t(lang, 'pricing.disclaimer')}</p>
        </div>
      </aside>
    </div>

    ${related.length
      ? html`<section class="section wrap no-print" aria-labelledby="h-related">
      <h2 id="h-related" class="h1">${t(lang, 'tour.related')}</h2>
      <div class="cards">${related.map((x) => tourCard(x, lang))}</div>
    </section>`
      : ''}

    <div class="action-bar no-print" data-action-bar>
      ${from != null ? html`<p class="action-bar__price"><span class="small">${t(lang, 'common.from')}</span> <strong class="num">${formatUsd(lang, from)}</strong></p>` : ''}
      <a class="btn btn--primary" href="${enquireHref}">${t(lang, 'common.enquire')}</a>
    </div>
  </article>`;
  return page({
    ctx,
    lang,
    settings,
    title: T('seo_title') || `${T('title')} · Jailoo`,
    description: T('seo_description') || T('summary'),
    body,
    canonicalPath: tourUrl(lang, tour.slug),
    pageName: 'tour',
    bodyClass: 'has-action-bar',
    ogType: 'article',
    ogImage: ogImageFor(tour.hero),
    previewBanner: preview,
    noindex: preview,
    event: preview ? null : { name: 'tour_view', props: { tour: tour.slug, lang } },
    jsonld: [tourJsonLd(tour, lang, settings), breadcrumbJsonLd(crumbs)],
  });
}

// ------------------------------------------------------------------ experiences

function durationLabel(lang, minutes) {
  if (!minutes) return '';
  if (minutes >= 420) return t(lang, 'common.full_day');
  if (minutes >= 240 && minutes < 300) return t(lang, 'common.half_day');
  if (minutes < 60) return t(lang, 'common.minutes', { count: minutes });
  const h = Math.round((minutes / 60) * 2) / 2;
  return Number.isInteger(h) ? t(lang, 'common.hours', { count: h }) : t(lang, 'common.hours', { count: h });
}

export function experiencesPage({ ctx, lang, cat, settings }) {
  const P = (f) => pc(cat, 'experiences', lang, f);
  const crumbs = [
    { name: t(lang, 'nav.home'), href: `/${lang}/` },
    { name: t(lang, 'nav.experiences'), href: `/${lang}/experiences` },
  ];
  const body = html`
  <div class="page-head wrap">
    ${breadcrumbs(lang, crumbs)}
    <h1 class="h1">${P('title')}</h1>
    <p class="lead">${P('lead')}</p>
  </div>
  <div class="wrap experiences">
    ${cat.experiences.map((x) => {
      const region = x.region ? tr(x.region.i18n, lang, 'name') : '';
      const pairs = (x.addable_tour_slugs || []).map((s) => cat.toursBySlug.get(s)).filter(Boolean);
      return html`<article class="experience" id="${x.slug}">
        <div class="experience__media">${x.media ? picture(x.media, lang, { sizes: '(min-width: 960px) 40vw, 100vw' }) : html`<div class="experience__icon">${icon(x.icon, { size: 48 })}</div>`}</div>
        <div class="experience__body">
          <h2 class="h2">${tr(x.i18n, lang, 'title')}</h2>
          <dl class="experience__facts small">
            ${x.duration_minutes ? html`<div>${icon('clock', { size: 18 })}<dt class="sr-only">${t(lang, 'experiences.duration')}</dt><dd>${durationLabel(lang, x.duration_minutes)}</dd></div>` : ''}
            ${region ? html`<div>${icon('pin', { size: 18 })}<dt class="sr-only">${t(lang, 'experiences.region')}</dt><dd>${region}</dd></div>` : ''}
            ${x.from_price_usd_cents != null ? html`<div>${icon('coins', { size: 18 })}<dt class="sr-only">${t(lang, 'common.from')}</dt><dd>${priceFrom(lang, x.from_price_usd_cents)}</dd></div>` : ''}
          </dl>
          <div class="prose">${paragraphs(tr(x.i18n, lang, 'description'))}</div>
          ${pairs.length ? html`<p class="small">${t(lang, 'experiences.addable')}: ${pairs.map((p, i) => html`${i ? ', ' : ''}<a href="${tourUrl(lang, p.slug)}">${tr(p.i18n, lang, 'title')}</a>`)}</p>` : ''}
          <p><a class="btn btn--secondary" href="/${lang}/plan-your-trip?type=experience&interest=${x.slug}">${t(lang, 'experiences.add_to_trip')}</a></p>
        </div>
      </article>`;
    })}
  </div>`;
  return page({ ctx, lang, settings, title: P('seo_title'), description: P('seo_description'), body, pageName: 'experiences', jsonld: [breadcrumbJsonLd(crumbs)] });
}

// ------------------------------------------------------------------ partners

export function partnersPage({ ctx, lang, cat, settings, values = {}, errors = [] }) {
  const P = (f) => pc(cat, 'partners', lang, f);
  const crumbs = [
    { name: t(lang, 'nav.home'), href: `/${lang}/` },
    { name: t(lang, 'nav.partners'), href: `/${lang}/partners` },
  ];
  const body = html`
  <div class="page-head wrap">
    ${breadcrumbs(lang, crumbs)}
    <h1 class="h1">${P('title')}</h1>
    <p class="lead">${P('lead')}</p>
  </div>
  <section class="section wrap two-col" aria-labelledby="h-who">
    <h2 id="h-who" class="h2">${P('who_title')}</h2>
    <ul class="ticks">${lines(P('who_text')).map((x) => html`<li>${icon('check', { size: 20 })}<span>${x}</span></li>`)}</ul>
  </section>
  <section class="section section--tint" aria-labelledby="h-standards">
    <div class="wrap">
      <h2 id="h-standards" class="h2">${P('standards_title')}</h2>
      <div class="proofs proofs--light">
        ${[['shield', 'standard_safety'], ['coins', 'standard_pay'], ['leaf', 'standard_environment']].map(([ic, f]) => html`<div class="proof">${icon(ic, { size: 32 })}<p>${P(f)}</p></div>`)}
      </div>
    </div>
  </section>
  <section class="section wrap" aria-labelledby="h-steps">
    <h2 id="h-steps" class="h2">${P('steps_title')}</h2>
    <ol class="steps">${['step_1', 'step_2', 'step_3'].map((s, i) => html`<li><span class="steps__n">${i + 1}</span><p>${P(s)}</p></li>`)}</ol>
  </section>
  <section class="section wrap form-section" aria-labelledby="h-apply" id="apply">
    <h2 id="h-apply" class="h2">${P('form_title')}</h2>
    <p>${P('form_lead')}</p>
    <div class="form-layout form-layout--single">
      ${enquiryForm({ lang, cat, settings, values: { ...values, type: 'partner' }, errors, mode: 'partner', action: `/${lang}/partners#apply` })}
    </div>
  </section>`;
  return page({ ctx, lang, settings, title: P('seo_title'), description: P('seo_description'), body, pageName: 'partners', scripts: ['/js/enquiry.js'], turnstile: Boolean(config.turnstile.siteKey), jsonld: [breadcrumbJsonLd(crumbs)] });
}

// ------------------------------------------------------------------ about

export function aboutPage({ ctx, lang, cat, settings }) {
  const P = (f) => pc(cat, 'about', lang, f);
  const crumbs = [
    { name: t(lang, 'nav.home'), href: `/${lang}/` },
    { name: t(lang, 'nav.about'), href: `/${lang}/about` },
  ];
  const image = cat.tours.find((x) => x.slug === 'song-kul-nomad-circuit')?.hero || cat.tours[0]?.hero;
  const body = html`
  <div class="page-head wrap">
    ${breadcrumbs(lang, crumbs)}
    <h1 class="h1">${P('title')}</h1>
    <p class="lead">${P('lead')}</p>
  </div>
  <section class="section wrap two-col" aria-labelledby="h-meaning">
    <div>
      <h2 id="h-meaning" class="h2">${P('meaning_title')}</h2>
      <div class="prose">${paragraphs(P('meaning_text'))}</div>
    </div>
    ${picture(image, lang, { sizes: '(min-width: 960px) 45vw, 100vw', withCaption: true })}
  </section>
  <section class="section section--tint" aria-labelledby="h-team">
    <div class="wrap narrow">
      <h2 id="h-team" class="h2">${P('team_title')}</h2>
      <div class="prose">${paragraphs(P('team_text'))}</div>
    </div>
  </section>
  <section class="section wrap narrow" aria-labelledby="h-resp">
    <h2 id="h-resp" class="h2">${P('responsible_title')}</h2>
    <ul class="ticks">${lines(P('responsible_text')).map((x) => html`<li>${icon('leaf', { size: 20 })}<span>${x}</span></li>`)}</ul>
  </section>
  <section class="section wrap narrow" aria-labelledby="h-lic">
    <h2 id="h-lic" class="h2">${P('licences_title')}</h2>
    <div class="prose">${paragraphs(P('licences_text'))}</div>
    <p class="small">${settings.legal_name} · ${settings.registration_number}</p>
  </section>
  <section class="section section--cta">
    <div class="wrap cta"><p><a class="btn btn--primary btn--lg" href="/${lang}/plan-your-trip">${t(lang, 'about.plan')}</a></p></div>
  </section>`;
  return page({ ctx, lang, settings, title: P('seo_title'), description: P('seo_description'), body, pageName: 'about', jsonld: [orgJsonLd(settings), breadcrumbJsonLd(crumbs)] });
}

// ------------------------------------------------------------------ plan your trip

export function planPage({ ctx, lang, cat, settings, values = {}, errors = [], status = 200 }) {
  const P = (f) => pc(cat, 'plan', lang, f);
  const wa = settings.whatsapp ? `https://wa.me/${settings.whatsapp}` : null;
  const tg = settings.telegram_username ? `https://t.me/${settings.telegram_username}` : null;
  const crumbs = [
    { name: t(lang, 'nav.home'), href: `/${lang}/` },
    { name: t(lang, 'nav.plan'), href: `/${lang}/plan-your-trip` },
  ];
  const body = html`
  <div class="page-head wrap">
    ${breadcrumbs(lang, crumbs)}
    <h1 class="h1">${P('title')}</h1>
    <p class="lead">${P('lead')}</p>
  </div>
  <section class="wrap form-layout" aria-label="${P('title')}">
    ${enquiryForm({ lang, cat, settings, values, errors, mode: 'trip', action: `/${lang}/plan-your-trip` })}
  </section>
  <section class="section wrap" aria-labelledby="h-channels">
    <h2 id="h-channels" class="h2">${P('channels_title')}</h2>
    <p>${P('channels_text')}</p>
    <ul class="channels">
      ${wa ? html`<li><a class="btn btn--secondary" href="${wa}" data-contact="whatsapp" rel="noopener">${icon('chat', { size: 20 })} ${t(lang, 'common.whatsapp')}</a></li>` : ''}
      ${tg ? html`<li><a class="btn btn--secondary" href="${tg}" data-contact="telegram" rel="noopener">${icon('send', { size: 20 })} ${t(lang, 'common.telegram')}</a></li>` : ''}
      <li><a class="btn btn--secondary" href="tel:${settings.phone.replace(/[^\d+]/g, '')}" data-contact="phone">${icon('phone', { size: 20 })} ${settings.phone}</a></li>
      <li><a class="btn btn--secondary" href="mailto:${settings.contact_email}" data-contact="email">${icon('mail', { size: 20 })} ${settings.contact_email}</a></li>
    </ul>
    <p class="notice">${icon('clock', { size: 20 })} <span><strong>${t(lang, 'plan.response')}:</strong> ${P('response_promise')}</span></p>
  </section>`;
  return {
    status,
    html: page({ ctx, lang, settings, title: P('seo_title'), description: P('seo_description'), body, canonicalPath: `/${lang}/plan-your-trip`, pageName: 'plan', scripts: ['/js/enquiry.js'], turnstile: Boolean(config.turnstile.siteKey), jsonld: [breadcrumbJsonLd(crumbs)] }),
  };
}

export function thankYouPage({ ctx, lang, cat, settings }) {
  const P = (f) => pc(cat, 'thank_you', lang, f);
  const ref = /^JL-\d{4}-\d{5}$/.test(ctx.query.ref || '') ? ctx.query.ref : null;
  const type = ['tour', 'experience', 'partner', 'general'].includes(ctx.query.type) ? ctx.query.type : 'tour';
  const wa = settings.whatsapp ? `https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(ref ? `${ref} — ` : '')}` : null;
  const body = html`
  <section class="wrap narrow thanks">
    <p class="thanks__icon">${icon('check', { size: 40 })}</p>
    <h1 class="h1">${P('title')}</h1>
    <p class="lead">${P('lead')}</p>
    ${ref ? html`<p class="thanks__ref"><span class="label">${t(lang, 'thanks.reference')}</span> <strong class="num" data-reference>${ref}</strong></p>` : html`<p>${t(lang, 'thanks.missing')}</p>`}
    <ol class="steps steps--compact">${lines(P('next_steps')).map((s, i) => html`<li><span class="steps__n">${i + 1}</span><p>${s}</p></li>`)}</ol>
    ${wa ? html`<p><a class="btn btn--primary btn--lg" href="${wa}" data-contact="whatsapp" rel="noopener">${icon('chat', { size: 20 })} ${t(lang, 'thanks.whatsapp')}</a></p>` : ''}
    <p><a class="link-arrow" href="/${lang}/tours">${t(lang, 'common.explore_tours')} ${icon('arrow', { size: 18 })}</a></p>
  </section>`;
  return page({ ctx, lang, settings, title: P('title'), body, noindex: true, pageName: 'thank-you', event: ref ? { name: 'enquiry_submit', props: { type, lang, ...(ctx.query.tour && /^[a-z0-9-]{1,80}$/.test(ctx.query.tour) ? { tour: ctx.query.tour } : {}) }, once: ref } : null });
}

// ------------------------------------------------------------------ FAQ

export const FAQ_GROUPS = ['visas', 'season', 'altitude', 'payment', 'cancellation', 'safety'];

export function faqPage({ ctx, lang, cat, settings }) {
  const P = (f) => pc(cat, 'faq', lang, f);
  const crumbs = [
    { name: t(lang, 'nav.home'), href: `/${lang}/` },
    { name: t(lang, 'nav.faq'), href: `/${lang}/faq` },
  ];
  const groups = FAQ_GROUPS.map((g) => ({ g, items: cat.faq.filter((f) => f.group === g) })).filter((x) => x.items.length);
  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: cat.faq.map((f) => ({ '@type': 'Question', name: tr(f.i18n, lang, 'question'), acceptedAnswer: { '@type': 'Answer', text: tr(f.i18n, lang, 'answer') } })),
  };
  const body = html`
  <div class="page-head wrap narrow">
    ${breadcrumbs(lang, crumbs)}
    <h1 class="h1">${P('title')}</h1>
    <p class="lead">${P('lead')}</p>
    <nav class="toc small" aria-label="${P('title')}"><ul>${groups.map(({ g }) => html`<li><a href="#faq-${g}">${t(lang, `faq.group_${g}`)}</a></li>`)}</ul></nav>
  </div>
  <div class="wrap narrow">
    ${groups.map(
      ({ g, items }) => html`<section class="faq-group" id="faq-${g}" aria-labelledby="h-faq-${g}">
      <h2 id="h-faq-${g}" class="h2">${t(lang, `faq.group_${g}`)}</h2>
      <div class="faq-list">${items.map((f) => html`<details class="faq"><summary>${tr(f.i18n, lang, 'question')}</summary><div class="prose">${paragraphs(tr(f.i18n, lang, 'answer'))}</div></details>`)}</div>
    </section>`,
    )}
  </div>
  <section class="section section--cta"><div class="wrap cta"><p><a class="btn btn--primary btn--lg" href="/${lang}/plan-your-trip">${t(lang, 'nav.plan')}</a></p></div></section>`;
  return page({ ctx, lang, settings, title: P('seo_title'), description: P('seo_description'), body, pageName: 'faq', jsonld: [faqLd, breadcrumbJsonLd(crumbs)] });
}

// ------------------------------------------------------------------ legal

export function legalPage({ ctx, lang, cat, settings, key }) {
  const p = cat.pages[key];
  const P = (f) => tr(p?.i18n, lang, f);
  const crumbs = [
    { name: t(lang, 'nav.home'), href: `/${lang}/` },
    { name: P('title'), href: `/${lang}/${key}` },
  ];
  const body = html`
  <article class="wrap narrow legal">
    ${breadcrumbs(lang, crumbs)}
    <h1 class="h1">${P('title')}</h1>
    <p class="small muted">${p?.version ? t(lang, 'legal.version', { version: p.version }) : ''}${p?.effective_date ? html` · ${t(lang, 'legal.effective', { date: formatDate(lang, p.effective_date) })}` : ''}</p>
    <div class="prose prose--legal">${markdown(String(P('body')).replace(/\]\(\/(?!en\/|ru\/|ky\/)([a-z-]+)\)/g, `](/${lang}/$1)`))}</div>
  </article>`;
  return page({ ctx, lang, settings, title: P('seo_title') || P('title'), description: P('seo_description'), body, pageName: `legal-${key}`, jsonld: [breadcrumbJsonLd(crumbs)] });
}

// ------------------------------------------------------------------ errors

export function errorPage({ ctx, lang, settings, status }) {
  const k = status === 404 ? '404' : status === 429 ? '429' : '500';
  const body = html`
  <section class="wrap narrow error-page">
    <p class="label">${status}</p>
    <h1 class="h1">${t(lang, `error.${k}_title`)}</h1>
    <p class="lead">${t(lang, `error.${k}_text`)}</p>
    <p class="error-page__actions">
      <a class="btn btn--primary" href="/${lang}/tours">${t(lang, 'common.explore_tours')}</a>
      <a class="btn btn--secondary" href="/${lang}/plan-your-trip">${t(lang, 'nav.plan')}</a>
    </p>
  </section>`;
  return page({ ctx, lang, settings, title: `${t(lang, `error.${k}_title`)} · Jailoo`, body, noindex: true, noAlternates: true, pageName: `error-${k}` });
}
