'use strict';
// Separate room keys under the existing Overcharge Royale rules. No auth secrets.
const cfg = {
  projectId: 'surviv-e36f5',
  databaseURL: 'https://surviv-e36f5-default-rtdb.asia-southeast1.firebasedatabase.app',
};
let db, loading;
function timeout(p, ms = 10000) {
  let id;
  return Promise.race([
    p,
    new Promise((_, bad) => {
      id = setTimeout(() => bad(Error('연결 시간 초과. 인터넷 상태를 확인하세요.')), ms);
    }),
  ]).finally(() => clearTimeout(id));
}
function sdk(name) {
  return new Promise((yes, no) => {
    let el = document.createElement('script');
    el.src = 'https://www.gstatic.com/firebasejs/10.14.1/firebase-' + name + '-compat.js';
    el.onload = yes;
    el.onerror = () => no(Error('Firebase를 불러오지 못했습니다.'));
    document.head.append(el);
  });
}
async function connect() {
  if (db) return db;
  if (!loading)
    loading = (async () => {
      if (!window.firebase) await sdk('app');
      if (!firebase.database) await sdk('database');
      db = firebase.initializeApp(cfg, 'afterdark').database();
      return db;
    })().catch((e) => {
      loading = null;
      throw e;
    });
  return timeout(loading);
}
const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(7)), (n) => chars[n % chars.length]).join('');
// 빈 배열과 객체는 전송 중에 사라지므로 받은 쪽에서 되살린다
function unpack(s) {
  const list = (v) => Object.values(v || {}).filter((q) => q && Number.isFinite(q.x + q.y));
  s.loot = s.loot || {};
  s.events = s.events || [];
  s.shots = list(s.shots).filter((q) => Number.isFinite(q.vx + q.vy + q.a + q.l) && TYPES[q.k]);
  s.pools = list(s.pools);
  s.e.q = [];
  if (!Number.isInteger(s.news)) s.news = 0;
  if (!Number.isFinite(s.zl)) s.zl = 0;
  return s;
}
class Link {
  constructor(host, code, character) {
    this.host = host;
    this.code = code || makeCode();
    this.c = character;
    this.id = makeCode() + makeCode();
    this.off = [];
    this.stopped = false;
    this.other = null;
    this.last = 0;
    this.remote = 0;
    this.edges = 0;
    this.sent = 0;
    this.live = false;
  }
  listen(key, fn) {
    let ref = this.ref.child(key),
      cb = (s) => {
        if (!this.stopped) fn(s.val());
      };
    ref.on('value', cb, () => this.fail('방 접근이 거부됐습니다.'));
    this.off.push(() => ref.off('value', cb));
  }
  async open() {
    let d = await connect();
    if (this.stopped) return;
    this.ref = d.ref('rooms/sad1_' + this.code);
    let slot = this.ref.child('lobby');
    if (this.host) {
      let res = await timeout(
        slot.transaction((x) => (x === null ? { h: this.id, c: this.c } : undefined)),
      );
      if (!res.committed) throw Error('코드가 겹쳤습니다. 다시 만들어 주세요.');
      this.owned = this.ref;
    } else {
      let l = (await timeout(slot.once('value'))).val();
      if (!l || !l.h) throw Error('방을 찾을 수 없습니다. 코드를 확인하세요.');
      let res = await timeout(
        slot.transaction((x) =>
          x === null ? null : x.h === l.h && !x.g ? { ...x, g: this.id } : undefined,
        ),
      );
      if (!res.committed || !res.snapshot.val()) throw Error('이미 두 명이 접속한 방입니다.');
      this.owned = slot.child('g');
      this.c = 1 - l.c;
    }
    if (this.stopped) {
      this.owned.remove();
      return;
    }
    await timeout(this.owned.onDisconnect().remove());
    this.listen('lobby', (l) => {
      if (!l || !l.h || (this.host && l.h !== this.id) || (!this.host && l.g !== this.id))
        return this.fail('방 연결이 종료됐습니다.');
      if (!l.g && this.other) return this.fail('동료가 방을 나갔습니다.');
      if (l.g && !this.other) {
        this.other = this.host ? l.g : l.h;
        this.last = performance.now();
        this.ready([l.c, 1 - l.c]);
      }
    });
    if (this.host)
      this.listen('input', (v) => {
        if (!v || v.i !== this.other) return;
        this.last = performance.now();
        this.remote = (v.b | 0) & 255;
        this.edges |= (v.e | 0) & 255;
      });
    else
      this.listen('frame', (v) => {
        if (!v || v.i !== this.other) return;
        let s = v.s;
        if (
          !s ||
          !Array.isArray(s.ps) ||
          s.ps.length !== 2 ||
          !s.e ||
          !Number.isInteger(s.idx) ||
          !arenas[s.idx] ||
          !Number.isFinite(s.t) ||
          s.t < 0 ||
          !s.ps.every(
            (p) =>
              p &&
              Number.isFinite(p.x) &&
              p.x >= 0 &&
              p.x < TOTAL + 10 &&
              Number.isFinite(p.y) &&
              [0, 1].includes(p.c),
          ) ||
          !Number.isFinite(s.e.x) ||
          !Number.isFinite(s.e.y) ||
          !Number.isFinite(s.e.aim) ||
          !['', 'win', 'lost'].includes(s.end) ||
          (s.events && !Array.isArray(s.events))
        )
          return this.fail('동기화 데이터가 올바르지 않습니다.');
        this.last = performance.now();
        unpack(s);
        this.receive(s);
      });
    this.timer = setInterval(() => {
      if (this.other && performance.now() - this.last > 18000) this.fail('동료의 응답이 없습니다.');
      if (this.other && !this.host) this.input(this.sent, 0, true);
    }, 1300);
  }
  input(b, edge = 0, force = false) {
    if (!this.other || this.stopped || (!force && this.sent === b && !edge)) return;
    this.sent = b;
    this.ref
      .child('input')
      .set({ i: this.id, b, e: edge, n: Date.now() })
      .catch(() => this.fail('입력 전송 실패'));
  }
  frame(s) {
    if (this.stopped || !this.other) return;
    let v = { ...s, e: { ...s.e, q: 0 }, events: s.events.filter((f) => s.t - f.t < 0.56) };
    let compact = JSON.parse(
      JSON.stringify(v, (_, x) => (typeof x === 'number' ? Math.round(x * 1000) / 1000 : x)),
    );
    this.ref
      .child('frame')
      .set({ i: this.id, s: compact })
      .catch(() => this.fail('화면 전송 실패'));
  }
  fail(msg) {
    if (!this.stopped) {
      this.close();
      this.onError(msg);
    }
  }
  close() {
    if (this.stopped) return;
    this.stopped = true;
    clearInterval(this.timer);
    this.off.forEach((f) => f());
    if (this.owned)
      this.owned
        .remove()
        .then(() => this.owned.onDisconnect().cancel())
        .catch(() => {});
  }
}
const scoresPath = 'rooms/sad1_scores_v1/entries';
function clean(v) {
  return (
    v &&
    Number.isSafeInteger(v.score) &&
    v.score >= 0 &&
    v.score <= 9999999 &&
    Number.isInteger(v.kills) &&
    v.kills >= 0 &&
    v.kills <= 50 &&
    [1, 2].includes(v.count) &&
    Number.isInteger(v.time) &&
    v.time >= 0 &&
    v.time < 9999999 &&
    typeof v.id === 'string' &&
    /^[A-Z2-9]{14}$/.test(v.id) &&
    typeof v.win === 'boolean'
  );
}
async function globalScores() {
  let snap = await timeout((await connect()).ref(scoresPath).orderByKey().limitToLast(30).once('value'));
  return Object.values(snap.val() || {}).filter(clean);
}
async function post(v) {
  if (clean(v))
    await timeout(
      (await connect()).ref(scoresPath + '/' + String(v.score).padStart(7, '0') + '_' + v.id).set(v),
    );
}
