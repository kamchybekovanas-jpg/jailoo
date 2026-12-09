// Shared public UI: icons, responsive pictures, tour cards, fact strip, schematic map.
import { html, raw, attrs } from '../lib/html.js';
import { t, formatUsd, formatNumber, seasonLabel } from '../lib/i18n.js';
import { tr } from '../services/i18n-content.js';
import { assetUrl } from './assets.js';

// ---------- icons (24 px grid, 1.5 px stroke; drawn for this project) ----------

const ICONS = {
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  mountain: '<path d="M3 20l6.5-11 4 6.5L16 12l5 8z"/><path d="M8 13.5l1.5-1.5 1.5 1.5"/>',
  gauge: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-5"/><circle cx="12" cy="17" r="1"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/><path class="icon-slash" d="M4 20L20 4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 20.5c.8-4.2 4-6.5 8-6.5s7.2 2.3 8 6.5"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M15.5 4.8a3.5 3.5 0 0 1 0 6.4"/><path d="M18 14.8c1.9.8 3.1 2.5 3.5 5.2"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="1.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  minus: '<path d="M6 12h12"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  chevron: '<path d="M6 9l6 6 6-6"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="1.5"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5"/>',
  chat: '<path d="M4 19.5l1.2-3.6A8 8 0 1 1 8.4 19z"/>',
  send: '<path d="M21 3L3 10.5l7 2.5 2.5 7z"/><path d="M10 13l11-10"/>',
  camera: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".8"/>',
  horse: '<path d="M5 20v-6l3-5 1-5 2.5 2.5L15 6l4 4-2 1.5-2.5-1L13 14v6"/><path d="M8 20v-4"/>',
  tent: '<path d="M3 20L12 4l9 16z"/><path d="M12 4v16M9 20l3-6 3 6"/>',
  utensils: '<path d="M7 3v8a2 2 0 0 0 2 2v8M5 3v5M9 3v5"/><path d="M17 21V3c-2 1.5-3 4-3 7h3"/>',
  bird: '<path d="M3 13c3 0 5-2 6-5 1 3 3.5 4 6 4l3-3 3 1-3 3c0 4-3 7-8 7H6"/><path d="M8 13l3 3"/>',
  scissors: '<circle cx="6" cy="7" r="2.5"/><circle cx="6" cy="17" r="2.5"/><path d="M8 8.5L20 17M8 15.5L20 7"/>',
  printer: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="1.5"/><path d="M7 14h10v7H7z"/>',
  star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
  shield: '<path d="M12 3l7.5 3v5.5c0 4.5-3.2 8.2-7.5 9.5-4.3-1.3-7.5-5-7.5-9.5V6z"/>',
  leaf: '<path d="M5 19c0-9 5-14 15-14 0 10-5 15-14 15"/><path d="M5 19l8-8"/>',
  coins: '<ellipse cx="9" cy="7" rx="6" ry="3"/><path d="M3 7v5c0 1.7 2.7 3 6 3s6-1.3 6-3V7"/><path d="M9 15v2c0 1.7 2.7 3 6 3s6-1.3 6-3v-5c0-1.7-2.7-3-6-3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>',
};

