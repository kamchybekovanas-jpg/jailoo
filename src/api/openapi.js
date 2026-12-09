// OpenAPI 3.1 description of the Jailoo JSON API, served at /api/openapi.json and
// rendered by Swagger UI at /api/docs. Keep it in step with src/api/*.js — the test
// tests/integration/openapi.test.js fails when a route is missing here.

const json = (schema, example) => ({ 'application/json': { schema, ...(example ? { example } : {}) } });
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const problem = (description, example) => ({ description, content: { 'application/problem+json': { schema: ref('Problem'), ...(example ? { example } : {}) } } });

// Reusable error responses (RFC 9457 problem+json).
const E = {
  400: problem('Malformed request body (for example invalid JSON).', { type: 'about:blank', title: 'Bad Request', status: 400, detail: 'Invalid JSON body' }),
  401: problem('Not signed in, or the session has expired (idle 30 min, absolute 12 h).', { type: 'about:blank', title: 'Unauthorized', status: 401, detail: 'Sign in required' }),
  403: problem('Signed in, but the role does not allow this, or the CSRF token / Origin check failed.', { type: 'about:blank', title: 'Forbidden', status: 403, detail: 'Your role does not allow this action' }),
  404: problem('The resource does not exist.', { type: 'about:blank', title: 'Not Found', status: 404 }),
  409: problem('Conflicts with existing data (for example the slug is already used).', { type: 'about:blank', title: 'Conflict', status: 409, detail: 'Already exists (tours_slug_key)' }),
  413: problem('The body is larger than the limit for this endpoint.', { type: 'about:blank', title: 'Payload too large', status: 413 }),
  415: problem('Send `Content-Type: application/json` with a JSON object.', { type: 'about:blank', title: 'Unsupported Media Type', status: 415 }),
  422: problem('Validation failed. `errors[]` lists each field with a message in the requested language.', {
    type: 'about:blank',
    title: 'Unprocessable Content',
    status: 422,
    detail: 'validation',
    reason: 'validation',
    errors: [{ field: 'email', keyword: 'format', params: { format: 'email' }, message: 'Please enter a valid email address.' }],
  }),
  429: { description: 'Rate limit exceeded. Wait for the number of seconds in `Retry-After`.', headers: { 'Retry-After': { schema: { type: 'integer' }, description: 'Seconds until the limit resets' } }, content: { 'application/problem+json': { schema: ref('Problem') } } },
  500: problem('Unexpected server error. Retry later; the error is logged with the `X-Request-Id`.'),
};
const errs = (...codes) => Object.fromEntries(codes.map((c) => [String(c), E[c]]));

const LANG = { name: 'lang', in: 'query', description: 'Language of the texts in the response.', schema: { type: 'string', enum: ['en', 'ru', 'ky'], default: 'en' } };
const ADMIN = [{ session: [] }];
const ADMIN_WRITE = [{ session: [], csrf: [] }];
const CUSTOMER = [{ customerSession: [] }];
const CUSTOMER_WRITE = [{ customerSession: [], customerCsrf: [] }];
const C401 = problem('Not signed in as a customer (no `jl_cid` cookie, or the session expired / was signed out).', { type: 'about:blank', title: 'Unauthorized', status: 401, detail: 'Sign in first: POST /api/v1/account/login' });
const C403 = problem('Missing or wrong `X-CSRF-Token` header, or the request came from another site (Origin check).', { type: 'about:blank', title: 'Forbidden', status: 403, detail: 'Missing or wrong X-CSRF-Token header (use csrf_token from login / register / me)' });

const description = `
JSON API of **Jailoo**, a trilingual (EN / RU / KY) website for small-group tours in Kyrgyzstan.

### Quick start
- **Public endpoints** (tours, price estimate, enquiries) need no authentication — press **Try it out** and **Execute**.
- **Customer accounts**: \`POST /api/v1/account/register\` (or \`/login\`) sets the \`jl_cid\` cookie, returns a \`csrf_token\` and emails a confirmation link.
  After that, \`GET /api/v1/account/me\` and \`/me/enquiries\` work right here; enquiries sent with \`POST /api/v1/enquiries\`
  while signed in are linked to the account. This page adds the customer \`X-CSRF-Token\` for you.
- **Admin endpoints** need a staff session cookie. Either sign in to [/admin](/admin) in another tab of this browser,
  or call \`POST /api/v1/admin/auth/login\` and then \`POST /api/v1/admin/auth/verify-2fa\` right here.
  This page then sends the cookie automatically and adds the \`X-CSRF-Token\` header for you.

### Conventions
| Topic | Rule |
|---|---|
| Format | JSON over HTTPS, UTF-8. Request bodies: \`Content-Type: application/json\`. |
| Money | Integer **cents** with a currency, e.g. \`{"amount_cents": 89000, "currency": "USD"}\` = USD 890. |
| Dates | \`YYYY-MM-DD\` for calendar dates, ISO 8601 UTC for timestamps. |
| Language | \`?lang=\` with \`en\`, \`ru\` or \`ky\` on public reads; \`lang\` in the enquiry body. Missing translations fall back to English. |
| Errors | [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) \`application/problem+json\`: \`{type, title, status, detail}\`; validation errors add \`errors[]\` with \`field\`, \`keyword\` and a translated \`message\`. |
| Tracing | Every response has an \`X-Request-Id\` header — quote it when reporting a problem. |

### Rate limits (per IP)
| Endpoint | Limit |
|---|---|
| \`GET /api/v1/quote\` | 60 per minute |
| \`POST /api/v1/enquiries\` | 5 per 10 minutes |
| \`POST /api/v1/account/register\` | 10 per hour |
| \`POST /api/v1/account/login\` | 10 per 15 minutes; an account locks for 15 minutes after 5 wrong passwords |
| Admin sign-in and 2FA | 10 per 15 minutes; an account locks for 15 minutes after 5 wrong passwords |

### Admin roles
| Role | Can |
|---|---|
| \`owner\` | everything, including settings, users and deleting tours |
| \`editor\` | content (tours, experiences, pages, media, translations); read enquiries |
| \`coordinator\` | enquiries (read, update, export) |
`;

