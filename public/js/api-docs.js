// Swagger UI for /api/docs. Keeps the admin and customer CSRF tokens so "Try it out"
// works on state-changing endpoints without copying headers by hand.
let csrf = null; // staff session (/api/v1/admin/*)
let customerCsrf = null; // customer session (/api/v1/account/*)

async function refreshCsrf() {
  try {
    const res = await fetch('/api/v1/admin/session', { headers: { accept: 'application/json' }, credentials: 'same-origin' });
    if (res.ok) csrf = (await res.json()).csrf_token || null;
  } catch {
    /* not signed in — public endpoints still work */
  }
  try {
    const res = await fetch('/api/v1/account/me', { headers: { accept: 'application/json' }, credentials: 'same-origin' });
    if (res.ok) customerCsrf = (await res.json()).csrf_token || null;
  } catch {
    /* no customer session */
  }
}

const isWrite = (req) => req.method && req.method.toUpperCase() !== 'GET';

window.ui = window.SwaggerUIBundle({
  url: '/api/openapi.json',
  dom_id: '#swagger-ui',
  deepLinking: true,
  docExpansion: 'list',
  defaultModelsExpandDepth: 0,
  displayRequestDuration: true,
  filter: true,
  tryItOutEnabled: true,
  persistAuthorization: true,
  validatorUrl: null,
  requestInterceptor: (req) => {
    req.credentials = 'same-origin';
    if (!req.headers['X-CSRF-Token'] && isWrite(req)) {
      if (/\/api\/v1\/admin\//.test(req.url) && csrf) req.headers['X-CSRF-Token'] = csrf;
      else if (/\/api\/v1\/account\//.test(req.url) && customerCsrf) req.headers['X-CSRF-Token'] = customerCsrf;
    }
    return req;
  },
  responseInterceptor: (res) => {
    // Sign-in / register / me responses carry a fresh CSRF token for their session.
    const token = res && res.obj && typeof res.obj.csrf_token === 'string' ? res.obj.csrf_token : null;
    if (token) {
      if (/\/api\/v1\/account\//.test(res.url)) customerCsrf = token;
      else csrf = token;
    }
    if (res && /\/admin\/auth\/logout/.test(res.url)) csrf = null;
    if (res && /\/account\/logout/.test(res.url)) customerCsrf = null;
    return res;
  },
});

refreshCsrf();
