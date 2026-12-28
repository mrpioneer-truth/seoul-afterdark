'use strict';
const icons = {
  full: 'M2 2h8v3H5v5H2zm12 0h8v8h-3V5h-5zM2 14h3v5h5v3H2zm17 0h3v8h-8v-3h5z',
  sound:
    'M1 9h5V7h2V5h2V3h3v18h-3v-2H8v-2H6v-2H1zm14-2h2v2h2v6h-2v2h-2zm3-4h2v2h2v3h2v8h-2v3h-2v2h-2v-4h2V7h-2z',
  mute: 'M1 9h5V7h2V5h2V3h3v18h-3v-2H8v-2H6v-2H1zm14-1h3v2h2V8h3v3h-2v2h2v3h-3v-2h-2v2h-3v-3h2v-2h-2z',
  x: 'M3 3h4v3h3v3h4V6h3V3h4v4h-3v3h-3v4h3v3h3v4h-4v-3h-3v-3h-4v3H7v3H3v-4h3v-3h3v-4H6V7H3z',
  pause: 'M5 3h5v18H5zm9 0h5v18h-5z',
};
function icon(k) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24"><path fill-rule="evenodd" d="' + icons[k] + '"/></svg>'
  );
}
let page = '',
  view = $('screen'),
  names = read('names', ['이안', '유리']),
  choice = read('char', 0),
  net = null,
  me = 0,
  game = null,
  buttons = 0,
  taps = 0,
  lastFx = 0,
  mode = 'solo',
  roundNames = [];
