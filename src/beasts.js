'use strict';
// 괴물 스프라이트(tools/render.c → tools/bake.py)와 괴물이 내뱉는 것들을 그린다.
function picture(name) {
  if (typeof Image === 'undefined') return { naturalWidth: 0 };
  const im = new Image();
  im.src = (window.embeddedImages || {})[name] || 'assets/' + name + '.png';
  return im;
}
const SHEETS = [
    [114, 122, -2],
    [210, 156, 16],
    [138, 170, 12],
    [172, 126, 8],
    [184, 176, 14],
    [220, 140, -6],
    [324, 198, 0],
  ], // 한 칸의 폭, 높이, 원점 보정
  STEP_LEN = [70, 78, 64, 72, 84, 110, 104], // 걷기 한 바퀴에 움직이는 거리
  beastArt = SHEETS.map((_, z) => picture('beasts/b' + z)),
  shotArt = { 0: picture('beasts/s0'), 1: picture('beasts/s1'), 2: picture('beasts/s2'), 4: picture('beasts/s4'), 6: picture('beasts/s6') },
  flashArt = [],
  HOT = ['#ff9ad2', '#ffc27a', '#a8fff0', '#ffb13a', '#ff5a66', '#9beaff', '#ff4a55']; // prettier-ignore
// 맞았을 때 번쩍이는 흰 사본
function flashed(z) {
  const im = beastArt[z];
  if (!flashArt[z] && im.naturalWidth) {
    const c = document.createElement('canvas');
    c.width = im.naturalWidth;
    c.height = im.naturalHeight;
    const q = c.getContext('2d');
    q.drawImage(im, 0, 0);
    q.globalCompositeOperation = 'source-atop';
    q.fillStyle = '#fff1ecc4';
    q.fillRect(0, 0, c.width, c.height);
    flashArt[z] = c;
  }
  return flashArt[z] || im;
}
function pose(z, e, t) {
  if (e.wind > 0) return 8 + Math.min(2, Math.floor((1 - e.wind / (e.wl || 1)) * 3.2));
  if (e.burst > 0) {
    const at = e.bl - e.burst;
    return at < 0.09 ? 11 : e.burst < 0.14 ? 13 : 12;
  }
  const u = (e.walk || 0) / STEP_LEN[z] + t * (z === 0 || z === 5 ? 0.7 : z === 2 ? 0.45 : 0.16);
  return Math.floor(((u % 1) + 1) * 8) % 8;
}
let melt;
function beast(z, e, t, scale = 1) {
  const im = e.hit > 0.05 ? flashed(z) : beastArt[z];
  if (!im.naturalWidth && !im.width) return;
  const [w, h, ox] = SHEETS[z],
    f = pose(z, e, t);
  const wind = e.wind > 0 ? 1 - e.wind / (e.wl || 1) : 0;
  g.save();
  g.translate(Math.round(e.x + (wind > 0.55 ? Math.sin(t * 74) * (0.6 + wind) : 0)), Math.round(e.y));
  g.scale(e.face * scale, scale);
  const X = ox - w / 2,
    Y = 4 - h;
  if (!e.dead) {
    if (z !== 0 && z !== 5) oval(ox * 0.3, 1, w * 0.33, 3, '#05040c70');
    if (z === 5) g.globalAlpha = 0.9;
    g.drawImage(im, f * w, 0, w, h, X, Y, w, h);
    if (z === 5 || (z === 6 && wind)) {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = z === 5 ? 0.13 + 0.08 * Math.sin(t * 2.4) : wind * 0.28;
      g.drawImage(im, f * w, 0, w, h, X, Y, w, h);
    }
  } else if (e.gone < 1.1) {
    // 쓰러진 몸은 아래에서부터 구멍이 뚫리며 붉은 공기로 흩어진다
    const k = e.gone / 1.1;
    melt ||= document.createElement('canvas');
    melt.width = w;
    melt.height = h;
    const q = melt.getContext('2d');
    q.drawImage(e.gone < 0.12 ? flashed(z) : beastArt[z], 9 * w, 0, w, h, 0, 0, w, h);
    q.globalCompositeOperation = 'destination-out';
    for (let y = 0; y < h; y += 3)
      for (let x = 0; x < w; x += 3)
        if (rnd(x * 1.37 + y * 7.1) * 0.75 + (1 - y / h) * 0.25 < k * 1.15) q.fillRect(x, y, 3, 3);
    g.drawImage(melt, X, Y - k * 5);
    for (let i = 0; i < 46; i++) {
      const u = rnd(i + 3),
        v = rnd(i + 71),
        a = k * 1.5 - (1 - v) * 0.5;
      if (a < 0 || a > 1) continue;
      g.globalAlpha = 1 - a;
      const s = 1 + Math.floor(rnd(i + 9) * 3);
      rect((u - 0.5) * w * 0.7 + ox + Math.sin(i + a * 5) * 8, -v * h * 0.8 - a * 38, s, s, i % 3 ? HOT[z] : snow);
    }
  }
  g.restore();
}
// 몸에서 늘 새어 나오는 것: 분홍 연기, 모래, 박하 가루, 불티, 물방울, 붉은 안개
function aura(z, e, t) {
  if (e.dead) return;
  const [w, h] = SHEETS[z],
    n = [26, 16, 14, 24, 7, 16, 26][z];
  g.save();
  for (let i = 0; i < n; i++) {
    const k = (t * (0.35 + rnd(i) * 0.5) + rnd(i + 40)) % 1,
      a = rnd(i + 17);
    let x = e.x,
      y = e.y,
      s = 2,
      c = TYPES[z][7];
    if (z === 0) {
      x += -e.face * (12 + k * 58) + Math.sin(k * 7 + i) * 6;
      y += -52 + a * 14 - k * 16;
      s = 2 + Math.round(k * 5);
      c = i % 3 ? '#c23a86' : '#ff9ad2';
      g.globalAlpha = (1 - k) * 0.34;
    } else if (z === 1) {
      x += (a - 0.5) * w * 0.62;
      y += -92 * (1 - k) * (0.4 + 0.6 * rnd(i + 5));
      s = 1 + (i % 2);
      c = '#d69a68';
      g.globalAlpha = 0.7 * (1 - k);
    } else if (z === 3) {
      x += -e.face * (a * 62 - 6 + k * 16) + Math.sin(k * 9 + i) * 3;
      y += -74 - k * 42;
      s = i % 4 ? 1 : 2;
      c = i % 2 ? '#ff7a2e' : '#ffd071';
      g.globalAlpha = 1 - k;
    } else if (z === 5) {
      x += (a - 0.5) * w * 0.8;
      y += -34 + k * 36;
      s = 1;
      c = '#a6efff';
      g.globalAlpha = 0.8 * (1 - k);
    } else if (z === 6) {
      x += (a - 0.5) * w * 0.9;
      y += -k * 50;
      s = 2 + Math.round(k * 5);
      c = '#8c1428';
      g.globalAlpha = 0.24 * (1 - k);
    } else {
      x += (a - 0.5) * w * 0.7;
      y += -h * 0.85 * rnd(i + 5) - k * 12;
      s = 1;
      c = z === 2 ? '#a4ffe9' : '#fff';
      g.globalAlpha = Math.sin(k * pi) * 0.8;
    }
    rect(x, y, s, s, c);
  }
  // 숨을 들이쉬면 주변의 빛이 입으로 빨려 들어간다
  if (e.wind > 0) {
    const p = 1 - e.wind / (e.wl || 1),
      b = BODY[z],
      mx = e.x + e.face * b.mx * (z === 1 ? 0.55 + 0.45 * p : 1),
      my = e.y - b.my * (z === 1 ? 1.1 : 1);
    for (let i = 0; i < 20; i++) {
      const k = (t * 1.9 + rnd(i)) % 1,
        r = (1 - k) * (34 + 26 * rnd(i + 4)),
        an = i * 2.4 + k * 1.6;
      g.globalAlpha = k * p;
      rect(mx + Math.cos(an) * r, my + Math.sin(an) * r * 0.8, 1 + (i % 2), 1 + (i % 2), i % 3 ? HOT[z] : snow);
    }
    g.globalAlpha = 0.2 + 0.3 * p;
    oval(mx, my, 3 + p * 8, 3 + p * 8, HOT[z]);
    g.globalAlpha = 1;
    oval(mx, my, 1 + p * 3, 1 + p * 3, snow);
  }
  g.restore();
}
function flameAt(x, y, r, t, seed, hot = 1) {
  for (let i = 0; i < 6; i++) {
    const k = (t * 3.1 + i / 6 + rnd(seed)) % 1,
      s = r * (1 - k * 0.75);
    g.globalAlpha = (1 - k) * 0.85 * hot;
    oval(x + Math.sin(i * 2 + t * 9 + seed) * r * 0.35, y - k * r * 1.5, s, s * 0.9, ['#7a1420', '#d6361c', '#ff7d25', '#ffc04a'][Math.min(3, Math.floor((1 - k) * 4))]); // prettier-ignore
  }
  g.globalAlpha = hot;
  oval(x, y, r * 0.42, r * 0.38, '#fff0bd');
}
function drawShots(s, t) {
  for (const q of s.pools) {
    const k = Math.min(1, q.a / 0.28) * clamp((q.l - q.a) / 0.2, 0, 1);
    g.save();
    if (q.k === 0) {
      for (let i = 0; i < 7; i++) {
        const u = (i - 3) / 3,
          H = (30 - Math.abs(u) * 17 + 5 * rnd(q.n + i)) * k,
          x = q.x + u * q.w,
          l = u * 8;
        tri(x - 4, q.y + 1, x + 4, q.y + 1, x + l, q.y - H, '#6d1550');
        tri(x - 3, q.y + 1, x + 2, q.y + 1, x + l, q.y - H + 1, i % 2 ? '#e0479f' : '#ff8fcf');
        line(x - 1, q.y - 2, x + l * 0.8, q.y - H * 0.8, 1, '#ffd9ee');
      }
    } else {
      if (q.k === 6) {
        oval(q.x, q.y + 1, q.w * k, 4 * k, '#4a0710');
        oval(q.x, q.y + 1, q.w * 0.7 * k, 2 * k, '#ff5a3c');
      }
      for (let i = -1; i <= 1; i++) flameAt(q.x + i * q.w * 0.55, q.y - 3, (i ? 5 : 7) * k, t, q.n + i, k);
    }
    g.restore();
  }
  for (const q of s.shots) {
    const v = Math.hypot(q.vx, q.vy) || 1,
      fade = clamp((q.l - q.a) / 0.15, 0, 1);
    g.save();
    // 꼬리
    if (q.k !== 3)
      for (let i = 1; i < 8; i++) {
        g.globalAlpha = (1 - i / 8) * 0.42 * fade;
        const w = Math.max(1, q.r * 0.7 * (1 - i / 9));
        oval(q.x - (q.vx / v) * i * 4.5, q.y - (q.vy / v) * i * 4.5, w, w, q.own ? mint : ['#ff5fae', '#a86a45', '#7fe9d6', '', '#c9dcff', '#4aa9d8', '#d6202c'][q.k]); // prettier-ignore
      }
    g.globalAlpha = fade;
    if (q.k === 3) flameAt(q.x, q.y, q.r * (q.m === 'flame' ? 0.75 + q.a * 0.9 : 1), t, q.n, fade);
    else if (q.k === 5) {
      const r = q.r + Math.sin(t * 9 + q.n) * 1.2;
      g.globalAlpha = 0.5 * fade;
      oval(q.x, q.y, r, r, '#1c4a86');
      g.globalAlpha = 0.85 * fade;
      for (let i = 0; i < 26; i++) {
        const an = (i / 26) * 2 * pi,
          w = r + Math.sin(an * 3 + t * 8 + q.n) * 1.3;
        rect(q.x + Math.cos(an) * w, q.y + Math.sin(an) * w, 2, 2, i % 5 ? '#6fd4ff' : snow);
      }
      rect(q.x - r * 0.45, q.y - r * 0.5, 3, 2, snow);
      rect(q.x + r * 0.25, q.y + r * 0.35, 2, 1, '#bdf3ff');
    } else {
      const im = shotArt[q.k],
        aim = Math.round((Math.atan2(-q.vy, q.vx) / (2 * pi)) * 8),
        spin = Math.floor(q.a * (q.k === 4 ? 26 : 12)) * (q.vx > 0 ? -1 : 1),
        f = ((((q.k === 0 && q.m !== 'grow') || q.k === 2 ? aim : spin) % 8) + 8) % 8;
      if (q.k === 4) {
        g.globalAlpha = 0.35;
        for (let i = 0; i < 18; i++) {
          const an = -t * 30 + i * 0.17;
          rect(q.x + Math.cos(an) * 14, q.y + Math.sin(an) * 12, 2, 2, i > 12 ? snow : '#9fb8f0');
        }
        g.globalAlpha = 1;
      }
      const d = q.r < 7 ? 16 : 32;
      if (im.naturalWidth) {
        g.drawImage(im, f * 32, 0, 32, 32, Math.round(q.x - d / 2), Math.round(q.y - d / 2), d, d);
        if (q.k === 4 || q.own) {
          g.globalCompositeOperation = 'lighter';
          g.drawImage(im, f * 32, 0, 32, 32, Math.round(q.x - d / 2), Math.round(q.y - d / 2), d, d);
          g.drawImage(im, f * 32, 0, 32, 32, Math.round(q.x - d / 2), Math.round(q.y - d / 2), d, d);
        }
      }
    }
    g.restore();
  }
}
function drawBeam(e, t) {
  if (!(e.sweep >= 0)) return;
  const [x, y, X, Y0] = beamEnd(e),
    Y = Math.min(Y0, 262),
    n = Math.ceil(Math.hypot(X - x, Y - y) / 3);
  g.save();
  for (const [w, c, a] of [
    [15, '#7a0618', 0.45],
    [10, '#e01f35', 0.75],
    [6, '#ff7a62', 1],
    [3, '#fff3e4', 1],
  ]) {
    g.globalAlpha = a;
    g.fillStyle = c;
    for (let i = 0; i <= n; i++) {
      const k = i / n,
        r = w * (0.55 + 0.45 * k) + Math.sin(i * 1.7 - t * 60) * 1.1;
      g.fillRect(Math.round(x + (X - x) * k - r / 2), Math.round(y + (Y - y) * k - r / 2), Math.round(r), Math.round(r));
    }
  }
  g.globalAlpha = 0.9;
  oval(X, Y, 17 + Math.sin(t * 50) * 3, 5, '#ff5a3c');
  oval(X, Y, 9, 3, snow);
  for (let i = 0; i < 16; i++) {
    const k = (t * 3 + rnd(i)) % 1;
    g.globalAlpha = 1 - k;
    rect(X + (rnd(i + 5) - 0.5) * 70 * k, Y - k * (20 + 34 * rnd(i + 8)), 2, 2, i % 2 ? '#ffb05a' : pink);
  }
  g.restore();
}
