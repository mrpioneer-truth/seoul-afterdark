// 서울잔향 괴물·앵커 렌더러. 거리장(SDF) 조각에 조명을 주어 투명 배경 RGBA로 출력한다.
//   gcc -O3 -march=native -ffast-math -fopenmp tools/render.c -lm -o render
//   render <모델> <프레임> <동작> <값> <폭> <높이> <배율> > raw
// 좌표: x=정면, y=위, z=카메라 쪽. 원점은 두 발 사이 지면.
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef struct { float x, y, z; } v3;
#define V(a, b, c) ((v3){(a), (b), (c)})
static inline v3 add(v3 a, v3 b) { return V(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline v3 sub(v3 a, v3 b) { return V(a.x - b.x, a.y - b.y, a.z - b.z); }
static inline v3 mul(v3 a, float k) { return V(a.x * k, a.y * k, a.z * k); }
static inline v3 had(v3 a, v3 b) { return V(a.x * b.x, a.y * b.y, a.z * b.z); }
static inline float dot(v3 a, v3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline float len(v3 a) { return sqrtf(dot(a, a)); }
static inline v3 nrm(v3 a) { return mul(a, 1 / (len(a) + 1e-6f)); }
static inline v3 cross(v3 a, v3 b) { return V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
static inline v3 mix3(v3 a, v3 b, float k) { return add(mul(a, 1 - k), mul(b, k)); }
static inline float cl(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float ss(float a, float b, float x) { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
static inline float mixf(float a, float b, float k) { return a + (b - a) * k; }
static inline float mn(float a, float b) { return a < b ? a : b; }
static inline float mx(float a, float b) { return a > b ? a : b; }
static inline float smin(float a, float b, float k) { float h = mx(k - fabsf(a - b), 0) / k; return mn(a, b) - h * h * k * .25f; }
static inline float smax(float a, float b, float k) { return -smin(-a, -b, k); }
// z축 회전(정면-위 평면): 양수면 고개를 든다
static inline v3 rz(v3 p, v3 c, float a) { float s = sinf(-a), k = cosf(-a); p = sub(p, c); return add(c, V(p.x * k - p.y * s, p.x * s + p.y * k, p.z)); }
static inline v3 rx(v3 p, v3 c, float a) { float s = sinf(-a), k = cosf(-a); p = sub(p, c); return add(c, V(p.x, p.y * k - p.z * s, p.y * s + p.z * k)); }
static inline v3 ry(v3 p, v3 c, float a) { float s = sinf(-a), k = cosf(-a); p = sub(p, c); return add(c, V(p.x * k + p.z * s, p.y, -p.x * s + p.z * k)); }
static inline float h3(int x, int y, int z) { unsigned h = x * 374761393u + y * 668265263u + z * 2147483647u; h = (h ^ (h >> 13)) * 1274126177u; return ((h ^ (h >> 16)) & 0xffffff) / 16777216.f; }
static float noise(v3 p) {
  int x = floorf(p.x), y = floorf(p.y), z = floorf(p.z);
  float a = p.x - x, b = p.y - y, c = p.z - z;
  a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c);
#define N(i, j, k) h3(x + i, y + j, z + k)
  return mixf(mixf(mixf(N(0,0,0), N(1,0,0), a), mixf(N(0,1,0), N(1,1,0), a), b), mixf(mixf(N(0,0,1), N(1,0,1), a), mixf(N(0,1,1), N(1,1,1), a), b), c);
}
static float fbm(v3 p) { return noise(p) * .55f + noise(mul(p, 2.1f)) * .3f + noise(mul(p, 4.3f)) * .15f; }
static float ridge(v3 p) { return 1 - fabsf(2 * noise(p) - 1); }
// 보로노이: 셀 경계까지의 거리, 셀 번호
static float cell(v3 p, float *id) {
  int X = floorf(p.x), Y = floorf(p.y), Z = floorf(p.z); float a = 9, b = 9, q = 0;
  for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) for (int k = -1; k < 2; k++) {
    int x = X + i, y = Y + j, z = Z + k;
    v3 c = V(x + h3(x, y, z), y + h3(x + 91, y, z), z + h3(x, y + 57, z));
    float d = len(sub(p, c));
    if (d < a) { b = a; a = d; q = h3(x, y, z + 33); } else if (d < b) b = d;
  }
  if (id) *id = q;
  return b - a;
}
static inline float sph(v3 p, v3 c, float r) { return len(sub(p, c)) - r; }
static inline float ell(v3 p, v3 c, v3 r) {
  v3 q = sub(p, c); float a = len(V(q.x / r.x, q.y / r.y, q.z / r.z)), b = len(V(q.x / (r.x * r.x), q.y / (r.y * r.y), q.z / (r.z * r.z)));
  return a * (a - 1) / (b + 1e-5f);
}
static inline float rc(v3 p, v3 a, v3 b, float r, float q) { v3 u = sub(p, a), w = sub(b, a); float h = cl(dot(u, w) / dot(w, w), 0, 1); return len(sub(u, mul(w, h))) - mixf(r, q, h); }
static inline float box(v3 p, v3 c, v3 b, float r) { v3 q = V(fabsf(p.x - c.x) - b.x, fabsf(p.y - c.y) - b.y, fabsf(p.z - c.z) - b.z); return len(V(mx(q.x, 0), mx(q.y, 0), mx(q.z, 0))) + mn(mx(q.x, mx(q.y, q.z)), 0) - r; }
// 납작한 칼날: 폭 w, 두께 t, 끝으로 갈수록 가늘다
static float blade(v3 p, v3 a, v3 b, v3 side, float w, float t) {
  v3 d = sub(b, a); float L = len(d); d = mul(d, 1 / L); side = nrm(sub(side, mul(d, dot(side, d)))); v3 o = cross(d, side), u = sub(p, a);
  float h = dot(u, d), k = cl(1 - h / L, 0, 1); k = sqrtf(k);
  float e = fabsf(dot(u, side)) / w + fabsf(dot(u, o)) / t;
  return mx((e - k) * t * .8f, mx(-h, h - L));
}
static float crystal(v3 p, v3 b, v3 dir, float L, float r) {
  dir = nrm(dir); v3 u = sub(p, b); float h = dot(u, dir); u = sub(u, mul(dir, h));
  v3 e = nrm(cross(dir, V(.31f, .2f, .93f))), f = cross(dir, e); float x = dot(u, e), y = dot(u, f);
  float q = mx(fabsf(x), mx(fabsf(x * .5f + y * .866f), fabsf(x * .5f - y * .866f)));
  return mx((q - r * mn(1, (L - h) / (L * .42f))) * .75f, -h - 2);
}
static int Z, STAGE; static float T, A, TH, W; // 모델, 앵커 단계 / 걸음 위상, 입 벌림, 몸 내밀기, 부가값
static float D; static int M;
#pragma omp threadprivate(D, M)
static inline void U(float d, int m) { if (d < D) { D = d; M = m; } }
enum { BONE = 1, CRYS, DARK, GLOW, ROCK, CRACK, STONE, FUR, CLAW, CHROME, JOINT, WHALE, HIDE, PINE, METAL, BEACON, EYE, SKIN, HAIR, SUIT, SHIRT, TIE, DESK, FLESH, MOUTH };

static void amdtal(v3 p) { // 암드탈: 분홍 수정이 자란 사슴 두개골
  p.y -= 5 * sinf(T); p = rz(p, V(0, 60, 0), .10f * sinf(T + 1) + TH * -.22f); p.x -= TH * 6;
  v3 s = V(p.x, p.y, fabsf(p.z));
  float d = smin(ell(p, V(-2, 66, 0), V(15, 13, 11)), rc(p, V(8, 62, 0), V(34, 50, 0), 8.5f, 4.6f), 7);
  d = smin(d, rc(s, V(4, 70, 8), V(17, 64, 8.5f), 3, 2.4f), 3);
  d = smax(d, -ell(s, V(9, 65, 10), V(6, 5.4f, 6)), 1.6f);
  d = smax(d, -ell(s, V(34, 53.5f, 2.6f), V(5, 2.3f, 1.8f)), 1);
  d = smax(d, -ell(s, V(-7, 60, 11), V(5, 4, 4)), 2);
  if (d < 3) d += (fbm(mul(p, .23f)) - .5f) * 1.5f + mx(0, ridge(mul(p, .16f)) - .93f) * 9;
  v3 j = rz(p, V(-2, 57, 0), -.12f - A * .72f); v3 js = V(j.x, j.y, fabsf(j.z));
  float w = smin(rc(js, V(-3, 56, 7.5f), V(12, 47, 5.5f), 2.6f, 2.6f), rc(js, V(12, 47, 5.5f), V(31, 44, 1.5f), 2.6f, 2.2f), 2);
  for (int i = 0; i < 6; i++) {
    float x = 13 + i * 3.6f;
    d = mn(d, rc(s, V(x, 57.5f - i * 1.7f, 5.4f - i * .6f), V(x + .5f, 51.6f - i * 1.5f, 5 - i * .6f), 1.25f, .5f));
    w = mn(w, rc(js, V(x, 47.8f - i * .6f, 5 - i * .6f), V(x + .3f, 52 - i * .7f, 5 - i * .6f), 1.15f, .45f));
  }
  U(d, BONE); U(w, BONE);
  U(sph(s, V(8, 65, 5.2f), 2.6f + A * .9f), GLOW);
  if (A > .1f) U(ell(p, V(6, 54, 0), V(8 * A, 3.5f * A, 4)), GLOW);
  static const float C[11][8] = {{-4,76,3,-.25f,1,.3f,30,4},{2,77,-3,.25f,1,-.2f,23,3.4f},{-10,73,2,-.8f,.9f,.2f,27,3.6f},{-13,68,-2,-1.2f,.45f,-.1f,20,3.2f},{6,75,4,.7f,.9f,.5f,13,2.4f},{-7,75,-6,-.4f,.9f,-.8f,19,3},{-13,63,5,-1,.05f,.6f,12,2.4f},{-2,76,7,-.1f,.8f,.9f,15,2.4f},{-10,76,6,-.55f,1,.6f,14,2.2f},{-16,60,0,-1,-.4f,0,11,2.2f},{12,71,1,1,.9f,0,8,1.8f}};
  for (int i = 0; i < 11; i++) U(crystal(p, V(C[i][0], C[i][1], C[i][2]), V(C[i][3], C[i][4], C[i][5]), C[i][6] * (1 + .12f * A), C[i][7]), CRYS);
  // 척추와 늘어진 팔뼈
  v3 a = V(-12, 58, 0);
  for (int i = 0; i < 11; i++) {
    float k = i / 10.f; v3 b = V(-12 - 22 * k - 13 * k * k + 6 * sinf(T - k * 3) * k, 58 - 36 * k + 9 * k * k, 4 * sinf(T * 1 + k * 4) * k);
    float r = 3.6f - 2.2f * k; U(ell(p, b, V(r, r * .8f, r)), BONE);
    U(rc(p, b, add(b, V(-3.5f + k, 4.2f * (1 - k * .5f), 0)), 1.1f, .5f), BONE);
    if (i > 0 && i < 6) { v3 q = V(p.x, p.y, fabsf(p.z)); float R = 9 - i; v3 m = add(b, V(3.5f, -4, R)); U(rc(q, b, m, 1.1f, .9f), BONE); U(rc(q, m, add(b, V(7, -10, R * .55f)), .9f, .35f), BONE); }
    a = b;
  }
  for (int i = -1; i < 2; i += 2) {
    float w1 = sinf(T + i * 1.2f); v3 S = V(-10, 53, 8 * i), E = V(-9 + 4 * w1 + TH * 8, 36, 12 * i), H = V(-2 + 7 * w1 + TH * 18, 21 + 2 * w1 + TH * 9, 13 * i);
    U(rc(p, S, E, 1.9f, 1.3f), BONE); U(sph(p, E, 2.4f), BONE); U(rc(p, E, H, 1.4f, 1), BONE); U(sph(p, H, 2), BONE);
    for (int k = 0; k < 4; k++) { v3 F = add(H, V(-2 + k * 2.6f, -7 + k * .9f, (k - 1.5f) * 1.6f)); U(rc(p, H, F, .95f, .7f), BONE); U(rc(p, F, add(F, V(2, -5, 0)), .75f, .25f), BONE); }
  }
}
static float strata(v3 p) { float id; float c = cell(V(p.x * .062f, p.y * .085f, p.z * .062f), &id); float s = p.y * .33f + 2.2f * noise(mul(p, .045f)); s = s - floorf(s);
  return -(1 - ss(0, .10f, c)) * 2.6f + (id - .5f) * 3.6f + (s < .16f ? -.8f : 0) + (noise(mul(p, .42f)) - .5f) * 1.5f; }
static void aremoto(v3 p) { // 아레모토: 갈라진 사암 코끼리
  float b = 1.6f * sinf(T * 2); v3 q = p; q.y -= b; q.x -= TH * 7;
  q = rz(q, V(-28, 30, 0), TH < 0 ? -TH * .12f : -TH * .06f);
  v3 s = V(q.x, q.y, fabsf(q.z));
  float d = smin(ell(q, V(-20, 66, 0), V(40, 31, 27)), ell(q, V(8, 70, 0), V(27, 30, 25)), 14);
  d = smin(d, ell(q, V(-50, 55, 0), V(18, 24, 21)), 10);
  v3 h = rz(q, V(26, 76, 0), .13f * sinf(T) + mx(0, -TH) * .30f + A * .12f); v3 hs = V(h.x, h.y, fabsf(h.z));
  float hd = smin(ell(h, V(39, 80, 0), V(19, 21, 17)), ell(h, V(35, 95, 0), V(13, 9, 12)), 8);
  d = smin(d, hd, 9);
  // 코: 평소엔 늘어지고, 공격할 때 앞으로 들어 올린다
  v3 a = V(52, 76, 0); float L = 0;
  for (int i = 1; i <= 9; i++) {
    float k = i / 9.f, an = mixf(-1.15f - .75f * k + 1.5f * k * k * k + .16f * sinf(T - k * 2), .55f - .55f * k + .45f * sinf(k * 3.1f) * (TH < 0 ? 1.8f : .5f), ss(0, .8f, A));
    v3 n = add(a, V(cosf(an) * 7.6f, sinf(an) * 7.6f, 0)); d = smin(d, rc(h, a, n, 9.2f - 6 * (k - .11f), 9.2f - 6 * k), 2.6f); L = k; a = n;
  }
  (void)L;
  for (int i = 0; i < 4; i++) {
    float ph = T + (i % 2 ? 3.14159f : 0) + (i > 1 ? 1.57f : 0), x = (i > 1 ? 16 : -42) + 8 * cosf(ph), l = mx(0, sinf(ph)) * 7; float z = i % 2 ? 15 : -15;
    v3 H = V(i > 1 ? 14 : -40, 50, z), K = V((x + H.x) * .5f + (i > 1 ? -2 : 3), 27 + l * .6f, z), F = V(x, 7 + l, z);
    v3 pp = V(p.x - TH * 3, p.y, p.z);
    d = smin(d, smin(rc(pp, H, K, 15, 11), rc(pp, K, F, 11, 11.5f), 4), 5);
    d = mx(d, -(pp.y - 0));
  }
  if (d < 6) d += strata(p) * (hd < 12 ? .55f : 1);
  U(d * .8f, ROCK);
  // 귀: 바깥으로 벌어진 얇은 석판
  float sl = .62f + .20f * sinf(T * 2) + .35f * A, ex = (hs.x - 15) / 18, ey = (hs.y - 73) / 24;
  float ear = smax(fabsf(hs.z - (17 + (33 - hs.x) * sl)) * .72f - 1.5f, (sqrtf(ex * ex + ey * ey) - 1) * 17, 2);
  if (ear < 5) ear += (noise(mul(hs, .24f)) - .5f) * 2.2f + (ridge(V(hs.x * .1f, hs.y * .1f, 4)) - .5f) * 1.6f + (noise(V(atan2f(ey, ex) * 3, 2, 2)) - .5f) * 5 * ss(.6f, 1, sqrtf(ex * ex + ey * ey));
  U(ear * .7f, ROCK);
  float tk = smin(rc(hs, V(47, 66, 9), V(63, 53, 14), 3.8f, 3), rc(hs, V(63, 53, 14), V(82, 62, 13), 3, .7f), 2); U(tk, BONE);
  for (int i = 0; i < 9; i++) { float x = -58 + i * 9.5f, y = 78 + 17 * sinf(i * .36f + .25f), r = 5 + 5 * h3(i, 3, 1); U(crystal(q, V(x, y - 4, (h3(i, 1, 9) - .5f) * 12), V(-.35f, 1, (h3(i, 7, 2) - .5f) * .8f), 11 + r * 1.5f, r), ROCK); }
  U(sph(hs, V(51, 83, 14.2f), 2.1f), GLOW);
  if (A > .3f) U(sph(h, a, 2.8f * A), GLOW);
}
static void nore(v3 p) { // 노어: 얼굴이 뚜껑처럼 열리는 외투 석상
  float sway = .035f * sinf(T); v3 q = rz(p, V(0, 0, 0), -.05f + sway - TH * .10f); q.x -= TH * 4;
  float an = atan2f(q.z, q.x), k = cl(q.y / 122, 0, 1);
  float r = mixf(30, 17, powf(k, .75f)); if (q.y > 104) r *= sqrtf(mx(.02f, 1 - powf((q.y - 104) / 19, 2)));
  float fold = sinf(an * 9 + 2.4f * noise(V(q.y * .02f, an, 1)) + .5f * sinf(T + q.y * .05f)) * 2.6f * (1 - k * .82f) + sinf(an * 17 + q.y * .03f) * .9f * (1 - k * .8f);
  float w = len(V(q.x * 1.12f + 2 * k, 0, q.z * .80f));
  float d = mx((w - r - fold) * .62f, mx(-q.y, q.y - 123));
  d = smax(d, -(len(V((q.x - 34) * .9f, 0, q.z * 1.7f)) - 14 + k * 17), 3); // 앞섶
  v3 s = V(q.x, q.y, fabsf(q.z));
  float up = ss(0, 1, A);
  v3 E = V(-3 + 20 * up, 74 + 6 * up, 29), H = V(4 + 42 * up, 47 + 41 * up + 2 * sinf(T), 26);
  float arm = smin(rc(s, V(-3, 107, 18), E, 10, 8.4f), rc(s, E, H, 8.6f, 9.5f + 2.5f * up), 5);
  arm += sinf(dot(s, V(.2f, .75f, .3f)) * .9f) * .5f; d = smin(d, arm, 5);
  v3 hd = add(H, mul(nrm(sub(H, E)), 11)); float hand = rc(s, H, hd, 4.5f, 3.6f);
  for (int i = 0; i < 4; i++) { v3 f = add(hd, V(1 + 4 * up, -6 + 5 * up + (i - 1.5f) * 2.2f * up, (i - 1.5f) * 2)); hand = smin(hand, rc(s, hd, f, 1.5f, .8f), 1); }
  // 옷깃과 목, 머리
  float col = mx(fabsf(len(V(q.x + 2, 0, q.z * .9f)) - (11.5f + (q.y - 112) * .25f)) - 1.4f, fabsf(q.y - 118) - 7); col = mx(col, q.x - 8 + (q.y - 112) * .5f);
  d = smin(d, col, 2); d = smin(d, rc(q, V(-2, 112, 0), V(1, 128, 0), 7, 6), 3);
  float cut = .30f; // 입이 갈라지는 면
  v3 c = V(3, 137, 0), hin = V(-6, 134.5f, 0);
  v3 l = q, u = rz(q, hin, A * 1.12f); 
  float hl = ell(l, c, V(11.8f, 15, 10.6f)); hl = smax(hl, (l.y - 134.5f) + (l.x - 3) * cut * .4f, .8f); hl = smax(hl, -ell(l, V(4, 135, 0), V(8.5f, 6, 7.6f)), .8f);
  float hu = ell(u, c, V(11.8f, 15, 10.6f)); hu = smin(hu, ell(u, V(13, 137, 0), V(3, 4.6f, 2)), 2); hu = smax(hu, -(ell(V(u.x, u.y, fabsf(u.z)), V(12.5f, 141, 4.6f), V(4, 2.4f, 3.2f))), 1.6f);
  hu = smax(hu, -((u.y - 134.7f) + (u.x - 3) * cut * .4f), .8f); hu = smax(hu, -ell(u, V(4, 134.5f, 0), V(8.5f, 7, 7.6f)), .8f);
  d = mn(smin(d, hl, 1), mn(hu, hand));
  if (d < 4) { d += (fbm(mul(p, .16f)) - .5f) * 1.8f; float f = cell(mul(q, .05f), 0); d += (1 - ss(0, .035f, f)) * 1.1f; }
  U(d * .85f, STONE);
  if (A > .05f) {
    U(ell(q, V(2, 134.5f, 0), V(7.5f, 5 + A, 6.5f)), GLOW);
    for (int i = 0; i < 9; i++) { float t = -1.35f + i * .34f; v3 b = V(3 + 9.4f * cosf(t), 133.2f, 8.2f * sinf(t)); U(rc(l, b, add(b, V(-1, 4.2f, 0)), 1.1f, .3f), BONE); v3 g = V(b.x, 135.4f, b.z); U(rc(u, g, add(g, V(-1, -4.4f, 0)), 1.1f, .3f), BONE); }
  }
}
static void laudrn(v3 p) { // 라우드른: 등이 타오르는 곰
  float b = 2 * sinf(T * 2 + .6f); v3 q = p; q.y -= b; q.x -= TH * 9; q = rz(q, V(-34, 34, 0), TH < 0 ? -TH * .30f : .02f - TH * .05f);
  float d = smin(ell(q, V(-24, 48, 0), V(32, 26, 23)), ell(q, V(14, 56, 0), V(25, 26, 22)), 12);
  d = smin(d, ell(q, V(2, 72, 0), V(20, 13, 14)), 9);
  v3 h = rz(q, V(32, 54, 0), .10f * sinf(T + .5f) + (TH < 0 ? .35f * -TH : -.02f) - .04f); v3 hs = V(h.x, h.y, fabsf(h.z));
  d = smin(d, rc(h, V(26, 58, 0), V(44, 52, 0), 18, 14), 7);
  float hd = smin(ell(h, V(50, 53, 0), V(15.5f, 14, 13)), rc(h, V(60, 50, 0), V(74, 46.5f, 0), 7.4f, 5.2f), 5);
  hd = smin(hd, rc(hs, V(52, 62, 5), V(63, 56, 5.5f), 3.4f, 2.2f), 3);
  hd = mn(hd, ell(hs, V(43, 66, 9.5f), V(4, 5.5f, 5)));
  v3 j = rz(h, V(52, 46, 0), -.06f - A * .62f), js = V(j.x, j.y, fabsf(j.z));
  float jw = smin(rc(js, V(50, 44, 7), V(62, 39.5f, 5), 4, 3.4f), rc(js, V(62, 39.5f, 4), V(72, 39.5f, 1), 3.4f, 2.6f), 3);
  float mouth = ell(rz(h, V(52, 46, 0), -A * .30f), V(66, 42.5f, 0), V(14, 1 + 4.2f * A, 5));
  hd = smax(hd, -mouth, 1.2f);
  float body = d; d = smin(d, hd, 4); d = smin(d, jw, 2.5f);
  for (int i = 0; i < 4; i++) {
    int f = i > 1; float ph = T + (i % 2 ? 3.14159f : 0) + (f ? 1.2f : 0), c = cosf(ph), l = mx(0, sinf(ph)) * 9; float z = i % 2 ? 13 : -13;
    float raise = f && TH < 0 ? -TH * 12 : 0;
    v3 S = V(f ? 19 : -36, 44, z), F = V((f ? 25 : -33) + 13 * c, 6 + l + raise, z), K = V((S.x + F.x) * .5f + (f ? -5 : 7), 24 + l * .5f + raise, z), pp = V(p.x - TH * 6, p.y, p.z);
    d = smin(d, smin(rc(pp, S, K, 14, 10), rc(pp, K, F, 9.6f, 7.4f), 5), 7);
    d = smin(d, ell(pp, V(F.x + 5, F.y - 1, z), V(10.5f, 5.5f, 8)), 3);
    for (int k = -1; k < 3; k++) { v3 t = V(F.x + 12.5f, F.y, z - 2 + k * 4.2f); U(rc(pp, t, add(t, V(6.5f, -5, 0)), 1.7f, .35f), CLAW); }
  }
  d = smin(d, sph(q, V(-57, 50, 0), 6), 4);
  if (d < 9) { // 결을 따라 흐르는 털
    v3 f = V(p.x * .16f + p.y * .10f, p.y * .13f - p.x * .05f, p.z * .22f); float n = noise(mul(f, 1.0f)) * .4f + noise(mul(f, 2.6f)) * .4f + noise(mul(f, 5.5f)) * .2f;
    float m = hd < 3 ? .35f : 1; d -= (n - .38f) * 8.5f * m; d -= powf(ridge(V(f.x * 1.3f + 9, f.y * 1.3f, f.z * 1.3f)), 5) * 3.2f * m * ss(40, 66, p.y); }
  (void)body; U(d * .62f, FUR);
  U(sph(hs, V(61.4f, 55.4f, 7.2f), 1.9f), GLOW); U(ell(h, V(79.5f, 48.6f, 0), V(2.6f, 2.4f, 3.4f)), DARK);
  if (A > .1f) U(ell(h, V(58, 43.5f - 2 * A, 0), V(9, 4.2f * A, 5)), GLOW);
  for (int i = 0; i < 5; i++) { v3 t = V(63 + i * 3.6f, 44.6f - i * .4f, 5.6f - i * .75f); U(rc(hs, t, add(t, V(.3f, i == 3 ? -7 : -3.8f, 0)), 1.35f, .3f), BONE); v3 g = V(60 + i * 3.2f, 41.6f, 5.2f - i * .8f); U(rc(js, g, add(g, V(.3f, i == 3 ? 6 : 3.4f, 0)), 1.2f, .3f), BONE); }
}
static void thread(v3 p) { // 스레드: 얼굴 없는 은빛 몸과 네 자루의 칼날 다리
  float b = 2.4f * sinf(T * 2); v3 q = p; q.y -= b; q.x -= TH * 8; q = rz(q, V(0, 74, 0), .04f * sinf(T) - TH * .13f); v3 s = V(q.x, q.y, fabsf(q.z));
  float d = smin(ell(q, V(-8, 82, 0), V(15, 10, 11)), ell(q, V(-25, 86, 0), V(15, 11, 9.5f)), 5);
  d = smin(d, rc(q, V(1, 84, 0), V(14, 101, 0), 6.4f, 4), 5);
  for (int i = 0; i < 5; i++) d = smin(d, rc(s, V(-31 + i * 7, 94 - abs(i - 2) * .6f, 0), V(-27 + i * 7, 80, 10.5f), 2.1f, 1.5f), 1.1f);
  d = smin(d, rc(q, V(-36, 88, 0), V(-55, 101 + 3 * sinf(T), 0), 4.5f, .5f), 4);
  U(d, CHROME);
  v3 h = rz(q, V(12, 100, 0), -.40f + .06f * sinf(T + 2) + (TH < 0 ? -.34f * TH : 0)); // 달걀 머리
  h = ry(h, V(17, 0, 0), -.95f * ss(0, .5f, A)); float e = ell(h, V(17, 117, 0), V(13.2f, 21, 12.6f));
  if (A > .02f) { // 세로 이음매가 벌어진다
    float g = len(V(0, (h.y - 114) * .52f, h.z * 1.25f)) - 8.6f * A; g = mx(g, -(h.x - 13)); e = smax(e, -g, 1.4f);
    U(ell(h, V(17, 114, 0), V(10.4f, 14 * A + 1, 8 * A + 1)), GLOW);
    for (int i = 0; i < 7; i++) { float y = 104 + i * 3.4f, w = sqrtf(mx(0, 1 - powf((y - 114) / 13.5f, 2))) * 6.2f * A; v3 t = V(28.2f - fabsf(y - 116) * .12f, y, w); U(rc(V(h.x, h.y, fabsf(h.z)), t, V(t.x + 1.5f, y - 1, w * .25f), 1, .25f), CHROME); }
  }
  U(e, CHROME);
  static const float L[4][5] = {{8,86,1,0,58},{-19,86,1,2.2f,-56},{6,86,-1,3.6f,34},{-21,86,-1,5.4f,-34}};
  for (int i = 0; i < 4; i++) {
    int f = i % 2 == 0; float ph = T + L[i][3], sd = L[i][2], c = cosf(ph), l = mx(0, sinf(ph)) * 13; float at = f ? A * (i ? .75f : 1) : 0;
    v3 S = V(L[i][0], L[i][1], 9 * sd), K = V(L[i][4] * .56f + 5 * c, 107 + l * .5f, 21 * sd), F = V(L[i][4] + 12 * c, l, 27 * sd);
    float th = TH < 0 ? -TH : 0; K = mix3(K, V(sd > 0 ? 40 - 6 * th : 30 - 30 * th, sd > 0 ? 88 + 6 * th : 122 + 14 * th, 24 * sd), at); F = mix3(F, sd > 0 ? V(96 - 14 * th, 66 + 50 * th, 16) : V(92 - 66 * th, 104 + 58 * th, -14), at);
    U(rc(q, S, K, 4.2f, 2.7f), CHROME); U(sph(q, K, 4.6f), JOINT); U(sph(q, S, 5.4f), JOINT);
    v3 pp = at > .02f ? q : V(p.x, p.y, p.z); v3 KK = at > .02f ? K : V(K.x + TH * 8, K.y + b, K.z);
    U(blade(pp, add(KK, mul(nrm(sub(KK, F)), 7)), F, V(1, .3f, 0), 5.6f, 2.4f), CHROME);
  }
}
static void whale(v3 p) { // 태이메발라스: 뼈와 별이 비치는 고래
  v3 q = p; float wv = 7 * sinf(T - p.x * .021f) * ss(60, -110, p.x) ; q.y -= 58 + wv + 3 * sinf(T); q = rz(q, V(0, 0, 0), .06f - TH * .13f); q.x -= TH * 6; v3 s = V(q.x, q.y, fabsf(q.z));
  float d = smin(ell(q, V(34, 1, 0), V(54, 21, 20)), rc(q, V(10, 2, 0), V(-78, 7, 0), 20, 4.6f), 12);
  d = smin(d, ell(q, V(66, 3, 0), V(30, 12, 13.5f)), 9);
  v3 j = rz(q, V(38, -5, 0), -A * .50f); float jw = smin(ell(j, V(60, -7, 0), V(35, 9.5f, 14.5f)), ell(j, V(38, -9, 0), V(24, 11, 15)), 6);
  float in = ell(rz(q, V(38, -5, 0), -A * .25f), V(68, -4, 0), V(32, 1 + 9.5f * A, 11)); d = smax(d, -in, 1.5f); jw = smax(jw, -in, 1.5f);
  float pl = sinf(atan2f(j.z, -(j.y + 2)) * 13); if (j.y < -5) jw += (pl > 0 ? .9f : 0) * ss(-4, -9, j.y);
  d = smin(d, jw, A > .1f ? 1.2f : 3);
  // 지느러미
  float fl = .35f * sinf(T + .7f); v3 f = rx(s, V(26, -10, 15), -.42f - fl); v3 fa = V(24, -10, 14), fb = V(8 - TH * 8, -27, 37), fc = V(-26 - TH * 6, -46, 50);
  float fn = smin(rc(f, fa, fb, 7.6f, 6.4f), rc(f, fb, fc, 6.4f, 1.4f), 4); d = smin(d, fn, 4);
  d = smin(d, blade(q, V(-34, 14, 0), V(-50, 30, 0), V(1, .3f, 0), 8, 2.4f), 4);
  v3 tq = V(q.x, q.y - 7, fabsf(q.z)); tq = rz(tq, V(-76, 0, 0), .55f * cosf(T + 1.9f) + .25f);
  float tail = smin(blade(tq, V(-74, 0, 0), V(-108, 9, 40), V(1, 0, .4f), 15, 3), rc(tq, V(-70, 0, 0), V(-84, 0, 3), 4.8f, 2.4f), 5); d = smin(d, tail, 5);
  if (d < 3) d += (noise(mul(q, .35f)) - .5f) * .6f - mx(0, noise(V(q.x * .55f, q.y * .55f, q.z * .55f)) - .8f) * 5 * ss(42, 70, q.x);
  U(d * .75f, WHALE);
  U(sph(s, V(44, .5f, 17.6f), 2), GLOW);
  if (A > .1f) U(ell(q, V(50, -8, 0), V(26, 8 * A, 11)), GLOW);
}
static float slope(float x) { // 등에 얹힌 남산 능선
  return 70 + 62 * expf(-powf((x + 26) / 33, 2)) + 24 * expf(-powf((x - 22) / 19, 2)) + 19 * expf(-powf((x + 76) / 24, 2)) - .17f * fabsf(x + 20);
}
static void zikuma(v3 p) { // 지쿠마: 남산을 등에 지고 움직이는 산
  float b = 1.4f * sinf(T * 2); v3 q = p; q.y -= b; q.x -= TH * 6; v3 s = V(q.x, q.y, fabsf(q.z));
  float d = smin(ell(q, V(-24, 52, 0), V(74, 32, 40)), ell(q, V(34, 55, 0), V(34, 31, 34)), 14);
  float w = 40 * sqrtf(mx(.01f, 1 - powf((q.x + 24) / 96, 2)));
  float top = slope(q.x) - fabsf(q.z) * 1.25f - 0; float m = mx((q.y - top) * .5f, mx(fabsf(q.z) - w, mx(46 - q.y, fabsf(q.x + 24) - 96)));
  float id; if (m < 12) { float c = cell(V(q.x * .05f, q.y * .035f, q.z * .05f), &id); m += (id - .5f) * 8 - (1 - ss(0, .12f, c)) * 3 + (fbm(mul(q, .13f)) - .5f) * 6; }
  d = smin(d, m, 6);
  // 꼬리
  v3 a = V(-88, 50, 0); for (int i = 1; i < 7; i++) { float k = i / 6.f; v3 n = V(-88 - 62 * k, 50 - 34 * k + 6 * sinf(T - k * 3), 16 * sinf(T * 1 - k * 2.5f) * k); d = smin(d, rc(q, a, n, 21 - 17 * (k - .17f), 21 - 17 * k), 6); a = n; }
  // 목과 머리
  v3 h = rz(q, V(60, 62, 0), .06f * sinf(T + 1) + (TH < 0 ? -.26f * TH : -.06f * TH)); v3 hs = V(h.x, h.y, fabsf(h.z));
  d = smin(d, smin(rc(q, V(48, 62, 0), V(76, 74, 0), 27, 20), rc(h, V(74, 73, 0), V(94, 76, 0), 20, 17), 6), 9);
  float hd = smin(ell(h, V(104, 78, 0), V(24, 16, 17)), rc(h, V(118, 75, 0), V(144, 68, 0), 11.5f, 7.5f), 7);
  hd = smin(hd, rc(hs, V(98, 92, 8), V(124, 84, 9), 5, 3), 4);
  v3 j = rz(h, V(98, 66, 0), -.04f - A * .50f), js = V(j.x, j.y, fabsf(j.z));
  float jw = smin(rc(js, V(98, 62, 10), V(120, 57, 7), 8, 6), rc(js, V(120, 57, 6), V(142, 57.5f, 2), 6, 4), 5);
  float in = ell(rz(h, V(98, 66, 0), -A * .25f), V(128, 62.5f, 0), V(26, .8f + 7 * A, 9)); hd = smax(hd, -in, 2);
  d = smin(d, hd, 5); d = smin(d, jw, 3);
  for (int i = 0; i < 4; i++) {
    int f = i > 1; float ph = T + (i % 2 ? 3.14159f : 0) + (f ? 1.57f : 0), x = (f ? 48 : -58) + 9 * cosf(ph), l = mx(0, sinf(ph)) * 8; float z = i % 2 ? 31 : -31;
    v3 S = V(f ? 40 : -56, 46, z * .8f), F = V(x, 9 + l, z), K = V((S.x + x) * .5f + (f ? -6 : 8), 28 + l * .4f, z * 1.12f), pp = V(p.x - TH * 2, p.y, p.z);
    d = smin(d, smin(rc(pp, S, K, 20, 15), rc(pp, K, F, 15, 12), 6), 7); d = smin(d, ell(pp, V(x + 6, 6 + l, z), V(17, 7, 13)), 4);
    for (int k = -1; k < 3; k++) { v3 t = V(x + 19, 6 + l, z - 3 + k * 6); U(rc(pp, t, add(t, V(9, -5, 0)), 3, .5f), CLAW); }
  }
  if (d < 6 && m > 3) { float c = cell(mul(q, .16f), 0); d += -(1 - ss(0, .16f, c)) * 1.5f + (fbm(mul(q, .1f)) - .5f) * 4; }
  U(d * .62f, HIDE);
  // 턱과 뺨의 바위 가시
  for (int i = 0; i < 5; i++) { U(crystal(hs, V(92 + i * 5, 86 + i * .4f - i * i * .3f, 11 - i), V(-1, .55f, .5f), 17 - i * 2.4f, 4 - i * .45f), ROCK); U(crystal(js, V(100 + i * 8, 53, 8 - i), V(-.4f, -1, .3f), 10 - i, 2.8f - i * .2f), ROCK); }
  for (int i = 0; i < 4; i++) U(sph(hs, V(116 + i * 5.5f - (i & 1) * 2, 82.5f - i * 2.2f + (i & 1) * 3.4f, 11.8f - i * .9f), 2.5f - i * .3f), GLOW);
  if (A > .1f) U(ell(h, V(116, 63 - 2 * A, 0), V(20, 7 * A, 9)), GLOW);
  for (int i = 0; i < 9; i++) { float x = 112 + i * 3.9f, L = (i % 3 == 1 ? 9 : 5.5f); v3 t = V(x, 67.5f - i * .55f, 9 - i * .75f); U(rc(hs, t, add(t, V(1, -L, 0)), 1.9f, .4f), BONE); v3 g = V(x - 2, 60.5f, 8 - i * .7f); U(rc(js, g, add(g, V(1, L * .9f, 0)), 1.8f, .4f), BONE); }
  // 소나무 숲
  for (int i = 0; i < 46; i++) {
    float x = -108 + i * 3.55f + 3 * h3(i, 2, 3), z = (h3(i, 5, 1) - .35f) * 44; if (fabsf(x + 27) < 7) continue; float y = slope(x) - fabsf(z) * 1.25f - 2; if (y < 62 || fabsf(p.x - x) > 14) continue;
    float H = 10 + 8 * h3(i, 8, 8); v3 u = sub(q, V(x, y, z)); float R = len(V(u.x + .06f * u.y * sinf(T + i), 0, u.z)), k = u.y / H, st = k * 3.6f - floorf(k * 3.6f);
    U(mx((R - (4.6f * (1 - k) + 1.3f * (1 - st)) + .8f * noise(mul(u, 1.4f))) * .5f, mx(-u.y - 3, u.y - H)), PINE);
  }
  // 부러질 듯 기운 탑
  v3 t = rz(sub(q, V(-27, 124, 0)), V(0, 0, 0), .13f); float R = len(V(t.x, 0, t.z));
  U(mx(R - mixf(3.2f, 1.9f, cl(t.y / 27, 0, 1)), mx(-t.y - 6, t.y - 30)), METAL);
  U(mx(R - (6.4f - fabsf(t.y - 25) * .8f), fabsf(t.y - 25) - 4), METAL); U(mx(R - .75f, mx(28 - t.y, t.y - 52)), METAL); U(sph(t, V(0, 53, 0), 1.7f), BEACON); U(sph(t, V(0, 34, 0), 1.3f), BEACON);
}
static void anchor(v3 p) { // 앵커: STAGE 0~6에 걸쳐 사람이 아니게 된다. A=입
  int S = STAGE; v3 q = p; float til = (float[]){0, 0, .16f, .10f, 0, .05f, 0}[S];
  U(box(p, V(0, 4, 26), V(60, 8, 12), 1), DESK);
  if (S == 6) { // 빈 의자
    U(box(p, V(0, 40, -4), V(15, 22, 2.5f), 3), DARK); U(box(p, V(0, 14, 2), V(16, 3, 12), 2), DARK); return;
  }
  v3 s = V(fabsf(q.x), q.y, q.z);
  float d = smin(ell(q, V(0, 14, 0), V(24, 26, 13)), rc(s, V(9, 34, 0), V(22, 29, 0), 9, 7), 8); d = smin(d, rc(s, V(24, 28, 0), V(28, 6, 6), 7, 6), 5);
  float vn = mx(fabsf(q.x) - (q.y - 14) * .33f, -(q.z - 2)); U(smax(d, -vn, 1), SUIT); U(d + 1.4f, SHIRT);
  v3 h = rx(p, V(0, 44, 0), 0); { float c = cosf(til * (S == 2 ? 1 : 1)), k = sinf(til); v3 u = sub(h, V(0, 44, 0)); h = add(V(0, 44, 0), V(u.x * c + u.y * k, -u.x * k + u.y * c, u.z)); }
  U(rc(q, V(0, 36, 0), V(0, 46, 1), 6.4f, 6), FLESH);
  float slip = S == 3 ? 5.5f : 0; v3 f = V(h.x - slip * .5f * ss(66, 48, h.y), h.y + slip * ss(8, 14, h.z + 4), h.z);
  float e = smin(ell(h, V(0, 62, 0), V(12.6f, 15, 13)), ell(h, V(0, 54, 3), V(9.4f, 10, 9)), 5); e = smin(e, ell(f, V(0, 59, 13), V(2, 3.6f, 3)), 2);
  v3 fs = V(fabsf(f.x), f.y, f.z);
  if (S < 4) { e = smax(e, -ell(fs, V(5, 62.5f, 14), V(3.4f, 2, 3)), 1.2f); U(sph(fs, V(5, 62.4f, 9.2f), 2.4f), EYE); }
  if (S == 4) e = smin(e, ell(h, V(0, 60, 6), V(10, 12, 7)), 4);
  if (S == 5) { e = smax(e, -ell(fs, V(5, 62.5f, 13), V(3.8f, 3.4f, 6)), 1.4f); U(sph(fs, V(5, 62.5f, 7), 1.1f), GLOW); }
  float mw = S >= 4 ? 5.6f : 3.6f, mo = .4f + A * (S >= 4 ? 5 : 2.6f); float mt = ell(f, V(0, 51.5f - A * (S > 3 ? 2 : .8f), 12), V(mw, mo, 5)); U(mx(e + 1.2f, 0 * mt), MOUTH); e = smax(e, -mt, .8f); U(e, FLESH);
  // 단발머리
  float hr = ell(h, V(0, 63, -2), V(16, 18, 15.5f)); hr = smin(hr, rc(V(fabsf(h.x), h.y, h.z), V(12, 62, -1), V(12.5f, 46, 1), 5, 4), 5); hr = smax(hr, -ell(h, V(0, 55.5f, 14), V(11.4f, 16, 14)), 2); hr += .5f * sinf(atan2f(h.x, h.z) * 26);
  U(hr * .8f, HAIR);
}
static void shot(v3 p) { // 투사체: W=회전, STAGE=종류
  int k = STAGE; p.y -= 14; v3 o = V(0, 0, 0); p = rx(p, o, k == 1 || k == 6 ? .5f * sinf(W) : .45f);
  if (k == 0) { p = rz(p, o, W); float d = crystal(p, V(-3, 0, 0), V(1, 0, 0), 15, 4); d = mn(d, crystal(p, V(3, 0, 0), V(-1, 0, 0), 12, 4)); U(d, CRYS); U(crystal(p, o, V(.3f, 1, .2f), 8, 2.4f), CRYS); U(crystal(p, o, V(-.4f, -.8f, .5f), 7, 2.2f), CRYS); }
  if (k == 1) { p = rz(p, o, W); float id; float d = ell(p, o, V(11.5f, 9.5f, 10)); d += (cell(mul(p, .13f), &id) < .1f ? 1.2f : 0) + (id - .5f) * 3.4f; U(d * .7f, ROCK); }
  if (k == 2) { p = rz(p, o, W); U(crystal(p, V(-10, 0, 0), V(1, .06f, 0), 23, 3.6f), STONE); U(crystal(p, V(-5, 1, 0), V(-.6f, .7f, .2f), 8, 2.2f), STONE); U(crystal(p, V(-2, -1, 0), V(-.5f, -.8f, .2f), 8, 2), STONE); }
  if (k == 4) { p = rz(p, o, W); U(blade(p, o, V(13.5f, 0, 0), V(0, 1, 0), 4.4f, 1.8f), CHROME); U(blade(p, o, V(-13.5f, 0, 0), V(0, 1, 0), 4.4f, 1.8f), CHROME); U(blade(p, o, V(0, 7, 0), V(1, 0, 0), 3, 1.6f), CHROME); U(blade(p, o, V(0, -7, 0), V(1, 0, 0), 3, 1.6f), CHROME); }
  if (k == 6) { p = rz(p, o, W); float id; float d = ell(p, o, V(13, 11, 11.5f)); d += (cell(mul(p, .11f), &id) < .1f ? 1.6f : 0) + (id - .5f) * 4; U(d * .7f, HIDE); }
}
static v3 OFF;
static float map(v3 p) {
  D = 1e6; M = 0;
  switch (Z) { case 0: amdtal(p); break; case 1: aremoto(p); break; case 2: nore(p); break; case 3: laudrn(p); break; case 4: thread(p); break; case 5: whale(p); break; case 6: zikuma(p); break; case 7: anchor(p); break; default: shot(p); }
  return D;
}

static v3 env(v3 r) { // 금속에 비치는 붉은 서울
  float h = r.y; v3 c = mix3(V(.05f, .03f, .07f), V(.95f, .20f, .22f), ss(-.25f, .12f, h)); c = mix3(c, V(.10f, .07f, .17f), ss(.12f, .75f, h));
  c = add(c, mul(V(.8f, .88f, 1.05f), 2.0f * ss(.80f, .95f, dot(r, nrm(V(.35f, .8f, .55f)))))); c = add(c, mul(V(.55f, .7f, .95f), .55f * ss(.02f, .0f, fabsf(h - .32f + .1f * r.x))));
  return c;
}
static const v3 HOT[8] = {{1.6f,.42f,1.05f},{1.7f,.85f,.30f},{.55f,1.7f,1.45f},{2.0f,.72f,.16f},{1.9f,.22f,.25f},{.45f,1.35f,1.9f},{2.0f,.20f,.24f},{1.9f,.1f,.1f}};
static v3 shade(v3 p, v3 n, v3 v, int m, float ao, float sh) {
  v3 al = V(.4f, .4f, .4f), em = V(0, 0, 0); float sp = .1f, gl = 18; int z = Z > 7 ? STAGE : Z; float fr = powf(1 - cl(dot(n, v), 0, 1), 3), t = noise(mul(p, .3f));
  switch (m) {
    case BONE: al = mix3(V(.86f, .74f, .60f), V(.40f, .25f, .22f), cl(fbm(mul(p, .12f)) * 1.5f - .42f, 0, 1)); al = mul(al, mixf(.75f, 1.05f, t)); sp = .22f; break;
    case CRYS: { float id; cell(mul(p, .17f), &id); al = mix3(V(.80f, .15f, .50f), V(.98f, .52f, .80f), id); sp = 1.1f; gl = 40; em = add(mul(V(.55f, .06f, .33f), .35f + .5f * id + .5f * A), mul(V(1, .45f, .85f), fr * .9f)); break; }
    case DARK: al = V(.05f, .04f, .06f); sp = .5f; break;
    case GLOW: em = mix3(mul(HOT[z], .75f), mul(add(HOT[z], V(.8f, .8f, .8f)), 1.2f), powf(cl(dot(n, v), 0, 1), 2.2f)); al = V(0, 0, 0); sp = 0; break;
    case ROCK: { float s = p.y * .33f + 2.2f * noise(mul(p, .045f)); s -= floorf(s); al = z == 6 ? V(.30f, .27f, .33f) : mix3(V(.60f, .40f, .28f), V(.37f, .22f, .19f), s); al = mul(al, .72f + .55f * t); if (z == 1) { float c = cell(V(p.x * .062f, p.y * .085f, p.z * .062f), 0); em = mul(V(1.5f, .46f, .10f), (1 - ss(0, .065f, c)) * (.32f + .9f * A) * ss(.42f, .62f, noise(mul(p, .035f)))); } break; }
    case STONE: { al = mul(V(.79f, .84f, .82f), .70f + .38f * fbm(mul(p, .11f))); float g = noise(V(p.x * .2f, p.y * .025f, p.z * .2f)); al = mix3(al, V(.26f, .36f, .36f), ss(.56f, .82f, g) * .6f); float c = cell(mul(p, .05f), 0); em = mul(V(.25f, 1.25f, 1.0f), (1 - ss(0, .032f, c)) * (.35f + .95f * A)); sp = .2f; if (Z > 7) em = add(em, V(.05f, .28f, .24f)); break; }
    case FUR: { al = mul(V(.15f, .105f, .12f), .6f + 1.1f * noise(V(p.x * .5f, p.y * .35f, p.z * .5f))); v3 e = V(p.x * .115f, p.y * .10f, p.z * .115f); float c = cell(e, 0), up = ss(56, 80, p.y - p.x * .08f - TH * -6) * ss(34, 14, p.x) * ss(-60, -38, p.x);
        float k = (1 - ss(0, .15f, c)) * up; float w = ss(.30f, .62f, noise(add(mul(p, .10f), V(sinf(T) * .8f, cosf(T) * .8f - T * 0, 0)))); em = mul(V(2.3f, .62f, .10f), k * (.4f + 1.3f * w) * (1 + .7f * A)); em = add(em, mul(V(.75f, .10f, .03f), up * w * .5f)); sp = .28f; gl = 9; break; }
    case CLAW: al = mix3(V(.80f, .70f, .60f), V(.25f, .18f, .18f), ss(0, 12, p.y)); sp = .7f; break;
    case CHROME: { v3 r = sub(mul(n, 2 * dot(n, v)), v); em = mul(had(env(r), V(.86f, .92f, 1.05f)), (.55f + .6f * fr) * (.55f + .45f * ao)); em = mul(em, .8f + .3f * noise(V(p.x * .1f, p.y * .5f, p.z * .1f))); al = V(.13f, .14f, .18f); sp = 1; gl = 50; break; }
    case JOINT: al = V(.09f, .08f, .11f); sp = .9f; gl = 30; break;
    case WHALE: { v3 q = p; q.y -= 58 + 7 * sinf(T - p.x * .021f) * ss(60, -110, p.x) + 3 * sinf(T); float bel = ss(2, -13, q.y); al = mix3(V(.12f, .21f, .34f), V(.42f, .53f, .62f), bel * .8f); al = mul(al, .75f + .5f * fbm(mul(p, .09f)));
        float rb = fabsf(sinf(q.x * .30f + q.y * .06f)), in = ss(-54, -36, q.x) * ss(38, 24, q.x) * ss(-10, -4, q.y) * ss(15, 9, q.y); em = mul(V(.16f, .62f, .88f), ss(.90f, .985f, rb) * in * .85f);
        float sn = ss(1.7f, .5f, fabsf(q.y - 9.5f + q.x * .015f)) * ss(-84, -70, q.x) * ss(36, 28, q.x) * ss(.2f, .55f, fabsf(sinf(q.x * .46f))); em = add(em, mul(V(.20f, .75f, .95f), sn * .75f));
        float st = h3(floorf(p.x * .8f), floorf(q.y * .8f), floorf(p.z * .8f)); if (st > .975f) em = add(em, mul(V(.7f, 1.1f, 1.3f), .8f)); em = add(em, mul(V(.12f, .42f, .75f), fr * 1.1f + .07f)); sp = .8f; gl = 22; break; }
    case HIDE: { al = mul(V(.215f, .185f, .225f), .6f + .9f * fbm(mul(p, .08f))); float top = ss(68, 92, p.y) * ss(66, 48, p.x); al = mix3(al, V(.255f, .215f, .235f), top * .8f); float c = cell(V(p.x * .05f, p.y * .035f, p.z * .05f), 0);
        float g = (1 - ss(0, .07f, c)) * ss(.45f, .7f, noise(mul(p, .03f))) * ss(112, 60, p.y); em = mul(V(1.5f, .13f, .13f), g * (.45f + 1.1f * A)); sp = .22f; if (Z > 7) em = mul(V(1.6f, .2f, .15f), 1 - ss(0, .10f, cell(mul(p, .11f), 0))); break; }
    case PINE: al = mul(V(.10f, .15f, .14f), .5f + t); sp = .05f; break;
    case METAL: al = V(.45f, .40f, .46f); sp = .5f; if (p.y > 140 && p.y < 154 && h3(floorf(p.x * .5f), floorf(p.y * .5f), 2) > .5f) em = V(.9f, .55f, .25f); break;
    case BEACON: em = mul(V(2.2f, .2f, .2f), .45f + .55f * mx(0, sinf(T))); break;
    case EYE: { al = V(.75f, .72f, .72f); if (len(V(fabsf(p.x) - 5, p.y - 62.4f, 0)) < 1.5f) al = V(.04f, .02f, .04f); sp = .8f; break; }
    case FLESH: al = STAGE < 3 ? V(.86f, .62f, .52f) : STAGE < 5 ? V(.70f, .60f, .60f) : V(.56f, .55f, .60f); sp = .25f; if (p.z > 6 && STAGE < 3 && powf(p.x / (4.2f + A), 2) + powf((p.y - 51.3f + A) / (1.5f + 2.6f * A), 2) < 1) al = V(.60f, .24f, .26f); break;
    case HAIR: al = V(.055f, .04f, .06f); sp = .8f; gl = 14; break;
    case SUIT: al = STAGE < 3 ? V(.13f, .15f, .28f) : V(.17f, .10f, .15f); if (fabsf(p.x) < 1) al = mul(al, .5f); break;
    case SHIRT: al = V(.82f, .80f, .82f); break;
    case DESK: al = V(.20f, .12f, .15f); if (p.y > 7) al = V(.45f, .16f, .20f); break;
    case MOUTH: al = V(.16f, .01f, .03f); if (STAGE >= 4) em = V(.25f, .0f, .02f); break;
  }
  if (Z == 7) { v3 K = nrm(V(-.35f, .55f, .85f)); float kd = cl(dot(n, K), 0, 1), f2 = powf(1 - cl(dot(n, v), 0, 1), 3); return add(add(mul(al, (.30f + .95f * kd) * (.4f + .6f * ao)), em), mul(V(.55f, .62f, .85f), f2 * .30f + sp * powf(cl(dot(n, nrm(add(K, v))), 0, 1), gl) * .4f)); }
  // 정면 위에서 오는 차가운 형광등과 뒤쪽의 붉은 하늘
  v3 L = nrm(V(.45f, .80f, .62f)), B = nrm(V(-.75f, .35f, -.62f)), S = nrm(V(.9f, .1f, -.55f)); if (Z == 7) L = nrm(V(.3f, .5f, .9f));
  float kd = cl(dot(n, L), 0, 1) * sh, bk = cl(dot(n, B) * .9f + .18f, 0, 1), sd = cl(dot(n, S) + .1f, 0, 1), sky = .5f + .5f * n.y;
  v3 li = add(add(mul(V(1.18f, 1.12f, 1.24f), kd), mul(V(1.35f, .26f, .32f), bk * 1.05f)), add(mul(V(1.1f, .28f, .34f), sd * .6f), mul(V(.30f, .22f, .38f), sky * ao * .95f))); li = add(li, mul(V(.30f, .07f, .11f), (1 - sky) * ao));
  v3 c = add(mul(had(al, li), .35f + .65f * ao), em); v3 hv = nrm(add(L, v)); c = add(c, mul(V(.9f, .9f, 1.05f), sp * powf(cl(dot(n, hv), 0, 1), gl) * sh * .75f));
  c = add(c, mul(V(1.1f, .22f, .30f), fr * .42f * (m == GLOW ? 0 : 1) * (.4f + .6f * bk)));
  return c;
}
int main(int argc, char **argv) {
  Z = atoi(argv[1]); float ph = atof(argv[2]); A = atof(argv[3]); TH = atof(argv[4]); int w = atoi(argv[5]), h = atoi(argv[6]); float sc = atof(argv[7]); OFF.x = argc > 8 ? atof(argv[8]) : 0; STAGE = argc > 9 ? atoi(argv[9]) : 0; int SSA = argc > 10 ? atoi(argv[10]) : 3;
  T = ph * 6.2831853f; W = T; float yaw = Z == 7 ? 0 : Z > 7 ? 0 : (float[]){-.42f, -.40f, -.62f, -.46f, -.40f, -.34f, -.36f}[Z], pit = Z == 7 ? .04f : Z > 7 ? 0 : .10f;
  float cy = cosf(yaw), sy = sinf(yaw), cp = cosf(pit), sp = sinf(pit); unsigned char *out = calloc(w * h, 4);
#define R(q) ({ v3 _q = q; v3 _a = V(_q.x, _q.y * cp + _q.z * sp, -_q.y * sp + _q.z * cp); V(_a.x * cy - _a.z * sy, _a.y, _a.x * sy + _a.z * cy); })
#pragma omp parallel for schedule(dynamic, 2)
  for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
    v3 acc = V(0, 0, 0); float al = 0;
    for (int k = 0; k < SSA * SSA; k++) {
      float X = (x + (k % SSA + .5f) / SSA - w * .5f) / sc + OFF.x, Y = (h - 4 * sc - (y + (k / SSA + .5f) / SSA)) / sc;
      v3 o = R(V(X, Y, 230)), d = R(V(0, 0, -1)); d = nrm(d); float t = 60; int hit = 0; for (int i = 0; i < 190 && t < 420; i++) { float q = map(add(o, mul(d, t))); if (q < .06f / sc + .02f) { hit = 1; break; } t += q * .82f; }
      if (!hit) continue; v3 p = add(o, mul(d, t)); map(p); int m = M; float e = .35f / sqrtf(sc);
      v3 n = nrm(V(map(add(p, V(e, 0, 0))) - map(sub(p, V(e, 0, 0))), map(add(p, V(0, e, 0))) - map(sub(p, V(0, e, 0))), map(add(p, V(0, 0, e))) - map(sub(p, V(0, 0, e)))));
      float ao = 0, g = 1; for (int i = 1; i < 5; i++) { float r = i * 2.1f; ao += mx(0, r - map(add(p, mul(n, r)))) * g * .13f; g *= .72f; } ao = cl(1 - ao, 0, 1);
      float sh = 1; v3 L = nrm(V(.45f, .80f, .62f)); if (Z < 7) for (float r = 3; r < 60;) { float q = map(add(p, mul(L, r))); sh = mn(sh, 7 * q / r); if (q < .08f) { sh = 0; break; } r += mx(q, 1.4f); } sh = .12f + .88f * cl(sh, 0, 1);
      v3 c = shade(p, n, mul(d, -1), m, ao, sh); acc = add(acc, c); al += 1;
    }
    if (al < SSA * SSA * .5f) continue; acc = mul(acc, 1 / al); unsigned char *o = out + (y * w + x) * 4; float c[3] = {acc.x, acc.y, acc.z};
    for (int i = 0; i < 3; i++) { float v = c[i]; v = v * (1 + v * .22f) / (1 + v * .62f); o[i] = cl(powf(mx(v, 0), .80f) * 255, 0, 255); } o[3] = 255;
  }
  fwrite(out, 4, w * h, stdout); return 0;
}
