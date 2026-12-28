'use strict';
// 방송 대본. 브라우저에서는 news.js가 먼저 읽힌다.
const BULLETINS = typeof NEWS === 'undefined' ? require('./news.js').NEWS : NEWS;
const ZONES = ['홍대입구', '여의도', '노량진', '한강대교', '용산', '서울역', '남산'],
  TYPES = [
    // name, title, count, hp per phase, attack, tell, what it spits, color
    ['암드탈', '수정동굴의 광기', 12, 104, 10, 0.95, '턱뼈 사이에서 분홍 수정이 자란다.', '#ff73ba'],
    ['아레모토', '남부의 사암산', 10, 146, 13, 1.0, '코끝에 산을 하나씩 물고 있다.', '#ffb36b'],
    ['노어', '박하 향이 나는 석상', 9, 190, 13, 0.9, '얼굴이 열리면 박하 냄새가 난다.', '#c8fff4'],
    ['라우드른', '북부의 폭군', 8, 230, 14, 0.85, '삼킨 불을 아직 다 뱉지 못했다.', '#ff6534'],
    ['스레드', '검을 놓을 수 없는 몸', 6, 176, 15, 0.78, '던진 칼은 반드시 돌아온다.', '#b2cfff'],
    ['태이메발라스', '유천', 4, 205, 17, 0.9, '빗물이 위로 쏟아진 적이 있다.', '#8adffe'],
    ['지쿠마', '움직이지 않는 산', 1, 215, 20, 0.95, '남산은 원래 여기에 없었다.', '#ff485d'],
  ],
  // 몸 반지름, 키, 몸 아래 빈 높이, 입의 위치(정면 거리·높이): tools/bake.py 스프라이트 기준
  BODY = [
    { r: 12, top: 96, low: 16, mx: 26, my: 50 },
    { r: 46, top: 112, low: 0, mx: 104, my: 106 },
    { r: 18, top: 150, low: 0, mx: 12, my: 134 },
    { r: 44, top: 88, low: 0, mx: 64, my: 38 },
    { r: 32, top: 138, low: 0, mx: 34, my: 108 },
    { r: 58, top: 86, low: 22, mx: 78, my: 42 },
    { r: 88, top: 128, low: 0, mx: 124, my: 56 },
  ],
  PHASES = [1, 1, 1, 1, 2, 3, 12],
  LENGTH = 14400,
  TOTAL = LENGTH * 7,
  POP = 9420000,
  CUT = 3.4, // 구역이 바뀔 때 속보 화면이 뜨는 시간
  STEP = 1 / 60;
const clamp = (x, a, b) => Math.max(a, Math.min(x, b)),
  rnd = (i) => {
    let v = Math.sin(i * 127.1 + 17.89) * 43758;
    return v - Math.floor(v);
  };
const dist = (x) => Math.floor(x / 20),
  fmt = (t) =>
    String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0');
const K = { left: 1, right: 2, jump: 4, roll: 8, run: 16, j: 32, k: 64, l: 128 };
let tiles = [],
  arenas = [];
