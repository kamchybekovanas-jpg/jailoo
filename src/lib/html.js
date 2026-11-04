// Auto-escaping HTML templates built on tagged template literals.
// Every interpolated value is escaped unless it is itself SafeHtml (produced by html`` or raw()).
export class SafeHtml {
  constructor(value) {
    this.value = value;
  }
  toString() {
    return this.value;
  }
}

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

function render(v) {
  if (v === null || v === undefined || v === false) return '';
  if (v instanceof SafeHtml) return v.value;
  if (Array.isArray(v)) return v.map(render).join('');
  return escapeHtml(v);
}

export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += render(values[i]) + strings[i + 1];
  return new SafeHtml(out);
}

/** Mark trusted markup as safe. Never pass user input here. */
export const raw = (s) => new SafeHtml(String(s ?? ''));

/** Attribute helper: attrs({class:'x', hidden:true, 'aria-current': cur && 'page'}) */
export function attrs(obj) {
  const parts = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === null || v === undefined || v === false) continue;
    parts.push(v === true ? k : `${k}="${escapeHtml(v)}"`);
  }
  return raw(parts.length ? ' ' + parts.join(' ') : '');
}

/** JSON for <script type="application/ld+json"> or data blocks: escape "<" so it cannot close the tag. */
export const jsonScript = (obj) => raw(JSON.stringify(obj).replace(/</g, '\\u003c'));

/** Plain text with blank-line paragraphs and single newlines as <br>. */
export function paragraphs(text) {
  if (!text) return '';
  return String(text)
    .split(/\n{2,}/)
    .map((p) => html`<p>${raw(escapeHtml(p.trim()).replace(/\n/g, '<br>'))}</p>`);
}

/** Lines of text (one item per line) → array of strings. */
export const lines = (text) =>
  String(text || '')
    .split('\n')
    .map((s) => s.replace(/^[-•]\s*/, '').trim())
    .filter(Boolean);
