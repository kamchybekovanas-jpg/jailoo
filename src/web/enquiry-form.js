// The enquiry form (§7 "Plan your trip", ENQ-01). Works without JavaScript (plain POST);
// enquiry.js enhances it with inline validation, a live estimate and fetch submission.
import { randomUUID } from 'node:crypto';
import { html, attrs, jsonScript } from '../lib/html.js';
import { t, formatUsd, formatDateRange, monthName, formatKgs, formatDate } from '../lib/i18n.js';
import { tr } from '../services/i18n-content.js';
import { quote } from '../lib/pricing.js';
import { config } from '../config.js';
import { enquirySchema } from '../../public/js/shared/schemas.js';

const UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];

export function errorMessage(lang, e) {
  if (e.keyword === 'pattern' && e.params?.format && e.params.format !== 'pattern') return t(lang, `validation.pattern_${e.params.format}`);
  return t(lang, `validation.${e.keyword}`, e.params || {});
}

function nextMonths(lang, n = 18) {
  const out = [];
  const d = new Date();
  for (let i = 0; i < n; i++) {
    const y = d.getUTCFullYear() + Math.floor((d.getUTCMonth() + i) / 12);
    const m = ((d.getUTCMonth() + i) % 12) + 1;
    out.push({ value: `${y}-${String(m).padStart(2, '0')}`, label: `${monthName(lang, m)} ${y}` });
  }
  return out;
}

export function estimatePanel(lang, est, settings) {
  if (!est) return html`<p class="estimate__empty">${t(lang, 'plan.estimate_empty')}</p>`;
  if (est.custom_quote) {
    return html`<p class="estimate__figure estimate__figure--custom">${t(lang, 'pricing.custom_quote', { n: est.custom_quote_over })}</p>
      <p class="small muted">${t(lang, 'pricing.custom_quote_text')}</p>`;
  }
  return html`<p class="estimate__label label">${t(lang, 'plan.estimate_label')}</p>
    <p class="estimate__figure">${est.basis === 'from' ? html`<span class="estimate__from">${t(lang, 'plan.estimate_from')}</span> ` : ''}<span class="num">${formatUsd(lang, est.total_cents)}</span></p>
    <ul class="estimate__lines small">
      <li>${t(lang, 'plan.estimate_pp', { price: formatUsd(lang, est.per_person_cents), n: est.travellers })}</li>
      ${est.singles ? html`<li>${t(lang, 'plan.estimate_singles', { price: formatUsd(lang, est.single_supplement_cents), n: est.singles })}</li>` : ''}
      <li>${t(lang, 'plan.estimate_tier', { season: t(lang, `season.${est.tier.season}`), min: est.tier.min_pax, max: est.tier.max_pax })}</li>
    </ul>
    ${est.kgs && settings.show_kgs
      ? html`<p class="small muted">${formatKgs(lang, est.kgs.total)} · ${t(lang, 'plan.kgs_note', { date: formatDate(lang, est.kgs.rate_date) })}</p>`
      : ''}
    <p class="small muted">${t(lang, 'pricing.disclaimer')}</p>`;
}

/**
 * @param {object} o { lang, cat, settings, values, errors, mode: 'trip'|'partner', action, pageFields }
 */
