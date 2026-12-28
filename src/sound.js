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

// The songs run on their own media clocks, independent of the host's simulation time.
const songs = ['And The Cuckoo Comes', 'Meisje In Auto', '1382 Wyclif'];
let currentSong = [0, 1, 2].includes(read('track', 0)) ? read('track', 0) : 0;
let listening = false,
  started = false,
  ambient = false;
const bed = tracks[3];
bed.loop = true;

function syncAudio() {
  tracks.forEach((a, i) => {
    const wanted = i === 3 ? ambient : listening && i === currentSong;
    a.volume = volume * [0.33, 0.37, 0.32, 0.19][i];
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
