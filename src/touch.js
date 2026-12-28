'use strict';
// Both input methods share the same action bits, including for online guests.
const coarseScreen = matchMedia('(pointer: coarse)');
const portraitScreen = matchMedia('(orientation: portrait)');
const pad = $('pad');
const touchActions = [...pad.querySelectorAll('[data-key]')];
const fingers = new Map();
let touchUI =
  coarseScreen.matches || (navigator.maxTouchPoints > 0 && !matchMedia('(hover:hover)').matches);
let sprintOn = read('touchSprint', true);
let heldKeys = 0;
let pressedTouch = 0;
const special = pad.querySelector('[data-key="128"]');

function applyTouchLayout() {
  document.documentElement.classList.toggle('touch', touchUI);
  $('sprint').setAttribute('aria-pressed', sprintOn);
}
applyTouchLayout();
function updateTouchPad(active) {
  const hidden = !active || !touchUI;
  if (hidden === pad.hidden) return;
  pad.hidden = hidden;
  $('stage').classList.toggle('with-pad', !pad.hidden);
  if (!active && fingers.size) clearControls();
}
function showCharge(value) {
  if (!touchUI || pad.hidden) return;
  const charge = Math.floor(value);
  if (special.dataset.charge === String(charge)) return;
  special.dataset.charge = String(charge);
  special.style.setProperty('--charge', charge / 100);
  special.classList.toggle('charged', charge >= 100);
  special.setAttribute('aria-label', '필살기 ' + charge + '%');
}
function mergeControls() {
  const next = heldKeys | pressedTouch;
  const edges = next & ~buttons;
  if (buttons === next) return;
  buttons = next;
  taps |= edges;
  if (net && !net.host) net.input(buttons, edges);
}
function readPad() {
  let directions = 0,
    actions = 0;
  for (const k of fingers.values()) {
    if (k === 1 || k === 2) directions = k;
    else actions |= k;
  }
  pressedTouch = actions | directions | (directions && sprintOn ? 16 : 0);
  for (const b of touchActions) b.classList.toggle('pressed', !!(+b.dataset.key & pressedTouch));
  mergeControls();
}
function clearControls() {
  fingers.clear();
  pressedTouch = heldKeys = buttons = taps = 0;
  for (const b of touchActions) b.classList.remove('pressed');
  if (net && !net.host && !net.stopped) net.input(0);
}
function releaseFinger(e) {
  if (fingers.delete(e.pointerId)) readPad();
}
function initPad() {
  $('touchMenu').innerHTML = icon('pause');
  $('touchMenu').onclick = pause;
  $('forceWide').onclick = () => document.documentElement.classList.add('sideways');
  $('sprint').onclick = () => {
    sprintOn = !sprintOn;
    save('touchSprint', sprintOn);
    applyTouchLayout();
    readPad();
  };
  // Touchscreen laptops retain their keyboard bindings and show the pad on the first touch.
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'touch' && !touchUI) {
        touchUI = true;
        applyTouchLayout();
        updateTouchPad(page === 'playing' && !game?.cut);
      }
    },
    true,
  );
  pad.addEventListener('contextmenu', (e) => e.preventDefault());
  pad.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-key]');
    if (!b || page !== 'playing' || pad.hidden || e.button !== 0) return;
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, Number(b.dataset.key));
    readPad();
  });
  pad.addEventListener('pointermove', (e) => {
    const old = fingers.get(e.pointerId);
    if (old !== 1 && old !== 2) return;
    // Slide between arrows without lifting the thumb or dropping the other actions.
    const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-key]');
    const key = Number(hit?.dataset.key);
    if ((key === 1 || key === 2) && old !== key) {
      fingers.set(e.pointerId, key);
      readPad();
    }
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    pad.addEventListener(type, releaseFinger);
  portraitScreen.addEventListener('change', () => {
    if (!touchUI) return;
    clearControls();
    document.documentElement.classList.remove('sideways');
    if (portraitScreen.matches && page === 'playing' && !net) pause();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearControls();
      if (page === 'playing' && !net) pause();
    }
  });
  window.addEventListener('pagehide', clearControls);
}
