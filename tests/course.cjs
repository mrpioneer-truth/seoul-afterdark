const assert = require('node:assert/strict');
const { makeGame, tick, tile, tiles, arenas, TOTAL, TYPES, score } = require('../src/engine.js');
assert.equal(tiles.at(-1).x + tiles.at(-1).w, TOTAL);
assert.equal(
  TYPES.reduce((n, t) => n + t[2], 0),
  50,
);
for (let i = 1; i < tiles.length; i++)
  assert.equal(tiles[i - 1].x + tiles[i - 1].w + tiles[i - 1].gap, tiles[i].x);
function bot(s, p) {
  let e = s.e,
    t = tile(p.x),
    edge = t.x + t.w - p.x,
    h = t.hx - p.x;
  let d = e.x - p.x,
    b = 18;
  if (!e.dead && Math.abs(d) < 57) b = d > 38 ? 18 : d < -38 ? 17 : 0;
  if (!e.dead && Math.abs(d) < 60 && p.y < t.y - 60 && p.on && !p.cd && !(p.prev & 8)) b |= 8;
  if (!e.dead && Math.abs(d) < 50) b |= p.power === 100 ? 128 : 64;
  if (p.on && ((edge < 24 && t.gap) || (t.haz !== 2 && h > 30 && h < 58))) b |= 4;
  if (!p.on && p.jumps && p.dy > 98 && edge < 45 && t.gap) b |= 4;
  if (t.haz === 2 && h > 22 && h < 37 && p.on) b |= 8;
  if (e.wind > 0 && e.wind < 0.14 && Math.abs(p.x - e.aim) < 103 && !p.roll) b |= 8;
  return b;
}
for (let chars of [[0], [1, 0]]) {
  let s = makeGame(chars);
  while (!s.end && s.t < 1000) {
    tick(
      s,
      s.ps.map((p) => bot(s, p)),
    );
    assert(Number.isFinite(score(s)));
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
  if (s.end !== 'win') console.log(s.idx, s.e, s.ps);
  assert.equal(s.end, 'win');
  assert(s.t >= 600);
  assert.equal(s.kills, 50);
}
let idle = makeGame();
while (!idle.end && idle.t < 300) tick(idle, [0]);
assert.equal(idle.end, 'lost');
