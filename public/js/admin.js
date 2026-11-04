// Back-office enhancements: confirmations, unsaved-change warning, character counts.
document.addEventListener('submit', (e) => {
  const msg = e.target.dataset.confirm;
  if (msg && !window.confirm(msg)) e.preventDefault();
});
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-confirm-click]');
  if (btn && !window.confirm(btn.dataset.confirmClick)) e.preventDefault();
});

// Warn before leaving a form with unsaved edits.
let dirty = null;
document.addEventListener('input', (e) => {
  const f = e.target.closest('form.aform');
  if (f) dirty = f;
});
document.addEventListener('submit', () => (dirty = null));
window.addEventListener('beforeunload', (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = '';
  }
});

// Live length hints for SEO fields.
for (const el of document.querySelectorAll('input[name*="[seo_title]"], textarea[name*="[seo_description]"]')) {
  const max = el.name.includes('seo_title') ? 60 : 155;
  const hint = document.createElement('span');
  hint.className = 'af__count';
  el.after(hint);
  const upd = () => {
    hint.textContent = `${el.value.length}/${max}`;
    hint.classList.toggle('is-over', el.value.length > max);
  };
  el.addEventListener('input', upd);
  upd();
}

// Clear the "missing" highlight as soon as a field is filled.
document.addEventListener('input', (e) => {
  if (e.target.classList.contains('is-missing') && e.target.value.trim()) e.target.classList.remove('is-missing');
});
