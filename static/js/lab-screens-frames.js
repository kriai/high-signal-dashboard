// /lab section 09: the /lab-screens prototype in two frames, a desktop one
// scaled to fit and a phone one at true size. The frames load when the
// section first comes near the screen, since each runs the whole page.

const DESK_WIDTH = 1360;
const DESK_HEIGHT = 900;
const desk = document.getElementById('deskFrame');
const phone = document.getElementById('phoneFrame');
const viewport = document.getElementById('deskViewport');
const open = document.getElementById('screenOpen');
const picker = document.getElementById('screenView');
let view = 'today';
let started = false;

function show() {
  const url = `/lab-screens?view=${view}`;
  desk.src = url;
  phone.src = url;
  open.href = url;
}

function fit() {
  const scale = viewport.clientWidth / DESK_WIDTH;
  desk.style.transform = `scale(${scale})`;
  viewport.style.height = `${Math.round(DESK_HEIGHT * scale)}px`;
}

picker.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  picker.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b === button)));
  view = button.dataset.v;
  if (started) show();
});

// Next frame: setting the height inside the observer would re-trigger it.
new ResizeObserver(() => requestAnimationFrame(fit)).observe(viewport);
new IntersectionObserver((entries, observer) => {
  if (!entries.some((e) => e.isIntersecting)) return;
  observer.disconnect();
  started = true;
  show();
}, { rootMargin: '400px' }).observe(viewport);

// The frames read the theme from the same storage key; tell them when the
// lab's switch changes it.
document.addEventListener('hs:theme', () => {
  [desk, phone].forEach((frame) => {
    try { frame.contentWindow?.postMessage({ hsTheme: document.documentElement.dataset.theme }, location.origin); } catch (e) { /* not loaded */ }
  });
});
