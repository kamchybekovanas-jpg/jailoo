// Sign-in / registration window: show or hide the password.
for (const btn of document.querySelectorAll('[data-pw-toggle]')) {
  const input = document.getElementById(btn.getAttribute('aria-controls'));
  if (!input) continue;
  btn.hidden = false;
  btn.addEventListener('click', () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.setAttribute('aria-pressed', String(show));
    btn.setAttribute('aria-label', show ? btn.dataset.hide : btn.dataset.show);
    input.focus({ preventScroll: true });
  });
}
// Put the cursor in the first empty field (or the first field with an error).
const first = document.querySelector('.auth [aria-invalid="true"]') || [...document.querySelectorAll('.auth input:not([type=hidden])')].find((i) => !i.value);
if (first && !matchMedia('(hover: none)').matches) first.focus({ preventScroll: true });
