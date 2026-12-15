// /lab section 10: the thinking orbs, and the places the app would use one.
//
// Motion follows the page's rule of one active item: in the specimen grid
// only the picked orb plays (others play while pointed at), and the three
// in-place demos all show the picked orb.

import { mountOrb, ORB_NOTES, ORB_STATES } from './gfx/orb.js';

const $ = (selector) => document.querySelector(selector);
const pick = { state: 'searching', ink: 'var(--hs-ink)', size: 64, speed: 0.5 };

/* == Specimen grid ======================================================== */
const grid = $('#orbGrid');
const specimens = ORB_STATES.map((state, i) => {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'lab-orbs__card hs-cut-sm';
  card.setAttribute('role', 'radio');
  card.dataset.state = state;
  card.innerHTML = `<span class="lab-orbs__stage"></span>` +
    `<span class="lab-orbs__name"><span>${String(i + 1).padStart(2, '0')}</span>${state}</span>` +
    `<span class="lab-orbs__note">${ORB_NOTES[state]}</span>`;
  grid.appendChild(card);
  const orb = mountOrb(card.querySelector('.lab-orbs__stage'), { state, size: pick.size, speed: pick.speed, paper: 'var(--hs-sand)', paused: true });
  card.addEventListener('pointerenter', () => orb.update({ paused: false }));
  card.addEventListener('pointerleave', () => orb.update({ paused: state !== pick.state }));
  card.addEventListener('click', () => { pick.state = state; sync(); });
  return { state, card, orb };
});

/* == In place ============================================================= */
const skel = $('#orbSkel');
skel.innerHTML = Array.from({ length: 4 }, () =>
  '<div class="hs-skel__row"><span class="hs-skel__score"></span>' +
  '<div><div class="hs-skel__line"></div><div class="hs-skel__line"></div></div></div>').join('');

const inPlace = [
  mountOrb($('#orbLoadHost'), { size: 32 }),
  mountOrb($('#orbSummaryHost'), { size: 20, paper: 'var(--hs-sand)' }),
  mountOrb($('#orbPendingHost'), { size: 20, ink: 'var(--hs-muted)', paper: 'var(--hs-sand)' }),
];

/* == Controls ============================================================= */
function segment(id, key, parse = (v) => v) {
  $(id).addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    $(id).querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b === button)));
    pick[key] = parse(button.dataset.v);
    sync();
  });
}
segment('#orbInk', 'ink');
segment('#orbSize', 'size', Number);
$('#orbSpeed').addEventListener('input', (event) => {
  pick.speed = Number(event.target.value);
  $('#orbSpeedOut').textContent = pick.speed + '×';
  sync();
});

function sync() {
  specimens.forEach(({ state, card, orb }) => {
    const on = state === pick.state;
    card.setAttribute('aria-checked', String(on));
    orb.update({ size: pick.size, ink: pick.ink, speed: pick.speed, paused: !on && !card.matches(':hover') });
  });
  // The in-place orbs keep their own sizes; the first takes the picked ink,
  // the inline ones stay in the text's colour.
  inPlace.forEach((orb, i) => orb.update({ state: pick.state, speed: pick.speed, ...(i === 0 ? { ink: pick.ink } : {}) }));
}
sync();
