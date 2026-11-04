// Tiny safe Markdown subset for CMS-edited long text (legal pages):
// ## headings, paragraphs, "- " lists, **bold**, *italic* and [links](https://… | /path | mailto:).
import { escapeHtml, raw } from './html.js';

function inline(text) {
  let s = escapeHtml(text);
  s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<em>$2</em>');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, href) => {
    const h = href.replace(/&amp;/g, '&');
    if (!/^(https?:\/\/|\/|mailto:|tel:|#)/i.test(h)) return label;
    return `<a href="${escapeHtml(h)}">${label}</a>`;
  });
  return s;
}

export function markdown(src) {
  const out = [];
  const blocks = String(src || '').replace(/\r\n/g, '\n').split(/\n{2,}/);
  for (const block of blocks) {
    const b = block.trim();
    if (!b) continue;
    const h = /^(#{2,4})\s+(.*)$/.exec(b);
    if (h && !b.includes('\n')) {
      const level = h[1].length;
      out.push(`<h${level}>${inline(h[2])}</h${level}>`);
      continue;
    }
    const linesArr = b.split('\n');
    if (linesArr.every((l) => /^\s*[-*]\s+/.test(l))) {
      out.push('<ul>' + linesArr.map((l) => `<li>${inline(l.replace(/^\s*[-*]\s+/, ''))}</li>`).join('') + '</ul>');
      continue;
    }
    if (linesArr.every((l) => /^\s*\d+\.\s+/.test(l))) {
      out.push('<ol>' + linesArr.map((l) => `<li>${inline(l.replace(/^\s*\d+\.\s+/, ''))}</li>`).join('') + '</ol>');
      continue;
    }
    // heading followed by paragraph lines in same block
    if (h) {
      const level = h[1].length;
      out.push(`<h${level}>${inline(h[2].split('\n')[0])}</h${level}>`);
      const rest = linesArr.slice(1).join('\n');
      if (rest.trim()) out.push(`<p>${inline(rest).replace(/\n/g, '<br>')}</p>`);
      continue;
    }
    out.push(`<p>${inline(b).replace(/\n/g, '<br>')}</p>`);
  }
  return raw(out.join('\n'));
}