for (let z = 0; z < 7; z++) {
  let n = TYPES[z][2] * PHASES[z],
    len = LENGTH / n;
  for (let m = 0; m < n; m++) {
    let start = z * LENGTH + m * len,
      end = start + len;
    arenas.push({ z, m, start, end, last: (m + 1) % PHASES[z] === 0 });
    let x = start,
      i = 0;
    while (x < end) {
      let id = tiles.length,
        r = rnd(id + 13),
        w = 215 + Math.floor(150 * rnd(id + 70)),
        gap = 32 + Math.floor(r * 42 + z * 3);
      let first = i++ === 0,
        final = x + w + gap > end - 520;
      if (final) {
        w = end - x;
        gap = 0;
      }
      let y = final || first ? 222 : 212 + Math.floor(rnd(id + 2) * 5) * 9 - 26;
      let t = {
        id,
        x,
        w,
        y,
        gap,
        alt: !final && !first && r > 0.38,
        final,
        item: final ? 0 : id % 6 === 2 ? 2 : 1,
      };
      if (id === 0) t.w = 365;
      t.ix = x + Math.floor(t.w * 0.35);
      t.iy = y - (t.alt ? 88 : 40);
      tiles.push(t);
      x += t.w + gap;
    }
  }
}
function tile(x) {
  let a = 0,
    b = tiles.length;
  while (b - a > 1) {
    let mid = (a + b) >> 1;
    if (tiles[mid].x <= x) a = mid;
    else b = mid;
  }
  return tiles[a];
}
function runner(c, x) {
  return {
    c,
    x,
    y: 222,
    dx: 0,
    stride: 0,
    running: false,
    dy: 0,
    face: 1,
    hp: 100,
    power: 25,
    on: true,
    jumps: 2,
    coyote: 0.1,
    roll: 0,
    cd: 0,
    guard: 0,
    stun: 0,
    atk: 0,
    pose: 0,
    swing: 0,
    chain: 0,
    combo: 0,
    comboT: 0,
    prev: 0,
    down: 0,
    flash: 0,
    delay: 0,
    buffer: 0,
  };
}
function makeGame(chars = [0], zone = 0) {
  let index = arenas.findIndex((a) => a.z === zone),
    x = zone * LENGTH;
  let s = {
    t: 0,
    idx: index,
    ps: chars.map((c, i) => runner(c, x + 42 + i * 34)),
    lives: 3,
    loss: 0,
    zl: 0,
    news: FIRST_CUE[zone],
    shots: [],
    pools: [],
    kills: 0,
    points: 0,
    hits: 0,
    tries: 0,
    best: 0,
    loot: {},
    end: '',
    events: [],
    progress: x,
    zoneT: 0,
    seq: 0,
    phaseT: 0,
  };
  spawn(s);
  return s;
}
// ── 사망자 집계와 방송 ──────────────────────────────────────────
// 구역마다 대본의 숫자와 맞물리도록 집계의 시작과 끝을 정한다. 괴물을 놓칠수록 빨리 늘어난다.
const TOLL = [
  [0, 13.78],
  [34.40, 171],
  [160.44, 790],
  [842, 2239.1],
  [310000, 329000],
  [331000, 398000],
  [402000, 517000],
];
const FIRST_CUE = [0],
  CUE_AT = BULLETINS.map((b) => {
    let at = 1.4;
    FIRST_CUE.push(FIRST_CUE.at(-1) + b.cues.length);
    return b.cues.map((c) => {
      const f = 1 - Math.exp(-at / 40);
      at += c.d + 0.9;
      return f;
    });
  });
function toll(s) {
  const [from, to] = TOLL[arenas[s.idx].z];
  return Math.floor(from + (to - from) * (1 - Math.exp(-s.zl / 40)) + 1e-6);
}
// 사망자가 정해진 수를 넘으면 다음 문장이 풀린다. s.news = 지금까지 풀린 문장 수
function report(s, z) {
  const f = 1 - Math.exp(-s.zl / 40);
  let n = 0;
  while (n < CUE_AT[z].length && CUE_AT[z][n] <= f) n++;
  // 마지막 구역은 산이 한 겹씩 깨질 때마다도 말한다. 끝인사는 추격이 끝난 뒤에 남겨 둔다
  if (z === 6) n = Math.min(BULLETINS[6].cues.length - 1, Math.max(n, 1 + (arenas[s.idx].m >> 1)));
  s.news = Math.max(s.news, FIRST_CUE[z] + n);
}

