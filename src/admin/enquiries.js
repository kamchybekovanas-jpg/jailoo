// Enquiry inbox (ADM-08): filters, detail with event log and notes, status, assignee, CSV export.
import { html } from '../lib/html.js';
import { q, q1 } from '../lib/db/index.js';
import { listEnquiries, getEnquiry, updateEnquiry, exportCsv, STATUSES, TYPES } from '../services/enquiries.js';
import { outboxHealth } from '../services/outbox.js';
import { listCustomers } from '../services/customers.js';
import { getGapReport } from './gaps.js';
import { adminPage, csrfField, select, input, field, statusBadge, fmtDate, ROLE_CAN } from './layout.js';

const STATUS_LABEL = { new: 'New', contacted: 'Contacted', proposal_sent: 'Proposal sent', won: 'Won', lost: 'Lost', spam: 'Spam' };
const money = (c) => (c == null ? '—' : `USD ${Math.round(c / 100).toLocaleString('en-US')}`);

function filtersFrom(query) {
  const f = {};
  if (STATUSES.includes(query.status)) f.status = query.status;
  if (TYPES.includes(query.type)) f.type = query.type;
  if (/^\d{4}-\d{2}-\d{2}$/.test(query.from || '')) f.from = query.from;
  if (/^\d{4}-\d{2}-\d{2}$/.test(query.to || '')) f.to = query.to;
  if (query.assignee === 'none' || /^\d+$/.test(query.assignee || '')) f.assignee = query.assignee;
  if (query.q) f.search = String(query.q).slice(0, 100);
  return f;
}

