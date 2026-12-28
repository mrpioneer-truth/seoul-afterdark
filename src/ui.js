'use strict';
const icons = {
  solo: 'M8 2h8v2h2v8h-2v2H8v-2H6V4h2zM5 15h14v2h3v5H2v-5h3z',
  duo: 'M4 3h7v2h2v7H3V5h1zM2 14h11v2h2v6H0v-6h2zM15 5h5v2h2v6h-7zM16 15h6v2h2v5h-7v-6h-1z',
  go: 'M5 2h5v3h3v3h3v3h3v3h-3v3h-3v3h-3v3H5v-4h3v-3h3v-3h3v-1h-3V9H8V6H5z',
  board: 'M5 2h14v2h5v7h-3v2h-4v2h-3v4h5v3H5v-3h5v-4H7v-2H3v-2H0V4h5zm0 5H2v3h3zm14 0v3h3V7z',
  keys: 'M0 4h24v16H0zm3 3v2h3V7zm5 0v2h3V7zm5 0v2h3V7zm5 0v2h3V7zM3 11v2h3v-2zm5 0v2h3v-2zm5 0v2h3v-2zm5 0v2h3v-2zM6 15v2h12v-2z',
  book: 'M1 3h8v2h2v16H9v-2H1zm12 2h2V3h8v16h-8v2h-2z',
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
  roundNames = [],
  rendered = -1;
const set = (id, fn) => ($(id).onclick = fn);
function change(v, html = '') {
  page = v;
  view.innerHTML = html;
  view.hidden = v === 'playing';
  $('tools').hidden = !['title'].includes(v);
  $('weather').hidden = !!game;
  $('play').hidden = !game;
  $('pauseBtn').hidden = v !== 'playing';
  buttons = taps = 0;
}
function shell(v, title, html, close = home, wide = false) {
  change(
    v,
    '<div class="veil"><div class="panel ' +
      (wide ? 'wide' : '') +
      '"><h2>' +
      title +
      '</h2><button id="close" class="close" aria-label="닫기">' +
      icon('x') +
      '</button>' +
      html +
      '</div></div>',
  );
  set('close', close);
}
function tools() {
  $('tools').innerHTML =
    '<button id="sound" aria-label="음량 설정">' +
    icon(volume ? 'sound' : 'mute') +
    '</button><button id="full" aria-label="전체 화면">' +
    icon('full') +
    '</button>';
  set('full', full);
  set('sound', () => {
    shell('sound', '음량 설정', soundPanel());
    bindVolume();
  });
}
function full() {
  if (document.fullscreenElement) document.exitFullscreen();
  else
    $('app')
      .requestFullscreen?.()
      .catch(() => {});
}
function soundPanel() {
  return (
    '<div class="row"><button class="btn" id="muter">' +
    icon(volume ? 'sound' : 'mute') +
    '음소거</button><input aria-label="음량" type="range" min="0" max="100" id="volume" value="' +
    Math.round(volume * 100) +
    '"></div>'
  );
}
function bindVolume() {
  $('volume').oninput = () => {
    volume = $('volume').value / 100;
    save('volume', volume);
    $('muter').innerHTML = icon(volume ? 'sound' : 'mute') + (volume ? '음소거' : '소리 켜기');
    fx('click');
  };
  set('muter', () => {
    $('volume').value = volume ? 0 : 60;
    $('volume').oninput();
  });
}
function home() {
  net?.close();
  net = game = null;
  me = 0;
  music(0, false);
  tools();
  change(
    'title',
    '<div id="title"><div class="over"><i></i>SEOUL AFTERDARK</div><h1>서울<b>잔향</b></h1><div class="stripe"></div><div class="choices"><button class="btn hot" id="solo">' +
      icon('solo') +
      '1인 플레이' +
      icon('go') +
      '</button><button class="btn" id="duo">' +
      icon('duo') +
      '2인 온라인' +
      icon('go') +
      '</button></div><nav><button id="guide">' +
      icon('keys') +
      '조작법</button><button id="dex">' +
      icon('book') +
      '괴물 도감</button><button id="board">' +
      icon('board') +
      '순위표</button></nav></div><div class="foot"><span class="dot"></span>SEOUL &nbsp; 02:17 AM &nbsp; // &nbsp; 07 DISTRICTS</div>',
  );
  set('solo', () => setup('solo'));
  set('duo', () => setup('duo'));
  set('guide', () => guide());
  set('dex', () => dex(0));
  set('board', () => board());
}
function guide(back = home) {
  let list = [
    ['A · D', '좌우 이동'],
    ['W / SPACE', '2단 점프'],
    ['S', '구르기 · 발판 하강'],
    ['SHIFT', '질주 · 접근 시 기습'],
    ['J', '주먹 · 발차기'],
    ['K', '박치기'],
    ['L', '필살기 · 게이지 최대'],
    ['ESC', '메뉴 · 혼자일 때 정지'],
  ];
  shell(
    'guide',
    '조작법',
    '<p>오른쪽으로 추격해 괴물을 제압하세요. 홍대입구에서 남산까지 일곱 구역을 돌파하면 서울을 지킬 수 있습니다.</p><div class="list">' +
      list.map(([k, v]) => '<div><kbd>' + k + '</kbd>' + v + '</div>').join('') +
      '</div><p>붉은 바리케이드는 뛰어넘고 낮은 간판은 구르세요. 적의 경고선이 사라질 때 피하세요. 주먹과 박치기는 길게 눌러 연속 공격할 수 있습니다.</p><p>금빛 결정은 필살기를 충전하고 초록 십자는 체력을 회복합니다. 남은 인구와 이동 시간, 제압 수, 명중률이 점수에 반영됩니다.</p>',
    back,
    true,
  );
}
function dex(z) {
  let r = TYPES[z];
  shell(
    'dex',
    '괴물 도감',
    '<div class="codex">' +
      TYPES.map(
        (_, i) =>
          '<button data-z="' +
          i +
          '" class="' +
          (z === i ? 'sel' : '') +
          '">' +
          TYPES[i][0] +
          '</button>',
      ).join('') +
      '</div><canvas width="180" height="104" id="monster"></canvas><h2 style="color:' +
      r[7] +
      '">' +
      r[0] +
      ' <small>' +
      r[1] +
      '</small></h2><div class="sub">위력 ' +
      (7 - z) +
      '위　 /　' +
      ZONES[z] +
      '　 /　' +
      r[2] +
      '마리　 /　공격력 ' +
      r[4] +
      '</div><p>' +
      r[6] +
      '</p>',
    home,
    true,
  );
  view.querySelectorAll('[data-z]').forEach((b) => (b.onclick = () => dex(+b.dataset.z)));
  g = $('monster').getContext('2d');
  beast(z, { x: 90, y: 95, face: 1 }, 0.3);
}
function setup(m) {
  mode = m;
  shell(
    'setup',
    m === 'solo' ? '추격자 선택' : '2인 온라인',
    '<div class="grid">' +
      [0, 1]
        .map(
          (i) =>
            '<div><button class="pick" id="pick' +
            i +
            '" aria-pressed="' +
            (choice === i) +
            '"><canvas id="portrait' +
            i +
            '" width="68" height="68"></canvas><small>' +
            (i ? '화이트 · 160 cm' : '핑크 · 175 cm') +
            '</small></button><input maxlength="8" id="name' +
            i +
            '" aria-label="' +
            (i + 1) +
            '번 이름"></div>',
        )
        .join('') +
      '</div><p>' +
      (m === 'solo'
        ? '이름은 이 기기에 저장됩니다. D + Shift로 달리고 W로 점프하세요.'
        : '방장이 먼저 선택합니다. 참가자는 남은 캐릭터로 합류합니다.') +
      '</p>' +
      (m === 'solo'
        ? '<button class="btn hot" style="width:100%" id="start">추격 시작　▶</button>'
        : '<button class="btn hot" style="width:100%" id="host">방 만들기</button><div class="row"><input placeholder="방 코드 7자리" maxlength="7" id="code" aria-label="방 코드"><button id="join" class="btn">참가하기</button></div><div class="err" id="error"></div>'),
  );
  for (let i = 0; i < 2; i++) {
    let input = $('name' + i);
    input.value = names[i];
    input.oninput = () => {
      names[i] = input.value.trim().slice(0, 8) || ['이안', '유리'][i];
      save('names', names);
    };
    set('pick' + i, () => {
      choice = i;
      save('char', i);
      for (let j = 0; j < 2; j++) $('pick' + j).setAttribute('aria-pressed', i === j);
    });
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
async function online(host) {
  let code = host ? '' : $('code').value.trim().toUpperCase();
  if (!host && !/^[A-Z2-9]{7}$/.test(code)) {
    $('error').textContent = '7자리 코드를 확인하세요.';
    return;
  }
  const link = (net = new Link(host, code, choice));
  me = host ? 0 : 1;
  shell('room', '2인 온라인', '<p id="wait">Firebase에 연결하는 중…</p><div id="roominfo"></div>');
  link.onError = (err) => {
    if (net !== link || page === 'result') return;
    game = null;
    net = null;
    me = 0;
    music(0, false);
    setup('duo');
    $('error').textContent = err;
  };
  link.ready = (cs) => {
    if (host) {
      begin(makeGame(cs));
      link.frame(game);
    } else $('wait').textContent = '합류 완료 · 방장과 동기화 중…';
  };
  link.receive = (s) => {
    if (!game) begin(s);
    else {
      let pred = game.ps[1],
        p = s.ps[1];
      if (!p.down && !p.stun && game.idx === s.idx && Math.abs(pred.x - p.x) < 56) {
        p.x = pred.x * 0.84 + p.x * 0.16;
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
      $('wait').textContent = '동료에게 아래 코드를 알려주세요. 입장하면 바로 출발합니다.';
      $('roominfo').innerHTML =
        '<div class="num">' +
        link.code +
        '</div><div class="row"><button id="copy" class="btn">코드 복사</button><small>1 / 2　참가 대기 중</small></div>';
      set('copy', async () => {
        try {
          await navigator.clipboard.writeText(link.code);
          $('copy').textContent = '복사 완료';
        } catch {
          $('copy').textContent = '직접 선택해 복사';
        }
      });
    }
  } catch (e) {
    link.fail(e.message);
  }
}
function begin(s) {
  game = s;
  roundNames = names.slice();
  if (net) roundNames[s.ps[1 - me].c] = me ? '1P' : '2P';
  lastFx = 0;
  rendered = -1;
  cam = s.ps[me].x - 153;
  change('playing');
  music(s.t);
}
function pause() {
  if (!game || page !== 'playing') return;
  if (net && !net.host) net.input(0);
  if (!net) music(0, false);
  shell(
    'pause',
    net ? '온라인 메뉴' : '일시 정지',
    (net ? '<p class="red">온라인에서는 메뉴를 열어도 추격이 계속됩니다.</p>' : '') +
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
  music(game.t);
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
  music(0, false);
  board(row);
  if (writer)
    post(row).catch(() => {
      if ($('note')) $('note').textContent = '이 기기에만 기록됐습니다.';
    });
  let ended = net;
  net = null;
  if (ended) setTimeout(() => ended.close(), 2300);
}
async function board(row = null) {
  let s = game;
  shell(
    row ? 'result' : 'board',
    row ? (row.win ? '서울 생존' : '추격 실패') : '순위표',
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
        (POP - Math.floor(s.loss)).toLocaleString() +
        '명</p>'
      : '') +
      '<table><thead><tr><th>순위</th><th>점수</th><th>기록</th><th>제압</th><th>인원</th><th>결과</th></tr></thead><tbody id="rows"></tbody></table><div class="sub" id="note">온라인 순위 조회 중…</div><div class="row"><button id="back" class="btn">처음으로</button>' +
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
        .join('') ||
      '<tr><td colspan="6" style="text-align:center;padding:3cqw">첫 추격 기록을 기다립니다.</td></tr>';
  }
  draw([]);
  try {
    draw(await globalScores());
    if ($('rows') === el) $('note').textContent = '온라인 + 이 기기　·　익명 순위';
  } catch {
    if ($('rows') === el) $('note').textContent = '오프라인　·　이 기기 기록';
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
  buttons |= k;
  taps |= k;
  if (net && !net.host) net.input(buttons, k);
});
window.addEventListener('keyup', (e) => {
  buttons &= ~controls[e.code];
  if (net && !net.host) net.input(buttons);
});
window.addEventListener('blur', () => {
  buttons = taps = 0;
  if (page === 'playing' && !net) pause();
  if (net && !net.host) net.input(0);
});
document.addEventListener(
  'click',
  (e) => {
    if (e.target.closest('button')) {
      wake();
      fx('click');
    }
  },
  true,
);
$('pauseBtn').innerHTML = icon('pause');
set('pauseBtn', pause);
let before = performance.now(),
  acc = 0,
  nextFrame = 0;
function loop(now) {
  let dt = Math.min(0.15, (now - before) / 1000);
  before = now;
  if (!game) {
    let c = $('weather').getContext('2d');
    c.clearRect(0, 0, 960, 540);
    rain(c, 960, 540, now / 1000, 145);
    if (page === 'setup')
      for (let i = 0; i < 2; i++) {
        g = $('portrait' + i).getContext('2d');
        g.clearRect(0, 0, 68, 68);
        hero({ ...runner(i, 34), face: i ? -1 : 1, y: 60 }, now / 1000);
      }
  } else if ((page === 'playing' || net) && !game.end) {
    acc += dt;
    while (acc >= STEP && !game.end) {
      if (net && !net.host) {
        game.t += STEP;
        move(game, game.ps[1], buttons | taps, STEP, true);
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
        fx(e.type);
        lastFx = e.id;
      }
    if (Math.floor(game.t) !== rendered) {
      rendered = Math.floor(game.t);
      music(game.t);
    }
    scene(game, me, roundNames);
    if (game.end) finish();
  }
  requestAnimationFrame(loop);
}
home();
requestAnimationFrame(loop);