function spawn(s) {
  let a = arenas[s.idx],
    z = a.z,
    hp = Math.round(TYPES[z][3] * (s.ps.length === 2 ? 1.6 : 1));
  s.phaseT = s.t;
  s.e = {
    x: a.start + 315,
    y: 222,
    hp,
    max: hp,
    face: 1,
    cd: 0.55,
    wind: 0,
    burst: 0,
    bl: 0,
    aim: 0,
    mode: 0,
    hit: 0,
    dead: false,
    gone: 0,
    n: a.m,
    stagger: 0,
    sweep: -1,
    q: [],
  };
  s.shots = [];
  s.pools = [];
  if (s.t) event(s, 'appear', s.e.x, 222);
}
function event(s, type, x, y, v = '') {
  s.events.push({ id: ++s.seq, t: s.t, type, x, y, v });
  if (s.events.length > 26) s.events.shift();
}
function damage(s, p, n, fall = false) {
  if (p.down || (!fall && (p.guard > 0 || p.roll > 0))) return;
  p.guard = 1.12;
  p.flash = 0.23;
  p.stun = 0.17;
  p.hp = Math.max(0, p.hp - n);
  p.combo = 0;
  s.loss += n * 2;
  event(s, 'hurt', p.x, p.y - 35, -n);
  if (!p.hp) {
    if (s.lives > 0) {
      s.lives--;
      p.down = 2.1;
    } else p.down = 99999;
  }
}
function move(s, p, b, dt, local = false) {
  let a = arenas[s.idx],
    e = s.e,
    z = a.z,
    newKeys = b & ~p.prev;
  p.prev = b;
  for (let k of ['guard', 'roll', 'cd', 'stun', 'atk', 'comboT', 'flash', 'delay', 'buffer', 'coyote'])
    p[k] = Math.max(0, p[k] - dt);
  if (!p.comboT) p.combo = 0;
  if (p.down) {
    p.down -= dt;
    if (p.down <= 0) {
      Object.assign(p, runner(p.c, Math.max(a.start + 20, p.x - 24)), { guard: 2, y: 135, on: false });
    }
    return;
  }
  let dir = Number(!!(b & 2)) - Number(!!(b & 1));
  if (newKeys & 4) p.buffer = 0.15;
  if (!p.stun && !p.roll) {
    if (dir) p.face = dir;
    if (newKeys & 8 && !p.cd) {
      p.roll = 0.42;
      p.cd = 0.92;
      p.atk = 0;
      if (!local) event(s, 'roll', p.x, p.y);
    } else if (p.buffer && p.jumps) {
      p.dy = p.jumps === 2 ? -294 : -272;
      p.jumps--;
      p.buffer = 0;
      p.on = false;
      p.coyote = 0;
      if (!local) event(s, 'jump', p.x, p.y, p.jumps ? 0 : 1);
    }
  }
  let speed = b & 16 ? 165 : 113;
  p.dx = p.stun ? 0 : p.roll ? p.face * 165 : dir * speed;
  let max = e.dead ? a.end + 1 : a.end - 62;
  if (s.ps.length > 1) {
    let q = s.ps.find((q) => q !== p);
    if (q && !q.down) max = Math.min(max, q.x + 340);
  }
  // 큰 몸은 밀어낸다. 구르기로는 다리 사이를 빠져나갈 수 있다
  const inside = e.x - p.x,
    hull = BODY[z].r * 0.72;
  const from = p.x;
  if (!e.dead && !p.roll && Math.abs(inside) < hull && p.y > e.y - BODY[z].top)
    p.dx -= (Math.sign(inside) || 1) * Math.min(105, (hull - Math.abs(inside)) * 7);
  p.x = clamp(p.x + p.dx * dt, a.start + 7, Math.max(a.start + 7, max));
  let t = tile(p.x),
    old = p.y;
  p.dy += 730 * dt;
  p.y += p.dy * dt;
  p.on = false;
  let floor = 999;
  for (let i = Math.max(0, t.id - 1); i <= Math.min(t.id + 1, tiles.length - 1); i++) {
    let u = tiles[i];
    if (p.x >= u.x - 6 && p.x <= u.x + u.w + 6 && old <= u.y + 0.5) floor = Math.min(floor, u.y);
    if (!p.roll && u.alt && p.x >= u.x + 32 && p.x <= u.x + u.w - 36 && old <= u.y - 67.5)
      floor = Math.min(floor, u.y - 68);
  }
  if (p.dy > 0 && p.y >= floor) {
    p.dy = 0;
    p.y = floor;
    p.on = true;
    p.jumps = 2;
    p.coyote = 0.105;
  }
  if (!p.coyote && !p.on) p.jumps = Math.min(p.jumps, 1);
  if (p.y > 304) {
    let nx = tiles[t.id + 1];
    p.x = clamp(
      nx && nx.x < p.x + 112 ? nx.x + 9 : p.x < t.x + 100 ? t.x + 12 : t.x + t.w - 18,
      a.start + 7,
      max,
    );
    p.y = tile(p.x).y - 20;
    p.dy = 0;
    p.jumps = 2;
    if (!local) damage(s, p, 13, true);
  }
  // One stride covers 60 world pixels. Collisions, waiting, jumps and rolls do not move grounded feet.
  const travel = Math.abs(p.x - from);
  p.running = p.on && !p.roll && !p.stun && travel > 0.01 && travel < 4;
  if (p.running) p.stride = ((p.stride || 0) + travel) % 60;
  if (local) return;
  if (t.item && !s.loot[t.id] && Math.abs(p.x - t.ix) < 16 && Math.abs(p.y - 20 - t.iy) < 22) {
    s.loot[t.id] = true;
    p.power = Math.min(100, p.power + 14);
    p.hp = Math.min(100, p.hp + (t.item === 2 ? 24 : 3));
    s.points += 65;
    event(s, 'loot', t.ix, t.iy, t.item === 2 ? '+ HP' : '+14');
  }
  if (p.stun || p.roll || p.delay || p.down) return;
  const body = BODY[z];
  let d = e.x - p.x,
    gap = Math.max(0, Math.abs(d) - body.r),
    near = gap < 52,
    rush = b & 16 && near && dir === Math.sign(d) && !p.atk;
  let kind =
    b & 128 && p.power >= 100
      ? 4
      : b & 64
        ? 3
        : b & 32
          ? p.swing % 2
            ? 2
            : 1
          : rush && p.chain <= s.t
            ? 5
            : 0;
  if (!kind) return;
  if (e.dead && !s.shots.length) return;
  if (!e.dead && ((near && gap > 0) || kind === 4)) p.face = Math.sign(d) || p.face;
  p.pose = kind;
  p.swing++;
  p.atk = kind === 4 ? 0.48 : 0.21;
  p.delay = [0, 0.245, 0.27, 0.54, 0.75, 0.48][kind];
  if (kind === 4) p.power = 0;
  if (kind === 5) p.chain = s.t + 1.65;
  s.tries++;
  event(s, kind === 4 ? 'ult' : 'swing', p.x, p.y - 22, p.face);
  // 날아오는 것은 때려서 돌려보낼 수 있다
  let back = 0;
  for (let q of s.shots) {
    if (q.own || Math.abs(q.x - p.x) > (kind === 4 ? 190 : 50) || Math.abs(q.y - (p.y - 22)) > (kind === 4 ? 150 : 36))
      continue;
    const dx = e.x - q.x,
      dy = e.y - (body.top + body.low) / 2 - q.y,
      n = Math.hypot(dx, dy) || 1;
    Object.assign(q, { own: 1, vx: (dx / n) * 330, vy: (dy / n) * 330, g: 0, m: '', a: 0, l: 1.3 });
    event(s, 'parry', q.x, q.y);
    back++;
  }
  if (back) {
    p.guard = Math.max(p.guard, 0.3);
    p.power = Math.min(100, p.power + 5 * back);
    s.points += 40 * back;
  }
  if (
    e.dead ||
    gap > [0, 38, 46, 36, 170, 60][kind] ||
    p.y - 20 < e.y - body.top - (kind === 4 ? 90 : 26) ||
    p.y - 20 > e.y - body.low + (kind === 4 ? 90 : 34)
  ) {
    if (back) s.hits++;
    return;
  }
  p.combo++;
  p.comboT = 1.35;
  s.hits++;
  s.best = Math.max(s.best, p.combo);
  let amt = Math.floor(
    [0, 15, 20, z === 2 ? 56 : 39, 104, 32][kind] *
      (1 + 0.035 * Math.min(10, p.combo)) *
      (p.face === e.face ? 1.18 : 1),
  );
  if (kind === 3 && e.stagger <= 0) {
    e.cd += 0.16;
    e.stagger = 1.5;
  }
  if (kind !== 4) p.power = Math.min(100, p.power + [0, 8, 9, 13, 0, 10][kind]);
  event(s, 'hit', clamp(p.x + p.face * 26, e.x - body.r, e.x + body.r), p.y - 24, Math.min(e.hp, amt));
  s.points += 5 * Math.min(10, p.combo);
  wound(s, amt);
}
function wound(s, amt) {
  const a = arenas[s.idx],
    e = s.e;
  amt = Math.min(e.hp, amt);
  e.hp -= amt;
  e.hit = 0.14;
  s.points += amt;
  if (e.hp > 0) return;
  e.dead = true;
  e.gone = 0;
  e.wind = e.burst = 0;
  e.sweep = -1;
  e.q = [];
  for (let q of s.shots) q.l = Math.min(q.l, q.a + 0.15);
  if (a.last) s.kills++;
  s.points +=
    Math.max(0, Math.floor(950 - (s.t - s.phaseT) * 42)) + (a.last ? 1000 + a.z * 400 : 300);
  for (let q of s.ps) if (!q.down) q.hp = Math.min(100, q.hp + 7);
  event(s, 'kill', e.x, e.y - BODY[a.z].top * 0.5, a.last ? '제압' : '단계 돌파');
}