export function registerEnquiryAdmin(router, { guard }) {
  router.get('/admin', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.enquiriesRead))) return;
    const [counts, week, health, latest, licences] = await Promise.all([
      q("SELECT status, count(*)::int AS n FROM enquiries GROUP BY status"),
      q1(`SELECT count(*)::int AS n, count(*) FILTER (WHERE tour_id IS NOT NULL AND travellers IS NOT NULL AND preferred_month IS NOT NULL)::int AS complete
          FROM enquiries WHERE created_at > now() - interval '30 days' AND status <> 'spam'`),
      outboxHealth(),
      q("SELECT reference, name, type, status, created_at FROM enquiries WHERE status <> 'spam' ORDER BY id DESC LIMIT 8"),
      q("SELECT id, original_name, credit, licence_expiry FROM media WHERE licence_expiry IS NOT NULL AND licence_expiry < current_date + 30 ORDER BY licence_expiry LIMIT 10"),
    ]);
    const c = Object.fromEntries(counts.map((r) => [r.status, r.n]));
    const canContent = ROLE_CAN.content.includes(ctx.state.user.role);
    const gaps = canContent ? (await getGapReport()).length : null;
    const median = await q1(`SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM (ev.created_at - e.created_at))) AS s
      FROM enquiries e JOIN LATERAL (SELECT created_at FROM enquiry_events WHERE enquiry_id = e.id AND type = 'status_changed' ORDER BY id LIMIT 1) ev ON true
      WHERE e.created_at > now() - interval '90 days'`);
    const medianH = median?.s ? (Number(median.s) / 3600).toFixed(1) : '—';
    ctx.html(
      200,
      adminPage({
        ctx,
        title: 'Dashboard',
        active: '/admin',
        body: html`<h1>Dashboard</h1>
      <div class="kpis">
        <a class="kpi" href="/admin/enquiries?status=new"><span class="kpi__n">${c.new || 0}</span><span>New enquiries</span></a>
        <div class="kpi"><span class="kpi__n">${week.n}</span><span>Enquiries, last 30 days</span></div>
        <div class="kpi"><span class="kpi__n">${week.n ? Math.round((week.complete / week.n) * 100) : 0}%</span><span>With tour, month and group size (G3)</span></div>
        <div class="kpi"><span class="kpi__n">${medianH} h</span><span>Median time to first status change (G4)</span></div>
        <div class="kpi${health.stale || health.dead ? ' kpi--alert' : ''}"><span class="kpi__n">${health.pending}/${health.dead}</span><span>Notifications pending / dead-lettered</span></div>
        ${gaps !== null ? html`<a class="kpi${gaps ? ' kpi--warn' : ''}" href="/admin/translations"><span class="kpi__n">${gaps}</span><span>Missing translations</span></a>` : ''}
      </div>
      ${health.stale || health.dead ? html`<p class="flash flash--err">Some notifications are delayed or failed. Enquiries are stored safely — open them and contact visitors manually, then check integration settings.</p>` : ''}
      <h2>Latest enquiries</h2>
      <table class="atable">
        <thead><tr><th>Reference</th><th>Name</th><th>Type</th><th>Status</th><th>Received</th></tr></thead>
        <tbody>${latest.map((e) => html`<tr><td><a href="/admin/enquiries/${e.reference}">${e.reference}</a></td><td>${e.name}</td><td>${e.type}</td><td>${statusBadge(e.status)}</td><td>${fmtDate(e.created_at)}</td></tr>`)}</tbody>
      </table>
      ${canContent && licences.length
        ? html`<h2>Image licences expiring within 30 days</h2><ul>${licences.map((m) => html`<li><a href="/admin/media#m${m.id}">${m.original_name || `#${m.id}`}</a> — ${m.credit} — ${m.licence_expiry}</li>`)}</ul>`
        : ''}`,
      }),
    );
  });

  router.get('/admin/enquiries', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.enquiriesRead))) return;
    const f = filtersFrom(ctx.query);
    const { rows, nextCursor } = await listEnquiries({ ...f, cursor: ctx.query.cursor, limit: 50 });
    const users = await q("SELECT id, name, email FROM users WHERE role IN ('owner','coordinator') AND NOT disabled ORDER BY name");
    const qs = new URLSearchParams(Object.entries({ ...ctx.query, cursor: undefined }).filter(([, v]) => v)).toString();
    ctx.html(
      200,
      adminPage({
        ctx,
        title: 'Enquiries',
        active: '/admin/enquiries',
        wide: true,
        body: html`<div class="head-row"><h1>Enquiries</h1><a class="abtn" href="/admin/enquiries/export.csv?${qs}">Export CSV</a></div>
      <form class="afilters" method="get" action="/admin/enquiries" role="search">
        ${field('Search', input('q', ctx.query.q, { id: 'q', placeholder: 'JL-2026-00042, name or email' }), { id: 'q' })}
        ${field('Status', select('status', f.status, STATUSES.map((s) => [s, STATUS_LABEL[s]]), { id: 'status', empty: 'All except spam' }), { id: 'status' })}
        ${field('Type', select('type', f.type, TYPES.map((s) => [s, s]), { id: 'type', empty: 'All' }), { id: 'type' })}
        ${field('From', input('from', f.from, { id: 'from', type: 'date' }), { id: 'from' })}
        ${field('To', input('to', f.to, { id: 'to', type: 'date' }), { id: 'to' })}
        ${field('Assignee', select('assignee', f.assignee, [['none', 'Unassigned'], ...users.map((u) => [u.id, u.name || u.email])], { id: 'assignee', empty: 'Anyone' }), { id: 'assignee' })}
        <button class="abtn abtn--primary" type="submit">Filter</button>
      </form>
      <table class="atable">
        <thead><tr><th>Reference</th><th>Received</th><th>Status</th><th>Type</th><th>Name</th><th>Tour / interest</th><th>Month</th><th>Pax</th><th>Estimate</th><th>Lang</th><th>Assignee</th></tr></thead>
        <tbody>
          ${rows.length
            ? rows.map(
                (e) => html`<tr${e.status === 'new' ? html` class="is-new"` : ''}>
              <td><a href="/admin/enquiries/${e.reference}">${e.reference}</a></td>
              <td>${fmtDate(e.created_at)}</td><td>${statusBadge(e.status)}</td><td>${e.type}</td>
              <td>${e.name}<br><span class="muted small">${e.email}</span></td>
              <td>${e.tour_title || '—'}</td><td>${e.preferred_month || '—'}</td><td>${e.travellers ?? '—'}</td>
              <td>${e.estimate_snapshot?.custom_quote ? 'Custom' : money(e.estimate_snapshot?.total_cents)}</td>
              <td>${e.language.toUpperCase()}</td><td>${e.assignee_name || e.assignee_email || '—'}</td></tr>`,
              )
            : html`<tr><td colspan="11">No enquiries match.</td></tr>`}
        </tbody>
      </table>
      ${nextCursor ? html`<p><a class="abtn" href="/admin/enquiries?${qs}${qs ? '&' : ''}cursor=${nextCursor}">Older →</a></p>` : ''}`,
      }),
    );
  });

  // Registered site customers (accounts created on /{lang}/account/register).
  router.get('/admin/customers', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.enquiriesWrite))) return;
    const search = ctx.query.q ? String(ctx.query.q).slice(0, 100) : '';
    const rows = await listCustomers({ search });
    ctx.html(
      200,
      adminPage({
        ctx,
        title: 'Customers',
        active: '/admin/customers',
        wide: true,
        body: html`<div class="head-row"><h1>Customers</h1><span class="muted">${rows.length}${rows.length === 200 ? '+' : ''} registered</span></div>
      <p class="muted small">People who created an account on the site. Enquiries they send while signed in are linked to their account and shown to them under “My account”.</p>
      <form class="afilters" method="get" action="/admin/customers" role="search">
        ${field('Search', input('q', search, { id: 'q', placeholder: 'Name or email' }), { id: 'q' })}
        <button class="abtn abtn--primary" type="submit">Search</button>
      </form>
      <table class="atable">
        <thead><tr><th>#</th><th>Name</th><th>Email</th><th>Phone</th><th>Email confirmed</th><th>Lang</th><th>Registered</th><th>Last sign-in</th><th>Enquiries</th></tr></thead>
        <tbody>
          ${rows.length
            ? rows.map(
                (c) => html`<tr><td>${c.id}</td><td>${c.name}</td><td><a href="mailto:${c.email}">${c.email}</a></td><td>${c.phone || '—'}</td>
              <td>${c.email_verified_at ? html`<span class="badge badge--won">yes</span>` : html`<span class="badge badge--warn">no</span>`}${c.google ? html` <span class="badge">Google</span>` : ''}</td>
              <td>${c.language.toUpperCase()}</td><td>${fmtDate(c.created_at)}</td><td>${c.last_login_at ? fmtDate(c.last_login_at) : '—'}</td>
              <td>${c.enquiries ? html`<a href="/admin/enquiries?q=${encodeURIComponent(c.email)}">${c.enquiries}</a>` : '0'}</td></tr>`,
              )
            : html`<tr><td colspan="9">${search ? 'No customers match.' : 'No registered customers yet.'}</td></tr>`}
        </tbody>
      </table>`,
      }),
    );
  });

  router.get('/admin/enquiries/export.csv', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.enquiriesWrite))) return;
    const csv = await exportCsv(filtersFrom(ctx.query));
    ctx.header('content-disposition', `attachment; filename="jailoo-enquiries-${new Date().toISOString().slice(0, 10)}.csv"`);
    ctx.send(200, csv, 'text/csv; charset=utf-8');
  });

  router.get('/admin/enquiries/:ref', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.enquiriesRead))) return;
    const e = await getEnquiry(ctx.params.ref);
    if (!e) return null;
    const canWrite = ROLE_CAN.enquiriesWrite.includes(ctx.state.user.role);
    const users = await q("SELECT id, name, email FROM users WHERE role IN ('owner','coordinator') AND NOT disabled ORDER BY name");
    const est = e.estimate_snapshot;
    const wa = e.phone ? `https://wa.me/${e.phone.replace(/[^\d]/g, '')}?text=${encodeURIComponent(`${e.reference} — `)}` : null;
    const eventText = (ev) => {
      const p = ev.payload || {};
      switch (ev.type) {
        case 'created':
          return `Enquiry created (bot check: ${p.turnstile || 'n/a'})`;
        case 'status_changed':
          return `Status ${STATUS_LABEL[p.from]} → ${STATUS_LABEL[p.to]}${p.reason ? ` — ${p.reason}` : ''}`;
        case 'assigned':
          return 'Assignee changed';
        case 'note':
          return p.text || '(note removed)';
        case 'telegram_sent':
          return 'Telegram alert delivered';
        case 'email_sent':
          return 'Staff email delivered';
        case 'ack_sent':
          return 'Acknowledgement email delivered to visitor';
        case 'notify_retry':
          return `${p.kind} failed (attempt ${p.attempt}), retrying: ${p.error}`;
        case 'notify_dead':
          return `${p.kind} failed permanently after ${p.attempts} attempts — owner alerted`;
        case 'email_bounced':
          return `Email bounced: ${p.detail || ''}`;
        default:
          return ev.type;
      }
    };
    ctx.html(
      200,
      adminPage({
        ctx,
        title: e.reference,
        active: '/admin/enquiries',
        body: html`<p class="small"><a href="/admin/enquiries">← All enquiries</a></p>
      <div class="head-row"><h1>${e.reference}</h1>${statusBadge(e.status)}</div>
      <div class="cols">
        <section>
          <h2>Details</h2>
          <dl class="dl">
            <dt>Received</dt><dd>${fmtDate(e.created_at)}</dd>
            <dt>Type</dt><dd>${e.type}</dd>
            <dt>Name</dt><dd>${e.name}</dd>
            <dt>Email</dt><dd><a href="mailto:${e.email}?subject=${encodeURIComponent(e.reference)}">${e.email}</a></dd>
            <dt>Account</dt><dd>${e.customer_id ? html`<a href="/admin/customers?q=${encodeURIComponent(e.customer_email || '')}">Registered customer #${e.customer_id}</a>${e.customer_email && e.customer_email !== e.email.toLowerCase() ? html` <span class="muted small">(${e.customer_email})</span>` : ''}` : html`<span class="muted">Guest (not signed in)</span>`}</dd>
            <dt>Phone / WhatsApp</dt><dd>${e.phone ? html`${e.phone} · <a href="${wa}" rel="noopener">Open WhatsApp</a>` : '—'}</dd>
            <dt>Language</dt><dd>${e.language.toUpperCase()}</dd>
            <dt>Tour</dt><dd>${e.tour_title ? html`<a href="/en/tours/${e.tour_slug}">${e.tour_title}</a>` : '—'}</dd>
            <dt>Experience</dt><dd>${e.experience_slug || '—'}</dd>
            <dt>Departure / month</dt><dd>${e.departure_start ? `${e.departure_start} → ${e.departure_end}` : e.preferred_month || '—'}</dd>
            <dt>Travellers</dt><dd>${e.travellers ?? '—'}${e.single_rooms ? ` (${e.single_rooms} single room${e.single_rooms > 1 ? 's' : ''})` : ''}</dd>
            <dt>Estimate at submission</dt><dd>${est ? (est.custom_quote ? `Custom quote (over ${est.custom_quote_over})` : html`${money(est.total_cents)} <span class="muted small">(${est.basis}, ${est.season}, tier ${est.tier.min_pax}–${est.tier.max_pax} at ${money(est.per_person_cents)}/pp${est.singles ? `, ${est.singles} × ${money(est.single_supplement_cents)}` : ''}) — non-binding snapshot</span>`) : '—'}</dd>
            <dt>Message</dt><dd class="pre">${e.message || '—'}</dd>
            <dt>Source</dt><dd>${Object.entries(e.utm || {}).map(([k, v]) => `${k}=${v}`).join(' · ') || '—'}${e.referrer ? html`<br><span class="small muted">${e.referrer}</span>` : ''}</dd>
            <dt>Bot check</dt><dd>${e.turnstile_status}${e.turnstile_status === 'unverified' ? ' — Cloudflare was unavailable; check manually' : ''}</dd>
          </dl>
          <h2>Notifications</h2>
          <table class="atable atable--compact"><thead><tr><th>Channel</th><th>Status</th><th>Attempts</th><th>Last error</th></tr></thead>
          <tbody>${e.jobs.map((j) => html`<tr><td>${j.kind}</td><td>${statusBadge(j.status)}</td><td>${j.attempts}</td><td class="small">${j.last_error || ''}</td></tr>`)}</tbody></table>
        </section>
        <section>
          ${canWrite
            ? html`<h2>Update</h2>
          <form method="post" action="/admin/enquiries/${e.reference}" class="aform">
            ${csrfField(ctx)}
            ${field('Status', select('status', e.status, STATUSES.map((s) => [s, STATUS_LABEL[s]]), { id: 'st' }), { id: 'st' })}
            ${field('Reason if lost', input('lost_reason', e.lost_reason, { id: 'lr', maxlength: 300 }), { id: 'lr' })}
            ${field('Assignee', select('assignee', e.assignee_id, users.map((u) => [u.id, u.name || u.email]), { id: 'as', empty: 'Unassigned' }), { id: 'as' })}
            ${field('Add a note', html`<textarea id="note" name="note" rows="4" maxlength="4000"></textarea>`, { id: 'note' })}
            <button class="abtn abtn--primary" type="submit">Save</button>
          </form>`
            : html`<p class="muted">Your role can view enquiries but not change them.</p>`}
          <h2>Activity</h2>
          <ol class="timeline">
            ${e.events.map((ev) => html`<li class="timeline__item timeline__item--${ev.type}"><span class="small muted">${fmtDate(ev.created_at)}${ev.user_email ? ` · ${ev.user_name || ev.user_email}` : ''}</span><p class="pre">${eventText(ev)}</p></li>`)}
          </ol>
        </section>
      </div>`,
      }),
    );
  });

  router.post('/admin/enquiries/:ref', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.enquiriesWrite))) return;
    const b = await ctx.body();
    try {
      await updateEnquiry(ctx.params.ref, { status: b.status, lostReason: b.lost_reason?.trim(), assigneeId: b.assignee ?? undefined, note: b.note }, ctx.state.user.id);
      ctx.redirect(`/admin/enquiries/${encodeURIComponent(ctx.params.ref)}?ok=saved`, 303);
    } catch (err) {
      if (err.status === 422) return ctx.redirect(`/admin/enquiries/${encodeURIComponent(ctx.params.ref)}?err=${encodeURIComponent(err.message)}`, 303);
      throw err;
    }
  });
}
