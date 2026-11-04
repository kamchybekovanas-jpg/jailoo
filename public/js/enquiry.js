// Enquiry form enhancement: shared-schema validation (ENQ-02), live server-side
// estimate (PRC-02), idempotent fetch submission (ENQ-04). Without JS the form posts normally.
import { validate } from './shared/validate.js';
const track = (name, props) => window.jailooTrack?.(name, props);

const form = document.querySelector('[data-enquiry-form]');
if (form) init(form);

function init(form) {
  const data = JSON.parse(form.querySelector('[data-enquiry-data]').textContent);
  const schema = JSON.parse(form.querySelector('[data-enquiry-schema]').textContent);
  const lang = data.lang;
  const summary = form.querySelector('[data-error-summary]');
  const status = form.querySelector('[data-form-status]');
  const submit = form.querySelector('[data-submit]');
  const estimateBody = document.querySelector('[data-estimate-body]');
  const tourSel = form.querySelector('#f-tour');
  const depSel = form.querySelector('#f-departure');
  const monthSel = form.querySelector('#f-month');
  const travellers = form.querySelector('#f-travellers');
  const singles = form.querySelector('#f-single_rooms');
  let started = false;
  let sending = false;

  // UTM + referrer captured on the landing page (site.js)
  try {
    const utm = JSON.parse(sessionStorage.getItem('jl_utm') || '{}');
    form.querySelectorAll('[data-utm]').forEach((i) => !i.value && utm[i.name] && (i.value = utm[i.name]));
    const ref = form.querySelector('[data-referrer]');
    if (ref && !ref.value) ref.value = sessionStorage.getItem('jl_ref') || '';
  } catch {
    /* ignore */
  }

  const fieldLabel = (name) => {
    const el = form.querySelector(`#f-${name}`);
    const label = el && (form.querySelector(`label[for="f-${name}"]`) || el.closest('.field')?.querySelector('.field__label'));
    if (!label) return name;
    const text = (label.querySelector('span:not(.muted)') || label).textContent.replace(/\s+/g, ' ').trim();
    return text.length > 48 ? `${text.slice(0, 46)}…` : text.replace(/\(.*\)$/, '').trim();
  };
  const message = (e) => {
    if (e.keyword === 'pattern' && e.params?.format && e.params.format !== 'pattern') return data.messages[`pattern_${e.params.format}`];
    return (data.messages[e.keyword] || data.messages.type).replace(/\{(\w+)\}/g, (m, k) => e.params?.[k] ?? m);
  };

  // ---------- type switch: show only relevant fields ----------
  const applyType = () => {
    const type = form.querySelector('input[name="type"]:checked')?.value || 'tour';
    form.querySelectorAll('[data-show-for]').forEach((el) => {
      el.hidden = el.dataset.showFor !== type;
    });
  };
  form.querySelectorAll('input[name="type"]').forEach((r) => r.addEventListener('change', () => {
    applyType();
    refreshEstimate();
  }));
  applyType();

  // ---------- departures depend on the chosen tour ----------
  const fillDepartures = () => {
    if (!tourSel || !depSel) return;
    const current = depSel.value;
    const t = data.tours[tourSel.value];
    depSel.querySelectorAll('optgroup, option:not(:first-child)').forEach((o) => o.remove());
    for (const d of t?.departures || []) {
      const o = document.createElement('option');
      o.value = d.id;
      o.textContent = d.label;
      if (String(d.id) === current) o.selected = true;
      depSel.append(o);
    }
    depSel.disabled = !t || !t.departures.length;
  };
  tourSel?.addEventListener('change', fillDepartures);
  fillDepartures();
  depSel?.addEventListener('change', () => {
    if (depSel.value && monthSel) monthSel.value = '';
  });
  monthSel?.addEventListener('change', () => {
    if (monthSel.value && depSel) depSel.value = '';
  });

  // ---------- validation ----------
  const values = () => {
    const fd = new FormData(form);
    const v = {};
    for (const [k, val] of fd.entries()) v[k] = val;
    const type = v.type || 'tour';
    if (type !== 'tour') {
      delete v.tour;
      delete v.departure;
    }
    if (type !== 'experience') delete v.interest;
    if (type === 'general' || type === 'partner') {
      delete v.single_rooms;
      if (type === 'partner') delete v.travellers;
    }
    v.consent = form.querySelector('#f-consent')?.checked ? 'true' : '';
    return v;
  };
  const schemaInput = (v) => Object.fromEntries(Object.entries(v).filter(([k]) => k in schema.properties));

  const showFieldError = (name, msg) => {
    const el = form.querySelector(`#f-${name}`);
    const out = form.querySelector(`#err-${name}`);
    if (el) {
      if (msg) el.setAttribute('aria-invalid', 'true');
      else el.removeAttribute('aria-invalid');
    }
    if (out) {
      out.textContent = msg || '';
      out.hidden = !msg;
    }
  };
  const clearErrors = () => {
    form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
    form.querySelectorAll('.field__error[id^="err-"]').forEach((el) => {
      el.textContent = '';
      el.hidden = true;
    });
    summary.hidden = true;
    summary.innerHTML = '';
  };
  const showErrors = (errors) => {
    clearErrors();
    const seen = new Set();
    const items = [];
    for (const e of errors) {
      if (seen.has(e.field)) continue;
      seen.add(e.field);
      const msg = e.message || message(e);
      showFieldError(e.field, msg);
      items.push({ field: e.field, msg });
    }
    if (!items.length) return;
    const title = document.createElement('p');
    const strong = document.createElement('strong');
    strong.textContent = data.errorsTitle.replace('{count}', items.length);
    title.append(strong);
    const ul = document.createElement('ul');
    for (const it of items) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = `#f-${it.field}`;
      a.textContent = `${fieldLabel(it.field)}: ${it.msg}`;
      a.addEventListener('click', (ev) => {
        ev.preventDefault();
        form.querySelector(`#f-${it.field}`)?.focus();
      });
      li.append(a);
      ul.append(li);
    }
    summary.append(title, ul);
    summary.hidden = false;
    // Focus moves to the first invalid field (ENQ-02).
    const first = form.querySelector(`#f-${items[0].field}`);
    (first || summary).focus();
  };

  form.addEventListener('focusout', (e) => {
    const name = e.target.name;
    if (!name || !(name in schema.properties) || !e.target.value) return;
    const { errors } = validate(schema, schemaInput(values()));
    const err = errors.find((x) => x.field === name);
    showFieldError(name, err ? message(err) : '');
  });
  form.addEventListener('input', (e) => {
    if (!started) {
      started = true;
      track('enquiry_start', { tour: tourSel?.value || '', type: form.querySelector('input[name="type"]:checked')?.value || form.querySelector('input[name="type"]')?.value || 'tour', lang });
    }
    if (e.target.getAttribute('aria-invalid') === 'true') {
      const { errors } = validate(schema, schemaInput(values()));
      if (!errors.some((x) => x.field === e.target.name)) showFieldError(e.target.name, '');
    }
  });

  // ---------- character counter ----------
  const ta = form.querySelector('[data-counter]');
  const counterOut = form.querySelector('[data-counter-out]');
  if (ta && counterOut) {
    const upd = () => (counterOut.textContent = `${ta.value.length} / ${ta.maxLength}`);
    ta.addEventListener('input', upd);
    upd();
  }

  // ---------- live estimate (server-side; the browser holds no price table — PRC-01/02) ----------
  let quoteCtrl = null;
  let quoteTimer = null;
  function renderEstimate(q) {
    if (!estimateBody) return;
    estimateBody.replaceChildren();
    const d = q.display;
    const add = (tag, cls, text) => {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      el.textContent = text;
      estimateBody.append(el);
      return el;
    };
    if (q.custom_quote) {
      add('p', 'estimate__figure estimate__figure--custom', d.label);
      add('p', 'small muted', d.note);
      return;
    }
    add('p', 'estimate__label label', d.label);
    const fig = add('p', 'estimate__figure', '');
    if (d.basis) {
      const s = document.createElement('span');
      s.className = 'estimate__from';
      s.textContent = `${d.basis} `;
      fig.append(s);
    }
    const n = document.createElement('span');
    n.className = 'num';
    n.textContent = d.total;
    fig.append(n);
    const ul = document.createElement('ul');
    ul.className = 'estimate__lines small';
    for (const line of [d.per_person, d.singles, d.tier].filter(Boolean)) {
      const li = document.createElement('li');
      li.textContent = line;
      ul.append(li);
    }
    estimateBody.append(ul);
    if (d.kgs) add('p', 'small muted', d.kgs);
    add('p', 'small muted', d.disclaimer);
  }
  async function refreshEstimate() {
    if (!estimateBody || !tourSel) return;
    const type = form.querySelector('input[name="type"]:checked')?.value;
    const n = Number(travellers?.value);
    if (type !== 'tour' || !tourSel.value || !Number.isInteger(n) || n < 1 || n > 20) return;
    const params = new URLSearchParams({ tour: tourSel.value, travellers: String(n), singles: String(Math.min(Number(singles?.value) || 0, n)), lang });
    if (depSel?.value) params.set('departure', depSel.value);
    else if (monthSel?.value) params.set('month', monthSel.value);
    quoteCtrl?.abort();
    quoteCtrl = new AbortController();
    try {
      const res = await fetch(`/api/v1/quote?${params}`, { signal: quoteCtrl.signal, headers: { accept: 'application/json' } });
      if (!res.ok) return;
      const q = await res.json();
      renderEstimate(q);
      if (!q.custom_quote) track('estimate_shown', { tour: q.tour, travellers: String(q.travellers) });
    } catch {
      /* aborted or offline: keep the previous figure */
    }
  }
  form.querySelectorAll('[data-quote-input]').forEach((el) =>
    el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => {
      clearTimeout(quoteTimer);
      quoteTimer = setTimeout(refreshEstimate, 150);
    }),
  );
  if (tourSel?.value) refreshEstimate();

  // ---------- submit ----------
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending) return; // double-click protection (the idempotency key also covers resends)
    const v = values();
    const { valid, errors } = validate(schema, schemaInput(v));
    if (!valid) return showErrors(errors);
    clearErrors();
    sending = true;
    submit.disabled = true;
    submit.setAttribute('aria-disabled', 'true');
    const originalLabel = submit.textContent;
    submit.textContent = data.sending;
    status.textContent = data.sending;
    const turnstile = form.querySelector('[name="cf-turnstile-response"]');
    const payload = { ...v, consent: true };
    if (turnstile) payload['cf-turnstile-response'] = turnstile.value;
    try {
      const res = await fetch('/api/v1/enquiries', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json', 'idempotency-key': v.idempotency_key },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 201 || res.status === 200) {
        location.assign(body.thank_you_url);
        return;
      }
      if (res.status === 422) {
        if (body.reason === 'bot_check') {
          status.textContent = data.botError;
          window.turnstile?.reset?.();
        } else {
          showErrors(body.errors || []);
          status.textContent = '';
        }
      } else if (res.status === 429) {
        status.textContent = data.rateError;
      } else {
        status.textContent = data.genericError;
      }
    } catch {
      status.textContent = data.genericError;
    }
    sending = false;
    submit.disabled = false;
    submit.removeAttribute('aria-disabled');
    submit.textContent = originalLabel;
  });
}