// ── 괴물이 내뱉는 것들 ─────────────────────────────────────────
function mouth(e, z) {
  return [e.x + e.face * BODY[z].mx, e.y - BODY[z].my];
}
function shoot(s, k, x, y, vx, vy, o = {}) {
  if (s.shots.length > 15) return;
  s.shots.push({
    n: ++s.seq, k, x, y, vx, vy,
    g: 0, r: 9, a: 0, l: 2.6, m: '', own: 0, d: TYPES[k][4], ...o,
  }); // prettier-ignore
}
// 던져서 (X, Y)에 sec초 뒤 떨어지게 한다
function lob(s, k, x, y, X, Y, sec, o) {
  const g = 520;
  shoot(s, k, x, y, (X - x) / sec, (Y - y) / sec - (g * sec) / 2, { g, l: sec + 1.6, m: 'land', ...o });
}
function aimed(s, k, x, y, X, Y, speed, spread = 0, o) {
  const an = Math.atan2(Y - y, X - x) + spread;
  shoot(s, k, x, y, Math.cos(an) * speed, Math.sin(an) * speed, o);
}
// 공격 하나 = [시각, 발사 함수] 목록. 뱉는 동안 순서대로 꺼낸다.
const SPIT = [
  // 암드탈: 부채꼴 수정 / 바닥에 박혀 자라는 수정
  (e) => (e.n % 2 ? [[0, 2], [0.16, 3], [0.32, 4]] : [[0, 0], [0.13, 1]]),
  // 아레모토: 코로 던지는 바위 / 자갈 분사
  (e) => (e.n % 3 === 2 ? [0, 1, 2, 3, 4].map((i) => [i * 0.11, 2 + i]) : [[0, 0], [0.3, 1]]),
  // 노어: 연달아 뱉는 돌송곳 / 위로 뱉어 비처럼
  (e) => (e.n % 2 ? [0, 1, 2, 3, 4].map((i) => [i * 0.07, 4 + i]) : [0, 1, 2, 3].map((i) => [i * 0.17, i])),
  // 라우드른: 바닥을 쓰는 화염 / 튀는 불덩이
  (e) => (e.n % 2 ? [[0, 6], [0.24, 7], [0.48, 8]] : [0, 1, 2, 3, 4, 5].map((i) => [i * 0.085, i])),
  // 스레드: 낮게, 높게, 되돌아오는 칼날
  (e) => (e.n % 2 ? [[0, 0], [0.34, 1]] : [[0, 1], [0.26, 0], [0.62, 2]]),
  // 태이메발라스: 느리게 따라오는 물방울 / 하늘로 뿜어 떨어지는 비
  (e) => (e.n % 2 ? [0, 1, 2, 3, 4, 5].map((i) => [i * 0.07, 4 + i]) : [[0, 0], [0.22, 1], [0.44, 2]]),
  // 지쿠마: 지면을 긋는 광선 / 용암 바위
  (e) => (e.n % 2 ? [[0, 9]] : [0, 1, 2, 3].map((i) => [i * 0.2, i])),
]; // prettier-ignore
function fire(s, z, i, t) {
  const e = s.e,
    [x, y] = mouth(e, z),
    ty = t.y - 20,
    // 턱 밑으로 파고든 상대에게는 고개를 숙여 거꾸로 뱉는다
    f = Math.abs(t.x - e.x) < BODY[z].mx - 6 ? -e.face : e.face;
  if (z === 0) {
    if (i < 2) aimed(s, 0, x, y, t.x, ty, 205 + i * 25, i ? -0.24 : 0.05);
    else lob(s, 0, x, y, t.x + (i - 3) * 62 + t.dx * 0.25, tile(t.x).y, 0.62 + (i - 2) * 0.07, { m: 'grow' });
  } else if (z === 1) {
    if (i < 2) lob(s, 1, x, y, t.x + t.dx * 0.42 * i + f * i * 26, tile(t.x).y, 0.82 + i * 0.1, { r: 13, m: 'roll' });
    else aimed(s, 1, x, y, t.x + f * (i - 4) * 20, ty + 6, 290, (i - 4) * 0.05, { r: 6, m: 'grit', d: 8 });
  } else if (z === 2) {
    if (i < 4) aimed(s, 2, x, y, t.x + t.dx * 0.12 * i, ty, 270 + i * 14, 0, { r: 7 });
    else lob(s, 2, x, y, t.x + (i - 6) * 46, tile(t.x).y, 1.0 + (i % 3) * 0.12, { r: 7 });
  } else if (z === 3) {
    if (i < 6) aimed(s, 3, x, y, x + f * 150, tile(t.x).y - 14, 250 + i * 12, (rnd(e.n * 9 + i) - 0.5) * 0.3, { l: 0.85, m: 'flame', r: 10 });
    else shoot(s, 3, x, y, f * (150 + (i - 6) * 45), -150 - (i - 6) * 40, { g: 560, m: 'bounce', l: 2.3, r: 10 });
  } else if (z === 4) {
    const h = i === 1 ? 62 : 13;
    aimed(s, 4, x, y, x + f * 90, tile(t.x).y - h, 330, 0, { m: 'blade', l: 2.4, r: 9, h: tile(t.x).y - h, sx: f });
  } else if (z === 5) {
    if (i < 3) aimed(s, 5, x, y, t.x, ty, 118 + i * 34, (i - 1) * 0.5, { m: 'float', r: 11, l: 3.4 });
    else lob(s, 5, x, y, t.x + (i - 6.5) * 40 + t.dx * 0.3, tile(t.x).y, 1.05 + (i % 2) * 0.2, { r: 7 });
  } else if (i === 9) {
    e.sweep = 0;
    event(s, 'beam', x, y);
    return;
  } else lob(s, 6, x, y, t.x + (i - 1.5) * 58 + t.dx * 0.3, tile(t.x).y, 0.85 + i * 0.08, { r: 13, m: 'magma' });
  event(s, 'spit', x, y, z);
}
// 광선이 지면에 닿는 곳
function beamEnd(e, z = 6) {
  const [x, y] = mouth(e, z),
    X = x + e.face * (-46 + 330 * e.sweep);
  return [x, y, X, tile(Math.max(0, X)).y];
}
const over = (q) => {
  const t = tile(q.x);
  return q.x <= t.x + t.w ? t.y : 999;
};
function pool(s, k, x, y, w, l) {
  if (y < 900 && s.pools.length < 9) s.pools.push({ n: ++s.seq, k, x, y, w, a: 0, l });
}
// 참가자 화면에서는 local=true로 같은 궤적만 이어 그린다
function flow(s, dt, local = false) {
  const live = s.ps.filter((p) => !p.down);
  for (let q of s.shots) {
    q.a += dt;
    q.vy += q.g * dt;
    if (q.m === 'float' && live.length) {
      const t = live[q.n % live.length],
        dx = t.x - q.x,
        dy = t.y - 22 - q.y,
        n = Math.hypot(dx, dy) || 1;
      q.vx += (dx / n) * 95 * dt;
      q.vy += (dy / n) * 95 * dt;
    } else if (q.m === 'blade') {
      q.vy = clamp((q.h - q.y) * 6, -230, 230);
      q.vx -= q.sx * 400 * dt;
    } else if (q.m === 'flame') q.vx *= 1 - 0.9 * dt;
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    if (local) continue;
    const y = over(q);
    if (!q.own && q.y >= y - (q.m === 'roll' ? 11 : 3) && q.y < y + 24 && q.vy >= 0 && q.m !== 'blade') {
      if (q.m === 'bounce') {
        q.y = y - 3;
        q.vy = -Math.abs(q.vy) * 0.72;
        pool(s, 3, q.x, y, 13, 0.9);
        event(s, 'land', q.x, y, 3);
      } else if (q.m === 'roll' || q.m === 'rolling') {
        if (q.m === 'roll') {
          event(s, 'land', q.x, y, 1);
          q.vx = Math.sign(q.vx || 1) * 128;
          q.l = q.a + 1.15;
        }
        q.m = 'rolling';
        q.y = y - 11;
        q.vy = 0;
      } else if (q.m === 'flame') {
        q.y = y - 5;
        q.vy = 0;
        if (q.n % 2 && !q.lit) {
          q.lit = 1;
          pool(s, 3, q.x, y, 15, 1.5);
        }
      } else {
        if (q.m === 'grow') pool(s, 0, q.x, y, 15, 1.9);
        if (q.m === 'magma') pool(s, 6, q.x, y, 21, 1.7);
        event(s, 'land', q.x, y, q.k);
        q.l = 0;
      }
    }
    if (q.own) {
      const b = BODY[arenas[s.idx].z],
        e = s.e;
      if (!e.dead && Math.abs(q.x - e.x) < b.r + 6 && q.y > e.y - b.top - 8 && q.y < e.y + 4) {
        q.l = 0;
        s.hits++;
        s.tries++;
        event(s, 'hit', q.x, q.y, 24);
        wound(s, 24);
      }
      continue;
    }
    for (let p of live)
      if (Math.abs(p.x - q.x) < q.r + 7 && q.y > p.y - 42 - q.r && q.y < p.y + q.r - 3 && !p.guard && !p.roll) {
        damage(s, p, q.d);
        if (q.m !== 'blade' && q.m !== 'rolling') q.l = 0;
        event(s, 'land', q.x, q.y, q.k);
      }
  }
  s.shots = s.shots.filter((q) => q.a < q.l && q.y < 320 && q.y > -260);
  for (let q of s.pools) {
    q.a += dt;
    if (local || q.a < 0.28 || q.a > q.l - 0.2) continue;
    for (let p of live)
      if (Math.abs(p.x - q.x) < q.w && p.y > q.y - (q.k === 0 ? 24 : 13) && p.y < q.y + 8)
        damage(s, p, Math.round(TYPES[q.k][4] * 0.7));
  }
  s.pools = s.pools.filter((q) => q.a < q.l);
}
function tick(s, buttons, dt = STEP) {
  if (s.end) return;
  if (s.cut > 0) {
    s.cut = Math.max(0, s.cut - dt);
    return;
  }
  s.t += dt;
  let a = arenas[s.idx],
    z = a.z,
    e = s.e;
  s.ps.forEach((p, i) => move(s, p, buttons[i] || 0, dt));
  if (s.ps.every((p) => p.down > 5000)) {
    s.end = 'lost';
    return;
  }
  let live = s.ps.filter((p) => !p.down).sort((a, b) => b.x - a.x),
    lead = live[0];
  flow(s, dt);
  if (e.dead) s.zl += dt * 0.5;
  report(s, z);
  if (!lead) return;
  s.progress = Math.max(s.progress, lead.x);
  if (e.dead) {
    e.gone += dt;
    if (lead.x >= a.end - 0.2) {
      if (s.idx === arenas.length - 1) {
        if (s.t >= 600) {
          s.end = 'win';
          s.news = FIRST_CUE[7];
        }
        return;
      }
      s.idx++;
      let next = arenas[s.idx];
      if (next.z !== z) {
        s.zoneT = s.t;
        s.cut = CUT;
        s.zl = 0;
        s.news = Math.max(s.news, FIRST_CUE[next.z]);
        s.lives = Math.min(3, s.lives + 1);
      }
      for (let p of s.ps) {
        if (p.down > 5000 && next.z !== z) p.down = 0.01;
        if (p.x < a.end - 5) {
          p.x = a.end + 1;
          p.y = 222;
          p.dy = 0;
        }
        if (next.z !== z && !p.down) p.hp = Math.min(100, p.hp + 32);
      }
      s.loot = {};
      spawn(s);
    }
    return;
  }
  const far = Math.max(0, e.x - lead.x - 200),
    body = BODY[z];
  s.loss += dt * (2 + 1.1 * z + far * 0.009);
  s.zl += dt * (1 + far * 0.004);
  for (let k of ['hit', 'stagger']) e[k] = Math.max(0, e[k] - dt);
  let target = live[e.n % live.length],
    dx = e.x - lead.x,
    reach = Math.abs(dx);
  let locked = e.x >= a.end - 157 || reach < body.r + 60 || e.engaged;
  if (locked) e.engaged = true;
  if (!e.wind && !e.burst) {
    const from = e.x;
    if (!locked) e.x += dt * (107 + z * 4);
    else if (reach > body.r + 34) e.x -= Math.sign(dx) * dt * (44 + z * 6);
    else if (reach < body.r + 6) e.x += (Math.sign(dx) || 1) * dt * 58;
    e.x = clamp(e.x, a.start + 42, a.end - 156);
    e.walk = ((e.walk || 0) + Math.abs(e.x - from)) % 1e4;
    e.face = locked ? -Math.sign(dx) || 1 : 1;
  }
  e.y += (tile(e.x).y - e.y) * dt * 9;
  if (e.wind > 0) {
    // 숨을 들이쉬는 동안에는 상대를 노려본다
    e.face = Math.sign(target.x - e.x) || e.face;
    e.wind = Math.max(0, e.wind - dt);
    if (!e.wind) {
      e.q = SPIT[z](e);
      e.mode = e.n % 2;
      e.burst = e.bl = e.q.at(-1)[0] + (z === 6 && e.n % 2 ? 1.35 : 0.42);
      e.cd = 1.08 - z * 0.07;
      if (z > 3 && e.hp < e.max * 0.5) e.cd *= 0.8;
    }
  } else if (e.burst > 0) {
    const at = e.bl - e.burst;
    while (e.q.length && e.q[0][0] <= at) fire(s, z, e.q.shift()[1], target);
    if (e.sweep >= 0) {
      e.sweep = Math.min(1, e.sweep + dt / 1.05);
      const [x, y, X, Y] = beamEnd(e);
      for (let p of live) {
        const k = clamp((p.x - x) / (X - x || 1), 0, 1),
          by = y + (Y - y) * k;
        if (Math.sign(p.x - x) === Math.sign(X - x) && Math.abs(p.x - x) < Math.abs(X - x) + 13 && by > p.y - 44 && by < p.y + 12)
          damage(s, p, TYPES[6][4]);
      }
      const step = Math.floor(e.sweep * 7);
      if (step !== e.aim) {
        e.aim = step;
        if (step && over({ x: X }) < 900) event(s, 'land', X, Y, 6);
      }
      if (e.sweep >= 1) e.sweep = -1;
    }
    e.burst -= dt;
    if (e.burst <= 0) {
      e.burst = 0;
      e.sweep = -1;
      e.aim = 0;
      e.n++;
    }
  } else {
    e.cd -= dt;
    // 화면 안에 들어온 상대에게만 뱉는다
    if (e.cd <= 0 && Math.abs(target.x - e.x) < 315) {
      e.wind = e.wl = TYPES[z][5];
      event(s, 'warn', e.x, e.y - body.my, z);
    }
  }
}
function score(s) {
  let acc = s.tries ? s.hits / s.tries : 0;
  return Math.max(
    0,
    Math.round(
      s.points +
        dist(s.progress) * 4 +
        5000 * acc +
        Math.min(s.best, 50) * 75 -
        s.loss * 2 +
        (s.end === 'win' ? 20000 + Math.max(0, 1200 - s.t) * 45 : 0),
    ),
  );
}
if (typeof module !== 'undefined')
  module.exports = { toll, BODY, BULLETINS, FIRST_CUE, flow, makeGame, move, tick, tile, tiles, arenas, TYPES, TOTAL, LENGTH, score, STEP, K, POP, CUT, beamEnd };
