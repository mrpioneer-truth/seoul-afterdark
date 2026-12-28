'use strict';
function read(k, def) {
  try {
    return JSON.parse(localStorage.getItem('sad.' + k)) ?? def;
  } catch {
    return def;
  }
}
function save(k, v) {
  try {
    localStorage.setItem('sad.' + k, JSON.stringify(v));
  } catch {}
}
let ctx,
  volume = Number(read('volume', 0.6));
const tracks = ['cuckoo', 'auto', 'wyclif', 'industrial'].map((n) => {
  let a = new Audio((window.embeddedAudio || {})[n] || 'assets/' + n + '.mp3');
  a.preload = 'auto';
  return a;
});
function wake() {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') ctx.resume();
}
function fx(type) {
  if (!ctx || !volume) return;
  let data = {
    click: [530, 320, 0.054],
    jump: [170, 480, 0.1],
    hurt: [130, 32, 0.2],
    warn: [260, 200, 0.14],
    roll: [130, 70, 0.09],
    hit: [140, 40, 0.1],
    swing: [95, 46, 0.065],
    ult: [330, 35, 0.36],
    kill: [200, 28, 0.3],
    loot: [600, 880, 0.08],
    blast: [88, 25, 0.21],
  }[type];
  if (!data) return;
  let [f, to, l] = data,
    o = ctx.createOscillator(),
    a = ctx.createGain(),
    now = ctx.currentTime;
  o.type = type === 'warn' ? 'square' : 'triangle';
  o.frequency.value = f;
  o.frequency.exponentialRampToValueAtTime(to, now + l);
  a.gain.value = volume * (type === 'warn' ? 0.035 : 0.16);
  a.gain.exponentialRampToValueAtTime(0.0001, now + l);
  o.connect(a).connect(ctx.destination);
  o.start();
  o.stop(now + l);
}
function music(time, play = true) {
  tracks.forEach((a, i) => {
    let bed = i === 3,
      pos = bed ? time : time - i * 20;
    a.loop = true;
    if (!play || !volume || pos < 0) {
      if (!a.paused) a.pause();
      return;
    }
    a.volume = volume * (bed ? 0.42 : [0.16, 0.19, 0.15][i]) * Math.min(1, 0.1 + pos * 0.3);
    if (isFinite(a.duration) && Math.abs(a.currentTime - (pos % a.duration)) > 1.8)
      a.currentTime = pos % a.duration;
    if (a.paused) a.play().catch(() => {});
  });
}
