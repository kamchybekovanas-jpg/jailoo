// Progressive enhancement for every public page: navigation, header state, filters,
// print, UTM capture and privacy-friendly analytics events (§15). No framework.
const doc = document.documentElement;
doc.classList.remove('no-js');
doc.classList.add('js');

// ---------- analytics (Plausible custom events; no-ops without the script) ----------
export function track(name, props = {}) {
  try {
    if (typeof window.plausible === 'function') window.plausible(name, { props });
  } catch {
    /* never break the page for analytics */
  }
}
window.jailooTrack = track;

const pageEvent = document.body.dataset.event ? JSON.parse(document.body.dataset.event) : null;
if (pageEvent) {
  // enquiry_submit fires once per reference even if the thank-you page is reloaded.
  let send = true;
  if (pageEvent.once) {
    try {
      const k = `jl_ev_${pageEvent.once}`;
      if (sessionStorage.getItem(k)) send = false;
      else sessionStorage.setItem(k, '1');
    } catch {
      /* storage unavailable */
    }
  }
  if (send) window.addEventListener('load', () => setTimeout(() => track(pageEvent.name, pageEvent.props), 300));
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a');
  if (!a) return;
  if (a.dataset.contact) track('contact_click', { channel: a.dataset.contact, page: document.body.dataset.page || location.pathname });
  if (a.dataset.langSwitch) track('language_switch', { from: a.dataset.langFrom, to: a.dataset.langSwitch });
});

// ---------- UTM capture (stored for the session, attached to the enquiry) ----------
try {
  const params = new URLSearchParams(location.search);
  const utm = {};
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content']) if (params.get(k)) utm[k] = params.get(k).slice(0, 120);
  if (Object.keys(utm).length) sessionStorage.setItem('jl_utm', JSON.stringify(utm));
  if (!sessionStorage.getItem('jl_ref') && document.referrer && !document.referrer.startsWith(location.origin)) sessionStorage.setItem('jl_ref', document.referrer.slice(0, 300));
} catch {
  /* ignore */
}

// ---------- header: solid after 80 px of scroll ----------
const header = document.querySelector('[data-header]');
if (header) {
  const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 80);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
}

// ---------- off-canvas navigation with focus trap (GEN-03) ----------
const nav = document.querySelector('[data-nav]');
const openBtn = document.querySelector('[data-nav-open]');
const closeBtn = document.querySelector('[data-nav-close]');
let backdrop = null;
const mq = window.matchMedia('(max-width: 959.98px)');
const focusables = () => [...nav.querySelectorAll('a[href], button:not([disabled])')].filter((el) => el.offsetParent !== null);

function openNav() {
  nav.classList.add('is-open');
  openBtn.setAttribute('aria-expanded', 'true');
  nav.setAttribute('role', 'dialog');
  nav.setAttribute('aria-modal', 'true');
  backdrop = document.createElement('div');
  backdrop.className = 'nav-backdrop';
  backdrop.addEventListener('click', closeNav);
  document.body.append(backdrop);
  document.body.style.overflow = 'hidden';
  setTimeout(() => (focusables()[0] || nav).focus(), 50);
}
function closeNav() {
  nav.classList.remove('is-open');
  openBtn.setAttribute('aria-expanded', 'false');
  nav.removeAttribute('role');
  nav.removeAttribute('aria-modal');
  backdrop?.remove();
  backdrop = null;
  document.body.style.overflow = '';
  openBtn.focus();
}
if (nav && openBtn) {
  openBtn.addEventListener('click', openNav);
  closeBtn?.addEventListener('click', closeNav);
  document.addEventListener('keydown', (e) => {
    if (!nav.classList.contains('is-open')) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeNav();
    } else if (e.key === 'Tab') {
      const f = focusables();
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });
  mq.addEventListener('change', () => nav.classList.contains('is-open') && !mq.matches && closeNav());
}

// ---------- catalogue filters: update results in place, announce the count (CAT-02) ----------
const filters = document.querySelector('[data-filters]');
if (filters) {
  let ctrl = null;
  filters.addEventListener('change', async (e) => {
    if (!e.target.matches('[data-filter]')) return;
    track('filter_used', { filter: e.target.name, value: e.target.value || 'any' });
    const params = new URLSearchParams(new FormData(filters));
    for (const [k, v] of [...params]) if (!v) params.delete(k);
    const url = `${filters.action}${params.toString() ? `?${params}` : ''}`;
    ctrl?.abort();
    ctrl = new AbortController();
    try {
      const res = await fetch(url, { signal: ctrl.signal, headers: { accept: 'text/html' } });
      const htmlText = await res.text();
      const next = new DOMParser().parseFromString(htmlText, 'text/html');
      const nextResults = next.querySelector('[data-results]');
      const results = document.querySelector('[data-results]');
      if (nextResults && results) {
        const count = results.querySelector('#result-count');
        const nextCount = nextResults.querySelector('#result-count');
        [...results.children].forEach((c) => c !== count && c.remove());
        [...nextResults.children].forEach((c) => c.id !== 'result-count' && results.append(c));
        count.textContent = nextCount.textContent; // live region announces the new count
      }
      history.replaceState(null, '', url);
    } catch (err) {
      if (err.name !== 'AbortError') location.href = url;
    }
  });
}

// ---------- printing: expand every itinerary day ----------
document.querySelectorAll('[data-print]').forEach((b) => b.addEventListener('click', () => window.print()));
let wasOpen = [];
window.addEventListener('beforeprint', () => {
  wasOpen = [...document.querySelectorAll('details')].map((d) => d.open);
  document.querySelectorAll('details').forEach((d) => (d.open = true));
});
window.addEventListener('afterprint', () => document.querySelectorAll('details').forEach((d, i) => (d.open = wasOpen[i] ?? d.open)));
