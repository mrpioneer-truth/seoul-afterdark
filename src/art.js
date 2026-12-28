'use strict';
const $ = (id) => document.getElementById(id),
  pi = Math.PI,
  ink = '#0b0918',
  snow = '#fff4ed',
  pink = '#ff4161',
  mint = '#66ffe4';
let g,
  cam = 0;
function rect(x, y, w, h, c) {
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
function line(x, y, X, Y, w, c) {
  let n = Math.max(Math.abs(X - x), Math.abs(Y - y), 1);
  for (let i = 0; i <= n; i++)
    rect(x + ((X - x) * i) / n - w / 2, y + ((Y - y) * i) / n - w / 2, w, w, c);
}
function oval(x, y, a, b, c) {
  for (let i = -Math.floor(b); i <= b; i++) {
    let w = Math.round(Math.sqrt(Math.max(0, 1 - (i * i) / b / b)) * a);
    rect(x - w, y + i, w * 2 + 1, 1, c);
  }
}
function tri(x, y, X, Y, u, v, c) {
  let pts = [
      [x, y],
      [X, Y],
      [u, v],
    ].sort((a, b) => a[1] - b[1]),
    [a, b, d] = pts;
  for (let i = a[1]; i <= d[1]; i++) {
    let edge = i < b[1] ? [a, b] : [b, d],
      lerp = ([p, q]) => p[0] + ((q[0] - p[0]) * (i - p[1])) / (q[1] - p[1] || 1);
    let l = lerp([a, d]),
      r = lerp(edge);
    rect(Math.min(l, r), i, Math.abs(r - l) + 1, 1, c);
  }
}
function label(v, x, y, c = snow, sz = 11, align = 'left') {
  g.font = sz + 'px pixel, monospace';
  g.textAlign = align;
  g.fillStyle = ink;
  g.fillText(v, Math.round(x) + 1, Math.round(y) + 1);
  g.fillStyle = c;
  g.fillText(v, Math.round(x), Math.round(y));
}
function bar(x, y, w, h, f, c) {
  rect(x - 1, y - 1, w + 2, h + 2, ink);
  rect(x, y, w, h, '#423046');
  rect(x, y, w * clamp(f, 0, 1), h, c);
}
function limb(x, y, a, b, h, k, w, col, lit) {
  for (let [r, c] of [
    [w + 2, ink],
    [w, col],
    [2, lit],
  ]) {
    let u = r === 2 ? -Math.floor(w / 3) : 0;
    line(x + u, y, a + u, b, r, c);
    line(a + u, b, h + u, k, r, c);
  }
}
// Toe-off, heel recovery, knee drive and touchdown, in local facing coordinates.
// The foot stays planted for the first 20 pixels. The other leg is half a stride ahead.
function runLeg(distance, near, width = 1) {
  let u = (distance + (near ? 0 : 30)) % 60;
  const keys = [
    [0, 10, -3, 8, -12],
    [10, 0, -3, 5, -11],
    [20, -10, -3, -2, -12],
    [26, -15, -8, -5, -14],
    [32, -14, -15, -1, -13],
    [39, -6, -15, 6, -15],
    [47, 4, -12, 11, -19],
    [54, 12, -8, 11, -17],
    [60, 10, -3, 8, -12],
  ];
  let j = 1;
  while (keys[j][0] < u) j++;
  const a = keys[j - 1],
    b = keys[j],
    mix = (u - a[0]) / (b[0] - a[0]);
  const v = (k) => a[k] + (b[k] - a[k]) * mix;
  return [v(1) / width, v(2), v(3) / width, v(4)];
}
function hero(p, time) {
  let f = p.c,
    run = p.running && !p.down && !p.roll && p.on,
    travel = p.stride ?? p.x,
    phase = (travel * pi) / 30,
    wave = Math.cos(phase + 0.55),
    atk = p.atk > 0 ? p.pose : 0,
    silver = f ? '#fff8ef' : '#d7d8ea',
    hi = f ? '#fff' : '#f5f0ff',
    shade = f ? '#ac9fb9' : '#827f9c',
    skin = '#f9b38f',
    hair = '#191226',
    denim = f ? '#466399' : '#262038',
    shine = f ? '#83a0c2' : '#524a66',
    phones = f ? '#fff9f2' : '#ff5797';
  g.save();
  g.translate(Math.round(p.x), Math.round(p.y));
  g.scale(run ? Math.sign(p.dx) || p.face : p.face, 1);
  if (f) g.scale(0.95, 0.914);
  if (p.down) {
    g.translate(0, -6);
    g.rotate(-pi / 2);
    g.translate(17, 0);
  }
  if (p.guard > 0.01 && Math.floor(time * 13) % 2 === 1) g.globalAlpha = 0.53;
  if (p.roll) {
    g.translate(0, -11);
    g.rotate((-p.roll / 0.42) * 2 * pi);
    g.scale(0.85, 0.55);
    g.translate(0, 24);
  }
  let bob = run ? Math.round(-1 + 1.6 * Math.cos(phase * 2 - 1.9)) : Math.round(Math.sin(time * 3)),
    lean = atk === 3 ? 11 : run ? (Math.abs(p.dx) > 120 ? 7 : 4) : 1;
  let ax = lean,
    ay = -30 + bob;
  for (let i of [-1, 1]) {
    let jump = !p.on || p.roll,
      kick = atk === 2 && i === 1;
    let [foot, fy, knee, ky] = kick
      ? [27, -25, 14, -24]
      : jump
        ? [i * 10, i > 0 ? -10 : -6, i * 7 + 6, -15]
        : run
          ? runLeg(travel, i === 1, f ? 0.95 : 1)
          : [i * 5, -3, i * 4, -11 + bob];
    const far = i < 0 && run;
    limb(
      0,
      -21 + bob,
      knee,
      ky,
      foot,
      fy,
      f ? 5 : 8,
      f ? (far ? '#b57064' : skin) : far ? '#1a1726' : denim,
      f ? '#bd7768' : far ? '#322d45' : shine,
    );
    if (f) {
      line(0, -20 + bob, knee, ky, 10, ink);
      line(0, -20 + bob, knee, ky, 8, denim);
      line(-2, -20 + bob, knee - 2, ky, 2, shine);
      rect(knee - 4, ky, 9, 2, '#92accf');
    }
    rect(foot - 4, fy - 3, 11, 6, ink);
    rect(foot - 3, fy - 2, 6, 3, '#52475e');
    rect(foot - 3, fy + 1, 10, 1, snow);
  }
  let punch = atk === 1 || atk === 5 || atk === 4;
  // Opposed shoulder swing. The rear arm passes behind the torso.
  if (run)
    limb(ax, ay, ax - 2 + wave * 8, ay + 7, ax + 4 + wave * 12, ay + 3 - wave * 5, 5, shade, '#61586d');
  else limb(ax, ay, ax + 7, ay + 5, ax + 12, ay + 8, 5, shade, hi);
  line(0, -22 + bob, ax, ay, 14, ink);
  line(0, -22 + bob, ax, ay, 12, silver);
  line(-4, -22 + bob, ax - 3, ay, 5, shade);
  line(4, -23 + bob, ax + 4, ay, 2, hi);
  rect(-6, -21 + bob, 13, 2, f ? '#d78978' : shade);
  rect(-5, -19 + bob, 12, 1, ink);
  if (!f) {
    line(ax - 5, ay - 3, ax - 10, ay + 1, 6, ink);
    line(ax - 5, ay - 4, ax - 9, ay, 5, silver);
    rect(ax + 3, ay, 1, 6, shade);
  }
  let ex = punch ? ax + 12 : run ? ax - 5 - wave * 8 : ax - 5,
    ey = punch ? ay - 1 : run ? ay + 7 - Math.abs(wave) * 3 : ay + 6;
  let hx = punch ? ax + 23 : run ? ax + 1 - wave * 13 : ex + 5,
    hy = punch ? ay - 2 : run ? ay + 3 + wave * 6 : ey + 5;
  limb(ax - 3, ay, ex, ey, hx, hy, 6, silver, shade);
  rect(hx - 1, hy - 2, 5, 5, ink);
  rect(hx, hy - 1, 4, 3, skin);
  g.translate(ax + (atk === 3 ? 5 : 1), ay - 9);
  if (f) {
    for (let i = 0; i < 4; i++) {
      let tip = (run || !p.on ? -26 : -16) + i * 2;
      line(-4, 0, -11, 6 + i, 5, ink);
      line(-11, 6 + i, tip, 9 + i + 3 * Math.sin(time * 6 + i), 3, i === 2 ? '#34213e' : ink);
    }
  }
  oval(0, -1, 8, 8, ink);
  rect(1, -4, 7, 9, ink);
  rect(1, -4, 6, 8, skin);
  rect(4, 4, 3, 1, skin);
  rect(7, 0, 1, 2, skin);
  rect(5, -1, 2, 2, ink);
  rect(4, -2, 4, 1, hair);
  rect(3, 2, 2, 1, '#d47675');
  rect(-7, -6, 15, 4, hair);
  rect(-4, -8, 9, 3, hair);
  rect(-6, -6, 8, 1, '#483146');
  for (let i = 0; i < 4; i++) {
    rect(1 + 2 * i, -5, 2, 4 - (i % 2), hair);
    if (!f) rect(-8 + 4 * i, -7 - (i % 3), 3, 3, ink);
  }
  rect(-7, -6, 2, 7, phones);
  rect(-5, -8, 2, 3, phones);
  rect(-3, -9, 6, 2, phones);
  rect(3, -8, 2, 1, phones);
  oval(-3, 1, 5, 5, ink);
  oval(-3, 1, 4, 4, phones);
  rect(-5, -1, 4, 5, f ? '#a49bb4' : '#bb285d');
  rect(-5, -2, 4, 1, hi);
  rect(-6, 0, 1, 2, hi);
  g.restore();
}
function roof(t, s, z) {
  let x = t.x,
    y = t.y,
    w = t.w;
  rect(x, y, w, 125, '#0e0c1d');
  rect(x, y, w, 5, '#72657f');
  rect(x, y + 1, w, 2, '#30273c');
  rect(x + 1, y + 8, w - 2, 1, '#42324a');
  rect(x, y + 12, w, 3, '#211c33');
  for (let i = 6; i < w - 18; i += 27) {
    rect(x + i, y + 17, 16, 28, '#211c31');
    rect(x + i + 1, y + 18, 14, 26, ink);
    for (let j = 0; j < 2; j++)
      if (rnd(i + j * t.id) > 0.55) rect(x + i + 2 + j * 7, y + 19, 5, 10, '#653444');
    rect(x + i, y + 4, rnd(i) * 19, 1, '#b24a63');
  }
  for (let i of [0, w - 18]) {
    rect(x + i, y, 18, 2, snow);
    rect(x + i, y + 5, 18, 4, ink);
    for (let j = 2; j < 16; j += 5) line(x + i + j, y + 8, x + i + j + 2, y + 5, 2, '#ff9a61');
  }
  for (let j = 0; j < 3; j++)
    if (j * 110 + 72 < w) {
      let l = x + j * 110 + 32;
      line(l, y - 1, l, y - 18, 2, '#21192e');
      rect(l, y - 18, 68, 2, '#241d32');
      rect(l + 66, y - 18, 2, 18, '#22162e');
      rect(l, y - 13, 67, 1, '#332038');
    }
  if (t.alt) {
    let u = x + 35,
      v = y - 68;
    for (let i = 0; i < 2; i++) {
      let r = i ? w - 45 : 44;
      rect(x + r, v + 3, 3, 65, '#49303f');
      line(x + r, v + 23, x + r + (i ? -20 : 20), v + 3, 2, '#30263a');
    }
    rect(u, v, w - 72, 7, ink);
    rect(u, v, w - 72, 2, mint);
    rect(u, v + 4, w - 72, 1, '#427572');
  }
  if (t.item && !s.loot[t.id]) {
    let p = t.ix,
      q = t.iy + Math.sin(s.t * 3) * 3,
      col = t.item === 2 ? mint : '#f5d489';
    oval(p, q, 9, 9, col + '26');
    oval(p, q, 6, 6, ink);
    if (t.item === 2) {
      rect(p - 5, q - 2, 10, 4, col);
      rect(p - 2, q - 5, 4, 10, col);
    } else {
      tri(p, q - 7, p - 5, q, p + 5, q, col);
      tri(p, q + 7, p - 5, q, p + 5, q, '#f38e55');
      rect(p - 1, q - 3, 2, 5, snow);
    }
  }
  if (t.final) {
    let end = x + w - 32;
    rect(end, y - 53, 3, 53, '#452542');
    rect(end - 37, y - 66, 72, 19, ink);
    label(ZONES[z] + ' →', end, y - 52, mint, 11, 'center');
  }
}
function rain(ctx, W, H, t, n) {
  ctx.fillStyle = '#e6dfff32';
  for (let i = 0; i < n; i++) {
    let x = (rnd(i + 9) * W + W - ((t * 53 + i * 7) % W)) % W,
      y = (rnd(i + 7) * H + t * (230 + (i % 3) * 65)) % H;
    ctx.fillRect(x | 0, y | 0, 1, 4);
    ctx.fillRect((x - 1) | 0, (y + 4) | 0, 1, 4);
  }
}
function district(u, t, z) {
  let pos = Math.round(u * 0.7);
  // Rooftop scenery, silhouetted in front of the skyline and behind the course.
  for (let n = Math.floor(pos / 380) - 1; n <= Math.floor(pos / 380) + 2; n++) {
    let x = n * 380 - pos,
      col = '#181326',
      lit = '#49304a',
      y = 166;
    if (z === 0 || z === 4) {
      rect(x, 109, 5, 123, col);
      rect(x - 12, 116, 30, 3, col);
      rect(x - 9, 121, 23, 2, col);
      for (let i = 0; i < 3; i++) {
        let prev = 117 + i * 6;
        for (let j = 0; j < 380; j += 20) {
          let h = Math.round(117 + i * 6 + Math.sin(((j + 20) / 380) * pi) * (15 + 6 * i));
          line(x + j, prev, x + j + 20, h, 1, col);
          prev = h;
        }
      }
      if (z === 4) {
        rect(x + 65, 140, 89, 27, col);
        label('용산전자', x + 70, 158, '#ce5172', 15);
      }
    } else if (z === 1) {
      for (let i = 0; i < 2; i++) {
        let v = x + i * 39,
          top = 80 + i * 17;
        rect(v, top, 36, 180, col);
        rect(v + 4, top - 9, 2, 9, lit);
        rect(v + 4, top - 9, 2, 2, pink);
        for (let j = 1; j < 9; j++) rect(v + 4 * j, top + 3, 1, 124, j % 3 ? lit : '#685070');
        for (let j = 0; j < 15; j++) rect(v, top + 7 * j, 36, 2, col);
      }
    } else if (z === 2) {
      rect(x, y - 42, 5, 118, col);
      rect(x - 43, y - 42, 118, 4, col);
      line(x - 44, y - 42, x, y - 70, 2, col);
      line(x, y - 70, x + 75, y - 42, 2, col);
      rect(x, y - 70, 3, 31, col);
      rect(x, y - 72, 3, 3, pink);
      rect(x + 55, y - 40, 1, 25, col);
      rect(x + 49, y - 15, 14, 9, lit);
    } else if (z === 3) {
      rect(x, 174, 380, 12, col);
      rect(x, 177, 380, 1, '#ab3754');
      for (let i = 0; i < 2; i++) {
        let l = x + i * 190;
        rect(l, 92, 9, 135, col);
        rect(l, 91, 9, 2, pink);
        for (let j = -90; j <= 90; j += 18) line(l + 4, 101, l + j, 174, 1, lit);
      }
    } else if (z === 5) {
      rect(x, 128, 5, 108, col);
      rect(x, 130, 380, 3, col);
      rect(x, 122, 380, 1, lit);
      rect(x, 162, 380, 17, col);
      rect(x, 164, 380, 1, '#a64369');
    } else {
      for (let j = 0; j < 8; j++) {
        let l = x + j * 48,
          h = 64 * rnd(n * 8 + j);
        tri(l, 212, l + 26, 142 - h, l + 55, 212, col);
        line(l + 26, 142 - h, l + 19, 162 - h, 2, lit);
      }
    }
  }
  if (z === 5)
    for (let i = -1; i < 7; i++) {
      let x = i * 93 + Math.round((t * 130) % 93);
      rect(x, 136, 91, 26, '#4e425e');
      rect(x, 155, 91, 3, pink);
      for (let j = 0; j < 6; j++) rect(x + 4 + 14 * j, 140, 10, 9, j % 3 ? '#e1957f' : '#21162e');
    }
}
const tollSeen = { n: 0, t: -9 };
function scene(s, me, names, touch = false) {
  g = $('play').getContext('2d');
  g.imageSmoothingEnabled = false;
  let a = arenas[s.idx],
    z = a.z,
    e = s.e,
    p = s.ps[me],
    t = s.t;
  let focus = p.down && s.ps.length === 2 ? s.ps[1 - me] : p;
  let dest = focus.x - 153;
  if (e.engaged && !e.dead) dest = clamp((focus.x + e.x) / 2 - 236, focus.x - 345, focus.x - 104);
  if (s.ps.length === 2 && !s.ps.some((p) => p.down))
    dest = Math.min(dest, (p.x + s.ps[1 - me].x) * 0.5 - 215);
  if (Math.abs(dest - cam) > 420) cam = dest;
  cam += (dest - cam) * (e.engaged ? 0.07 : 0.13);
  let u = Math.round(cam);
  g.fillStyle = ink;
  g.fillRect(0, 0, 480, 270);
  let sky = $('sky');
  if (sky.naturalWidth) g.drawImage(sky, -Math.round((Math.sin(u / 2900) + 1) * 24), -5, 528, 297);
  rect(
    0,
    0,
    480,
    270,
    ['#26082a19', '#153b724a', '#5b201928', '#0a574b38', '#20105a38', '#19235959', '#a9181329'][z],
  );
  for (let i = Math.floor(u / 300) - 1; i < Math.floor(u / 300) + 6; i++) {
    let x = Math.round(i * 120 - u * 0.4),
      r = rnd(i + 23),
      y = Math.round(159 + 56 * r);
    rect(x, y, 85, 120, '#110f21');
    rect(x + 9, y - 7, 24, 8, '#161222');
    rect(x + 17, y - 26, 1, 21, '#130e1a');
    for (let k = 0; k < 8; k++)
      for (let j = 0; j < 5; j++)
        if (rnd(i * 39 + k + j * 8) > 0.62)
          rect(x + 4 + k * 10, y + 5 + j * 10, 6, 5, j === 0 ? '#9a465a' : '#50314c');
    if (i % 3 === 0) {
      rect(x + 10, y - 24, 58, 20, ink);
      label(
        ['세탁소', '약국 +', '음악실', '인쇄', '극장', '모텔'][Math.floor(r * 6)],
        x + 39,
        y - 10,
        '#d65877',
        11,
        'center',
      );
    }
  }
  district(u, t, z);
  if (z === 5 && e.wind) rect(0, 0, 480, 270, '#070a1c66');
  if (e.sweep >= 0) rect(0, 0, 480, 270, '#ff1c2f1f');
  g.save();
  g.translate(-u + (p.flash > 0 ? Math.round(Math.sin(t * 130) * 2) : 0), 0);
  let first = tile(u);
  for (let i = first.id; i < tiles.length && tiles[i].x < u + 510; i++) roof(tiles[i], s, z);
  const quake = e.sweep >= 0 ? 2 : 0;
  if (quake) g.translate(Math.round(Math.sin(t * 91) * quake), Math.round(Math.cos(t * 77) * quake));
  aura(z, e, t);
  beast(z, e, t);
  if (!e.dead) {
    let y = Math.max(z === 6 ? 122 : 54, e.y - [104, 118, 158, 100, 146, 96, 0][z]);
    if (e.x > u + 485 || e.x < u - 5) {
      let right = e.x > u + 485;
      label(
        (right ? '' : '◀ ') +
          TYPES[z][0] +
          ' ' +
          Math.floor(Math.abs(e.x - p.x) / 20) +
          'm' +
          (right ? ' ▶' : ''),
        u + (right ? 471 : 9),
        164,
        TYPES[z][7],
        11,
        right ? 'right' : 'left',
      );
    } else {
      let cx = z === 6 ? u + 400 : clamp(e.x, u + 48, u + 432);
      if (z === 6) y = 56;
      else if (y === 54) cx = clamp(cx - e.face * 62, u + 48, u + 432); // 머리를 가리지 않게 등 뒤로
      label(TYPES[z][0], cx, y, TYPES[z][7], 11, 'center');
      const bw = z === 6 ? 118 : 60;
      bar(cx - bw / 2, y + 4, bw, 3, e.hp / e.max, pink);
    }
  }
  s.ps.forEach((q, i) => {
    hero(q, t);
    if (s.ps.length > 1 && Math.abs(s.ps[0].x - s.ps[1].x) < 45 && i !== me) return;
    if (s.ps.length > 1 && i !== me) bar(q.x - 14, q.y - 51, 28, 2, q.hp / 100, mint);
    if (s.ps.length > 1)
      label(
        q.down ? (q.down > 99 ? '대기' : Math.ceil(q.down)) : names[q.c],
        q.x,
        q.y - 54,
        i === me ? snow : mint,
        11,
        'center',
      );
  });
  drawShots(s, t);
  drawBeam(e, t);
  for (let fx of s.events) {
    let k = (t - fx.t) / 0.52;
    if (k < 0 || k > 1) continue;
    let { x, y, type, v } = fx;
    g.save();
    g.globalAlpha = 1 - k;
    if (['kill', 'hit', 'hurt', 'loot'].includes(type)) {
      let c = type === 'hurt' ? pink : type === 'loot' ? mint : snow;
      for (let j = 0; j < 12; j++) {
        let d = (type === 'kill' ? 65 : 30) * rnd(j) * k;
        rect(x + Math.sin(j * 7) * d, y + Math.cos(j * 7) * d, 3, 2, j % 2 ? c : pink);
      }
      label(v, x, y - 15 - k * 29, c, 13, 'center');
    } else if (type === 'ult' || type === 'swing') {
      let ult = type === 'ult';
      for (let j = 0; j < 20; j++) {
        let f = (j - 10) * 0.125;
        rect(
          x + v * (ult ? 158 : 39) * Math.cos(f) * (0.64 + k),
          y + Math.sin(f) * (ult ? 55 : 19),
          ult ? 18 : 4,
          3,
          j % 3 ? mint : snow,
        );
      }
    } else if (type === 'land') {
      const c = ['#ff9ad2', '#d09468', '#a8fff0', '#ff8a34', '#e6eeff', '#8fe2ff', '#ff5a3c'][v];
      for (let j = 0; j < 16; j++) {
        const an = -pi * rnd(j + fx.id),
          d = (18 + 40 * rnd(j + 4)) * (v === 1 || v === 6 ? 1.3 : 0.8) * Math.sqrt(k);
        rect(x + Math.cos(an) * d, y + Math.sin(an) * d * 0.8 + k * k * 26, j % 4 ? 2 : 3, j % 4 ? 2 : 3, j % 3 ? c : snow);
      }
      if (v === 1 || v === 6) oval(x, y, 34 * Math.sqrt(k), 3 * (1 - k), c);
    } else if (type === 'spit' || type === 'beam') {
      const r = 15 * (1 - k);
      oval(x, y, r, r * 0.8, HOT[z]);
      oval(x, y, r * 0.5, r * 0.4, snow);
    } else if (type === 'parry') {
      for (let j = 0; j < 22; j++) {
        const an = j * 0.2856;
        rect(x + Math.cos(an) * 34 * k, y + Math.sin(an) * 34 * k, 3, 3, j % 3 ? mint : snow);
      }
      line(x - 20 * (1 - k), y + 12, x + 20 * (1 - k), y - 12, 3, snow);
    } else if (type === 'jump' || type === 'roll')
      for (let j = 0; j < 8; j++) rect(x + (j - 4) * k * 8, y - rnd(j) * k * 12, 4, 1, snow);
    g.restore();
  }
  g.restore();
  rain(g, 480, 270, t, 80);
  if (p.flash) rect(0, 0, 480, 270, '#ff154334');
  rect(0, 0, 480, 39, '#090817da');
  rect(0, 39, 480, 1, '#583148');
  label(names[p.c], 10, 15, snow);
  label('×' + s.lives, 146, 15, pink, 11, 'right');
  bar(10, 20, 109, 6, p.hp / 100, pink);
  bar(10, 29, 109, 4, p.power / 100, mint);
  label(p.hp, 124, 27, snow);
  if (p.power >= 100) label(touch ? '★' : 'L', 148, 33, mint);
  label('0' + (z + 1) + '  ' + ZONES[z], 240, 15, snow, 11, 'center');
  label(fmt(t) + '   ' + dist(s.progress) + ' m', 240, 31, '#f3baab', 11, 'center');
  // 방송이 말을 바꾸면 집계판도 따라 바뀐다
  const dead = toll(s),
    said = s.news - FIRST_CUE[z];
  if (dead !== tollSeen.n) Object.assign(tollSeen, { from: dead > tollSeen.n ? tollSeen.n : dead, n: dead, t });
  const pop = clamp(1 - (t - tollSeen.t) / 0.7, 0, 1);
  label('서울 인구 ' + Math.max(0, POP - dead).toLocaleString('en-US'), 469, 15, '#efb1b9', 11, 'right');
  const [word, count] =
    z < 4 || (z === 4 && !said)
      ? ['사망', dead.toLocaleString('en-US')]
      : z === 4
        ? ['벽면과 같은 온도', dead.toLocaleString('en-US')]
        : z === 5
          ? ['무사히 귀가', '9,420,000']
          : ['사망', said > 2 ? '맑음' : dead.toLocaleString('en-US')];
  label(count, 469, 34, pop > 0 && z < 5 ? '#ffd9d2' : pink, 15, 'right');
  g.font = '15px pixel, monospace';
  label(word, 463 - g.measureText(count).width, 33, '#ff9aa6', 11, 'right');
  rect(0, 250, 480, 20, '#080716ef');
  rect(0, 248, 480, 2, '#5b3a51');
  rect(0, 248, (480 * s.progress) / TOTAL, 2, pink);
  for (let i = 1; i <= 7; i++) rect((i * 480) / 7 - 2, 247, 2, 4, snow);
  label('제압  ' + s.kills + ' / 50', 10, 264, snow);
  let msg = e.dead ? '▶▶' : p.combo > 1 ? p.combo + ' HIT' : '';
  if (!e.dead && z > 3 && t - s.phaseT < 2.3) msg = 1 + (a.m % PHASES[z]) + ' / ' + PHASES[z];
  if (s.ps.length > 1 && Math.abs(s.ps[0].x - s.ps[1].x) > 330 && !s.ps.some((q) => q.down))
    msg = '동료 대기';
  label(msg, 240, 264, mint, 11, 'center');
  label(score(s).toLocaleString('en-US') + ' PT', 469, 264, snow, 11, 'right');
  drawNews(s, me, t, touch);
  if (p.down)
    label(
      p.down > 10 ? '다음 구역에서 합류' : '복귀  ' + Math.ceil(p.down),
      240,
      110,
      snow,
      15,
      'center',
    );
}

if (typeof module !== 'undefined') module.exports = { runLeg };