export function icon(name, { size = 24, label = null, cls = 'icon' } = {}) {
  const body = ICONS[name] || ICONS.mountain;
  return raw(
    `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"${
      label ? ` role="img" aria-label="${String(label).replace(/"/g, '&quot;')}"` : ' aria-hidden="true" focusable="false"'
    }>${body}</svg>`,
  );
}

// ---------- pictures ----------

export const mediaUrl = (key) => `/${key}`; // keys already start with "media/"

/**
 * Responsive <picture> (AVIF → WebP → JPEG) with srcset 480–2,400 px.
 * @param {object} m media snapshot, @param {string} lang, @param {object} opts {sizes, eager, cls, ratio}
 */
export function picture(m, lang, { sizes = '100vw', eager = false, cls = '', withCaption = false } = {}) {
  if (!m) return html`<div class="ph ${cls}" aria-hidden="true"></div>`;
  const alt = tr(m.i18n, lang, 'alt');
  const caption = tr(m.i18n, lang, 'caption');
  const byFormat = (f) => (m.variants || []).filter((v) => v.format === f).sort((a, b) => a.w - b.w);
  const srcset = (f) => byFormat(f).map((v) => `${mediaUrl(v.key)} ${v.w}w`).join(', ');
  const jpgs = byFormat('jpg');
  const fallback = jpgs.find((v) => v.w >= 960) || jpgs[jpgs.length - 1];
  const ratioH = m.width && m.height ? Math.round((960 * m.height) / m.width) : 640;
  const img = html`<picture class="${cls}">
    ${byFormat('avif').length ? html`<source type="image/avif" srcset="${srcset('avif')}" sizes="${sizes}">` : ''}
    ${byFormat('webp').length ? html`<source type="image/webp" srcset="${srcset('webp')}" sizes="${sizes}">` : ''}
    <img src="${fallback ? mediaUrl(fallback.key) : ''}" srcset="${srcset('jpg')}" sizes="${sizes}" width="960" height="${ratioH}" alt="${alt}"${attrs({
      loading: eager ? 'eager' : 'lazy',
      fetchpriority: eager ? 'high' : null,
      decoding: 'async',
    })}>
  </picture>`;
  if (!withCaption || (!caption && !m.is_placeholder)) return img;
  return html`<figure class="figure">${img}<figcaption>${caption}${m.is_placeholder ? html` <span class="ph-note">· ${t(lang, 'common.placeholder_image')}</span>` : ''}</figcaption></figure>`;
}

// ---------- tour bits ----------

export const tourUrl = (lang, slug) => `/${lang}/tours/${slug}`;

export function priceFrom(lang, cents) {
  if (cents === null || cents === undefined) return '';
  return t(lang, 'common.from_price', { price: formatUsd(lang, cents) });
}

export function tourCard(tour, lang, { eager = false } = {}) {
  const title = tr(tour.i18n, lang, 'title');
  const region = tour.region ? tr(tour.region.i18n, lang, 'name') : '';
  return html`<article class="tour-card">
    <a class="tour-card__link" href="${tourUrl(lang, tour.slug)}">
      <div class="tour-card__media">${picture(tour.hero, lang, { sizes: '(min-width: 960px) 30vw, (min-width: 640px) 45vw, 92vw', eager })}</div>
      <div class="tour-card__body">
        ${region ? html`<p class="label">${region}</p>` : ''}
        <h3 class="tour-card__title">${title}</h3>
        <p class="tour-card__meta">
          <span>${t(lang, 'common.days', { count: tour.duration_days })}</span>
          <span aria-hidden="true">·</span>
          <span>${t(lang, `difficulty.${tour.difficulty}`)}</span>
          <span aria-hidden="true">·</span>
          <span>${seasonLabel(lang, tour.season_months)}</span>
        </p>
        ${tour.from_price_cents != null ? html`<p class="tour-card__price">${priceFrom(lang, tour.from_price_cents)}</p>` : ''}
      </div>
    </a>
  </article>`;
}

export function factStrip(tour, lang) {
  const facts = [
    ['clock', 'facts.days', t(lang, 'common.days', { count: tour.duration_days })],
    tour.max_altitude_m ? ['mountain', 'facts.altitude', `≈ ${t(lang, 'common.m', { value: formatNumber(lang, tour.max_altitude_m) })}`] : null,
    ['gauge', 'facts.difficulty', t(lang, `difficulty.${tour.difficulty}`)],
    ['users', 'facts.group', t(lang, 'facts.group_value', { count: tour.group_max })],
    ['calendar', 'facts.season', seasonLabel(lang, tour.season_months)],
  ].filter(Boolean);
  return html`<dl class="facts">
    ${facts.map(([ic, label, value]) => html`<div class="fact">${icon(ic)}<dt>${t(lang, label)}</dt><dd>${value}</dd></div>`)}
  </dl>`;
}

// ---------- schematic map ----------

const BBOX = { minLon: 69.2, maxLon: 80.4, minLat: 39.1, maxLat: 43.4 };
const KX = Math.cos((41.3 * Math.PI) / 180);
const W = 1000;
const H = Math.round((W * (BBOX.maxLat - BBOX.minLat)) / ((BBOX.maxLon - BBOX.minLon) * KX));
const proj = (lat, lon) => [((lon - BBOX.minLon) / (BBOX.maxLon - BBOX.minLon)) * W, ((BBOX.maxLat - lat) / (BBOX.maxLat - BBOX.minLat)) * H];
const LAKES = {
  'issyk-kul': { rxKm: 89, ryKm: 28, rot: -9 },
  'song-kul': { rxKm: 14, ryKm: 8, rot: -15 },
  'kel-suu': { rxKm: 5, ryKm: 2.5, rot: 30 },
  'ala-kul': { rxKm: 3, ryKm: 1.2, rot: 60 },
};
const kmToPx = (km) => (km / ((BBOX.maxLon - BBOX.minLon) * 111.32 * KX)) * W;

/**
 * Schematic map: lakes as ellipses, towns as dots, optional route through places.
 * Deliberately not a political map (no borders) — it is labelled "schematic".
 */
export function schematicMap(places, lang, { route = [], highlight = [], title = '' } = {}) {
  const byKey = new Map(places.map((p) => [p.key, p]));
  const lakes = places.filter((p) => p.kind === 'lake');
  const dots = places.filter((p) => p.kind !== 'lake');
  const routePts = route.map((k) => byKey.get(k)).filter(Boolean).map((p) => proj(Number(p.lat), Number(p.lon)));
  const label = (p) => tr(p.i18n, lang, 'name');
  return html`<figure class="map">
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="map-title-${route.join('-') || 'all'}" class="map__svg">
      <title id="map-title-${route.join('-') || 'all'}">${title || t(lang, 'home.map_alt')}</title>
      <rect width="${W}" height="${H}" class="map__bg" rx="12"/>
      ${[0.2, 0.4, 0.6, 0.8].map((f) => raw(`<path class="map__ridge" d="M0 ${Math.round(H * f)} Q ${W / 4} ${Math.round(H * f - 18)} ${W / 2} ${Math.round(H * f)} T ${W} ${Math.round(H * f)}"/>`))}
      ${lakes.map((p) => {
        const [x, y] = proj(Number(p.lat), Number(p.lon));
        const l = LAKES[p.key] || { rxKm: 4, ryKm: 2, rot: 0 };
        const rx = Math.max(kmToPx(l.rxKm), 5);
        const ry = Math.max(kmToPx(l.ryKm), 3);
        return raw(`<ellipse class="map__lake" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" transform="rotate(${l.rot} ${x.toFixed(1)} ${y.toFixed(1)})"/>`);
      })}
      ${routePts.length > 1 ? raw(`<polyline class="map__route" points="${routePts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}"/>`) : ''}
      ${dots.map((p) => {
        const [x, y] = proj(Number(p.lat), Number(p.lon));
        const on = route.includes(p.key) || highlight.includes(p.key);
        return html`<g class="map__place${on ? ' is-on' : ''}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${on ? 7 : 5}"/><text x="${(x + 11).toFixed(1)}" y="${(y + 5).toFixed(1)}">${label(p)}</text></g>`;
      })}
      ${lakes.map((p) => {
        const [x, y] = proj(Number(p.lat), Number(p.lon));
        const on = route.includes(p.key) || highlight.includes(p.key);
        return html`<text class="map__lake-label${on ? ' is-on' : ''}" x="${x.toFixed(1)}" y="${(y + (p.key === 'issyk-kul' ? 6 : 26)).toFixed(1)}" text-anchor="middle">${label(p)}</text>`;
      })}
    </svg>
    <figcaption class="small muted">${t(lang, 'home.map_note')}</figcaption>
  </figure>`;
}

export function stars(rating, lang) {
  return html`<span class="stars" role="img" aria-label="${t(lang, 'reviews.rating', { rating })}">${Array.from({ length: 5 }, (_, i) => raw(`<span aria-hidden="true" class="${i < rating ? 'on' : ''}">★</span>`))}</span>`;
}

export { assetUrl };