export function enquiryForm(o) {
  const { lang, cat, settings, mode = 'trip' } = o;
  const v = o.values || {};
  const errors = o.errors || [];
  const errFor = (f) => errors.find((e) => e.field === f);
  const err = (f) => {
    const e = errFor(f);
    return e ? html`<p class="field__error" id="err-${f}">${errorMessage(lang, e)}</p>` : html`<p class="field__error" id="err-${f}" hidden></p>`;
  };
  const inv = (f, hintId) => attrs({ 'aria-invalid': errFor(f) ? 'true' : null, 'aria-describedby': [hintId, `err-${f}`].filter(Boolean).join(' ') });
  const type = v.type || (mode === 'partner' ? 'partner' : v.interest ? 'experience' : v.tour ? 'tour' : 'tour');
  const tours = cat.tours;
  const selTour = tours.find((x) => x.slug === v.tour);
  const paxForEstimate = Number(v.travellers ?? 2);
  const est = selTour && Number.isInteger(paxForEstimate) && paxForEstimate >= 1 && paxForEstimate <= 20 ? quote(selTour, { travellers: paxForEstimate, singles: Number(v.single_rooms) || 0, departureId: Number(v.departure) || null, month: v.month || null }, { kgsRate: settings.show_kgs ? Number(settings.kgs_rate) : null, kgsRateDate: settings.kgs_rate_date }) : null;
  const idem = v.idempotency_key || randomUUID();
  const turnstile = config.turnstile.siteKey;

  // Client data for enquiry.js: departures per tour (no prices — PRC-01).
  const clientData = {
    lang,
    tours: Object.fromEntries(
      tours.map((x) => [x.slug, { departures: x.departures.filter((d) => d.status !== 'full').map((d) => ({ id: d.id, label: `${formatDateRange(lang, d.start_date, d.end_date)} · ${t(lang, 'common.seats_left', { count: d.seats_left })}` })), max: x.tiers.length ? Math.max(...x.tiers.map((r) => r.max_pax)) : 0 }]),
    ),
    messages: Object.fromEntries(['required', 'type', 'enum', 'const', 'minLength', 'maxLength', 'format', 'pattern', 'pattern_phone', 'pattern_month', 'minimum', 'maximum', 'maxField'].map((k) => [k, t(lang, `validation.${k}`)])),
    errorsTitle: t(lang, 'form.errors_title'),
    genericError: t(lang, 'form.error_generic'),
    botError: t(lang, 'form.error_bot'),
    rateError: t(lang, 'form.error_rate'),
    sending: t(lang, 'form.sending'),
  };

  const summary = errors.length
    ? html`<div class="form-errors" role="alert" tabindex="-1" data-error-summary>
        <p><strong>${t(lang, 'form.errors_title', { count: errors.length })}</strong></p>
        <ul>${errors.map((e) => html`<li><a href="#f-${e.field}">${t(lang, `form.${e.field}`)}: ${errorMessage(lang, e)}</a></li>`)}</ul>
      </div>`
    : html`<div class="form-errors" role="alert" tabindex="-1" data-error-summary hidden></div>`;

  const privacyLink = html`<a href="/${lang}/privacy" target="_blank" rel="noopener">${t(lang, 'form.consent_link')}</a>`;
  const consentText = t(lang, 'form.consent', { privacy: '\u0000' }).split('\u0000');

  return html`<form class="enquiry" method="post" action="${o.action}" novalidate data-enquiry-form data-mode="${mode}">
    <script type="application/json" data-enquiry-data>${jsonScript(clientData)}</script>
    <script type="application/json" data-enquiry-schema>${jsonScript(enquirySchema)}</script>
    ${summary}
    <input type="hidden" name="idempotency_key" value="${idem}">
    <input type="hidden" name="lang" value="${lang}">
    ${UTM.map((k) => html`<input type="hidden" name="${k}" value="${v[k] || ''}" data-utm="${k}">`)}
    <input type="hidden" name="referrer" value="${v.referrer || ''}" data-referrer>
    <div class="hp" aria-hidden="true">
      <label for="f-website">${t(lang, 'form.honeypot')}</label>
      <input type="text" id="f-website" name="website" tabindex="-1" autocomplete="off">
    </div>

    ${mode === 'partner'
      ? html`<input type="hidden" name="type" value="partner">`
      : html`<fieldset class="fieldset">
      <legend class="h3">${t(lang, 'form.legend_trip')}</legend>
      <div class="field">
        <span class="field__label" id="lbl-type">${t(lang, 'form.type')}</span>
        <div class="choices" role="radiogroup" aria-labelledby="lbl-type">
          ${['tour', 'experience', 'general'].map(
            (x) => html`<label class="choice"><input type="radio" name="type" value="${x}"${attrs({ checked: type === x, id: x === 'tour' ? 'f-type' : null })}> <span>${t(lang, `form.type_${x}`)}</span></label>`,
          )}
        </div>
        ${err('type')}
      </div>
      <div class="field" data-show-for="tour">
        <label class="field__label" for="f-tour">${t(lang, 'form.tour')} <span class="muted small">(${t(lang, 'common.optional')})</span></label>
        <select id="f-tour" name="tour" data-quote-input${inv('tour')}>
          <option value="">${t(lang, 'form.tour_none')}</option>
          ${tours.map((x) => html`<option value="${x.slug}"${attrs({ selected: x.slug === v.tour })}>${tr(x.i18n, lang, 'title')}</option>`)}
        </select>
        ${err('tour')}
      </div>
      <div class="field" data-show-for="experience">
        <label class="field__label" for="f-interest">${t(lang, 'form.interest')}</label>
        <select id="f-interest" name="interest"${inv('interest')}>
          <option value="">${t(lang, 'form.interest_none')}</option>
          ${cat.experiences.map((x) => html`<option value="${x.slug}"${attrs({ selected: x.slug === v.interest })}>${tr(x.i18n, lang, 'title')}</option>`)}
        </select>
        ${err('interest')}
      </div>
      <div class="field-row">
        <div class="field" data-show-for="tour">
          <label class="field__label" for="f-departure">${t(lang, 'form.departure')}</label>
          <select id="f-departure" name="departure" data-quote-input${inv('departure')}>
            <option value="">${t(lang, 'form.departure_none')}</option>
            ${tours
              .filter((x) => !v.tour || x.slug === v.tour)
              .map((x) =>
                x.departures.length
                  ? html`<optgroup label="${tr(x.i18n, lang, 'title')}" data-tour="${x.slug}">
                  ${x.departures.filter((d) => d.status !== 'full').map((d) => html`<option value="${d.id}"${attrs({ selected: String(d.id) === String(v.departure) })}>${formatDateRange(lang, d.start_date, d.end_date)} · ${t(lang, 'common.seats_left', { count: d.seats_left })}</option>`)}
                </optgroup>`
                  : '',
              )}
          </select>
          ${err('departure')}
        </div>
        <div class="field">
          <label class="field__label" for="f-month">${t(lang, 'form.month')}</label>
          <select id="f-month" name="month" data-quote-input${inv('month')}>
            <option value="">${t(lang, 'form.month_none')}</option>
            ${nextMonths(lang).map((m) => html`<option value="${m.value}"${attrs({ selected: m.value === v.month })}>${m.label}</option>`)}
          </select>
          ${err('month')}
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field__label" for="f-travellers">${t(lang, 'form.travellers')}</label>
          <input id="f-travellers" name="travellers" type="number" inputmode="numeric" min="1" max="20" step="1" value="${v.travellers ?? 2}" data-quote-input${inv('travellers')}>
          ${err('travellers')}
        </div>
        <div class="field">
          <label class="field__label" for="f-single_rooms">${t(lang, 'form.single_rooms')}</label>
          <input id="f-single_rooms" name="single_rooms" type="number" inputmode="numeric" min="0" max="20" step="1" value="${v.single_rooms ?? 0}" data-quote-input${inv('single_rooms', 'hint-single')}>
          <p class="field__hint" id="hint-single">${t(lang, 'form.single_rooms_hint')}</p>
          ${err('single_rooms')}
        </div>
      </div>
    </fieldset>`}

    <fieldset class="fieldset">
      <legend class="h3">${t(lang, 'form.legend_contact')}</legend>
      <div class="field">
        <label class="field__label" for="f-name">${t(lang, 'form.name')}</label>
        <input id="f-name" name="name" type="text" autocomplete="name" required maxlength="120" value="${v.name || ''}"${inv('name')}>
        ${err('name')}
      </div>
      <div class="field">
        <label class="field__label" for="f-email">${t(lang, 'form.email')}</label>
        <input id="f-email" name="email" type="email" autocomplete="email" required maxlength="200" value="${v.email || ''}"${inv('email')}>
        ${err('email')}
      </div>
      <div class="field">
        <label class="field__label" for="f-phone">${t(lang, 'form.phone')} <span class="muted small">(${t(lang, 'common.optional')})</span></label>
        <input id="f-phone" name="phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="32" placeholder="+" value="${v.phone || ''}"${inv('phone', 'hint-phone')}>
        <p class="field__hint" id="hint-phone">${t(lang, 'form.phone_hint')}</p>
        ${err('phone')}
      </div>
      <div class="field">
        <label class="field__label" for="f-message">${mode === 'partner' ? t(lang, 'form.partner_kind') : t(lang, 'form.message')}</label>
        <textarea id="f-message" name="message" rows="5" maxlength="2000" data-counter${inv('message', 'hint-message')}>${v.message || ''}</textarea>
        <p class="field__hint" id="hint-message">${t(lang, 'form.message_hint', { max: 2000 })} <span data-counter-out aria-live="polite"></span></p>
        ${err('message')}
      </div>
      <div class="field field--check">
        <label class="check" for="f-consent">
          <input id="f-consent" name="consent" type="checkbox" value="true" required${inv('consent')}>
          <span>${consentText[0]}${privacyLink}${consentText[1] || ''}</span>
        </label>
        ${err('consent')}
      </div>
      ${turnstile ? html`<div class="cf-turnstile" data-sitekey="${turnstile}" data-language="${lang}" data-size="flexible"></div>` : ''}
      ${errFor('turnstile') ? html`<p class="field__error">${t(lang, 'form.error_bot')}</p>` : ''}
      ${turnstile ? html`<noscript><p class="small muted">${t(lang, 'plan.noscript')}</p></noscript>` : ''}
    </fieldset>
    <div class="form-actions">
      <button class="btn btn--primary btn--lg" type="submit" data-submit>${mode === 'partner' ? t(lang, 'partners.apply') : t(lang, 'form.submit')}</button>
      <p class="form-status small" role="status" aria-live="polite" data-form-status></p>
    </div>
  </form>
  ${mode === 'trip'
    ? html`<aside class="estimate" aria-labelledby="estimate-title" data-estimate>
    <h2 class="h3" id="estimate-title">${t(lang, 'plan.estimate_title')}</h2>
    <div class="estimate__body" aria-live="polite" data-estimate-body>${estimatePanel(lang, est, settings)}</div>
  </aside>`
    : ''}`;
}
