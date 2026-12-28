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

// ── 효과음 ─────────────────────────────────────────────────────
// 맥북의 SoundReality · freesound_community · DRAGON-STUDIO 음원에서 잘라 냈다. 출처는 assets/sfx/SOURCES.md
const SFX =
  'click jump jump2 roll swing swing2 head hit gore hurt ult loot heal ring heart step1 step2 step3 step4 ' +
  [0, 1, 2, 3, 4, 5, 6].map((z) => `warn${z} spit${z} land${z} die${z}`).join(' ') +
  ' appear train tvon tvoff chime glitch1 glitch2 glitch3 glitch4 feedback feedback2 riser tape wind sea';
const bank = {},
  waiting = {};
let master, voiceBus, voiceTap;
function load(path) {
  if (!ctx) return Promise.resolve(null);
  return (waiting[path] ||= (async () => {
    const packed = (window.embeddedAudio || {})[path];
    const bytes = packed
      ? Uint8Array.from(atob(packed.slice(packed.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer
      : await (await fetch('assets/' + path + '.mp3')).arrayBuffer();
    // 구형 Safari는 콜백 방식만 지원한다
    return (bank[path] = await new Promise((yes, no) => ctx.decodeAudioData(bytes, yes, no)));
  })().catch(() => {
    delete waiting[path];
    return null;
  }));
}
function wake() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -9;
    limit.ratio.value = 8;
    limit.connect(ctx.destination);
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(limit);
    voiceBus = ctx.createGain();
    voiceBus.gain.value = 1.5;
    voiceTap = ctx.createAnalyser();
    voiceTap.fftSize = 256;
    voiceBus.connect(voiceTap).connect(master);
    SFX.split(' ').forEach((n) => load('sfx/' + n));
  }
  if (ctx.state !== 'running') ctx.resume();
}
function play(path, { gain = 1, rate = 1, pan = 0, bus = master, at = 0, loop = false } = {}) {
  const b = bank[path];
  if (!ctx || !b) return null;
  const src = ctx.createBufferSource(),
    a = ctx.createGain();
  src.buffer = b;
  src.loop = loop;
  src.playbackRate.value = rate;
  a.gain.value = gain;
  src.connect(a);
  if (pan && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
    a.connect(p).connect(bus);
  } else a.connect(bus);
  src.start(0, at);
  return { src, gain: a.gain };
}
const LEVEL = {
  click: 0.5, jump: 0.55, jump2: 0.5, roll: 0.6, swing: 0.45, swing2: 0.5, head: 0.5, hit: 0.75, gore: 0.5, hurt: 0.9,
  ult: 0.95, loot: 0.4, heal: 0.5, ring: 0.5, heart: 0.8, step1: 0.32, step2: 0.32, step3: 0.32, step4: 0.32,
  appear: 0.4, train: 0.5, chime: 0.45, tvon: 0.8, tvoff: 0.8,
  warn0: 0.8, warn1: 0.75, warn2: 0.75, warn3: 0.9, warn4: 0.75, warn5: 0.65, warn6: 0.75,
  spit3: 0.7, land0: 0.55, land1: 0.55, land2: 0.4, land3: 0.35, land4: 0.5, land5: 0.5, land6: 0.6,
}; // prettier-ignore
const heard = {};
function one(name, o = {}) {
  // 같은 소리가 한꺼번에 겹쳐 깨지지 않게 한다
  const now = performance.now();
  if (!volume || now - (heard[name] || 0) < 45) return null;
  heard[name] = now;
  const wobble = 1 + (Math.random() - 0.5) * (o.steady ? 0 : 0.12);
  return play('sfx/' + name, { ...o, gain: (LEVEL[name] ?? 0.7) * (o.gain ?? 1), rate: (o.rate ?? 1) * wobble });
}
// 게임 사건 하나를 소리로 옮긴다. x는 화면 안에서의 좌우 위치
function fx(type, ev = null, view = 0) {
  if (!ctx || !volume) return;
  const pan = ev ? (ev.x - view - 240) / 420 : 0,
    far = ev ? Math.max(0.25, 1 - Math.max(0, Math.abs(ev.x - view - 240) - 260) / 420) : 1,
    o = { pan, gain: far },
    z = game ? arenas[game.idx].z : 0;
  if (type === 'warn') one('warn' + ev.v, o);
  else if (type === 'spit') one('spit' + ev.v, o);
  else if (type === 'beam') one('spit6', { ...o, steady: true });
  else if (type === 'land') one('land' + ev.v, o);
  else if (type === 'kill') {
    one('die' + z, { steady: true });
    if (z === 0 || z === 3 || z === 5) one('gore', { ...o, rate: 0.8 });
  } else if (type === 'hit') {
    one(z === 2 || z === 4 || z === 6 ? 'head' : 'hit', { ...o, rate: z === 4 ? 1.5 : 1 });
    if (z !== 2 && z !== 4) one('gore', { ...o, gain: 0.45 });
    else one('hit', o);
  } else if (type === 'parry') {
    one('land4', { ...o, rate: 1.3 });
    one('swing2', o);
  } else if (type === 'swing') one(Math.random() < 0.35 ? 'swing2' : 'swing', o);
  else if (type === 'jump') one(ev.v ? 'jump2' : 'jump', o);
  else if (type === 'loot') one(String(ev.v).includes('HP') ? 'heal' : 'loot', o);
  else if (SFX.includes(type)) one(type, o);
}
// 구역의 공기: 바람과 물속
const beds = {};
function bedLevel(name, level) {
  if (!ctx || !bank['sfx/' + name]) return;
  let b = beds[name];
  if (!b && level > 0) b = beds[name] = play('sfx/' + name, { gain: 0.0001, loop: true });
  if (!b || b.level === level) return;
  b.level = level;
  b.gain.setTargetAtTime(Math.max(0.0001, level), ctx.currentTime, 0.4);
}
// 앵커가 말하는 동안 음악을 낮춘다
let duck = 1;
function setDuck(target, dt) {
  const next = duck + (target - duck) * Math.min(1, dt * 5);
  if (Math.abs(next - duck) < 0.002) return;
  duck = next;
  mixSongs();
}

// The songs run on their own media clocks, independent of the host's simulation time.
const songs = ['And The Cuckoo Comes', 'Meisje In Auto', '1382 Wyclif'];
let currentSong = [0, 1, 2].includes(read('track', 0)) ? read('track', 0) : 0;
let listening = false,
  started = false,
  ambient = false;
const bed = tracks[3];
bed.loop = true;

function mixSongs() {
  if (master) master.gain.value = volume;
  tracks.forEach((a, i) => (a.volume = Math.min(1, volume * duck * [0.33, 0.37, 0.32, 0.19][i])));
}
function syncAudio() {
  mixSongs();
  tracks.forEach((a, i) => {
    const wanted = i === 3 ? ambient : listening && i === currentSong;
    if (!wanted) {
      if (!a.paused) a.pause();
    } else if (a.paused && !a.ended) {
      a.play().catch((err) => {
        if (err.name !== 'AbortError' && currentSong === i && a.paused) {
          listening = false;
          refreshPlayer();
        }
      });
    }
  });
  refreshPlayer();
}

function chooseSong(i, notify = true) {
  if (i < 0 || i >= songs.length) return;
  currentSong = i;
  save('track', i);
  tracks[i].currentTime = 0;
  listening = started = true;
  syncAudio();
  if (notify) musicNotice();
}
function toggleSong() {
  started = true;
  listening = !listening;
  if (tracks[currentSong].ended) tracks[currentSong].currentTime = 0;
  syncAudio();
  musicNotice();
}
function atmosphere(on) {
  ambient = on;
  if (on && !started) listening = started = true;
  syncAudio();
}

songs.forEach((_, i) => {
  const a = tracks[i];
  a.addEventListener('ended', () => {
    if (i === currentSong && listening) chooseSong((i + 1) % songs.length);
  });
  for (const k of ['loadedmetadata', 'timeupdate', 'playing', 'pause']) {
    a.addEventListener(k, () => {
      if (i === currentSong) refreshPlayer();
    });
  }
});
function refreshPlayer() {
  const seek = $('seek');
  if (!seek) return;
  const a = tracks[currentSong];
  const duration = Number.isFinite(a.duration) ? a.duration : 0;
  seek.disabled = !duration;
  seek.max = duration || 1;
  seek.value = a.currentTime;
  $('stamp').textContent = fmt(a.currentTime) + ' / ' + fmt(duration);
  $('toggleSong').textContent = listening ? 'Ⅱ' : '▶';
  $('toggleSong').setAttribute('aria-label', listening ? '음악 일시정지' : '음악 재생');
  document
    .querySelectorAll('[data-track]')
    .forEach((el, i) => el.setAttribute('aria-pressed', i === currentSong));
}
let noticeTimer;
function musicNotice() {
  if ($('app').dataset.view !== 'playing') return;
  const el = $('nowPlaying');
  clearTimeout(noticeTimer);
  el.textContent = (listening ? '▶ ' : 'Ⅱ ') + songs[currentSong];
  el.hidden = false;
  noticeTimer = setTimeout(() => (el.hidden = true), 1700);
}
