// /lab section 11: the border beam, on the new-headlines pill and on the
// lead panel. The pill's words are the app's own (dashboard.js showNewPill).

import { mountBeam } from './gfx/beam.js';

const $ = (selector) => document.querySelector(selector);
const tune = { lap: 2.6, tail: 0.28 };

/* == 01 New headlines ===================================================== */
const pill = $('#beamPill');
const pillBeam = mountBeam(pill, { color: 'var(--hs-on-blue)', laps: 3, autoplay: false, ...tune });
let pending = 0;

$('#beamArrive').addEventListener('click', () => {
  pending += 1 + Math.floor(Math.random() * 4);
  pill.textContent = pending === 1 ? '1 new headline — show' : pending + ' new headlines — show';
  pill.hidden = false;
  $('#beamPillNote').hidden = true;
  pillBeam.play(tune);
});

pill.addEventListener('click', () => {
  pending = 0;
  pill.hidden = true;
  pillBeam.stop();
  $('#beamPillNote').hidden = false;
});

/* == 02 Lead panel ======================================================== */
// Slower than the pill: four times its lap.
const leadBeam = mountBeam($('#beamLead'), { color: 'var(--hs-on-fill)', cut: '--hs-cut', lap: tune.lap * 4, width: 1.5, tail: tune.tail });
$('#beamLeadToggle').addEventListener('click', (event) => {
  const on = leadBeam.running;
  if (on) leadBeam.stop(); else leadBeam.play({ lap: tune.lap * 4, tail: tune.tail });
  event.currentTarget.textContent = on ? 'Play' : 'Pause';
});

/* == Controls ============================================================= */
function bind(id, key, show) {
  $(id).addEventListener('input', (event) => {
    tune[key] = Number(event.target.value);
    $(id + 'Out').textContent = show(tune[key]);
    if (pillBeam.running) pillBeam.play(tune);
    if (leadBeam.running) leadBeam.play({ lap: tune.lap * 4, tail: tune.tail });
  });
}
bind('#beamLap', 'lap', (v) => v + 's');
bind('#beamTail', 'tail', (v) => Math.round(v * 100) + '%');