const set = (id, fn) => ($(id).onclick = fn);
let shotKey = '';
function shot(name, index = 0, caption = '') {
  let id = name + index + caption;
  if (shotKey === id) return;
  shotKey = id;
  const playing = name === 'play';
  for (const layer of ['weather', 'tape', 'osd']) $(layer).hidden = playing;
  $('play').hidden = !playing;
  $('pauseBtn').hidden = !playing;
  updateTouchPad(playing);
  $('cutname').textContent = caption;
  let tape = $('tape');
  tape.dataset.shot = name;
  if (name === 'city' || name === 'monster') {
    const columns = name === 'city' ? 2 : 3,
      step = 99 / (columns - 1);
    tape.style.backgroundPosition =
      0.5 + (index % columns) * step + '% ' + (0.5 + Math.floor(index / columns) * step) + '%';
  } else tape.style.backgroundPosition = '';
}
function change(v, html = '') {
  page = v;
  $('nowPlaying').hidden = true;
  $('slate').hidden = true;
  $('osd').classList.remove('onair');
  if (v !== 'result') $('lastline').hidden = true;
  $('app').dataset.view = v;
  view.innerHTML = html;
  view.hidden = v === 'playing';
  $('tools').hidden = v !== 'title';
  if (v === 'playing') gameShot();
  else if (v === 'board' || v === 'result') shot('city', v === 'board' ? 2 : game.end === 'win' ? 1 : 3);
  else if (v === 'room') shot('city', 0);
  else if (v === 'setup') shot('pair');
  else if (v === 'title') shot('title');
  else if (v !== 'dex') shot('door');
  clearControls();
}
function gameShot() {
  const cut = !!game.cut;
  $('slate').hidden = !cut;
  $('osd').classList.toggle('onair', cut);
  if (!cut) return shot('play');
  const z = arenas[game.idx].z,
    b = BULLETINS[z];
  shot('monster', z);
  if ($('slate').dataset.z !== String(z)) {
    $('slate').dataset.z = z;
    $('slate').innerHTML =
      '<small>시청자 제보</small><div><b>' + b.tag + '</b><span>' + (b.time ? b.time + '　' : '') + b.place +
      '</span></div><p>' + b.cues[0].lines[0][0] + '</p>'; // prettier-ignore
  }
}
function shell(v, title, html, close = home) {
  change(
    v,
    '<div class="panel"><h2>' +
      title +
      '</h2>' +
      html +
      '</div><button id="close" class="close" aria-label="닫기">' +
      icon('x') +
      '</button>',
  );
  set('close', close);
}
function tools() {
  $('tools').innerHTML =
    '<button id="sound" aria-label="음악과 음량" title="음악과 음량">' +
    icon(volume ? 'sound' : 'mute') +
    '</button><button id="full" aria-label="전체 화면">' +
    icon('full') +
    '</button>';
  set('full', full);
  set('sound', () => {
    shell('sound', '음악', soundPanel());
    bindVolume();
  });
}
function full() {
  if (document.fullscreenElement) document.exitFullscreen();
  else
    $('stage')
      .requestFullscreen?.()
      .catch(() => {});
}
function soundPanel() {
  return (
    '<div class="playlist">' +
    songs
      .map(
        (name, i) =>
          '<button data-track="' +
          i +
          '" aria-pressed="' +
          (i === currentSong) +
          '"><span>0' +
          (i + 1) +
          '</span>' +
          name +
          '</button>',
      )
      .join('') +
    '</div><div class="transport"><button id="toggleSong" aria-label="재생">▶</button><input type="range" min="0" step="0.1" id="seek" aria-label="곡 위치"><output id="stamp"></output></div>' +
    '<div class="row"><button class="btn" id="muter">' +
    icon(volume ? 'sound' : 'mute') +
    (volume ? '음소거' : '소리 켜기') +
    '</button><input aria-label="음량" type="range" min="0" max="100" id="volume" value="' +
    Math.round(volume * 100) +
    '"></div>'
  );
}
function bindVolume() {
  document.querySelectorAll('[data-track]').forEach((b, i) => (b.onclick = () => chooseSong(i)));
  set('toggleSong', toggleSong);
  $('seek').oninput = () => {
    tracks[currentSong].currentTime = Number($('seek').value);
    refreshPlayer();
  };
  refreshPlayer();
  $('volume').oninput = () => {
    volume = $('volume').value / 100;
    save('volume', volume);
    syncAudio();
    $('muter').innerHTML = icon(volume ? 'sound' : 'mute') + (volume ? '음소거' : '소리 켜기');
    one('click', { steady: true });
  };
  set('muter', () => {
    $('volume').value = volume ? 0 : 60;
    $('volume').oninput();
  });
}
function home() {
  airReset();
  bedLevel('wind', 0);
  bedLevel('sea', 0);
  net?.close();
  net = game = null;
  me = 0;
  atmosphere(false);
  tools();
  change(
    'title',
    '<div id="title"><h1>서울잔향</h1><div class="choices"><button class="hot" id="solo">1인 추격</button><button id="duo">2인 온라인</button></div><nav><button id="guide">조작법</button><button id="dex">도감</button><button id="board">순위</button></nav></div>',
  );
  set('solo', () => setup('solo'));
  set('duo', () => setup('duo'));
  set('guide', () => guide());
  set('dex', () => dex(0));
  set('board', () => board());
}
function guide(back = home) {
  const list = touchUI
    ? [
        ['◀  ▶', '이동 · 좌우로 밀기'],
        ['질주 ON', '자동 질주 · 기습'],
        ['점프', '두 번 탭하면 2단 점프'],
        ['회피', '구르기 · 발판 하강'],
        ['공격', '길게 눌러 연속 공격'],
        ['박치기', '강한 근접 공격'],
        ['필살기', '게이지가 차면 사용'],
        ['Ⅱ', '메뉴 · 음악'],
      ]
    : [
        ['A · D', '이동'],
        ['W / SPACE', '2단 점프'],
        ['S', '회피 · 하강'],
        ['SHIFT', '질주 · 기습'],
        ['J', '주먹 · 발차기'],
        ['K', '박치기'],
        ['L', '필살기'],
        ['1 · 2 · 3', '곡 선택'],
        ['M', '음악 재생 · 정지'],
        ['ESC', '메뉴'],
      ];
  shell(
    'guide',
    '조작법',
    '<div class="list">' +
      list.map(([k, v]) => '<div><kbd>' + k + '</kbd>' + v + '</div>').join('') +
      '</div>',
    back,
  );
}
function dex(z) {
  const list = TYPES.map((r, i) => '<button data-z="' + i + '">' + r[0] + '</button>').join('');
  shell(
    'dex',
    '도감',
    '<canvas id="specimen" width="480" height="270" aria-hidden="true"></canvas><div class="codex">' +
      list +
      '</div><div class="spec" id="spec"></div>',
  );
  const choices = view.querySelectorAll('[data-z]');
  function select(i) {
    const [name, n] = [['door', 0], ['city', 3], ['city', 0], ['city', 2], ['monster', 8], ['city', 3], ['city', 1]][i]; // prettier-ignore
    shot(name === 'door' ? 'monster' : name, name === 'door' ? 8 : n);
    choices.forEach((b, index) => {
      b.classList.toggle('sel', index === i);
      b.setAttribute('aria-pressed', index === i);
    });
    $('spec').innerHTML =
      '<b>위력 ' + (7 - i) + '위　 ' + ZONES[i] + '</b>　　 ' + TYPES[i][1] + '<br>' + TYPES[i][6];
    specimen = { z: i, t: 0, s: makeGame([0], i), spat: 0 };
    specimen.s.e.engaged = true;
    if (ctx) one('warn' + i, { gain: 0.6 });
  }
  choices.forEach((b, i) => (b.onclick = () => select(i)));
  select(z);
}
// 도감 속 괴물은 걷다가 숨을 들이쉬고, 허공에 한 번씩 뱉는다
let specimen = null;
function drawSpecimen(dt) {
  const c = $('specimen');
  if (!c || !specimen) return;
  const { z, s } = specimen,
    e = s.e,
    zoom = [1.7, 1.25, 1.3, 1.45, 1.25, 1.2, 1][z];
  s.t += dt;
  specimen.t += dt;
  g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, 480, 270);
  const cycle = specimen.t % 5.2,
    x0 = arenas[s.idx].start + 200;
  Object.assign(e, { x: x0, y: tile(x0).y, face: -1, wind: 0, burst: 0 });
  const target = { x: x0 - 150 / zoom, y: e.y, dx: 0 };
  if (cycle < 2.4) {
    e.walk = (e.walk || 0) + dt * [40, 34, 26, 40, 44, 40, 26][z];
    e.q = null;
  } else if (cycle < 3.4) {
    e.wl = 1;
    e.wind = Math.max(0.01, 3.4 - cycle);
  } else if (cycle < 4.6) {
    e.bl = 1.2;
    e.burst = 4.6 - cycle;
    if (!e.q) {
      e.n = specimen.spat++;
      e.q = SPIT[z](e);
    }
    while (e.q.length && e.q[0][0] <= cycle - 3.4) fire(s, z, e.q.shift()[1], target);
  }
  if (e.sweep >= 0 && (e.sweep += dt / 1.05) > 1) e.sweep = -1;
  s.ps[0].down = 1;
  flow(s, dt);
  g.save();
  g.translate(z === 6 ? 318 : 335, z === 6 ? 232 : 226);
  g.scale(zoom, zoom);
  g.translate(-e.x, -e.y);
  aura(z, e, s.t);
  beast(z, e, s.t);
  drawShots(s, s.t);
  if (z === 6) drawBeam(e, s.t);
  g.restore();
}
function setup(m) {
  mode = m;
  const fields = [0, 1]
    .map(
      (i) =>
        '<div><button class="pick" id="pick' +
        i +
        '" aria-label="' +
        (i ? '흰 헤드셋' : '분홍 헤드셋') +
        '" aria-pressed="' +
        (choice === i) +
        '"></button><input maxlength="8" autocomplete="off" id="name' +
        i +
        '" aria-label="' +
        (i + 1) +
        '번 이름"></div>',
    )
    .join('');
  shell(
    'setup',
    m === 'solo' ? '추격자 선택' : '2인 온라인',
    '<div class="grid">' +
      fields +
      '</div><div class="launch">' +
      (m === 'solo'
        ? '<button class="btn hot" id="start">추격 시작</button>'
        : '<button class="btn hot" id="host">방 만들기</button><div class="row"><input autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go" placeholder="방 코드 7자리" maxlength="7" id="code" aria-label="방 코드"><button id="join" class="btn">참가</button></div><div class="err" id="error" role="status"></div>') +
      '</div>',
  );
  for (let i = 0; i < 2; i++) {
    let input = $('name' + i);
    input.value = names[i];
    input.enterKeyHint = 'done';
    input.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.isComposing) input.blur();
    };
    input.oninput = () => {
      names[i] = input.value.trim().slice(0, 8) || ['이안', '유리'][i];
      save('names', names);
    };
    input.onfocus = () => hot(i);
    function hot(i) {
      choice = i;
      save('char', i);
      for (let j = 0; j < 2; j++) $('pick' + j).setAttribute('aria-pressed', i === j);
    }
    set('pick' + i, () => hot(i));
  }
  if (m === 'solo') set('start', () => begin(makeGame([choice])));
  else {
    set('host', () => online(true));
    set('join', () => online(false));
    $('code').onkeydown = (e) => {
      if (e.key === 'Enter') online(false);
    };
  }
}
const publicGame = 'https://mrpioneer-truth.github.io/seoul-afterdark/';
function inviteURL(code) {
  const url = new URL(publicGame);
  url.hash = 'room=' + code;
  return url.href;
}
function followInvite() {
  const code = new URLSearchParams(location.hash.slice(1)).get('room')?.toUpperCase();
  if (!code || !/^[A-Z2-9]{7}$/.test(code) || game || net) return;
  setup('duo');
  $('code').value = code;
  $('host').hidden = true;
  $('join').classList.add('hot');
  $('join').textContent = '참가';
  $('join').focus();
  if (location.protocol === 'https:')
    history.replaceState(null, '', location.pathname + location.search);
}
async function online(host) {
  let code = host ? '' : $('code').value.trim().toUpperCase();
  if (!host && !/^[A-Z2-9]{7}$/.test(code)) {
    $('error').textContent = '7자리 코드를 확인하세요.';
    return;
  }
  const link = (net = new Link(host, code, choice));
  me = host ? 0 : 1;
  shell('room', '2인 온라인', '<p id="wait">연결 중…</p><div id="roominfo"></div>');
  link.onError = (err) => {
    if (net !== link || page === 'result') return;
    game = null;
    net = null;
    me = 0;
    atmosphere(false);
    setup('duo');
    $('error').textContent = err;
  };
  link.ready = (cs) => {
    if (host) {
      begin(makeGame(cs));
      link.frame(game);
    } else $('wait').textContent = '동기화 중…';
  };
  link.receive = (s) => {
    if (!game) begin(s);
    else {
      let pred = game.ps[1],
        p = s.ps[1];
      if (!p.down && !p.stun && game.idx === s.idx && Math.abs(pred.x - p.x) < 56) {
        const correction = (p.x - pred.x) * 0.16;
        p.x = pred.x + correction;
        if (pred.running && p.running)
          p.stride = (pred.stride + correction * Math.sign(pred.dx) + 60) % 60;
        if (Math.abs(pred.y - p.y) < 48) {
          for (let k of ['y', 'dy', 'jumps', 'on', 'coyote', 'buffer', 'prev']) p[k] = pred[k];
        }
      }
      game = s;
    }
    if (s.end) finish();
  };
  try {
    await link.open();
    if (net !== link || page !== 'room') return;
    if (host && !link.other) {
      $('wait').textContent = '동료 대기 중';
      $('roominfo').innerHTML =
        '<div class="num">' +
        link.code +
        '</div><div class="row"><button id="invite" class="btn hot">초대 링크 복사</button><button id="copy" class="btn">코드 복사</button></div><input id="manualCopy" aria-label="초대 정보" readonly hidden>';
      for (const [id, content] of [
        ['copy', link.code],
        ['invite', inviteURL(link.code)],
      ]) {
        const btn = $(id);
        set(id, async () => {
          try {
            await navigator.clipboard.writeText(content);
            const old = btn.textContent;
            btn.textContent = '복사 완료';
            btn.disabled = true;
            setTimeout(() => {
              btn.textContent = old;
              btn.disabled = false;
            }, 1400);
          } catch {
            const input = $('manualCopy');
            if (input) {
              input.value = content;
              input.hidden = false;
              input.focus();
              input.select();
            }
          }
        });
      }
    }
  } catch (e) {
    link.fail(e.message);
  }
}
function begin(s) {
  game = s;
  roundNames = names.slice();
  if (net) roundNames[s.ps[1 - me].c] = me ? '1P' : '2P';
  lastFx = s.seq;
  stepSeen = [0, 0];
  cam = s.ps[me].x - 153;
  if (!s.t) s.cut = CUT;
  airReset(arenas[s.idx].z);
  $('slate').dataset.z = '';
  change('playing');
  atmosphere(true);
}
function pause() {
  if (!game || page !== 'playing') return;
  if (!net) {
    atmosphere(false);
    hush();
  }
  shell(
    'pause',
    net ? '온라인 메뉴' : '일시 정지',
    (net ? '<p class="red">온라인 추격 진행 중</p>' : '') +
      soundPanel() +
      '<div class="row"><button class="hot btn" id="resume">계속하기</button><button class="btn" id="controls">조작법</button></div><div class="row"><button id="quit" class="btn">추격 종료</button><button id="expand" class="btn">전체 화면</button></div>',
    resume,
  );
  bindVolume();
  set('resume', resume);
  set('quit', home);
  set('expand', full);
  set('controls', () =>
    guide(() => {
      change('playing');
      pause();
    }),
  );
}
function resume() {
  change('playing');
  atmosphere(true);
  if (!net) speak();
}
function finish() {
  if (!game || !game.end || page === 'result') return;
  let s = game;
  let row = {
    id: s.record || makeCode() + makeCode(),
    time: Math.floor(s.t),
    score: score(s),
    kills: s.kills,
    count: s.ps.length,
    win: s.end === 'win',
  };
  s.record = row.id;
  let writer = !net || net.host;
  if (net?.host) net.frame(s);
  let prev = read('scores', []);
  save('scores', [row, ...prev].sort((a, b) => b.score - a.score).slice(0, 100));
  atmosphere(false);
  farewell(s);
  board(row);
  if (writer)
    post(row).catch(() => {
      if ($('note')) $('note').textContent = '이 기기에만 기록됐습니다.';
    });
  let ended = net;
  net = null;
  if (ended) setTimeout(() => ended.close(), 2300);
}
// 추격이 끝나도 방송은 끝나지 않는다: 남은 문장을 결과 화면 아래에서 마저 읽는다
function farewell(s) {
  if (s.end === 'win') return;
  hush();
  Object.assign(air, { cue: null, next: CUES.length - 1, idle: 0, on: true });
}
async function board(row = null) {
  let s = game;
  shell(
    row ? 'result' : 'board',
    row ? (row.win ? '추격 완료' : '추격 실패') : '순위표',
    (row
      ? '<div class="red">' +
        row.score.toLocaleString() +
        ' PT　·　' +
        fmt(row.time) +
        '　·　제압 ' +
        row.kills +
        ' / 50</div><p>명중률 ' +
        Math.round((s.hits / (s.tries || 1)) * 100) +
        '%　 /　남은 인구 ' +
        (POP - toll(s)).toLocaleString() +
        '명</p>'
      : '') +
      '<table><thead><tr><th>순위</th><th>점수</th><th>기록</th><th>제압</th><th>인원</th><th>결과</th></tr></thead><tbody id="rows"></tbody></table><div class="sub" id="note">조회 중…</div><div class="row"><button id="back" class="btn">처음으로</button>' +
      (row ? '<button id="again" class="btn hot">다시 도전</button>' : '') +
      '</div>',
    home,
    true,
  );
  set('back', home);
  if (row)
    set('again', () => {
      home();
      setup(mode);
    });
  let el = $('rows'),
    local = read('scores', []).filter(clean);
  function draw(list) {
    let all = Array.from(new Map([...list, ...local].map((r) => [r.id, r])).values()).sort(
      (a, b) => b.score - a.score || a.time - b.time,
    );
    el.innerHTML =
      all
        .slice(0, row ? 7 : 10)
        .map(
          (r, i) =>
            '<tr class="' +
            (row?.id === r.id ? 'mine' : '') +
            '"><td>' +
            (i + 1) +
            '</td><td>' +
            r.score.toLocaleString() +
            '</td><td>' +
            fmt(r.time) +
            '</td><td>' +
            r.kills +
            '</td><td>' +
            r.count +
            '인</td><td>' +
            (r.win ? '완주' : '실패') +
            '</td></tr>',
        )
        .join('') || '<tr><td colspan="6" style="text-align:center;padding:3cqw">기록 없음</td></tr>';
  }
  draw([]);
  try {
    draw(await globalScores());
    if ($('rows') === el) $('note').textContent = '익명 순위';
  } catch {
    if ($('rows') === el) $('note').textContent = '기기 기록';
  }
}
const controls = {
  KeyA: 1,
  KeyD: 2,
  Space: 4,
  KeyW: 4,
  KeyS: 8,
  ShiftLeft: 16,
  ShiftRight: 16,
  KeyJ: 32,
  KeyK: 64,
  KeyL: 128,
};
window.addEventListener('keydown', (ev) => {
  if (ev.repeat || ev.isComposing || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  if (ev.code === 'Escape') {
    if (page === 'playing') pause();
    else $('close')?.click();
    return;
  }
  if (ev.target.tagName === 'INPUT') return;
  if (['playing', 'sound', 'pause', 'title', 'result'].includes(page)) {
    if (/^(Digit|Numpad)[123]$/.test(ev.code)) {
      wake();
      chooseSong(Number(ev.code.slice(-1)) - 1);
      return;
    }
    if (ev.code === 'KeyM') {
      wake();
      toggleSong();
      return;
    }
  }
  if (ev.code === 'KeyF') {
    full();
    return;
  }
  if (page === 'setup' && ev.code === 'Enter' && mode === 'solo' && ev.target === document.body) {
    $('start').click();
    return;
  }
  if (page === 'title' && ev.code === 'Enter' && ev.target === document.body) {
    $('solo').click();
    return;
  }
  let k = controls[ev.code];
  if (page !== 'playing' || !k) return;
  ev.preventDefault();
  heldKeys |= k;
  mergeControls();
});
window.addEventListener('keyup', (e) => {
  heldKeys &= ~controls[e.code];
  mergeControls();
});
window.addEventListener('blur', () => {
  clearControls();
  if (page === 'playing' && !net) pause();
});
document.addEventListener(
  'click',
  (e) => {
    if (e.target.closest('button') && !e.target.closest('[data-key]')) {
      wake();
      one('click', { steady: true });
    }
  },
  true,
);
$('pauseBtn').innerHTML = icon('pause');
set('pauseBtn', pause);
initPad();
let before = performance.now(),
  acc = 0,
  nextFrame = 0;
const grain = $('weather').getContext('2d', { alpha: false });
const noise = grain.createImageData(480, 270);
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let frameTime = -50;
const digits = (v) => String(Math.floor(v)).padStart(2, '0');
function tapeFrame(now) {
  if ($('osd').hidden || now - frameTime < 52) return;
  frameTime = now;
  const seconds = now / 1000;
  $('tc').textContent = [seconds / 3600, (seconds / 60) % 60, seconds % 60, (seconds % 1) * 25]
    .map(digits)
    .join(':');
  if (reduce.matches) return;
  const a = noise.data;
  for (let j = 0; j < a.length; j += 4) {
    let v = Math.random() * 98;
    a[j] = v;
    a[j + 1] = v;
    a[j + 2] = v + 6;
    a[j + 3] = 255;
  }
  grain.putImageData(noise, 0, 0);
}
// 발소리는 실제로 발이 닿는 순간에, 심장 소리는 체력이 바닥날 때
let stepSeen = [0, 0],
  beat = 0,
  wasDown = 0;
function bodySounds(dt) {
  const z = arenas[game.idx].z,
    m = game.ps[me];
  game.ps.forEach((p, i) => {
    const half = Math.floor((p.stride ?? 0) / 30);
    if (p.running && half !== stepSeen[i]) one('step' + (1 + Math.floor(Math.random() * 4)), { gain: i === me ? 1 : 0.5 });
    stepSeen[i] = half;
  });
  beat -= dt;
  if (!m.down && m.hp < 31 && beat <= 0) {
    one('heart', { steady: true });
    beat = 0.75 + m.hp / 60;
  }
  if (m.down && !wasDown) one('ring', { steady: true });
  wasDown = m.down;
  bedLevel('wind', z === 5 ? 0 : [0.3, 0.42, 0.3, 0.6, 0.3, 0, 0.6][z]);
  bedLevel('sea', z === 5 ? 0.5 : 0);
}
function lastLine() {
  const el = $('lastline'),
    got = air.show > 0 && air.cue ? airLine() : null;
  el.hidden = !got;
  if (got && el.textContent !== got[0][0]) el.textContent = got[0][0];
}
function loop(now) {
  let dt = Math.min(0.15, (now - before) / 1000);
  before = now;
  tapeFrame(now);
  if (game && (page === 'playing' || net) && !game.end) {
    acc += dt;
    while (acc >= STEP && !game.end) {
      if (net && !net.host) {
        if (!game.cut) {
          game.t += STEP;
          move(game, game.ps[1], buttons | taps, STEP, true);
          flow(game, STEP, true);
          const e = game.e;
          for (const k of ['wind', 'burst', 'hit']) e[k] = Math.max(0, e[k] - STEP);
          if (e.dead) e.gone += STEP;
          if (e.sweep >= 0) e.sweep = Math.min(1, e.sweep + STEP / 1.05);
        }
      } else {
        tick(game, [buttons | taps, net ? net.remote | net.edges : 0]);
        if (net) net.edges = 0;
      }
      taps = 0;
      acc -= STEP;
    }
    if (net?.host && now > nextFrame && !game.end) {
      net.frame(game);
      nextFrame = now + 83;
    }
    for (let e of game.events)
      if (e.id > lastFx) {
        fx(e.type, e, cam);
        lastFx = e.id;
      }
    if (page === 'playing') {
      gameShot();
      if (!game.cut) {
        scene(game, me, roundNames, touchUI);
        showCharge(game.ps[me].power);
      }
    }
    if (page === 'playing') bodySounds(dt);
    if (game.end) finish();
  }
  if (game && (page === 'playing' || page === 'result' || (net && !game.end))) {
    airStep(dt, page === 'result' ? CUES.length : game.news);
    if (page === 'result') lastLine();
  } else setDuck(1, dt);
  if (page === 'dex') drawSpecimen(dt);
  requestAnimationFrame(loop);
}
home();
followInvite();
window.addEventListener('hashchange', followInvite);
requestAnimationFrame(loop);
