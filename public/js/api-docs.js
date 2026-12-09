// Swagger UI for /api/docs. Keeps the admin CSRF token so "Try it out" works on
// state-changing admin endpoints without copying headers by hand.
let csrf = null;

async function refreshCsrf() {
  try {
    const res = await fetch('/api/v1/admin/session', { headers: { accept: 'application/json' }, credentials: 'same-origin' });
    if (res.ok) csrf = (await res.json()).csrf_token || null;
  } catch {
    /* not signed in — public endpoints still work */
  }
}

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
    const isAdminWrite = /\/api\/v1\/admin\//.test(req.url) && req.method && req.method.toUpperCase() !== 'GET';
    if (isAdminWrite && csrf && !req.headers['X-CSRF-Token']) req.headers['X-CSRF-Token'] = csrf;
    return req;
  },
  responseInterceptor: (res) => {
    // Sign-in, 2FA and /session responses carry a fresh CSRF token.
    if (res && res.obj && typeof res.obj.csrf_token === 'string') csrf = res.obj.csrf_token;
    if (res && /\/auth\/logout/.test(res.url)) csrf = null;
    return res;
  },
});

refreshCsrf();
