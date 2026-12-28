const assert = require('node:assert/strict');
const { makeGame, tick, tile, tiles, arenas, TOTAL, TYPES, score, BODY, BULLETINS, FIRST_CUE, toll, beamEnd } = require('../src/engine.js');
assert.equal(tiles.at(-1).x + tiles.at(-1).w, TOTAL);
assert.equal(
  TYPES.reduce((n, t) => n + t[2], 0),
  50,
);
for (let i = 1; i < tiles.length; i++)
  assert.equal(tiles[i - 1].x + tiles[i - 1].w + tiles[i - 1].gap, tiles[i].x);
// 사람처럼 반응하는 봇: 날아오는 것을 보고 구르거나 뛰고, 가끔 늦는다
function bot(s, p, i = 0) {
  let e = s.e,
    t = tile(p.x),
    edge = t.x + t.w - p.x,
    r = BODY[arenas[s.idx].z].r;
  let d = e.x - p.x,
    b = !e.dead && d < -r - 30 ? 17 : 18;
  if (!e.dead && Math.abs(d) < r + 30) b = Math.abs(d) < r + 14 ? 0 : d > 0 ? 2 : 1;
  if (!e.dead && Math.abs(d) < r + 40 && p.y < t.y - 60 && p.on && !p.cd && !(p.prev & 8)) b |= 8;
  if (!e.dead && Math.abs(d) < r + 34 && !(p.prev & 64)) b |= p.power === 100 ? 128 : 64;
  if (p.on && edge < 24 && t.gap) b |= 4;
  if (!p.on && p.jumps && p.dy > 98 && edge < 45 && t.gap) b |= 4;
  const slow = Math.floor(s.t / 3 + i) % 5 === 0;
  if (!slow) {
    const hot = s.shots.some((q) => {
      if (q.own) return false;
      const x = q.x + q.vx * 0.13 - p.x - p.dx * 0.13,
        y = q.y + q.vy * 0.13 - p.y + 20;
      return Math.abs(x) < 27 && Math.abs(y) < 36;
    });
    if (hot && !p.cd && !(p.prev & 8)) b |= 8;
    else if (hot && p.on && !(p.prev & 4)) b |= 4;
    if (s.pools.some((q) => Math.abs(q.x - p.x - p.dx * 0.12) < q.w + 9 && q.a > 0.1) && p.on) b |= 4;
    if (e.sweep >= 0 && Math.abs(beamEnd(e)[2] - p.x) < 60 && p.on) b |= 4;
  }
  return b;
}
for (let chars of [[0], [1, 0]]) {
  let s = makeGame(chars);
  const cues = [], tolls = [], spat = new Set();
  let zone = 0, hurt = 0, parry = 0, last = 0, spit = Array(7).fill(0), warn = Array(7).fill(0);
  while (!s.end && s.t < 1000) {
    const before = toll(s);
    tick(
      s,
      s.ps.map((p, i) => bot(s, p, i)),
    );
    assert(Number.isFinite(score(s)));
    // 사망자는 줄지 않고, 새 문장은 늘 순서대로 풀린다
    assert(toll(s) >= before);
    if (arenas[s.idx].z !== zone) {
      assert(s.news >= FIRST_CUE[arenas[s.idx].z]);
      zone = arenas[s.idx].z;
    }
    while (cues.length < s.news) cues.push(s.t), tolls.push(toll(s));
    assert(s.shots.length < 17 && s.shots.every((q) => Number.isFinite(q.x + q.y)));
    for (const q of s.shots) spat.add(q.k + (q.m && ':' + q.m));
    for (const e of s.events) if (e.id > last) { last = e.id; hurt += e.type === 'hurt'; parry += e.type === 'parry'; if (e.type === 'spit' || e.type === 'beam') spit[zone]++; if (e.type === 'warn') warn[zone]++; }
  }
  console.log(
    chars.length + 'P',
    s.end,
    s.t.toFixed(1),
    s.kills,
    score(s),
    s.lives,
    s.ps.map((p) => p.hp),
  );
  console.log('  피격', hurt, '되받아침', parry, '사망', toll(s), '방송', cues.length, '/', BULLETINS.flatMap((b) => b.cues).length);
  console.log('  구역별 공격', warn.join(' '), '/ 뱉은 수', spit.join(' '));
  // 어느 구역에서든 괴물이 실제로 뱉는다
  assert(spit.every((n) => n > 14));
  console.log('  공격', [...spat].join(' '));
  BULLETINS.forEach((b, z) => console.log('  ', b.place, b.cues.map((c, k) => Math.round(cues[FIRST_CUE[z] + k]) + 's:' + tolls[FIRST_CUE[z] + k]).join('  ')));
  // 대본이 부르는 사망자 수와 화면의 집계가 같은 순간에 일치한다
  for (const [cue, n] of [[1, 4], [4, 39], [8, 182], [14, 1408]]) assert.equal(tolls[cue], n);
  assert.equal(cues.length, FIRST_CUE[7]);
  if (s.end !== 'win') console.log(s.idx, s.e, s.ps);
  assert.equal(s.end, 'win');
  assert(s.t >= 600);
  assert.equal(s.kills, 50);
}
let idle = makeGame();
while (!idle.end && idle.t < 300) tick(idle, [0]);
assert.equal(idle.end, 'lost');

// The planted shoe must remain fixed in world coordinates at both speeds and in either direction.
const { runLeg } = require('../src/art.js');
for (const c of [0, 1])
  for (const direction of [1, -1])
    for (const speed of [113, 165]) {
      const s = makeGame([c]);
      const p = s.ps[0],
        width = c ? 0.95 : 1;
      p.x = 100;
      for (let i = 0; i < Math.floor((60 * 60) / speed); i++) {
        tick(s, [(direction === 1 ? 2 : 1) | (speed === 165 ? 16 : 0)]);
        assert(p.running);
        for (const near of [true, false]) {
          const [x, y] = runLeg(p.stride, near, width);
          if (y === -3)
            assert(Math.abs(p.x + direction * x * width - (100 + direction * (near ? 10 : 40))) < 1e-6);
        }
      }
      const last = p.stride;
      tick(s, [0]);
      assert(!p.running);
      assert.equal(p.stride, last);
    }
const between = makeGame([1, 0]);
between.cut = 1.6;
for (let i = 0; i < 90; i++) tick(between, [18, 18]);
assert.equal(between.t, 0);
assert.equal(between.ps[0].x, 42);
assert.equal(between.loss, 0);
console.log('Foot contact and cutaway timing passed');
