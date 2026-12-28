'use strict';
const ZONES = ['홍대입구', '여의도', '노량진', '한강대교', '용산', '서울역', '남산'],
  TYPES = [
    // name, title, count, hp per phase, attack, tell, strategy, color
    [
      '암드탈',
      '수정동굴의 광기',
      12,
      76,
      10,
      1.12,
      '분홍 원념이 찍은 자리를 벗어나라. 해골이 낮아지면 기습할 기회다.',
      '#ff73ba',
    ],
    [
      '아레모토',
      '남부의 사암산',
      10,
      108,
      13,
      1.04,
      '모래가 솟을 때 공중에 머물러라. 지진이 지나가면 코를 노려라.',
      '#ffb36b',
    ],
    [
      '노어',
      '박하 향이 나는 석상',
      9,
      145,
      14,
      0.98,
      '발자국을 따라 지면이 깨진다. 박치기로 흰 외피를 깨면 큰 피해를 준다.',
      '#c8fff4',
    ],
    [
      '라우드른',
      '북부의 폭군',
      8,
      175,
      16,
      0.9,
      '불꽃이 번지는 순간 뛰어라. 구르기로 돌파한 뒤 등을 노려라.',
      '#ff6534',
    ],
    [
      '스레드',
      '검을 놓을 수 없는 몸',
      6,
      132,
      17,
      0.82,
      '칼날이 빛나면 굴러라. 돌진한 뒤 잠깐 멈추는 순간을 노려라.',
      '#b2cfff',
    ],
    [
      '태이메발라스',
      '유천',
      4,
      162,
      19,
      0.88,
      '암전 뒤 낙하 지점에서 벗어나라. 공중 공격으로 유영을 끊어라.',
      '#8adffe',
    ],
    [
      '지쿠마',
      '움직이지 않는 산',
      1,
      180,
      23,
      0.86,
      '붉은 광선은 구르고 지진은 점프로 피하라. 천맥정이 깨질 때마다 추격하라.',
      '#ff485d',
    ],
  ],
  PHASES = [1, 1, 1, 1, 2, 3, 12],
  LENGTH = 14400,
  TOTAL = LENGTH * 7,
  POP = 9420000,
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
      let y = final || first ? 222 : 212 + Math.floor(rnd(id + 2) * 5) * 9 - 18;
      let t = {
        id,
        x,
        w,
        y,
        gap,
        alt: !final && !first && r > 0.38,
        haz: final ? 0 : 1 + Math.floor(rnd(id + 456) * 3),
        item: final ? 0 : id % 6 === 2 ? 2 : 1,
      };
      if (id === 0) {
        t.haz = 1;
        t.w = 365;
      }
      if (id === 1) t.haz = 2;
      t.hx = x + Math.floor(t.w * 0.56);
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
    cd: 2.5,
    wind: 0,
    burst: 0,
    aim: 0,
    mode: 0,
    hit: 0,
    dead: false,
    n: 0,
    stagger: 0,
  };
}
function event(s, type, x, y, v = '') {
  s.events.push({ id: ++s.seq, t: s.t, type, x, y, v });
  if (s.events.length > 18) s.events.shift();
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
      if (!local) event(s, 'jump', p.x, p.y);
    }
  }
  let speed = b & 16 ? 165 : 113;
  p.dx = p.stun ? 0 : p.roll ? p.face * 165 : dir * speed;
  let max = e.dead ? a.end + 1 : a.end - 62;
  if (s.ps.length > 1) {
    let q = s.ps.find((q) => q !== p);
    if (q && !q.down) max = Math.min(max, q.x + 340);
  }
  const from = p.x;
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
  if (
    t.haz &&
    Math.abs(t.hx - p.x) < 15 &&
    p.y > t.y - (t.haz === 2 ? 52 : 21) &&
    p.y < t.y + 10 &&
    !(t.haz === 2 && p.y > t.y - 5 && p.roll)
  ) {
    damage(s, p, 7 + Math.floor(z * 0.7));
  }
  if (t.item && !s.loot[t.id] && Math.abs(p.x - t.ix) < 16 && Math.abs(p.y - 20 - t.iy) < 22) {
    s.loot[t.id] = true;
    p.power = Math.min(100, p.power + 14);
    p.hp = Math.min(100, p.hp + (t.item === 2 ? 24 : 3));
    s.points += 65;
    event(s, 'loot', t.ix, t.iy, t.item === 2 ? '+ HP' : '+14');
  }
  if (p.stun || p.roll || p.delay || p.down) return;
  let d = e.x - p.x,
    near = Math.abs(d) < (z === 6 ? 84 : 65),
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
  if (!kind || e.dead) return;
  if (near || kind === 4) p.face = Math.sign(d) || p.face;
  p.pose = kind;
  p.swing++;
  p.atk = kind === 4 ? 0.48 : 0.21;
  p.delay = [0, 0.245, 0.27, 0.54, 0.75, 0.48][kind];
  if (kind === 4) p.power = 0;
  if (kind === 5) p.chain = s.t + 1.65;
  s.tries++;
  event(s, kind === 4 ? 'ult' : 'swing', p.x, p.y - 22, p.face);
  if (
    Math.abs(d) > [0, 49, 56, 46, 182, 69][kind] + (z > 4 ? 16 : 0) ||
    Math.abs(p.y - 20 - (e.y - 23)) > (kind === 4 ? 145 : 49 + z * 3)
  )
    return;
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
    e.cd += 0.23;
    e.stagger = 1.5;
  }
  if (kind !== 4) p.power = Math.min(100, p.power + [0, 8, 9, 13, 0, 10][kind]);
  amt = Math.min(e.hp, amt);
  e.hp -= amt;
  e.hit = 0.14;
  s.points += amt + 5 * Math.min(10, p.combo);
  event(s, 'hit', e.x, e.y - 41, amt);
  if (e.hp === 0) {
    e.dead = true;
    e.wind = e.burst = 0;
    if (a.last) s.kills++;
    s.points += Math.max(0, Math.floor(950 - (s.t - s.phaseT) * 42)) + (a.last ? 1000 + z * 400 : 300);
    for (let q of s.ps) if (!q.down) q.hp = Math.min(100, q.hp + 7);
    event(s, 'kill', e.x, e.y - 32, a.last ? '제압' : '단계 돌파');
  }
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
  if (!lead) return;
  s.progress = Math.max(s.progress, lead.x);
  if (e.dead) {
    if (lead.x >= a.end - 0.2) {
      if (s.idx === arenas.length - 1) {
        if (s.t >= 600) s.end = 'win';
        return;
      }
      s.idx++;
      let next = arenas[s.idx];
      if (next.z !== z) {
        s.zoneT = s.t;
        s.cut = 1.6;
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
  s.loss += dt * (2 + 1.1 * z + Math.max(0, e.x - lead.x - 200) * 0.009);
  for (let k of ['hit', 'burst', 'stagger']) e[k] = Math.max(0, e[k] - dt);
  let target = live[e.n % live.length],
    dx = e.x - lead.x;
  let locked = e.x >= a.end - 157 || Math.abs(dx) < 72 || e.engaged;
  if (locked) e.engaged = true;
  if (!e.wind && !e.burst) {
    if (!locked) e.x += dt * (107 + z * 4);
    else if (Math.abs(dx) > 39) e.x -= Math.sign(dx) * dt * (44 + z * 6);
    e.x = clamp(e.x, a.start + 42, a.end - 156);
    e.face = locked ? -Math.sign(dx) || 1 : 1;
  }
  let ground = tile(e.x).y;
  e.y +=
    (ground - (z === 5 ? 34 : !z ? 16 : 0) + Math.sin(s.t * 3) * (z === 5 || !z ? 10 : 2) - e.y) *
    dt *
    9;
  if (e.wind > 0) {
    e.wind = Math.max(0, e.wind - dt);
    if (!e.wind) {
      let radius = [36, 70, 53, 82, 105, 60, 99][z];
      event(s, 'blast', e.aim, tile(e.aim).y, e.mode);
      e.burst = 0.31;
      for (let p of live) {
        if (Math.abs(p.x - e.aim) < radius && (e.mode !== 1 || p.y > tile(p.x).y - 32))
          damage(s, p, TYPES[z][4]);
      }
      if (z === 4 || z === 3) e.x = clamp(e.aim + e.face * 42, a.start + 32, a.end - 70);
      e.cd = 1.18 - z * 0.092;
      e.n++;
    }
  } else {
    e.cd -= dt;
    if (e.cd <= 0) {
      e.wind = TYPES[z][5];
      e.mode = [0, 1, 1, 1, 2, 0, e.n % 2 ? 1 : 2][z];
      e.aim = clamp(target.x + target.dx * e.wind * (z === 0 ? 0.86 : 0.75), a.start, a.end - 4);
      event(s, 'warn', e.aim, tile(e.aim).y);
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
  module.exports = { makeGame, move, tick, tile, tiles, arenas, TYPES, TOTAL, LENGTH, score, STEP, K };
