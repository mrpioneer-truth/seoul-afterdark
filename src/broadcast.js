'use strict';
// 심야 방송. 사망자가 늘어 풀린 문장(game.news)을 순서대로 읽고, 화면 아래 자막과 작은 텔레비전으로 내보낸다.
const CUES = BULLETINS.flatMap((b, z) => b.cues.map((c, k) => ({ ...c, b, z, k, end: k === b.cues.length - 1 })));
const air = { next: 0, cue: null, pos: 0, lead: 0, show: 0, voice: null, idle: 9, mouth: 0, on: false };
const tvSheet = picture('beasts/anchor');
const scratch = document.createElement('canvas');
scratch.width = 84;
scratch.height = 62;

function airReset(zone = 0) {
  hush();
  Object.assign(air, { next: FIRST_CUE[zone], cue: null, pos: 0, lead: 0, show: 0, idle: 9, on: false });
}
function hush() {
  try {
    air.voice?.src.stop();
  } catch {}
  air.voice = null;
}
// 일시 정지했다가 돌아오면 읽던 자리에서 이어 읽는다
function speak() {
  hush();
  const c = air.cue;
  if (!c || air.lead > 0) return;
  air.voice = play('news/' + c.id, { bus: voiceBus, at: Math.min(air.pos, c.d - 0.05) });
}
const STING = [
  ['chime'],
  ['chime'],
  ['chime', 'glitch1'],
  ['chime', 'glitch2'],
  ['feedback', 'glitch3'],
  ['train', 'glitch4'],
  ['feedback2', 'riser'],
];
function airStep(dt, released) {
  const c = air.cue;
  load('news/' + (CUES[air.next]?.id ?? '7-7'));
  if (c) {
    if (air.lead > 0) {
      air.lead -= dt;
      if (air.lead <= 0) {
        air.pos = 0;
        speak();
      }
    } else {
      air.pos += dt;
      // 음원이 늦게 도착하면 그 자리부터 합류한다
      if (!air.voice && air.pos < c.d - 0.3 && bank['news/' + c.id]) speak();
      if (air.pos >= c.d) {
        air.voice = null;
        air.cue = null;
        air.idle = 0;
        air.last = c;
      }
    }
  } else {
    air.idle += dt;
    if (air.next < released && air.idle > 0.45) {
      const n = (air.cue = CUES[air.next++]);
      air.pos = 0;
      if (!air.on || n.k === 0) {
        one('tvon', { steady: true });
        for (const s of STING[n.z]) if (s !== 'train' || n.k === 0) one(s, { steady: true, gain: n.k ? 0.35 : 1 });
        air.lead = n.k ? 0.5 : 1.15;
      } else {
        if (n.z > 1) one('glitch' + (1 + ((n.z + n.k) % 4)), { gain: 0.4 + n.z * 0.08 });
        air.lead = 0.2;
      }
      air.on = true;
    } else if (air.on && air.idle > 1.6) {
      air.on = false;
      one('tvoff', { steady: true });
    }
  }
  air.show = clamp(air.show + (air.on ? dt : -dt) * 5, 0, 1);
  setDuck(air.cue ? 0.42 : 1, dt);
  bedLevel('tape', air.on ? 0.10 + (air.cue || air.last || CUES[0]).z * 0.05 : 0);
  // 입 모양은 실제 음량을 따른다
  let loud = 0;
  if (air.voice && voiceTap) {
    const d = new Uint8Array(voiceTap.fftSize);
    voiceTap.getByteTimeDomainData(d);
    for (const v of d) loud = Math.max(loud, Math.abs(v - 128) / 128);
  } else if (air.cue && air.lead <= 0) loud = 0.35 * Math.abs(Math.sin(air.pos * 11) * Math.sin(air.pos * 3.1));
  air.mouth = loud > 0.24 ? 2 : loud > 0.07 ? 1 : 0;
}
function airLine() {
  const c = air.cue || air.last;
  if (!c) return null;
  if (!air.cue) return [c.lines.at(-1), 1, c];
  let i = 0;
  while (i + 1 < c.lines.length && c.lines[i + 1][1] <= air.pos) i++;
  const from = c.lines[i][1],
    to = c.lines[i + 1]?.[1] ?? c.d;
  return [c.lines[i], air.lead > 0 ? 0 : clamp((air.pos - from) / (to - from), 0, 1), c];
}
const wrapped = {};
function wrap(text, width) {
  return (wrapped[width + text] ||= (() => {
    g.font = '11px pixel, monospace';
    const rows = [''];
    for (const w of text.split(' ')) {
      const next = rows.at(-1) ? rows.at(-1) + ' ' + w : w;
      if (g.measureText(next).width > width && rows.at(-1)) rows.push(w);
      else rows[rows.length - 1] = next;
    }
    return rows;
  })());
}
// 게임 캔버스 위에 그린다. 자막은 지붕 아래, 텔레비전은 왼쪽 위.
function drawNews(s, me, t, touch) {
  if (air.show <= 0) return;
  const got = airLine();
  if (!got) return;
  const [[text, , field], k, c] = got,
    z = c.z,
    open = air.show * air.show * (3 - 2 * air.show),
    bad = z < 2 ? 0 : (z - 1) / 5,
    jerk = bad && Math.sin(t * 7.3) * Math.sin(t * 3.1) > 0.93 - bad * 0.34;
  // ── 텔레비전
  const W = 84,
    H = Math.max(2, Math.round(62 * open)),
    X = 9,
    Y = 47 + Math.round((62 - H) / 2);
  const out = g;
  g = scratch.getContext('2d');
  g.imageSmoothingEnabled = false;
  tvPicture(out.canvas, s, me, t, z, c, field, text, k);
  if (jerk || air.lead > 0.3)
    for (let i = 0; i < 4; i++) {
      const y = Math.floor(rnd(i + Math.floor(t * 20)) * 54);
      g.drawImage(scratch, 0, y, 84, 7, (rnd(i + 9 + Math.floor(t * 20)) - 0.5) * 34, y, 84, 7);
    }
  for (let y = 0; y < 62; y += 2) rect(0, y, 84, 1, '#08061038');
  rect(0, Math.floor((t * 23) % 74) - 8, 84, 6, '#ffffff10');
  g = out;
  rect(X - 3, Y - 3, W + 6, H + 6, ink);
  rect(X - 2, Y - 2, W + 4, H + 4, '#4b3a4c');
  g.drawImage(scratch, X, Y, W, H);
  if (open < 1) return;
  // ── 자막
  const wide = touch ? 366 : 440,
    x = touch ? 105 : 9,
    y = touch ? 44 : 224,
    red = z === 6 ? '#5c0716' : '#c81f3a';
  g.fillStyle = z === 6 ? '#16040be6' : '#0a0918e0';
  g.fillRect(touch ? x - 4 : 0, y - 1, touch ? wide + 10 : 480, 27);
  rect(touch ? x - 4 : 0, y - 2, touch ? wide + 10 : 480, 1, red);
  const head = field ? '김 기자' : c.b.tag;
  g.font = '11px pixel, monospace';
  const hw = Math.ceil(g.measureText(head).width) + 8,
    time = c.b.time ? 8 + Math.ceil(g.measureText(c.b.time).width) : 0,
    pw = Math.ceil(g.measureText(c.b.place).width) + 8;
  rect(6, 113, hw, 13, field ? '#355a72' : red);
  label(head, 10, 123, snow);
  if (time) {
    rect(6 + hw, 113, time, 13, '#0a0918e0');
    label(c.b.time, 10 + hw, 123, '#f1c9c2');
  }
  rect(6, 126, pw, 13, '#0a0918e0');
  label(c.b.place, 10, 136, '#f1c9c2');
  const rows = wrap(text, wide),
    page = rows.length > 2 ? Math.min(Math.floor(k * Math.ceil(rows.length / 2)), Math.ceil(rows.length / 2) - 1) : 0,
    shown = rows.slice(page * 2, page * 2 + 2);
  let left = Math.ceil(clamp(k * 1.5 * (rows.length > 2 ? 2 : 1) - page * 1.5, 0, 1) * shown.join('').length);
  shown.forEach((row, i) => {
    const part = row.slice(0, Math.max(0, left));
    left -= row.length;
    const ry = y + 10 + i * 13;
    if (z < 4) label(part, x, ry);
    else {
      let at = x + (jerk ? (rnd(i + Math.floor(t * 18)) - 0.5) * 9 : 0);
      [...part].forEach((ch, n) => {
        const dy = z === 6 ? Math.round(Math.sin(t * 1.7 + n * 0.55) * 1.4) : rnd(n * 7 + Math.floor(t * 2)) > 0.985 ? 2 : 0;
        label(ch, at, ry + dy, z === 6 ? '#ffd3cb' : snow);
        at += g.measureText(ch).width;
      });
    }
  });
}
function tvPicture(screen, s, me, t, z, c, field, text, k) {
  // 옥상의 보행자를 찍는 화면: 지금 달리고 있는 바로 그 장면이다
  const watching = field || (z === 4 && c.k === 1) || (z === 5 && c.k === 2 && text.startsWith('김'));
  if (watching && s) {
    const p = s.ps[me],
      px = clamp(p.x - Math.round(cam) - 52, 100, 374);
    rect(0, 0, 84, 62, ink);
    g.save();
    if (field) {
      g.translate(84, 0);
      g.scale(-1, 1);
    }
    g.drawImage(screen, px, clamp(p.y - 66, 42, 170), 105, 78, 0, 0, 84, 62);
    g.restore();
    rect(0, 0, 84, 62, '#ff2a4a26');
    if (Math.floor(t * 2) % 2) rect(4, 4, 4, 4, pink);
    label(field ? '서울역' : '용산', 12, 11, snow);
    return;
  }
  if (z === 5 && c.k === 4) {
    // 귀하의 안방
    const near = text.startsWith('귀하') ? k : 0;
    rect(0, 0, 84, 62, '#050409');
    rect(47, 12, 21, 50, '#0d0910');
    rect(48, 13, Math.round(3 + 12 * near), 49, '#47101c');
    if (near > 0.3) {
      rect(51, 34, 2, 1, '#ffd9d0');
      rect(56, 34, 2, 1, '#ffd9d0');
    }
    return;
  }
  const back = ['#1b2c4e', '#1b2c4e', '#22284a', '#31203f', '#3b1a33', '#3f1427', '#2b0712'][z];
  rect(0, 0, 84, 62, back);
  for (let i = 0; i < 7; i++) rect(i * 13 - 2, 6 + ((i * 11) % 9), 8, 40, z < 3 ? '#27406a' : '#4a1c36');
  rect(0, 40, 84, 1, z < 3 ? '#4f73a4' : '#8a2a46');
  if (z === 6) {
    oval(42, 24, 15, 15, '#7d1326');
    oval(42, 24, 12, 12, '#c32a3a');
  }
  if (tvSheet.naturalWidth) {
    const slide = z === 3 && c.k === 1 ? Math.round(k * 7) : 0;
    g.drawImage(tvSheet, (z * 3 + (z === 6 ? 0 : air.mouth)) * 84, 3, 84, 62, 0, slide, 84, 62);
  }
}
