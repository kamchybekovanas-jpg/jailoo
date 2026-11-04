// Media library + rights register, translations/glossary, settings, users, audit, privacy requests.
import { html } from '../lib/html.js';
import { q, q1, tx } from '../lib/db/index.js';
import { config, LANGS } from '../config.js';
import { FIELDS, loadTranslations, saveTranslations } from '../services/i18n-content.js';
import { listMedia, uploadMedia, updateMediaMeta, deleteMedia, mediaProblems } from '../services/media.js';
import { imagesAvailable } from '../lib/images.js';
import { getSettings, setSetting, SETTING_DEFAULTS } from '../services/settings.js';
import { listUsers, inviteUser, updateUser, deleteUser, createUserToken, ROLES } from '../services/auth.js';
import { listAudit, audit } from '../services/audit.js';
import { findByEmail, exportPersonData, deletePersonData } from '../services/enquiries.js';
import { invalidateCatalogue } from '../services/catalogue.js';
import { mediaUrl } from '../web/ui.js';
import { getGapReport } from './gaps.js';
import { invitationEmail, resetEmail } from './emails.js';
import { adminPage, csrfField, field, input, select, checkbox, i18nRows, fmtDate, ROLE_CAN } from './layout.js';

export function registerSystemAdmin(router, { guard }) {
  // ================================================================ media (ADM-07)
  router.get('/admin/media', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.content))) return;
    const media = await listMedia({ limit: 500 });
    const usage = await q(`SELECT id AS media_id FROM media m WHERE EXISTS (SELECT 1 FROM tours t WHERE t.hero_media_id = m.id OR m.id = ANY(t.gallery_media_ids)) OR EXISTS (SELECT 1 FROM experiences e WHERE e.media_id = m.id)`);
    const used = new Set(usage.map((u) => u.media_id));
    ctx.html(
      200,
      adminPage({
        ctx,
        title: 'Media',
        active: '/admin/media',
        wide: true,
        body: html`<h1>Media library and rights register</h1>
      ${imagesAvailable() ? '' : html`<p class="flash flash--err">Image processing (sharp) is not installed on this server, so uploads are disabled. Run <code>npm install</code>.</p>`}
      <section class="panel"><h2>Upload</h2>
        <form method="post" action="/admin/media" enctype="multipart/form-data" class="aform">
          ${csrfField(ctx)}
          <div class="grid-3">
            ${field('Image (JPEG, PNG or WebP, ≤ 20 MB)', html`<input id="file" type="file" name="file" accept="image/jpeg,image/png,image/webp" required>`, { id: 'file' })}
            ${field('Author / credit', input('credit', '', { id: 'credit', required: true }), { id: 'credit' })}
            ${field('Licence', input('licence', '', { id: 'lic', required: true, placeholder: 'Owned / CC BY 4.0 / licensed until…' }), { id: 'lic' })}
            ${field('Licence expiry', input('licence_expiry', '', { id: 'exp', type: 'date' }), { id: 'exp', hint: 'Leave empty for perpetual licences.' })}
          </div>
          ${i18nRows('i18n', {}, ['alt', 'caption'], { labels: { alt: 'alt text (required)', caption: 'caption (place name)' } })}
          <p class="af__hint">EXIF data including GPS location is removed; AVIF, WebP and JPEG variants are generated automatically.</p>
          <button class="abtn abtn--primary" type="submit">Upload</button>
        </form>
      </section>
      <section class="panel"><h2>Images (${media.length})</h2>
        <div class="media-grid">
        ${media.map((m) => {
          const p = mediaProblems(m);
          const v = (m.variants || []).find((x) => x.format === 'webp' && x.w <= 960) || (m.variants || [])[0];
          return html`<form method="post" action="/admin/media/${m.id}" class="media-card${p.length ? ' has-problems' : ''}" id="m${m.id}">
            ${csrfField(ctx)}
            ${v ? html`<img src="${mediaUrl(v.key)}" alt="" loading="lazy" width="320" height="200">` : ''}
            <p class="small"><strong>#${m.id}</strong> · ${m.width}×${m.height}${m.is_placeholder ? ' · placeholder' : ''}${used.has(m.id) ? ' · in use' : ''}</p>
            ${p.length ? html`<p class="small err">Blocks publishing: ${p.join(', ')}</p>` : ''}
            ${field('Credit', input('credit', m.credit, { label: 'Credit' }))}
            ${field('Licence', input('licence', m.licence, { label: 'Licence' }))}
            ${field('Expiry', input('licence_expiry', m.licence_expiry, { type: 'date', label: 'Licence expiry' }))}
            ${LANGS.map((l) => html`${field(`Alt ${l.toUpperCase()}`, input(`i18n[${l}][alt]`, m.i18n?.[l]?.alt, { label: `Alt ${l}`, cls: m.i18n?.[l]?.alt ? '' : 'is-missing' }))}${field(`Caption ${l.toUpperCase()}`, input(`i18n[${l}][caption]`, m.i18n?.[l]?.caption, { label: `Caption ${l}` }))}`)}
            <div class="row-actions"><button class="abtn abtn--sm abtn--primary" type="submit">Save</button>
            ${used.has(m.id) ? '' : html`<button class="abtn abtn--sm abtn--ghost" type="submit" name="_delete" value="1" data-confirm-click="Delete this image and all its variants?">Delete</button>`}</div>
          </form>`;
        })}
        </div>
      </section>`,
      }),
    );
  });

  router.post('/admin/media', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.content))) return;
    const { fields, files } = await ctx.body({ limit: 21 * 1024 * 1024 });
    const file = files?.find((f) => f.field === 'file');
    if (!file) return ctx.redirect(`/admin/media?err=${encodeURIComponent('Choose an image to upload.')}`, 303);
    if (file.data.length > 20 * 1024 * 1024) return ctx.redirect(`/admin/media?err=${encodeURIComponent('The image is larger than 20 MB.')}`, 303);
    try {
      const row = await uploadMedia({ data: file.data, originalName: file.filename, userId: ctx.state.user.id, meta: { credit: fields.credit, licence: fields.licence, licence_expiry: fields.licence_expiry || null, i18n: fields.i18n } });
      await audit({ userId: ctx.state.user.id, action: 'upload', entity: 'media', entityId: row.id });
      ctx.redirect(`/admin/media?ok=uploaded#m${row.id}`, 303);
    } catch (err) {
      if (err.status) return ctx.redirect(`/admin/media?err=${encodeURIComponent(err.message)}`, 303);
      throw err;
    }
  });

  router.post('/admin/media/:id', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.content))) return;
    const id = Number(ctx.params.id);
    const b = await ctx.body({ limit: 64 * 1024 });
    try {
      if (b._delete) {
        await deleteMedia(id);
        await audit({ userId: ctx.state.user.id, action: 'delete', entity: 'media', entityId: id });
        return ctx.redirect('/admin/media?ok=deleted', 303);
      }
      await updateMediaMeta(id, b);
      await audit({ userId: ctx.state.user.id, action: 'update', entity: 'media', entityId: id });
      invalidateCatalogue();
      ctx.redirect(`/admin/media?ok=saved#m${id}`, 303);
    } catch (err) {
      if (err.status) return ctx.redirect(`/admin/media?err=${encodeURIComponent(err.message)}`, 303);
      throw err;
    }
  });

  // ================================================================ translations gap report + glossary
  router.get('/admin/translations', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.content))) return;
    const gaps = await getGapReport();
    const glossary = await q('SELECT * FROM glossary ORDER BY key');
    const gTr = await loadTranslations('glossary', glossary.map((g) => g.id));
    const byLang = Object.fromEntries(LANGS.map((l) => [l, gaps.filter((g) => g.lang === l).length]));
    ctx.html(
      200,
      adminPage({
        ctx,
        title: 'Translations',
        active: '/admin/translations',
        wide: true,
        body: html`<h1>Translations</h1>
      <p>Missing fields fall back to English on the public site and are listed here until filled. Launch target: zero.</p>
      <p>${LANGS.map((l) => html`<span class="badge ${byLang[l] ? 'badge--warn' : 'badge--ok'}">${l.toUpperCase()}: ${byLang[l]} missing</span> `)}</p>
      ${gaps.length
        ? html`<table class="atable atable--compact"><thead><tr><th>Item</th><th>Language</th><th>Field</th></tr></thead><tbody>
        ${gaps.slice(0, 500).map((g) => html`<tr><td><a href="${g.href}">${g.entity}: ${g.label}</a></td><td>${g.lang.toUpperCase()}</td><td>${g.field}</td></tr>`)}</tbody></table>`
        : html`<p class="flash flash--ok">Every public string is translated in all three languages.</p>`}
      <section class="panel" id="glossary"><h2>Glossary — place names and fixed terms</h2>
        <p class="af__hint">Use these spellings everywhere. Kyrgyz is written in Cyrillic only.</p>
        <form method="post" action="/admin/glossary" class="aform">
          ${csrfField(ctx)}
          <table class="atable atable--form"><thead><tr><th>Key</th>${LANGS.map((l) => html`<th>${l.toUpperCase()}</th>`)}</tr></thead><tbody>
          ${[...glossary, { id: 'new', key: '' }].map((g) => html`<tr><td>${input(`g[${g.id}][key]`, g.key, { label: 'Key', placeholder: g.id === 'new' ? 'new term key' : '' })}</td>${LANGS.map((l) => html`<td>${input(`g[${g.id}][${l}]`, gTr.get(g.id)?.[l]?.term, { label: `${g.key} ${l}`, cls: g.id !== 'new' && !gTr.get(g.id)?.[l]?.term ? 'is-missing' : '' })}</td>`)}</tr>`)}
          </tbody></table>
          <button class="abtn abtn--primary" type="submit">Save glossary</button>
        </form>
      </section>`,
      }),
    );
  });

  router.post('/admin/glossary', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.content))) return;
    const b = await ctx.body({ limit: 256 * 1024 });
    await tx(async (c) => {
      for (const [id, row] of Object.entries(b.g || {})) {
        const key = String(row.key || '').trim().toLowerCase().replace(/\s+/g, '-').slice(0, 60);
        if (!key) {
          if (id !== 'new') {
            await c.query('DELETE FROM glossary WHERE id = $1', [Number(id)]);
            await c.query("DELETE FROM translations WHERE entity = 'glossary' AND entity_id = $1", [Number(id)]);
          }
          continue;
        }
        let gid = Number(id);
        if (id === 'new') gid = (await c.query('INSERT INTO glossary (key) VALUES ($1) ON CONFLICT (key) DO UPDATE SET key = EXCLUDED.key RETURNING id', [key])).rows[0].id;
        else await c.query('UPDATE glossary SET key = $2 WHERE id = $1', [gid, key]);
        await saveTranslations(c, 'glossary', gid, Object.fromEntries(LANGS.map((l) => [l, { term: row[l] }])), ['term']);
      }
    });
    await audit({ userId: ctx.state.user.id, action: 'update', entity: 'glossary' });
    ctx.redirect('/admin/translations?ok=saved#glossary', 303);
  });

  // ================================================================ settings (owner)
  const SETTING_FORM = [
    ['company_name', 'Company name'],
    ['legal_name', 'Legal name (footer, emails)'],
    ['registration_number', 'Registration / licence number'],
    ['address', 'Address'],
    ['contact_email', 'Public contact email'],
    ['phone', 'Phone (international format)'],
    ['whatsapp', 'WhatsApp number (digits only, with country code)'],
    ['telegram_username', 'Telegram username (without @)'],
    ['instagram_url', 'Instagram URL'],
    ['reply_time_hours', 'Promised reply time (hours)', 'number'],
    ['policy_version', 'Current privacy policy version (stored with each enquiry)'],
    ['kgs_rate', 'KGS per 1 USD (reference rate)', 'number'],
    ['kgs_rate_date', 'Reference rate date', 'date'],
    ['kgs_rate_source', 'Reference rate source'],
  ];
  router.get('/admin/settings', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.owner))) return;
    const s = await getSettings();
    ctx.html(
      200,
      adminPage({
        ctx,
        title: 'Settings',
        active: '/admin/settings',
        body: html`<h1>Settings</h1>
      <form method="post" action="/admin/settings" class="aform aform--narrow">
        ${csrfField(ctx)}
        ${SETTING_FORM.map(([k, label, type]) => field(label, input(k, s[k], { id: `s-${k}`, type: type || 'text', step: type === 'number' ? 'any' : undefined }), { id: `s-${k}` }))}
        <div class="af">${checkbox('show_kgs', s.show_kgs, 'Show approximate KGS prices beside USD')}</div>
        ${field('Telegram alert format', select('telegram_alert_mode', s.telegram_alert_mode, [['full', 'Full (with contact details)'], ['minimal', 'Minimal (reference, tour, link only)']], { id: 's-tm' }), { id: 's-tm', hint: 'Minimal mode keeps personal data out of Telegram (§13).' })}
        <button class="abtn abtn--primary" type="submit">Save settings</button>
      </form>
      <section class="panel"><h2>Integrations</h2>
        <dl class="dl">
          <dt>Telegram bot</dt><dd>${config.telegram.token ? 'configured' : 'not configured (development log only)'}</dd>
          <dt>Email provider</dt><dd>${config.email.provider}${config.email.staffTo ? '' : ' · STAFF_NOTIFY_EMAIL not set (uses contact email)'}</dd>
          <dt>Turnstile</dt><dd>${config.turnstile.secretKey ? 'configured' : 'not configured'}</dd>
          <dt>Media storage</dt><dd>${config.s3 ? `S3 bucket ${config.s3.bucket}` : 'local disk (development only)'}</dd>
          <dt>Sentry</dt><dd>${config.sentryDsn ? 'configured' : 'not configured'}</dd>
        </dl>
        <form method="post" action="/admin/settings/test-notify">${csrfField(ctx)}<button class="abtn" type="submit">Send a test alert (Telegram + email)</button></form>
      </section>`,
      }),
    );
  });

  router.post('/admin/settings', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.owner))) return;
    const b = await ctx.body();
    const before = await getSettings();
    for (const [k, , type] of SETTING_FORM) {
      if (b[k] === undefined) continue;
      let v = String(b[k]).trim();
      if (type === 'number') v = Number(v) || SETTING_DEFAULTS[k];
      if (k === 'whatsapp') v = v.replace(/\D/g, '');
      if (k === 'telegram_username') v = v.replace(/^@/, '');
      await setSetting(k, v, ctx.state.user.id);
    }
    await setSetting('show_kgs', b.show_kgs === 'true', ctx.state.user.id);
    await setSetting('telegram_alert_mode', b.telegram_alert_mode === 'minimal' ? 'minimal' : 'full', ctx.state.user.id);
    const after = await getSettings();
    const diff = Object.fromEntries(Object.keys(after).filter((k) => JSON.stringify(after[k]) !== JSON.stringify(before[k])).map((k) => [k, { before: before[k], after: after[k] }]));
    await audit({ userId: ctx.state.user.id, action: 'update', entity: 'settings', diff });
    invalidateCatalogue();
    ctx.redirect('/admin/settings?ok=saved', 303);
  });

  router.post('/admin/settings/test-notify', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.owner))) return;
    const s = await getSettings();
    const to = config.email.staffTo || s.contact_email;
    await q("INSERT INTO outbox_jobs (kind, payload) VALUES ('user_email', $1::jsonb)", [JSON.stringify({ to, subject: '[Jailoo] Test notification', text: 'This is a test from the Jailoo back office. Email delivery works.', html: '<p>This is a test from the Jailoo back office. Email delivery works.</p>' })]);
    const { sendTelegram } = await import('../lib/notify/telegram.js');
    let tg = 'ok';
    try {
      await sendTelegram('✅ Jailoo test alert — Telegram delivery works.');
    } catch (err) {
      tg = err.message;
    }
    ctx.redirect(`/admin/settings?${tg === 'ok' ? 'ok=saved' : `err=${encodeURIComponent(`Telegram failed: ${tg}`)}`}`, 303);
  });

  // ================================================================ users (owner)
  router.get('/admin/users', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.owner))) return;
    const users = await listUsers();
    const link = ctx.query.link && !config.isProd ? String(ctx.query.link) : null;
    ctx.html(
      200,
      adminPage({
        ctx,
        title: 'Users',
        active: '/admin/users',
        body: html`<h1>Users and roles</h1>
      ${link ? html`<p class="flash flash--ok">Development: invitation link <code>${link}</code></p>` : ''}
      <table class="atable"><thead><tr><th>User</th><th>Role</th><th>2FA</th><th>Last sign-in</th><th>Actions</th></tr></thead><tbody>
      ${users.map(
        (u) => html`<tr><td><strong>${u.name || '—'}</strong><br><span class="small">${u.email}</span>${u.disabled ? html` <span class="badge badge--lost">disabled</span>` : ''}${!u.has_password ? html` <span class="badge badge--warn">invited</span>` : ''}${u.locked_until && new Date(u.locked_until) > new Date() ? html` <span class="badge badge--warn">locked</span>` : ''}</td>
        <td><form method="post" action="/admin/users/${u.id}" class="inline-form">${csrfField(ctx)}${select('role', u.role, ROLES.map((r) => [r, r]), { label: 'Role' })}<button class="abtn abtn--sm" type="submit" name="action" value="role">Change</button></form></td>
        <td>${u.totp_enabled ? 'on' : 'not set up'}</td><td class="small">${fmtDate(u.last_login_at)}</td>
        <td><form method="post" action="/admin/users/${u.id}" class="inline-form">${csrfField(ctx)}
          <button class="abtn abtn--sm" name="action" value="${u.disabled ? 'enable' : 'disable'}" type="submit">${u.disabled ? 'Enable' : 'Disable'}</button>
          <button class="abtn abtn--sm" name="action" value="reset_link" type="submit">Send reset link</button>
          <button class="abtn abtn--sm" name="action" value="reset2fa" type="submit" data-confirm-click="Reset two-factor? The user must enrol again at next sign-in.">Reset 2FA</button>
          ${u.id !== ctx.state.user.id ? html`<button class="abtn abtn--sm abtn--ghost" name="action" value="delete" type="submit" data-confirm-click="Delete this user permanently?">Delete</button>` : ''}
        </form></td></tr>`,
      )}</tbody></table>
      <section class="panel"><h2>Invite a user</h2>
        <form method="post" action="/admin/users" class="aform grid-3">
          ${csrfField(ctx)}
          ${field('Email', input('email', '', { id: 'ie', type: 'email', required: true }), { id: 'ie' })}
          ${field('Name', input('name', '', { id: 'in' }), { id: 'in' })}
          ${field('Role', select('role', 'coordinator', ROLES.map((r) => [r, r]), { id: 'ir' }), { id: 'ir', hint: 'Owner: everything. Editor: content. Coordinator: enquiries.' })}
          <div><button class="abtn abtn--primary" type="submit">Send invitation</button></div>
        </form>
      </section>`,
      }),
    );
  });

  router.post('/admin/users', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.owner))) return;
    const b = await ctx.body();
    try {
      const { user, token } = await inviteUser({ email: b.email, name: b.name, role: b.role }, ctx.state.user.id);
      const link = `${config.publicBaseUrl}/admin/invite/${token}`;
      await q("INSERT INTO outbox_jobs (kind, payload) VALUES ('user_email', $1::jsonb)", [JSON.stringify({ to: user.email, ...invitationEmail(link, user.role) })]);
      ctx.redirect(`/admin/users?ok=invited${config.isProd ? '' : `&link=${encodeURIComponent(link)}`}`, 303);
    } catch (err) {
      if (err.status) return ctx.redirect(`/admin/users?err=${encodeURIComponent(err.message)}`, 303);
      throw err;
    }
  });

  router.post('/admin/users/:id', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.owner))) return;
    const id = Number(ctx.params.id);
    const b = await ctx.body();
    try {
      switch (b.action) {
        case 'role':
          await updateUser(id, { role: b.role }, ctx.state.user.id);
          break;
        case 'disable':
          await updateUser(id, { disabled: true }, ctx.state.user.id);
          break;
        case 'enable':
          await updateUser(id, { disabled: false }, ctx.state.user.id);
          break;
        case 'reset2fa':
          await updateUser(id, { reset2fa: true }, ctx.state.user.id);
          break;
        case 'reset_link': {
          const u = await q1('SELECT email FROM users WHERE id = $1', [id]);
          if (u) {
            const token = await createUserToken(id, 'reset');
            const link = `${config.publicBaseUrl}/admin/reset/${token}`;
            await q("INSERT INTO outbox_jobs (kind, payload) VALUES ('user_email', $1::jsonb)", [JSON.stringify({ to: u.email, ...resetEmail(link) })]);
            await audit({ userId: ctx.state.user.id, action: 'reset_link_sent', entity: 'user', entityId: id });
            return ctx.redirect(`/admin/users?ok=reset_sent${config.isProd ? '' : `&link=${encodeURIComponent(link)}`}`, 303);
          }
          break;
        }
        case 'delete':
          if (id !== ctx.state.user.id) await deleteUser(id, ctx.state.user.id);
          return ctx.redirect('/admin/users?ok=deleted', 303);
        default:
          break;
      }
      ctx.redirect('/admin/users?ok=saved', 303);
    } catch (err) {
      if (err.status) return ctx.redirect(`/admin/users?err=${encodeURIComponent(err.message)}`, 303);
      throw err;
    }
  });

  // ================================================================ audit log (ADM-09)
  router.get('/admin/audit', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.owner))) return;
    const rows = await listAudit({ entity: ctx.query.entity || null, entityId: ctx.query.id || null, limit: 300 });
    const describe = (r) => {
      const d = r.diff;
      if (!d) return '';
      if (d.prices) {
        const fmt = (t) => t.map((x) => `${x.season} ${x.min_pax}–${x.max_pax}: $${Math.round(x.price_usd_cents / 100)}`).join(', ');
        return `Prices before: ${fmt(d.prices.before.tiers)} | after: ${fmt(d.prices.after?.tiers || [])}${JSON.stringify(d.prices.before.supplements) !== JSON.stringify(d.prices.after?.supplements) ? ` | supplements ${d.prices.before.supplements.map((s) => `${s.type} $${Math.round(s.price_usd_cents / 100)}`).join(', ')} → ${(d.prices.after?.supplements || []).map((s) => `${s.type} $${Math.round(s.price_usd_cents / 100)}`).join(', ')}` : ''}`;
      }
      return JSON.stringify(d).slice(0, 400);
    };
    ctx.html(
      200,
      adminPage({
        ctx,
        title: 'Audit log',
        active: '/admin/audit',
        wide: true,
        body: html`<h1>Audit log</h1>
      <form method="get" class="afilters">${field('Entity', select('entity', ctx.query.entity, ['tour', 'experience', 'page', 'faq', 'testimonial', 'media', 'user', 'settings', 'departure', 'glossary'].map((e) => [e, e]), { id: 'en', empty: 'All' }), { id: 'en' })}${field('ID', input('id', ctx.query.id, { id: 'eid' }), { id: 'eid' })}<button class="abtn" type="submit">Filter</button></form>
      <table class="atable atable--compact"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Entity</th><th>Details</th><th>IP</th></tr></thead><tbody>
      ${rows.map((r) => html`<tr><td class="small">${fmtDate(r.created_at)}</td><td class="small">${r.user_email || '—'}</td><td>${r.action}</td><td>${r.entity || ''} ${r.entity_id || ''}</td><td class="small mono">${describe(r)}</td><td class="small">${r.ip || ''}</td></tr>`)}
      </tbody></table>`,
      }),
    );
  });

  // ================================================================ privacy requests (§13)
  router.get('/admin/privacy', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.owner))) return;
    const email = String(ctx.query.email || '').trim().slice(0, 200);
    const found = email ? await findByEmail(email) : null;
    ctx.html(
      200,
      adminPage({
        ctx,
        title: 'Privacy requests',
        active: '/admin/privacy',
        body: html`<h1>Privacy requests</h1>
      <p>Answer access and deletion requests within 30 days. Enquiries are anonymised automatically 24 months after the last contact; spam is deleted after 30 days.</p>
      <form method="get" class="afilters">${field('Person’s email', input('email', email, { id: 'pe', type: 'email', required: true }), { id: 'pe' })}<button class="abtn abtn--primary" type="submit">Find</button></form>
      ${found
        ? found.length
          ? html`<p>${found.length} enquiry(ies): ${found.map((f) => html`<a href="/admin/enquiries/${f.reference}">${f.reference}</a> `)}</p>
          <form method="post" action="/admin/privacy/export" class="inline-form">${csrfField(ctx)}<input type="hidden" name="email" value="${email}"><button class="abtn" type="submit">Export JSON</button></form>
          <form method="post" action="/admin/privacy/delete" class="inline-form" data-confirm="Permanently delete all enquiries of this person?">${csrfField(ctx)}<input type="hidden" name="email" value="${email}"><button class="abtn abtn--ghost" type="submit">Delete all</button></form>`
          : html`<p>No enquiries found for this email.</p>`
        : ''}`,
      }),
    );
  });
  router.post('/admin/privacy/export', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.owner))) return;
    const b = await ctx.body();
    const data = await exportPersonData(b.email);
    await audit({ userId: ctx.state.user.id, action: 'privacy_export', entity: 'enquiry', diff: { count: data.length } });
    ctx.header('content-disposition', 'attachment; filename="jailoo-personal-data.json"');
    ctx.send(200, JSON.stringify(data, null, 2), 'application/json; charset=utf-8');
  });
  router.post('/admin/privacy/delete', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.owner))) return;
    const b = await ctx.body();
    const refs = await deletePersonData(b.email);
    await audit({ userId: ctx.state.user.id, action: 'privacy_delete', entity: 'enquiry', diff: { references: refs } });
    ctx.redirect('/admin/privacy?ok=deleted', 303);
  });
}