export function openapiSpec() {
  return {
    openapi: '3.1.0',
    info: { title: 'Jailoo API', version: '1.0.0', description },
    servers: [{ url: '/', description: 'This server' }],
    tags: [
      { name: 'Health', description: 'Liveness and readiness for monitoring.' },
      { name: 'Tours', description: 'Published tour catalogue (public).' },
      { name: 'Quote', description: 'Server-side price estimate — the same numbers as the tour cards and tour pages.' },
      { name: 'Enquiries', description: 'Visitor enquiries. The enquiry is stored first; Telegram/email notifications follow asynchronously.' },
      { name: 'Account', description: 'Customer registration and sign-in. The session is an HttpOnly cookie (`jl_cid`, 30 days); writes after sign-in need `X-CSRF-Token`. A customer sees only their own data. **Continue with Google** is a browser redirect flow, not a JSON call: open `/{lang}/account/google?next=…` — after Google it returns to `/auth/google/callback`, sets the same `jl_cid` cookie and the customer appears here with `google: true`.' },
      { name: 'Admin Auth', description: 'Staff sign-in: password, then a 6-digit TOTP code. Sessions are HttpOnly cookies.' },
      { name: 'Admin Tours', description: 'Working copies of tours. Changes become public only after **publish**.' },
      { name: 'Admin Content', description: 'Read-only lists of other content.' },
      { name: 'Admin Enquiries', description: 'Enquiry inbox for owners and coordinators.' },
      { name: 'Admin Customers', description: 'Registered site customers (owner, coordinator).' },
      { name: 'Admin Settings & users', description: 'Owner only.' },
    ],
    paths: {
      // ------------------------------------------------------------ health
      '/healthz': {
        get: {
          tags: ['Health'],
          summary: 'Liveness',
          description: 'Returns 200 while the process is running. Does not touch the database.',
          operationId: 'healthz',
          responses: { 200: { description: 'Process is up', content: json({ type: 'object', properties: { status: { type: 'string', const: 'ok' } } }, { status: 'ok' }) } },
        },
      },
      '/readyz': {
        get: {
          tags: ['Health'],
          summary: 'Readiness',
          description: 'Checks the database and reports the notification queue (outbox).',
          operationId: 'readyz',
          responses: {
            200: { description: 'Ready', content: json(ref('Readiness'), { status: 'ready', database: 'ok', outbox: { pending: 0, stale: 0, dead: 0 } }) },
            503: { description: 'Database unreachable', content: json({ type: 'object', properties: { status: { type: 'string' }, database: { type: 'string' } } }, { status: 'not_ready', database: 'error' }) },
          },
        },
      },

      // ------------------------------------------------------------ public: tours
      '/api/v1/tours': {
        get: {
          tags: ['Tours'],
          summary: 'List published tours',
          description: 'All published tours, optionally filtered and sorted. Unknown filter values are ignored. Use it for catalogue cards.',
          operationId: 'listTours',
          parameters: [
            LANG,
            { name: 'region', in: 'query', description: 'Region slug.', schema: { type: 'string', enum: ['chuy', 'issyk-kul', 'naryn'] } },
            { name: 'month', in: 'query', description: 'Only tours that run in this month (1–12).', schema: { type: 'integer', minimum: 1, maximum: 12 } },
            { name: 'difficulty', in: 'query', schema: { type: 'string', enum: ['easy', 'moderate', 'challenging', 'strenuous'] } },
            { name: 'duration', in: 'query', description: '`short` ≤ 5 days, `medium` 6–7, `long` ≥ 8.', schema: { type: 'string', enum: ['short', 'medium', 'long'] } },
            { name: 'activity', in: 'query', schema: { type: 'string', enum: ['trekking', 'horse-riding', 'culture', 'lakes', 'road-trip', 'hot-springs'] } },
            { name: 'sort', in: 'query', description: 'Default: recommended order.', schema: { type: 'string', enum: ['price', 'duration'] } },
          ],
          responses: {
            200: { description: 'Tour list', content: json({ type: 'object', required: ['items'], properties: { items: { type: 'array', items: ref('TourSummary') }, next_cursor: { type: ['string', 'null'], description: 'Always null — the catalogue fits on one page.' } } }) },
            ...errs(500),
          },
        },
      },
      '/api/v1/tours/{slug}': {
        get: {
          tags: ['Tours'],
          summary: 'Get one published tour',
          description: 'Everything needed for a tour page: itinerary, price tiers, supplements and upcoming departures (cancelled and past departures are excluded).',
          operationId: 'getTour',
          parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string', example: 'ala-kul-pass-trek' } }, LANG],
          responses: { 200: { description: 'Tour', content: json(ref('TourDetail')) }, ...errs(404, 500) },
        },
      },

      // ------------------------------------------------------------ public: quote
      '/api/v1/quote': {
        get: {
          tags: ['Quote'],
          summary: 'Price estimate',
          description: [
            'Calculates `per-person tier price × travellers + single-room supplement × singles`, rounded to whole dollars.',
            '',
            '- With `departure`: that date’s season (and its price override, if any).',
            '- With `month` (`YYYY-MM`): that month’s season.',
            '- With neither: the peak-season price, and `basis` is `"from"`.',
            '- More travellers than the largest tier: `custom_quote: true` and `total_cents: null`.',
            '',
            '`display` contains ready-to-show strings in the requested language. The estimate is **not** a booking.',
          ].join('\n'),
          operationId: 'getQuote',
          parameters: [
            { name: 'tour', in: 'query', required: true, description: 'Tour slug.', schema: { type: 'string', example: 'ala-kul-pass-trek' } },
            { name: 'travellers', in: 'query', required: true, schema: { type: 'integer', minimum: 1, maximum: 20, example: 4 } },
            { name: 'singles', in: 'query', description: 'Single rooms wanted (≤ travellers).', schema: { type: 'integer', minimum: 0, maximum: 20, default: 0, example: 1 } },
            { name: 'departure', in: 'query', description: 'Departure id from `GET /api/v1/tours/{slug}`.', schema: { type: 'integer', minimum: 1 } },
            { name: 'month', in: 'query', description: 'Preferred month if no departure is chosen.', schema: { type: 'string', pattern: '^20\\d\\d-(0[1-9]|1[0-2])$', example: '2027-07' } },
            LANG,
          ],
          responses: {
            200: {
              description: 'Estimate',
              content: json(ref('Quote'), {
                tour: 'ala-kul-pass-trek', currency: 'USD', travellers: 4, singles: 1, season: 'peak', basis: 'estimate', departure_id: null, month: '2027-07', custom_quote: false,
                per_person_cents: 96000, single_supplement_cents: 12000, singles_total_cents: 12000, total_cents: 396000,
                tier: { season: 'peak', min_pax: 4, max_pax: 6, price_usd_cents: 96000 }, price_override: false,
                kgs: { total: 346300, rate: 87.45, rate_date: '2026-11-04' },
                disclaimer: 'Estimate — final price confirmed by our team. This is not a booking or an offer.',
                display: { label: 'Estimate — final price confirmed by our team', basis: '', total: 'USD 3,960', per_person: 'USD 960 per person × 4', singles: 'Single rooms: USD 120 × 1', tier: 'Peak season, group of 4–6', kgs: '≈ 346,300 KGS · Approximate KGS at the reference rate of 4 November 2026', disclaimer: 'Estimate — final price confirmed by our team. This is not a booking or an offer.' },
              }),
            },
            ...errs(404, 422, 429, 500),
          },
        },
      },

      // ------------------------------------------------------------ public: enquiries
      '/api/v1/enquiries': {
        post: {
          tags: ['Enquiries'],
          summary: 'Send an enquiry',
          description: [
            'Stores the enquiry and returns its reference (`JL-YYYY-NNNNN`). Notifications to staff (Telegram, email) and the visitor’s acknowledgement are sent afterwards, so the response is fast and never fails because of them.',
            '',
            '- `travellers` is required for `tour` and `experience` enquiries.',
            '- Unknown `tour` / `interest` slugs are ignored, not rejected.',
            '- Send the same `Idempotency-Key` when retrying: within 10 minutes the original reference is returned with **200** instead of creating a duplicate.',
            '- `website` is a honeypot — leave it out or empty; a filled value is rejected as spam.',
            '- When Cloudflare Turnstile is enabled on the server, `cf-turnstile-response` is required.',
            '- If the request carries a customer session cookie (`jl_cid`, see **Account**), the enquiry is linked to that account and appears in `GET /api/v1/account/me/enquiries`.',
            '',
            '⚠️ **Try it out creates a real enquiry** that staff will see.',
          ].join('\n'),
          operationId: 'createEnquiry',
          parameters: [{ name: 'Idempotency-Key', in: 'header', required: false, description: 'Any unique string of 8–100 characters (a UUID is ideal). Strongly recommended.', schema: { type: 'string', minLength: 8, maxLength: 100, example: '6f1c2a5e-3b7d-4c1e-9d2a-1f0e8b7c6a54' } }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: ref('EnquiryInput'),
                examples: {
                  tour: { summary: 'Tour enquiry with a departure', value: { type: 'tour', name: 'Anna Keller', email: 'anna@example.com', phone: '+49 151 2345 6789', tour: 'ala-kul-pass-trek', month: '2027-07', travellers: 4, single_rooms: 1, message: 'We would like an extra day in Karakol.', lang: 'en' } },
                  experience: { summary: 'Experience enquiry', value: { type: 'experience', name: 'Айгерим', email: 'aigerim@example.com', interest: 'horse-riding', travellers: 2, lang: 'ky' } },
                  partner: { summary: 'Partner application', value: { type: 'partner', name: 'Guesthouse Ak-Suu', email: 'host@example.kg', message: 'Guesthouse in Ak-Suu, 6 rooms', lang: 'ru' } },
                  general: { summary: 'General question', value: { type: 'general', name: 'Nurlan', email: 'nurlan@example.kg', message: 'Is October too late for Song-Kul?', lang: 'ru' } },
                },
              },
            },
          },
          responses: {
            201: { description: 'Created', headers: { Location: { schema: { type: 'string' } } }, content: json(ref('EnquiryCreated'), { reference: 'JL-2026-00042', created: true, thank_you_url: '/en/plan-your-trip/thank-you?ref=JL-2026-00042&type=tour&tour=ala-kul-pass-trek' }) },
            200: { description: 'Duplicate: the same Idempotency-Key was used within 10 minutes; the original reference is returned.', content: json(ref('EnquiryCreated'), { reference: 'JL-2026-00042', created: false, thank_you_url: '/en/plan-your-trip/thank-you?ref=JL-2026-00042&type=tour' }) },
            ...errs(400, 413, 415),
            422: problem('Validation failed (`reason: "validation"`), spam (`"spam"`) or the bot check failed (`"bot_check"`).', {
              type: 'about:blank', title: 'Unprocessable Content', status: 422, detail: 'validation', reason: 'validation',
              errors: [
                { field: 'name', keyword: 'required', params: {}, message: 'This field is required.' },
                { field: 'travellers', keyword: 'maximum', params: { limit: 20 }, message: 'The maximum is 20.' },
              ],
            }),
            ...errs(429, 500),
          },
        },
      },

      // ------------------------------------------------------------ customer accounts
      '/api/v1/account/register': {
        post: {
          tags: ['Account'],
          summary: 'Create a customer account',
          description: [
            'Creates the account and signs the customer in: sets the `jl_cid` cookie and returns `csrf_token` for later writes.',
            '',
            '- `email` is stored lower-case and must be unique (case-insensitive) → **409** `email_taken`.',
            '- `password`: 8–200 characters. Stored as an Argon2id hash, never returned.',
            '- `phone` (optional): international format, e.g. `+996 555 123 456`.',
            '- `language` (optional): `en`, `ru` or `ky` — used for e-mails and the account page. Defaults to `lang`, then `en`.',
            '- Validation messages in `errors[].message` are in `lang`.',
            '- A confirmation email with a link `/{lang}/account/verify/{token}` is sent (valid 48 h). Until then `email_verified` is `false`.',
          ].join('\n'),
          operationId: 'accountRegister',
          requestBody: {
            required: true,
            content: json(ref('RegisterRequest'), { name: 'Aigerim Sadykova', email: 'aigerim@example.com', password: 'mountains123', phone: '+996 555 123 456', language: 'ru', lang: 'ru' }),
          },
          responses: {
            201: { description: 'Account created and signed in. Sets the `jl_cid` cookie.', headers: { Location: { schema: { type: 'string' }, description: '`/api/v1/account/me`' } }, content: json(ref('AccountSession')) },
            403: problem('Request from another site (Origin check).', { type: 'about:blank', title: 'Forbidden', status: 403, detail: 'Cross-site request' }),
            409: problem('An account with this email already exists — sign in instead.', { type: 'about:blank', title: 'Conflict', status: 409, detail: 'An account with this email already exists', reason: 'email_taken', errors: [{ field: 'email', keyword: 'taken', params: {}, message: 'This value is not valid.' }] }),
            ...errs(400, 415, 422, 429, 500),
          },
        },
      },
      '/api/v1/account/login': {
        post: {
          tags: ['Account'],
          summary: 'Sign in',
          description: 'Checks email (case-insensitive) and password, sets the `jl_cid` cookie (30 days) and returns `csrf_token`. Five wrong passwords lock the account for 15 minutes.',
          operationId: 'accountLogin',
          requestBody: { required: true, content: json({ type: 'object', required: ['email', 'password'], properties: { email: { type: 'string', format: 'email' }, password: { type: 'string', format: 'password' } } }, { email: 'aigerim@example.com', password: 'mountains123' }) },
          responses: {
            200: { description: 'Signed in. Sets the `jl_cid` cookie.', content: json(ref('AccountSession')) },
            401: problem('Wrong email or password (the same answer for unknown emails).', { type: 'about:blank', title: 'Unauthorized', status: 401, detail: 'Wrong email or password', reason: 'invalid' }),
            403: problem('Request from another site (Origin check).', { type: 'about:blank', title: 'Forbidden', status: 403, detail: 'Cross-site request' }),
            423: problem('Locked for 15 minutes after 5 wrong passwords.', { type: 'about:blank', title: 'Locked', status: 423, detail: 'Too many failed attempts — the account is locked for 15 minutes', reason: 'locked' }),
            ...errs(400, 415, 429, 500),
          },
        },
      },
      '/api/v1/account/logout': {
        post: {
          tags: ['Account'],
          summary: 'Sign out',
          description: 'Ends this session on the server and clears the cookie. Other devices stay signed in.',
          operationId: 'accountLogout',
          security: CUSTOMER_WRITE,
          responses: { 204: { description: 'Signed out' }, 401: C401, 403: C403 },
        },
      },
      '/api/v1/account/me': {
        get: {
          tags: ['Account'],
          summary: 'Current customer',
          description: 'Profile of the signed-in customer and the `csrf_token` of this session (use it after a page reload).',
          operationId: 'accountMe',
          security: CUSTOMER,
          responses: { 200: { description: 'Profile', content: json(ref('AccountSession')) }, 401: C401 },
        },
        patch: {
          tags: ['Account'],
          summary: 'Update profile',
          description: 'Change `name`, `phone` and/or `language`. Omitted fields stay as they are; `phone: ""` removes the phone. The email cannot be changed.',
          operationId: 'accountUpdate',
          security: CUSTOMER_WRITE,
          requestBody: { required: true, content: json({ type: 'object', properties: { name: { type: 'string', minLength: 2, maxLength: 120 }, phone: { type: 'string', maxLength: 32, description: 'International format, or empty to remove.' }, language: { type: 'string', enum: ['en', 'ru', 'ky'] } } }, { name: 'Aigerim S.', phone: '+996 700 000 001', language: 'ky' }) },
          responses: { 200: { description: 'Updated profile', content: json({ type: 'object', properties: { customer: ref('Customer') } }) }, 401: C401, 403: C403, ...errs(400, 415, 422) },
        },
      },
      '/api/v1/account/verify/resend': {
        post: {
          tags: ['Account'],
          summary: 'Send the confirmation email again',
          description: 'For a signed-in customer whose email is not confirmed yet. Earlier links stop working. Limits: 1 per minute, 5 per hour per account.',
          operationId: 'accountResendVerification',
          security: CUSTOMER_WRITE,
          responses: {
            202: { description: 'Email queued', content: json({ type: 'object', properties: { sent: { type: 'boolean' }, email_verified: { type: 'boolean' } } }, { sent: true, email_verified: false }) },
            200: { description: 'Already confirmed — nothing sent', content: json({ type: 'object', properties: { sent: { type: 'boolean' }, email_verified: { type: 'boolean' } } }, { sent: false, email_verified: true }) },
            401: C401, 403: C403, ...errs(429),
          },
        },
      },
      '/api/v1/account/verify': {
        post: {
          tags: ['Account'],
          summary: 'Confirm email with the token from the link',
          description: 'For apps that handle the link themselves: send the last part of `/{lang}/account/verify/{token}`. The website link does the same in the browser. A token works once.',
          operationId: 'accountVerifyEmail',
          requestBody: { required: true, content: json({ type: 'object', required: ['token'], properties: { token: { type: 'string' } } }, { token: 'k3J9…' }) },
          responses: { 200: { description: 'Confirmed', content: json({ type: 'object', properties: { customer: ref('Customer') } }) }, 410: problem('The link token is unknown, already used or expired.', { type: 'about:blank', title: 'Gone', status: 410, detail: 'The confirmation link is invalid, already used or expired', reason: 'invalid_token' }), ...errs(400, 415) },
        },
      },
      '/api/v1/account/password/forgot': {
        post: {
          tags: ['Account'],
          summary: 'Request a password-reset email',
          description: 'Always answers **202**, whether or not an account exists (so emails cannot be probed). If it exists, a link `/{lang}/account/reset/{token}` valid for 60 minutes is emailed in `lang`. Limits: 5 per 15 min per IP, 3 per hour per account.',
          operationId: 'accountForgotPassword',
          requestBody: { required: true, content: json({ type: 'object', required: ['email'], properties: { email: { type: 'string', format: 'email' }, lang: { type: 'string', enum: ['en', 'ru', 'ky'] } } }, { email: 'aigerim@example.com', lang: 'ru' }) },
          responses: { 202: { description: 'Accepted', content: json({ type: 'object', properties: { accepted: { type: 'boolean' } } }, { accepted: true }) }, 403: problem('Request from another site (Origin check).'), ...errs(400, 415, 429) },
        },
      },
      '/api/v1/account/password/reset': {
        post: {
          tags: ['Account'],
          summary: 'Set a new password with the reset token',
          description: 'Sets the new password, unlocks the account, confirms the email, signs out all other sessions and signs this client in (sets `jl_cid`).',
          operationId: 'accountResetPassword',
          requestBody: { required: true, content: json({ type: 'object', required: ['token', 'password'], properties: { token: { type: 'string' }, password: { type: 'string', format: 'password', minLength: 8, maxLength: 200 }, lang: { type: 'string', enum: ['en', 'ru', 'ky'] } } }, { token: 'k3J9…', password: 'new-password-123' }) },
          responses: { 200: { description: 'Password changed, signed in', content: json(ref('AccountSession')) }, 410: problem('The link token is unknown, already used or expired.', { type: 'about:blank', title: 'Gone', status: 410, detail: 'The reset link is invalid, already used or expired', reason: 'invalid_token' }), 403: problem('Request from another site (Origin check).'), ...errs(400, 415, 422) },
        },
      },
      '/api/v1/account/me/enquiries': {
        get: {
          tags: ['Account'],
          summary: 'My enquiries',
          description: 'Enquiries the customer sent while signed in, newest first, with their current status. Titles are in `lang` (default: the customer’s language). Only enquiries linked to this account are returned — never matched by email.',
          operationId: 'accountEnquiries',
          security: CUSTOMER,
          parameters: [{ ...LANG, schema: { type: 'string', enum: ['en', 'ru', 'ky'] }, description: 'Language of tour titles. Default: the customer’s language.' }],
          responses: { 200: { description: 'Enquiries', content: json({ type: 'object', properties: { items: { type: 'array', items: ref('CustomerEnquiry') } } }) }, 401: C401 },
        },
      },

      // ------------------------------------------------------------ admin: auth
      '/api/v1/admin/auth/login': {
        post: {
          tags: ['Admin Auth'],
          summary: 'Sign in — step 1: password',
          description: 'Checks email and password and sets a short (15 min) pre-session cookie. Continue with `verify-2fa`. If the account has not set up two-factor yet (`next: "enrol-2fa-in-browser"`), finish the first sign-in at [/admin/login](/admin/login) to scan the QR code.',
          operationId: 'adminLogin',
          requestBody: { required: true, content: json({ type: 'object', required: ['email', 'password'], properties: { email: { type: 'string', format: 'email' }, password: { type: 'string', format: 'password' } } }, { email: 'owner@example.com', password: 'your-password' }) },
          responses: {
            200: { description: 'Password accepted; second factor needed. Sets the `jl_sid` cookie.', content: json({ type: 'object', properties: { next: { type: 'string', enum: ['verify-2fa', 'enrol-2fa-in-browser'] }, csrf_token: { type: 'string' } } }, { next: 'verify-2fa', csrf_token: 'q2Jx…' }) },
            401: problem('Wrong email or password.', { type: 'about:blank', title: 'Unauthorized', status: 401, detail: 'Invalid credentials' }),
            423: problem('Locked for 15 minutes after 5 wrong passwords.', { type: 'about:blank', title: 'Locked', status: 423, detail: 'Account locked for 15 minutes' }),
            ...errs(429, 500),
          },
        },
      },
      '/api/v1/admin/auth/verify-2fa': {
        post: {
          tags: ['Admin Auth'],
          summary: 'Sign in — step 2: 6-digit code',
          description: 'Verifies the code from the authenticator app and replaces the pre-session with a full session (12 h, idle timeout 30 min). Needs the `csrf_token` from step 1 in `X-CSRF-Token` — this page adds it automatically.',
          operationId: 'adminVerify2fa',
          security: [{ session: [], csrf: [] }],
          requestBody: { required: true, content: json({ type: 'object', required: ['code'], properties: { code: { type: 'string', pattern: '^\\d{6}$' } } }, { code: '123456' }) },
          responses: {
            200: { description: 'Signed in. Sets the session cookie.', content: json({ type: 'object', properties: { ok: { type: 'boolean' }, csrf_token: { type: 'string' } } }, { ok: true, csrf_token: 'Zk3p…' }) },
            401: problem('No pre-session, or the code is wrong / the account got locked.'),
            403: problem('Missing or wrong `X-CSRF-Token`.'),
            409: problem('Two-factor is not set up for this account yet — finish the first sign-in at /admin/login.'),
            ...errs(429, 500),
          },
        },
      },
      '/api/v1/admin/auth/logout': {
        post: {
          tags: ['Admin Auth'],
          summary: 'Sign out',
          description: 'Revokes the session on the server and clears the cookie. Always returns 200.',
          operationId: 'adminLogout',
          security: ADMIN_WRITE,
          responses: { 200: { description: 'Signed out', content: json({ type: 'object', properties: { ok: { type: 'boolean' } } }, { ok: true }) } },
        },
      },
      '/api/v1/admin/session': {
        get: {
          tags: ['Admin Auth'],
          summary: 'Current user and CSRF token',
          description: 'Use it to check whether the user is signed in and to get the CSRF token for state-changing requests.',
          operationId: 'adminSession',
          security: ADMIN,
          responses: {
            200: { description: 'Signed in', content: json({ type: 'object', properties: { user: ref('SessionUser'), csrf_token: { type: 'string' }, expires_at: { type: 'string', format: 'date-time' } } }) },
            ...errs(401),
          },
        },
      },

      // ------------------------------------------------------------ admin: tours
      '/api/v1/admin/tours': {
        get: {
          tags: ['Admin Tours'],
          summary: 'List all tours (including drafts)',
          description: 'Roles: owner, editor. `completeness` counts missing translated fields per language.',
          operationId: 'adminListTours',
          security: ADMIN,
          responses: { 200: { description: 'Tours', content: json({ type: 'object', properties: { items: { type: 'array', items: ref('AdminTourListItem') } } }) }, ...errs(401, 403) },
        },
        post: {
          tags: ['Admin Tours'],
          summary: 'Create a tour (draft)',
          description: 'Roles: owner, editor. Creates a **draft**; it is not public until published. Prices may be sent as whole dollars (`price_usd`) or cents (`price_usd_cents`).',
          operationId: 'adminCreateTour',
          security: ADMIN_WRITE,
          requestBody: { required: true, content: json(ref('TourInput'), { slug: 'demo-trek', duration_days: 2, difficulty: 'easy', region_id: 2, season_months: [7, 8], peak_months: [7, 8], group_max: 8, i18n: { en: { title: 'Demo Trek', summary: 'Two easy days.' }, ru: { title: 'Демо-поход' }, ky: { title: 'Демо жүрүш' } }, days: [{ day_no: 1, overnight: 'yurt', meals: 'L,D', i18n: { en: { title: 'Arrive', description: 'Drive and walk.' } } }, { day_no: 2, meals: 'B', i18n: { en: { title: 'Return', description: 'Back to Bishkek.' } } }], tiers: [{ season: 'peak', min_pax: 1, max_pax: 8, price_usd: 300 }] }) },
          responses: { 201: { description: 'Created — the full working copy', content: json(ref('AdminTour')) }, ...errs(400, 401, 403, 409, 413, 415, 422) },
        },
      },
      '/api/v1/admin/tours/{id}': {
        get: {
          tags: ['Admin Tours'],
          summary: 'Get a tour’s working copy',
          description: 'Roles: owner, editor. Includes `completeness` and `publish_problems` (reasons publishing is blocked, e.g. an image without Kyrgyz alt text).',
          operationId: 'adminGetTour',
          security: ADMIN,
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', example: 1 } }],
          responses: { 200: { description: 'Working copy', content: json(ref('AdminTour')) }, ...errs(401, 403, 404) },
        },
        patch: {
          tags: ['Admin Tours'],
          summary: 'Update a tour’s working copy',
          description: 'Roles: owner, editor. Send only what changes. Sections are replaced as a whole: `i18n` (all texts), `days` (whole itinerary), `tiers`/`supplements` (all prices). Any other field updates the basics. Publish afterwards to make it public.',
          operationId: 'adminUpdateTour',
          security: ADMIN_WRITE,
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', example: 1 } }],
          requestBody: { required: true, content: json(ref('TourInput'), { group_max: 10, featured: true }) },
          responses: { 200: { description: 'Updated working copy', content: json(ref('AdminTour')) }, ...errs(400, 401, 403, 404, 409, 413, 415, 422) },
        },
        delete: {
          tags: ['Admin Tours'],
          summary: 'Delete a tour',
          description: 'Role: owner. Permanent, including its itinerary, prices and departures. Prefer archiving in the back office.',
          operationId: 'adminDeleteTour',
          security: ADMIN_WRITE,
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { 200: { description: 'Deleted', content: json({ type: 'object', properties: { ok: { type: 'boolean' } } }, { ok: true }) }, ...errs(401, 403, 404) },
        },
      },
      '/api/v1/admin/tours/{id}/publish': {
        post: {
          tags: ['Admin Tours'],
          summary: 'Publish a tour',
          description: 'Roles: owner, editor. Copies the working copy to the public site (visible within a minute) and records a version for one-click restore.',
          operationId: 'adminPublishTour',
          security: ADMIN_WRITE,
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', example: 1 } }],
          responses: {
            200: { description: 'Published', content: json({ type: 'object', properties: { ok: { type: 'boolean' } } }, { ok: true }) },
            422: problem('Publishing blocked; `problems[]` says why.', { type: 'about:blank', title: 'Unprocessable Content', status: 422, detail: 'Publishing blocked', problems: [{ code: 'media', media_id: 3, problems: ['alt:ky'] }, { code: 'days_mismatch', days: 6, duration: 7 }] }),
            ...errs(401, 403, 404),
          },
        },
      },

      // ------------------------------------------------------------ admin: other content
      '/api/v1/admin/experiences': {
        get: { tags: ['Admin Content'], summary: 'List experiences (working copies)', description: 'Roles: owner, editor.', operationId: 'adminListExperiences', security: ADMIN, responses: { 200: { description: 'Experiences', content: json({ type: 'object', properties: { items: { type: 'array', items: ref('AdminExperience') } } }) }, ...errs(401, 403) } },
      },
      '/api/v1/admin/pages': {
        get: { tags: ['Admin Content'], summary: 'List editable pages', description: 'Roles: owner, editor. Keys: home, tours, experiences, partners, about, plan, thank_you, faq.', operationId: 'adminListPages', security: ADMIN, responses: { 200: { description: 'Pages', content: json({ type: 'object', properties: { items: { type: 'array', items: ref('AdminPage') } } }) }, ...errs(401, 403) } },
      },
      '/api/v1/admin/media': {
        get: { tags: ['Admin Content'], summary: 'List media (rights register)', description: 'Roles: owner, editor. Each image has AVIF/WebP/JPEG variants; serve them from `/{variants[].key}`.', operationId: 'adminListMedia', security: ADMIN, responses: { 200: { description: 'Media', content: json({ type: 'object', properties: { items: { type: 'array', items: ref('Media') } } }) }, ...errs(401, 403) } },
      },
      '/api/v1/admin/translations': {
        get: { tags: ['Admin Content'], summary: 'Translation gap report', description: 'Roles: owner, editor. Every required field that is empty in some language.', operationId: 'adminTranslationGaps', security: ADMIN, responses: { 200: { description: 'Gaps', content: json({ type: 'object', properties: { gaps: { type: 'array', items: ref('TranslationGap') } } }, { gaps: [{ entity: 'tour', id: 1, label: 'ala-kul-pass-trek', href: '/admin/tours/1#content', lang: 'ky', field: 'summary' }] }) }, ...errs(401, 403) } },
      },

      // ------------------------------------------------------------ admin: enquiries
      '/api/v1/admin/enquiries': {
        get: {
          tags: ['Admin Enquiries'],
          summary: 'Enquiry inbox',
          description: 'Roles: owner, coordinator, editor (read). Newest first. Spam is hidden unless `status=spam`. Page with `cursor` = the previous `next_cursor`.',
          operationId: 'adminListEnquiries',
          security: ADMIN,
          parameters: [
            { name: 'status', in: 'query', schema: { type: 'string', enum: ['new', 'contacted', 'proposal_sent', 'won', 'lost', 'spam'] } },
            { name: 'type', in: 'query', schema: { type: 'string', enum: ['tour', 'experience', 'partner', 'general'] } },
            { name: 'q', in: 'query', description: 'Reference (exact), or part of name / email.', schema: { type: 'string', example: 'JL-2026-00001' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 200, default: 50 } },
            { name: 'cursor', in: 'query', schema: { type: 'integer' } },
          ],
          responses: { 200: { description: 'Enquiries', content: json({ type: 'object', properties: { items: { type: 'array', items: ref('AdminEnquiry') }, next_cursor: { type: ['integer', 'null'] } } }) }, ...errs(401, 403) },
        },
      },
      '/api/v1/admin/customers': {
        get: {
          tags: ['Admin Customers'],
          summary: 'List registered customers',
          description: 'Roles: owner, coordinator. Newest first, with the number of linked enquiries. Password hashes are never returned.',
          operationId: 'adminListCustomers',
          security: ADMIN,
          parameters: [
            { name: 'q', in: 'query', description: 'Part of name or email.', schema: { type: 'string', example: 'aigerim' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 500, default: 100 } },
          ],
          responses: { 200: { description: 'Customers', content: json({ type: 'object', properties: { items: { type: 'array', items: ref('AdminCustomer') } } }) }, ...errs(401, 403) },
        },
      },
      '/api/v1/admin/enquiries/export.csv': {
        get: {
          tags: ['Admin Enquiries'],
          summary: 'Export all enquiries as CSV',
          description: 'Roles: owner, coordinator. UTF-8 with BOM (opens correctly in Excel).',
          operationId: 'adminExportEnquiries',
          security: ADMIN,
          responses: { 200: { description: 'CSV file', content: { 'text/csv': { schema: { type: 'string' }, example: 'reference,created_at,status,type,name,email,…\r\nJL-2026-00001,2026-11-18T09:54:00.000Z,new,tour,anas,…' } } }, ...errs(401, 403) },
        },
      },
      '/api/v1/admin/enquiries/{reference}': {
        get: {
          tags: ['Admin Enquiries'],
          summary: 'Get one enquiry with its history',
          description: 'Roles: owner, coordinator, editor (read). `events[]` is the activity log; `jobs[]` shows each notification’s delivery status and last error.',
          operationId: 'adminGetEnquiry',
          security: ADMIN,
          parameters: [{ name: 'reference', in: 'path', required: true, schema: { type: 'string', pattern: '^JL-\\d{4}-\\d{5}$', example: 'JL-2026-00001' } }],
          responses: { 200: { description: 'Enquiry', content: json(ref('AdminEnquiryDetail')) }, ...errs(401, 403, 404) },
        },
        patch: {
          tags: ['Admin Enquiries'],
          summary: 'Change status, assignee or add a note',
          description: 'Roles: owner, coordinator. Each change is written to the activity log. `lost` requires `lost_reason`.',
          operationId: 'adminUpdateEnquiry',
          security: ADMIN_WRITE,
          parameters: [{ name: 'reference', in: 'path', required: true, schema: { type: 'string', example: 'JL-2026-00001' } }],
          requestBody: {
            required: true,
            content: json(
              { type: 'object', properties: { status: { type: 'string', enum: ['new', 'contacted', 'proposal_sent', 'won', 'lost', 'spam'] }, lost_reason: { type: 'string', description: 'Required when status is `lost`.' }, assignee_id: { type: ['integer', 'null'], description: 'User id (owner/coordinator); null to unassign.' }, note: { type: 'string', maxLength: 4000 } } },
              { status: 'contacted', note: 'Called on WhatsApp, sending a proposal tomorrow.' },
            ),
          },
          responses: { 200: { description: 'Updated enquiry', content: json(ref('AdminEnquiryDetail')) }, ...errs(400, 401, 403, 404, 422) },
        },
      },

      // ------------------------------------------------------------ admin: settings & users
      '/api/v1/admin/settings': {
        get: { tags: ['Admin Settings & users'], summary: 'Get site settings', description: 'Role: owner.', operationId: 'adminGetSettings', security: ADMIN, responses: { 200: { description: 'Settings', content: json(ref('Settings')) }, ...errs(401, 403) } },
        patch: {
          tags: ['Admin Settings & users'],
          summary: 'Update site settings',
          description: 'Role: owner. Send only the keys to change; unknown keys are ignored. Returns all settings.',
          operationId: 'adminUpdateSettings',
          security: ADMIN_WRITE,
          requestBody: { required: true, content: json(ref('Settings'), { reply_time_hours: 12, telegram_alert_mode: 'full' }) },
          responses: { 200: { description: 'Settings', content: json(ref('Settings')) }, ...errs(400, 401, 403) },
        },
      },
      '/api/v1/admin/users': {
        get: { tags: ['Admin Settings & users'], summary: 'List staff accounts', description: 'Role: owner.', operationId: 'adminListUsers', security: ADMIN, responses: { 200: { description: 'Users', content: json({ type: 'object', properties: { items: { type: 'array', items: ref('User') } } }) }, ...errs(401, 403) } },
      },
    },

    components: {
      securitySchemes: {
        session: { type: 'apiKey', in: 'cookie', name: 'jl_sid', description: 'HttpOnly session cookie set by sign-in. The browser sends it automatically — sign in via `auth/login` + `auth/verify-2fa` or at /admin.' },
        csrf: { type: 'apiKey', in: 'header', name: 'X-CSRF-Token', description: 'Required on admin POST/PATCH/DELETE. Get it from `GET /api/v1/admin/session` (or the sign-in responses). This page fills it in automatically.' },
        customerSession: { type: 'apiKey', in: 'cookie', name: 'jl_cid', description: 'HttpOnly customer session cookie (30 days) set by `account/register` or `account/login`. The browser sends it automatically.' },
        customerCsrf: { type: 'apiKey', in: 'header', name: 'X-CSRF-Token', description: 'Required on customer writes (PATCH /me, logout). Use `csrf_token` from register / login / `GET /me`. This page fills it in automatically.' },
      },
      schemas: {
        RegisterRequest: {
          type: 'object',
          required: ['name', 'email', 'password'],
          properties: {
            name: { type: 'string', minLength: 2, maxLength: 120 },
            email: { type: 'string', format: 'email', maxLength: 200 },
            password: { type: 'string', format: 'password', minLength: 8, maxLength: 200 },
            phone: { type: 'string', maxLength: 32, description: 'Optional, international format.' },
            language: { type: 'string', enum: ['en', 'ru', 'ky'], description: 'Preferred language of the customer.' },
            lang: { type: 'string', enum: ['en', 'ru', 'ky'], description: 'Language of validation messages in this response.' },
          },
        },
        Customer: {
          type: 'object',
          properties: {
            id: { type: 'integer', example: 7 },
            email: { type: 'string', format: 'email', example: 'aigerim@example.com' },
            name: { type: 'string', example: 'Aigerim Sadykova' },
            phone: { type: ['string', 'null'], example: '+996 555 123 456' },
            language: { type: 'string', enum: ['en', 'ru', 'ky'], example: 'ru' },
            email_verified: { type: 'boolean', description: 'True after the customer clicked the link in the confirmation email, reset the password by email, or signed in with Google.', example: false },
            google: { type: 'boolean', description: 'Google account connected ("Continue with Google").', example: false },
            has_password: { type: 'boolean', description: 'False for accounts created with Google until a password is set via "Forgot password?".', example: true },
            created_at: { type: 'string', format: 'date-time' },
          },
        },
        AccountSession: {
          type: 'object',
          properties: {
            customer: { $ref: '#/components/schemas/Customer' },
            csrf_token: { type: 'string', description: 'Send as `X-CSRF-Token` on PATCH /me and POST /logout.', example: 'Xw3k…' },
          },
        },
        CustomerEnquiry: {
          type: 'object',
          properties: {
            reference: { type: 'string', example: 'JL-2026-00042' },
            type: { type: 'string', enum: ['tour', 'experience', 'partner', 'general'] },
            status: { type: 'string', enum: ['new', 'contacted', 'proposal_sent', 'won', 'lost'], description: '`new` received · `contacted` in progress · `proposal_sent` · `won` confirmed · `lost` closed.' },
            created_at: { type: 'string', format: 'date-time' },
            tour: { type: ['object', 'null'], properties: { slug: { type: 'string' }, title: { type: 'string' } }, example: { slug: 'ala-kul-pass-trek', title: 'Ala-Kul Pass Trek' } },
            experience: { type: ['object', 'null'], properties: { slug: { type: 'string' }, title: { type: 'string' } } },
            departure: { type: ['object', 'null'], properties: { start_date: { type: 'string', format: 'date' }, end_date: { type: 'string', format: 'date' } } },
            preferred_month: { type: ['string', 'null'], example: '2027-07' },
            travellers: { type: ['integer', 'null'], example: 2 },
            single_rooms: { type: ['integer', 'null'], example: 0 },
            message: { type: ['string', 'null'] },
            estimate_total_usd: { type: ['integer', 'null'], description: 'Non-binding estimate at the time of sending, whole USD.', example: 2360 },
          },
        },
        AdminCustomer: {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            email: { type: 'string', format: 'email' },
            name: { type: 'string' },
            phone: { type: ['string', 'null'] },
            language: { type: 'string', enum: ['en', 'ru', 'ky'] },
            created_at: { type: 'string', format: 'date-time' },
            last_login_at: { type: ['string', 'null'], format: 'date-time' },
            email_verified_at: { type: ['string', 'null'], format: 'date-time' },
            google: { type: 'boolean', description: 'Signed up or linked with Google.' },
            enquiries: { type: 'integer', description: 'Enquiries linked to this account.' },
          },
        },
        Problem: {
          type: 'object',
          description: 'RFC 9457 problem details.',
          required: ['type', 'title', 'status'],
          properties: {
            type: { type: 'string', example: 'about:blank' },
            title: { type: 'string' },
            status: { type: 'integer' },
            detail: { type: 'string' },
            reason: { type: 'string', enum: ['validation', 'spam', 'bot_check'], description: 'Enquiries only.' },
            errors: { type: 'array', items: { type: 'object', properties: { field: { type: 'string' }, keyword: { type: 'string', description: 'required, type, enum, minLength, maxLength, format, pattern, minimum, maximum, maxField' }, params: { type: 'object' }, message: { type: 'string', description: 'Human-readable, in the requested language.' } } } },
            problems: { type: 'array', items: { type: 'object' }, description: 'Publish endpoints only.' },
          },
        },
        Money: { type: 'object', required: ['amount_cents', 'currency'], properties: { amount_cents: { type: 'integer', example: 89000 }, currency: { type: 'string', const: 'USD' } } },
        Readiness: { type: 'object', properties: { status: { type: 'string' }, database: { type: 'string' }, outbox: { type: 'object', properties: { pending: { type: 'integer' }, stale: { type: 'integer', description: 'Pending for more than 15 minutes' }, dead: { type: 'integer', description: 'Failed after all retries' } } } } },
        Image: { type: ['object', 'null'], properties: { url: { type: ['string', 'null'], format: 'uri' }, alt: { type: 'string' }, credit: { type: 'string' } } },
        TourSummary: {
          type: 'object',
          properties: {
            slug: { type: 'string', example: 'ala-kul-pass-trek' },
            code: { type: 'string', example: 'JL-T01' },
            title: { type: 'string', example: 'Ala-Kul Pass Trek' },
            summary: { type: 'string' },
            region: { type: ['object', 'null'], properties: { slug: { type: 'string', example: 'issyk-kul' }, name: { type: 'string', example: 'Issyk-Kul' } } },
            duration_days: { type: 'integer', example: 7 },
            difficulty: { type: 'string', enum: ['easy', 'moderate', 'challenging', 'strenuous'] },
            max_altitude_m: { type: ['integer', 'null'], example: 3900 },
            group_max: { type: 'integer', example: 12 },
            season_months: { type: 'array', items: { type: 'integer' }, example: [7, 8, 9] },
            activities: { type: 'array', items: { type: 'string' }, example: ['trekking', 'lakes'] },
            from_price: { oneOf: [ref('Money'), { type: 'null' }], description: 'Lowest tier price valid today, per person.' },
            url: { type: 'string', format: 'uri', description: 'Public page in the requested language.' },
            image: ref('Image'),
          },
        },
        TourDetail: {
          allOf: [
            ref('TourSummary'),
            {
              type: 'object',
              properties: {
                start_point: { type: 'string', example: 'Karakol' },
                overview: { type: 'string', description: 'Paragraphs separated by a blank line.' },
                highlights: { type: 'array', items: { type: 'string' } },
                included: { type: 'array', items: { type: 'string' } },
                excluded: { type: 'array', items: { type: 'string' } },
                permit_required: { type: 'boolean' },
                permit_lead_days: { type: ['integer', 'null'] },
                itinerary: { type: 'array', items: { type: 'object', properties: { day: { type: 'integer' }, title: { type: 'string' }, description: { type: 'string' }, distance_km: { type: ['number', 'null'] }, ascent_m: { type: ['integer', 'null'] }, overnight: { type: ['string', 'null'], enum: ['yurt', 'guesthouse', 'tent', 'hotel', null] }, meals: { type: 'array', items: { type: 'string', enum: ['B', 'L', 'D'] } } } } },
                price_tiers: { type: 'array', items: { type: 'object', properties: { season: { type: 'string', enum: ['peak', 'shoulder'] }, min_pax: { type: 'integer' }, max_pax: { type: 'integer' }, price: ref('Money'), valid_from: { type: ['string', 'null'], format: 'date' }, valid_to: { type: ['string', 'null'], format: 'date' } } } },
                supplements: { type: 'array', items: { type: 'object', properties: { type: { type: 'string', enum: ['single_room', 'private_transfer', 'extra_horse'] }, label: { type: 'string' }, price: ref('Money'), unit: { type: 'string', enum: ['per_person', 'per_group', 'per_day', 'per_room'] } } } },
                departures: { type: 'array', items: { type: 'object', properties: { id: { type: 'integer' }, start_date: { type: 'string', format: 'date' }, end_date: { type: 'string', format: 'date' }, status: { type: 'string', enum: ['open', 'guaranteed', 'full'] }, seats_left: { type: 'integer' }, price_override: { oneOf: [ref('Money'), { type: 'null' }] } } } },
              },
            },
          ],
        },
        Quote: {
          type: 'object',
          properties: {
            tour: { type: 'string' },
            currency: { type: 'string', const: 'USD' },
            travellers: { type: 'integer' },
            singles: { type: 'integer' },
            season: { type: 'string', enum: ['peak', 'shoulder'] },
            basis: { type: 'string', enum: ['from', 'estimate'], description: '`from` when no departure or month was given.' },
            departure_id: { type: ['integer', 'null'] },
            month: { type: ['string', 'null'] },
            custom_quote: { type: 'boolean', description: 'True when travellers exceed the largest tier; then totals are null.' },
            custom_quote_over: { type: 'integer', description: 'Present when custom_quote is true.' },
            per_person_cents: { type: ['integer', 'null'] },
            single_supplement_cents: { type: 'integer' },
            singles_total_cents: { type: 'integer' },
            total_cents: { type: ['integer', 'null'] },
            tier: { type: ['object', 'null'], properties: { season: { type: 'string' }, min_pax: { type: 'integer' }, max_pax: { type: 'integer' }, price_usd_cents: { type: 'integer' } } },
            price_override: { type: 'boolean' },
            kgs: { type: 'object', description: 'Approximate total in Kyrgyz som (when enabled in settings).', properties: { total: { type: 'integer' }, rate: { type: 'number' }, rate_date: { type: ['string', 'null'], format: 'date' } } },
            disclaimer: { type: 'string' },
            display: { type: 'object', description: 'Ready-to-render strings in the requested language.', additionalProperties: { type: ['string', 'null'] } },
          },
        },
        EnquiryInput: {
          type: 'object',
          required: ['type', 'name', 'email'],
          properties: {
            type: { type: 'string', enum: ['tour', 'experience', 'partner', 'general'] },
            name: { type: 'string', minLength: 2, maxLength: 120 },
            email: { type: 'string', format: 'email', maxLength: 200 },
            phone: { type: 'string', maxLength: 32, pattern: '^\\+[1-9][0-9 ()\\-]{6,28}$', description: 'International format starting with +.' },
            tour: { type: 'string', description: 'Tour slug.' },
            departure: { type: 'integer', description: 'Departure id of that tour.' },
            interest: { type: 'string', description: 'Experience slug.' },
            month: { type: 'string', pattern: '^20\\d\\d-(0[1-9]|1[0-2])$', example: '2027-07' },
            travellers: { type: 'integer', minimum: 1, maximum: 20, description: 'Required for `tour` and `experience`.' },
            single_rooms: { type: 'integer', minimum: 0, maximum: 20, description: '≤ travellers.' },
            message: { type: 'string', maxLength: 2000 },
            lang: { type: 'string', enum: ['en', 'ru', 'ky'], default: 'en', description: 'Language of the acknowledgement and error messages.' },
            idempotency_key: { type: 'string', description: 'Alternative to the Idempotency-Key header.' },
            'cf-turnstile-response': { type: 'string', description: 'Cloudflare Turnstile token, when enabled.' },
            website: { type: 'string', description: 'Honeypot — must be empty.', maxLength: 0 },
            utm_source: { type: 'string' },
            utm_medium: { type: 'string' },
            utm_campaign: { type: 'string' },
            utm_term: { type: 'string' },
            utm_content: { type: 'string' },
            referrer: { type: 'string' },
          },
        },
        EnquiryCreated: { type: 'object', properties: { reference: { type: 'string', pattern: '^JL-\\d{4}-\\d{5}$' }, created: { type: 'boolean' }, thank_you_url: { type: 'string', description: 'Relative URL of the localized thank-you page.' } } },
        SessionUser: { type: 'object', properties: { id: { type: 'integer' }, email: { type: 'string' }, name: { type: 'string' }, role: { type: 'string', enum: ['owner', 'editor', 'coordinator'] } } },
        I18n: {
          type: 'object',
          description: 'Texts per language: `{ "en": {field: text}, "ru": {…}, "ky": {…} }`.',
          properties: { en: { type: 'object', additionalProperties: { type: 'string' } }, ru: { type: 'object', additionalProperties: { type: 'string' } }, ky: { type: 'object', additionalProperties: { type: 'string' } } },
        },
        Media: {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            key: { type: 'string' },
            width: { type: 'integer' },
            height: { type: 'integer' },
            variants: { type: 'array', items: { type: 'object', properties: { w: { type: 'integer' }, format: { type: 'string', enum: ['avif', 'webp', 'jpg'] }, key: { type: 'string', example: 'media/seed/valley-horses-960.jpg' }, bytes: { type: 'integer' } } } },
            credit: { type: 'string' },
            licence: { type: 'string' },
            licence_expiry: { type: ['string', 'null'], format: 'date' },
            i18n: { allOf: [ref('I18n')], description: 'Fields: alt, caption.' },
          },
        },
        TourInput: {
          type: 'object',
          description: 'All fields optional on PATCH. `slug` is required on POST.',
          properties: {
            slug: { type: 'string', pattern: '^[a-z0-9]+(-[a-z0-9]+)*$' },
            code: { type: 'string' },
            region_id: { type: 'integer' },
            duration_days: { type: 'integer', minimum: 1, maximum: 60 },
            difficulty: { type: 'string', enum: ['easy', 'moderate', 'challenging', 'strenuous'] },
            max_altitude_m: { type: 'integer' },
            group_max: { type: 'integer' },
            season_months: { type: 'array', items: { type: 'integer', minimum: 1, maximum: 12 } },
            peak_months: { type: 'array', items: { type: 'integer', minimum: 1, maximum: 12 } },
            activities: { type: 'array', items: { type: 'string' } },
            permit_required: { type: 'boolean' },
            permit_lead_days: { type: 'integer' },
            hero_media_id: { type: 'integer' },
            gallery_media_ids: { type: 'array', items: { type: 'integer' } },
            route_places: { type: 'array', items: { type: 'string' }, description: 'Place keys in order, e.g. ["karakol","ala-kul"].' },
            sort_order: { type: 'integer' },
            featured: { type: 'boolean' },
            i18n: { allOf: [ref('I18n')], description: 'Fields: title, start_point, summary, overview, highlights, included, excluded (one item per line), what_to_bring, fitness_note, seo_title, seo_description.' },
            days: { type: 'array', items: { type: 'object', required: ['day_no'], properties: { day_no: { type: 'integer' }, distance_km: { type: ['number', 'null'] }, ascent_m: { type: ['integer', 'null'] }, overnight: { type: ['string', 'null'], enum: ['yurt', 'guesthouse', 'tent', 'hotel', null] }, meals: { description: '"B,L,D" or ["B","L"]', oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] }, i18n: { allOf: [ref('I18n')], description: 'Fields: title, description.' } } } },
            tiers: { type: 'array', items: { type: 'object', required: ['season', 'min_pax', 'max_pax'], properties: { season: { type: 'string', enum: ['peak', 'shoulder'] }, min_pax: { type: 'integer' }, max_pax: { type: 'integer' }, price_usd: { type: 'number', description: 'Whole dollars…' }, price_usd_cents: { type: 'integer', description: '…or cents.' }, valid_from: { type: ['string', 'null'], format: 'date' }, valid_to: { type: ['string', 'null'], format: 'date' } } } },
            supplements: { type: 'array', items: { type: 'object', required: ['type'], properties: { type: { type: 'string', enum: ['single_room', 'private_transfer', 'extra_horse'] }, price_usd: { type: 'number' }, price_usd_cents: { type: 'integer' }, unit: { type: 'string', enum: ['per_person', 'per_group', 'per_day', 'per_room'] }, i18n: { allOf: [ref('I18n')], description: 'Field: label.' } } } },
          },
        },
        AdminTour: {
          type: 'object',
          description: 'Working copy (may differ from the published version).',
          properties: {
            id: { type: 'integer' },
            code: { type: ['string', 'null'] },
            slug: { type: 'string' },
            status: { type: 'string', enum: ['draft', 'published', 'archived'] },
            region_id: { type: ['integer', 'null'] },
            region: { type: ['object', 'null'], properties: { slug: { type: 'string' }, i18n: ref('I18n') } },
            duration_days: { type: 'integer' },
            difficulty: { type: 'string' },
            max_altitude_m: { type: ['integer', 'null'] },
            group_max: { type: 'integer' },
            season_months: { type: 'array', items: { type: 'integer' } },
            peak_months: { type: 'array', items: { type: 'integer' } },
            activities: { type: 'array', items: { type: 'string' } },
            permit_required: { type: 'boolean' },
            permit_lead_days: { type: ['integer', 'null'] },
            hero_media_id: { type: ['integer', 'null'] },
            gallery_media_ids: { type: 'array', items: { type: 'integer' } },
            route_places: { type: 'array', items: { type: 'string' } },
            hero: { oneOf: [ref('Media'), { type: 'null' }] },
            gallery: { type: 'array', items: ref('Media') },
            sort_order: { type: 'integer' },
            featured: { type: 'boolean' },
            i18n: ref('I18n'),
            days: { type: 'array', items: { type: 'object' } },
            tiers: { type: 'array', items: { type: 'object', properties: { id: { type: 'integer' }, season: { type: 'string' }, min_pax: { type: 'integer' }, max_pax: { type: 'integer' }, price_usd_cents: { type: 'integer' }, valid_from: { type: ['string', 'null'] }, valid_to: { type: ['string', 'null'] } } } },
            supplements: { type: 'array', items: { type: 'object' } },
            has_unpublished_changes: { type: 'boolean' },
            published_at: { type: ['string', 'null'], format: 'date-time' },
            updated_at: { type: 'string', format: 'date-time' },
            completeness: { type: 'object', description: 'GET /tours/{id} only.', properties: { complete: { type: 'boolean' }, byLang: { type: 'object', additionalProperties: { type: 'integer' } }, missing: { type: 'array', items: { type: 'object' } } } },
            publish_problems: { type: 'array', items: { type: 'object' }, description: 'GET /tours/{id} only. Empty = can be published.' },
          },
        },
        AdminTourListItem: { type: 'object', properties: { id: { type: 'integer' }, slug: { type: 'string' }, status: { type: 'string', enum: ['draft', 'published', 'archived'] }, title: { type: 'string' }, has_unpublished_changes: { type: 'boolean' }, completeness: { type: 'object', description: 'Missing fields per language', example: { en: 0, ru: 0, ky: 2 } } } },
        AdminExperience: { type: 'object', properties: { id: { type: 'integer' }, slug: { type: 'string' }, status: { type: 'string' }, region: { type: ['object', 'null'] }, duration_minutes: { type: ['integer', 'null'] }, from_price_usd_cents: { type: ['integer', 'null'] }, addable_to_tours: { type: 'array', items: { type: 'integer' } }, addable_tour_slugs: { type: 'array', items: { type: 'string' } }, media: { oneOf: [ref('Media'), { type: 'null' }] }, icon: { type: 'string' }, i18n: ref('I18n'), has_unpublished_changes: { type: 'boolean' } } },
        AdminPage: { type: 'object', properties: { id: { type: 'integer' }, key: { type: 'string', example: 'about' }, status: { type: 'string' }, i18n: ref('I18n'), has_unpublished_changes: { type: 'boolean' }, published_at: { type: ['string', 'null'] } } },
        TranslationGap: { type: 'object', properties: { entity: { type: 'string' }, id: { type: 'integer' }, label: { type: 'string' }, href: { type: 'string' }, lang: { type: 'string', enum: ['en', 'ru', 'ky'] }, field: { type: 'string' } } },
        AdminEnquiry: {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            reference: { type: 'string', example: 'JL-2026-00001' },
            type: { type: 'string', enum: ['tour', 'experience', 'partner', 'general'] },
            status: { type: 'string', enum: ['new', 'contacted', 'proposal_sent', 'won', 'lost', 'spam'] },
            lost_reason: { type: ['string', 'null'] },
            name: { type: 'string' },
            email: { type: 'string' },
            phone: { type: ['string', 'null'] },
            tour_id: { type: ['integer', 'null'] },
            tour_slug: { type: ['string', 'null'] },
            tour_title: { type: ['string', 'null'] },
            departure_id: { type: ['integer', 'null'] },
            experience_id: { type: ['integer', 'null'] },
            preferred_month: { type: ['string', 'null'] },
            travellers: { type: ['integer', 'null'] },
            single_rooms: { type: ['integer', 'null'] },
            message: { type: ['string', 'null'] },
            language: { type: 'string', enum: ['en', 'ru', 'ky'] },
            estimate_snapshot: { oneOf: [ref('Quote'), { type: 'null' }], description: 'The estimate the visitor saw when sending; never changes afterwards.' },
            utm: { type: 'object', additionalProperties: { type: 'string' } },
            referrer: { type: ['string', 'null'] },
            turnstile_status: { type: ['string', 'null'], enum: ['verified', 'unverified', 'skipped', null] },
            assignee_id: { type: ['integer', 'null'] },
            assignee_name: { type: ['string', 'null'] },
            created_at: { type: 'string', format: 'date-time' },
            updated_at: { type: 'string', format: 'date-time' },
          },
        },
        AdminEnquiryDetail: {
          allOf: [
            ref('AdminEnquiry'),
            {
              type: 'object',
              properties: {
                departure_start: { type: ['string', 'null'], format: 'date' },
                departure_end: { type: ['string', 'null'], format: 'date' },
                experience_slug: { type: ['string', 'null'] },
                customer_id: { type: ['integer', 'null'], description: 'Set when the enquiry was sent by a signed-in customer.' },
                customer_name: { type: ['string', 'null'] },
                customer_email: { type: ['string', 'null'] },
                events: { type: 'array', items: { type: 'object', properties: { type: { type: 'string', example: 'status_changed', description: 'created, status_changed, assigned, note, telegram_sent, email_sent, ack_sent, notify_retry, notify_dead' }, payload: { type: 'object' }, user_email: { type: ['string', 'null'] }, created_at: { type: 'string', format: 'date-time' } } } },
                jobs: { type: 'array', items: { type: 'object', properties: { kind: { type: 'string', enum: ['telegram', 'staff_email', 'ack_email'] }, status: { type: 'string', enum: ['pending', 'processing', 'done', 'dead'] }, attempts: { type: 'integer' }, last_error: { type: ['string', 'null'] }, run_at: { type: 'string', format: 'date-time' }, done_at: { type: ['string', 'null'], format: 'date-time' } } } },
              },
            },
          ],
        },
        Settings: {
          type: 'object',
          properties: {
            company_name: { type: 'string' },
            address: { type: 'string' },
            contact_email: { type: 'string' },
            phone: { type: 'string' },
            whatsapp: { type: 'string', description: 'Digits only with country code' },
            telegram_username: { type: 'string' },
            instagram_url: { type: 'string' },
            show_kgs: { type: 'boolean' },
            kgs_rate: { type: 'number' },
            kgs_rate_date: { type: 'string', format: 'date' },
            kgs_rate_source: { type: 'string' },
            telegram_alert_mode: { type: 'string', enum: ['full', 'minimal'] },
            reply_time_hours: { type: 'integer' },
          },
        },
        User: { type: 'object', properties: { id: { type: 'integer' }, email: { type: 'string' }, name: { type: 'string' }, role: { type: 'string', enum: ['owner', 'editor', 'coordinator'] }, totp_enabled: { type: 'boolean' }, disabled: { type: 'boolean' }, locked_until: { type: ['string', 'null'] }, has_password: { type: 'boolean' }, created_at: { type: 'string' }, last_login_at: { type: ['string', 'null'] } } },
      },
    },
  };
}
