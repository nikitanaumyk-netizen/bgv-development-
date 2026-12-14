/* =========================================================
   ЛОАДЕР: футболіст із «зірок» біжить полем.
   Механіка як у референсу (ICN): реальний прогрес завантаження
   керує фігурою, лічильником % і таймером; вихід — шторка вгору.

   Біг — не синусоїди, а ключові кадри кутів суглобів з типових
   кривих біомеханіки бігу (кульшовий, колінний, гомілковостопний,
   плечовий, ліктьовий суглоби) з фазами опори, відштовхування,
   польоту і маху. Опорна стопа «прибита» до газону: поле рухається
   рівно зі швидкістю стопи, тож ковзання немає.
   ========================================================= */
(function () {
  'use strict';
  var root = document.getElementById('loader');
  if (!root) return;
  var de = document.documentElement;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var HOLD = /[?&]runner=hold/.test(location.search); // режим перевірки анімації
  de.classList.add('is-loading');

  var pctEl = document.getElementById('loader-pct');
  var timeEl = document.getElementById('loader-time');
  var canvas = document.getElementById('runner-canvas');
  var ctx = canvas.getContext('2d');

  /* Повторний візит у межах сесії — коротший лоадер */
  var repeat = false;
  try { repeat = sessionStorage.getItem('polissya-loaded') === '1'; sessionStorage.setItem('polissya-loaded', '1'); } catch (e) {}
  var MIN = reduced ? 500 : (repeat ? 1500 : 2800);
  var MAX = 9000;

  /* ---------------- Вимір реального прогресу ---------------- */
  var target = 0.05, shown = 0, loaded = false, finishing = false, done = false, doneAt = 0;
  var start = performance.now();
  var items = [];
  function track(el) {
    if (el.__tracked) return; el.__tracked = 1;
    if (el.tagName === 'IMG') { items.push(function () { return el.complete; }); return; }
    var url = el.src || el.href; if (!url) return;
    items.push(function () { return performance.getEntriesByName(url).length > 0; });
  }
  function scan() { document.querySelectorAll('link[rel="stylesheet"],script[src],img').forEach(track); }
  var fontsReady = !document.fonts;
  if (document.fonts) document.fonts.ready.then(function () { fontsReady = true; });
  var domReady = document.readyState !== 'loading';
  document.addEventListener('DOMContentLoaded', function () { domReady = true; scan(); });
  window.addEventListener('load', function () { loaded = true; });
  function measure() {
    scan();
    var n = items.length, ok = 0;
    for (var i = 0; i < n; i++) if (items[i]()) ok++;
    var t = 0.05 + 0.15 * (domReady ? 1 : 0) + 0.1 * (fontsReady ? 1 : 0) + 0.7 * (n ? ok / n : 0);
    if (loaded) t = 1;
    if (t > target) target = t;
  }
  measure();
  var measureTimer = setInterval(measure, 90);

  /* ---------------- Форма «Полісся» + жива шкіра ----------------
     Кожен колір — три тони (світло / база / тінь) для об'ємного світла */
  var G = '#47C63F', GD = '#2E8A29', GL = '#8FE388', Y = '#FFD700', W = '#FFFFFF', GDD = '#1D5A1A';
  var KIT = {
    shirt: { l: [134, 228, 122], b: [64, 186, 56], d: [24, 98, 22] },
    trim: { l: [255, 238, 140], b: [255, 210, 24], d: [176, 136, 0] },
    shorts: { l: [70, 84, 70], b: [24, 28, 24], d: [6, 8, 6] },
    skin: { l: [246, 206, 172], b: [214, 158, 120], d: [140, 90, 62] },
    sock: { l: [255, 238, 130], b: [255, 204, 26], d: [180, 136, 0] },
    boot: { l: [255, 255, 255], b: [228, 230, 226], d: [128, 132, 128] },
    hair: { l: [92, 68, 48], b: [42, 30, 22], d: [14, 10, 8] }
  };
  var BG = [5, 9, 5], RIM = [143, 227, 136];
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function rgb(c) { return 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')'; }
  /* s: 0 — освітлений перед, 1 — тіньова спина; far — дальні кінцівки темніші */
  function tone(key, s, far) {
    var k = KIT[key];
    var c = s < 0.42 ? mix(k.l, k.b, s / 0.42) : mix(k.b, k.d, Math.min(1, (s - 0.42) / 0.5));
    return far ? mix(c, BG, 0.45) : c;
  }

  /* ---------------- Ключові кадри бігу ----------------
     Цикл 0..1 починається з торкання п'ятою (ліва/ближня нога).
     Кути в градусах. Стегно: + вперед від вертикалі. Коліно: + згин.
     Стопа: + тильне згинання (носок вгору).
     Опора ≈ 0–0.38, політ ≈ 0.38–0.5, мах 0.5–1 (друга нога в опорі 0.5–0.88). */
  var K_HIP = [[0, 27], [.08, 22], [.18, 10], [.28, -3], [.38, -15], [.46, -18], [.55, -8], [.65, 14], [.75, 33], [.85, 41], [.93, 34], [1, 27]];
  var K_KNEE = [[0, 12], [.08, 30], [.16, 40], [.26, 30], [.38, 16], [.48, 48], [.58, 92], [.68, 118], [.76, 108], [.85, 62], [.93, 20], [1, 12]];
  var K_ANK = [[0, 4], [.08, 12], [.18, 20], [.3, 8], [.38, -24], [.48, -20], [.6, -6], [.72, 6], [.86, 10], [1, 4]];
  /* Руки рухаються протилежно ногам */
  var K_SH = [[0, -36], [.15, -22], [.3, 4], [.5, 30], [.65, 16], [.8, -16], [1, -36]];
  var K_EL = [[0, 72], [.25, 88], [.5, 112], [.75, 92], [1, 72]];

  function kf(K, t) {
    t = ((t % 1) + 1) % 1;
    for (var i = 0; i < K.length - 1; i++) {
      if (t >= K[i][0] && t <= K[i + 1][0]) {
        /* Катмулл-Ром по сусідніх кадрах (циклічно) — плавні криві без «роботи» */
        var p0 = K[i === 0 ? K.length - 2 : i - 1][1], p1 = K[i][1], p2 = K[i + 1][1], p3 = K[i + 2 < K.length ? i + 2 : 1][1];
        var u = (t - K[i][0]) / (K[i + 1][0] - K[i][0]), u2 = u * u, u3 = u2 * u;
        return 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
      }
    }
    return K[0][1];
  }
  var RAD = Math.PI / 180;
  /* Додаткове згладжування: кожна крива кута проходить гаусів фільтр по циклу —
     прибирає дрібні «злами» між ключовими кадрами, рух стає м'якшим */
  var SMN = 480;
  function smoothTable(fn, sigma) {
    var raw = [], out = [], i, k, R = Math.ceil(sigma * SMN * 3), w = [], ws = 0;
    for (i = 0; i < SMN; i++) raw.push(fn(i / SMN));
    for (k = -R; k <= R; k++) { var g = Math.exp(-0.5 * Math.pow(k / (sigma * SMN), 2)); w.push(g); ws += g; }
    for (i = 0; i < SMN; i++) { var acc = 0; for (k = -R; k <= R; k++) acc += raw[(i + k + SMN * 4) % SMN] * w[k + R]; out.push(acc / ws); }
    return out;
  }
  function look(T, t) {
    var x = (((t % 1) + 1) % 1) * SMN, i = Math.floor(x), f = x - i;
    return T[i % SMN] + (T[(i + 1) % SMN] - T[i % SMN]) * f;
  }
  var kfRaw = kf;
  kf = function (K, t) {
    if (!K.__T) K.__T = smoothTable(function (u) { return kfRaw(K, u); }, 0.018);
    return look(K.__T, t);
  };

  /* ---------------- Анатомія (юніти, зріст ≈ 178) ----------------
     pf / pb — товщина від осі кістки до переду / до спини (асиметрично,
     як у живої людини: сідниці, квадрицепс, литка, грудна клітка).
     side — з якого боку «перед» кістки; bend — вигин; reg — зони одягу.
     g: 0 — дальні кінцівки, 1 — корпус і голова, 2 — ближні кінцівки. */
  var LEG = {
    thigh: { len: 44, side: 1, bend: 1.0, pf: [7.2, 8.4, 8.2, 6.8, 5.2], pb: [9.4, 8.8, 7.0, 5.6, 5.0], reg: [[.4, 'shorts'], [1, 'skin']] },
    shin: { len: 43, side: 1, bend: -0.3, pf: [5.0, 4.5, 3.9, 3.1, 2.7], pb: [5.2, 7.2, 6.0, 3.8, 2.9], reg: [[.2, 'skin'], [.28, 'shirt'], [1, 'sock']] },
    foot: { len: 21, side: 1, bend: 0.5, pf: [3.6, 4.4, 3.8, 2.8, 1.7], pb: [2.6, 2.6, 2.6, 2.2, 1.5], reg: [[.62, 'boot'], [.7, 'shirt'], [1, 'boot']] },
    uarm: { len: 28, side: 1, bend: 0.4, pf: [5.8, 5.0, 4.3, 3.8, 3.3], pb: [5.8, 5.2, 4.5, 3.9, 3.3], reg: [[.34, 'shirt'], [.41, 'trim'], [1, 'skin']] },
    farm: { len: 26, side: 1, bend: 0, pf: [3.3, 3.5, 3.1, 2.6, 2.3], pb: [3.4, 3.8, 3.3, 2.7, 2.3], reg: [[1, 'skin']], fist: true }
  };
  function limb(id, base, far) {
    var b = { id: id, g: far ? 0 : 2, far: !!far };
    for (var k in base) b[k] = base[k];
    return b;
  }
  var BONES = [
    limb('thighB', LEG.thigh, 1), limb('shinB', LEG.shin, 1), limb('footB', LEG.foot, 1),
    limb('uarmB', LEG.uarm, 1), limb('farmB', LEG.farm, 1),
    { id: 'torso', g: 1, len: 54, side: -1, bend: -2.6, pf: [8.8, 8.2, 8.8, 10.6, 10.4, 8.6], pb: [10.8, 9.4, 8.6, 9.2, 9.6, 8.6], reg: [[.19, 'shorts'], [.22, 'trim'], [1, 'shirt']] },
    { id: 'neck', g: 1, len: 10, side: -1, bend: 0.6, pf: [5.2, 4.4, 4.2], pb: [5.6, 4.6, 4.0], reg: [[.32, 'trim'], [1, 'skin']] },
    { id: 'head', g: 1, head: true },
    limb('thighF', LEG.thigh), limb('shinF', LEG.shin), limb('footF', LEG.foot),
    limb('uarmF', LEG.uarm), limb('farmF', LEG.farm)
  ];
  /* Голова в профіль: череп + обличчя/щелепа + ніс; волосся — коротка стрижка */
  function inHead(x, y) {
    var a = (x + 0.4) / 9.6, b = (y + 1.6) / 10.4, c = (x - 2.4) / 6.6, d = (y - 3.6) / 7.2;
    return a * a + b * b <= 1 || c * c + d * d <= 1;
  }
  function inHair(x, y) {
    var a = (x + 3.2) / 9.6, b = (y + 6.2) / 7.0;
    return a * a + b * b <= 1 || (x < -5.4 && y < 3.6);
  }
  function sampleProf(p, u) {
    var x = u * (p.length - 1), i = Math.min(p.length - 2, Math.floor(x)), f = x - i;
    var s = f * f * (3 - 2 * f);
    return p[i] + (p[i + 1] - p[i]) * s;
  }
  function regAt(b, u) { for (var i = 0; i < b.reg.length; i++) if (u <= b.reg[i][0]) return b.reg[i][1]; return b.reg[b.reg.length - 1][1]; }

  /* Мозаїка: дрібні «плитки», що лежать уздовж кістки (як у референсі),
     кожна з власним відтінком світла — дає живу фактуру шкіри й тканини */
  var CELL = 2.7;
  function jit(c) {
    var m = 0.74 + Math.random() * 0.5;
    var o = [Math.min(255, c[0] * m), Math.min(255, c[1] * m), Math.min(255, c[2] * m)];
    var r = Math.random();
    if (r < 0.08) o = mix(o, [255, 255, 255], 0.55);          // світлі «пікселі»
    else if (r < 0.12) o = mix(o, [255, 215, 0], 0.5);        // жовті вкраплення клубу
    else if (r < 0.17) o = mix(o, [71, 198, 63], 0.5);        // зелені вкраплення
    return rgb(o);
  }
  BONES.forEach(function (b) {
    b.parts = [];
    var n, i, x, y;
    if (b.head) {
      for (i = 0; i < 120; i++) {
        do { x = -10 + Math.random() * 21; y = -12 + Math.random() * 23; } while (!inHead(x, y));
        var sH = Math.min(1, Math.max(0, (7 - x) / 17 + (y + 4) / 40));
        b.parts.push(mk(x, y, jit(tone(inHair(x, y) ? 'hair' : 'skin', sH, false)), false));
      }
      return;
    }
    var wmax = 0, area = 0, k;
    for (k = 0; k <= 20; k++) { var w = sampleProf(b.pf, k / 20) + sampleProf(b.pb, k / 20); wmax = Math.max(wmax, w); area += w * b.len / 21; }
    n = Math.round(area / (CELL * CELL * 0.72));
    for (i = 0; i < n; i++) {
      var u, f, bk;
      do { u = Math.random(); f = sampleProf(b.pf, u); bk = sampleProf(b.pb, u); } while (Math.random() > (f + bk) / wmax);
      var v = i % 4 === 0 ? (Math.random() < .5 ? f : -bk) * (0.84 + Math.random() * 0.12) : -bk * 0.92 + Math.random() * (f + bk) * 0.92;
      var s = (f - v) / (f + bk);
      b.parts.push(mk(u, v, jit(tone(regAt(b, u), s, b.far)), b.far));
    }
    if (b.fist) for (i = 0; i < 9; i++) {   // кулак теж із плиток
      var fu = 1.02 + Math.random() * 0.14, fv = (Math.random() * 2 - 1) * 3.2;
      b.parts.push(mk(fu, fv, jit(tone('skin', (3.2 - fv) / 6.4, b.far)), b.far));
    }
  });
  function mk(u, v, col, far) {
    var ang = Math.random() * Math.PI * 2, rad = 0.35 + Math.random() * 0.75;
    return {
      u: u, v: v, col: col, far: !!far,
      sz: CELL * (0.92 + Math.random() * 0.22),
      sx: Math.cos(ang) * rad, sy: Math.sin(ang) * rad * 0.7,
      d: Math.random() * 0.62, tw: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 6,
      x: 0, y: 0
    };
  }
  var ALL = [];
  BONES.forEach(function (b) { ALL = ALL.concat(b.parts); });

  /* ---------------- Поза ---------------- */
  function dir(a) { return [Math.sin(a), Math.cos(a)]; }
  function add(p, d, l) { return [p[0] + d[0] * l, p[1] + d[1] * l]; }

  function legLocal(t, hip) {
    var a = kf(K_HIP, t) * RAD, k = kf(K_KNEE, t) * RAD, an = kf(K_ANK, t) * RAD;
    var knee = add(hip, dir(a), 44);
    var sA = a - k;
    var ankle = add(knee, dir(sA), 43);
    var fA = sA + Math.PI / 2 + an;            // стопа перпендикулярно гомілці + кут гомілкостопа
    var fd = dir(fA);
    var heel = add(ankle, fd, -5);
    var toe = add(ankle, fd, 16);
    return { knee: knee, ankle: ankle, heel: heel, toe: toe, fd: fd };
  }

  /* Висота таза: з контакту стоп + політ, потім згладжена по циклу —
     без ривків у моменти зміни опорної ноги */
  var HIPT = smoothTable(function (t) {
    function low(L) { return Math.max(L.heel[1] + 2.5, L.toe[1] + 1.6, L.ankle[1] + 3.2); }
    var c = Math.max(low(legLocal(t, [0, 0])), low(legLocal(t + 0.5, [0, 0])));
    var tt = t % 0.5, fl = tt > 0.36 ? Math.pow(Math.sin(Math.PI * (tt - 0.36) / 0.14), 2) * 3.6 : 0;
    return -c - fl;
  }, 0.03);
  function pose(t) {
    var lean = (9 + 2 * Math.sin(4 * Math.PI * (t - 0.1))) * RAD;  // нахил корпусу
    var LN = legLocal(t, [0, 0]), LF = legLocal(t + 0.5, [0, 0]);
    var hipY = look(HIPT, t);
    var hip = [0, hipY];
    function shift(L) {
      return { knee: [L.knee[0], L.knee[1] + hipY], ankle: [L.ankle[0], L.ankle[1] + hipY], heel: [L.heel[0], L.heel[1] + hipY], toe: [L.toe[0], L.toe[1] + hipY] };
    }
    var N = shift(LN), F = shift(LF);
    var up = [Math.sin(lean), -Math.cos(lean)];
    var chest = add(hip, up, 54);
    var neckTop = add(chest, [Math.sin(lean * 1.6 + .12), -Math.cos(lean * 1.6 + .12)], 10);
    var head = [neckTop[0] + 0.6, neckTop[1] - 8.4];
    /* Плечі трохи «пливуть» протилежно тазу */
    var sw = Math.sin(2 * Math.PI * t) * 1.6;
    var shN = add(hip, up, 48); shN = [shN[0] - sw, shN[1]];
    var shF = add(hip, up, 48); shF = [shF[0] + sw, shF[1]];
    function arm(sh, ph) {
      var ua = (kf(K_SH, ph) + 4) * RAD, el = kf(K_EL, ph) * RAD;
      var elbow = add(sh, dir(ua), 28);
      var hand = add(elbow, dir(ua + el), 26);
      return [elbow, hand];
    }
    var aN = arm(shN, t + 0.5), aF = arm(shF, t);
    return {
      torso: [hip, chest], neck: [chest, neckTop], head: [head],
      thighF: [hip, N.knee], shinF: [N.knee, N.ankle], footF: [N.heel, N.toe],
      thighB: [hip, F.knee], shinB: [F.knee, F.ankle], footB: [F.heel, F.toe],
      uarmF: [shN, aN[0]], farmF: [aN[0], aN[1]],
      uarmB: [shF, aF[0]], farmB: [aF[0], aF[1]],
      _N: N, _F: F, _hipY: hipY
    };
  }

  /* ---------------- Полотно ---------------- */
  var W_ = 0, H_ = 0, DPR = 1, S = 1, CX = 0, GY = 0;
  function resize() {
    var r = canvas.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W_ = Math.max(1, r.width); H_ = Math.max(1, r.height);
    canvas.width = Math.round(W_ * DPR); canvas.height = Math.round(H_ * DPR);
    S = Math.min(H_ / 218, W_ / 230);
    CX = W_ * 0.46; GY = H_ * 0.86;
  }
  resize();
  window.addEventListener('resize', resize);

  var bgStars = [];
  for (var i = 0; i < 70; i++) bgStars.push({ x: Math.random(), y: Math.random() * 0.75, r: Math.random() * 1.2 + 0.3, t: Math.random() * 6 });

  var trail = [];
  var cyc = 0;                 // фаза циклу (у циклах)
  var scroll = 0;              // зсув поля, юніти
  var lastStanceX = null, lastStanceLeg = null, groundV = 1.3;
  var TOUCH_T = 0.95;
  var BALL_R0 = legLocal(TOUCH_T, [0, 0]).toe[0] + 7.6;   // м'яч стартує впритул до носка в момент дотику
  var ballX = BALL_R0, ballRot = 0;

  function ease(x) { return 1 - Math.pow(1 - x, 3); }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

  function drawPitch(alphaAll) {
    var sh = ctx.createRadialGradient(CX, GY + 2 * S, 0, CX, GY + 2 * S, 70 * S);
    sh.addColorStop(0, 'rgba(71,198,63,' + (0.26 * alphaAll) + ')');
    sh.addColorStop(1, 'rgba(71,198,63,0)');
    ctx.fillStyle = sh;
    ctx.beginPath(); ctx.ellipse(CX, GY + 2 * S, 70 * S, 9 * S, 0, 0, Math.PI * 2); ctx.fill();

    var bandH = 34 * S, stripe = 46 * S;
    var off = -((scroll * S) % (stripe * 2));
    ctx.save();
    ctx.beginPath(); ctx.rect(0, GY, W_, bandH); ctx.clip();
    for (var x = off - stripe * 2; x < W_ + stripe * 2; x += stripe * 2) {
      var mid = x + stripe / 2;
      var fade = Math.max(0, 1 - Math.abs(mid - W_ / 2) / (W_ * 0.5));
      ctx.fillStyle = 'rgba(71,198,63,' + (0.13 * fade * alphaAll) + ')';
      ctx.beginPath();
      ctx.moveTo(x, GY); ctx.lineTo(x + stripe, GY);
      ctx.lineTo(x + stripe - 26 * S, GY + bandH); ctx.lineTo(x - 26 * S, GY + bandH);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    var lg = ctx.createLinearGradient(0, 0, W_, 0);
    lg.addColorStop(0, 'rgba(255,255,255,0)');
    lg.addColorStop(0.5, 'rgba(255,255,255,' + (0.45 * alphaAll) + ')');
    lg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, GY, W_, Math.max(1, 1.2 * S));

    var period = 420 * S;
    var mx = W_ + 60 * S - ((scroll * S * 0.9) % (W_ + period));
    var fadeM = Math.max(0, 1 - Math.abs(mx - W_ / 2) / (W_ * 0.55)) * alphaAll;
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.28 * fadeM) + ')';
    ctx.lineWidth = Math.max(1, 1.2 * S);
    ctx.beginPath(); ctx.ellipse(mx, GY + bandH * 0.55, 46 * S, 10 * S, 0, Math.PI * 1.02, Math.PI * 1.98, true); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,' + (0.5 * fadeM) + ')';
    ctx.beginPath(); ctx.ellipse(mx, GY + bandH * 0.55, 2.4 * S, 1.1 * S, 0, 0, Math.PI * 2); ctx.fill();
  }

  function drawBall(alpha) {
    if (alpha <= 0) return;
    var r = 7.2 * S;
    var bx = CX + ballX * S, by = GY - r;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.ellipse(bx, GY + 1, r * 0.9, r * 0.25, 0, 0, Math.PI * 2); ctx.fill();
    ctx.translate(bx, by); ctx.rotate(ballRot);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = GDD;
    pent(0, 0, r * 0.36);
    for (var k = 0; k < 5; k++) { var a = k * Math.PI * 2 / 5 - Math.PI / 2; pent(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86, r * 0.26); }
    ctx.restore();
    function pent(x, y, s) {
      ctx.beginPath();
      for (var j = 0; j < 5; j++) { var a2 = j * Math.PI * 2 / 5 - Math.PI / 2; ctx[j ? 'lineTo' : 'moveTo'](x + Math.cos(a2) * s, y + Math.sin(a2) * s); }
      ctx.closePath(); ctx.fill();
    }
  }

  /* Крок симуляції: фаза, «прибита» стопа, м'яч */
  function step(dCyc) {
    var prev = cyc;
    cyc += dCyc;
    var t = cyc % 1;
    var P = pose(t);
    /* Яка нога в опорі (ближня 0–0.38, дальня 0.5–0.88) */
    var leg = t < 0.4 ? 'N' : (t >= 0.5 && t < 0.9 ? 'F' : null);
    if (leg) {
      var L = P['_' + leg];
      var x = (L.heel[0] + L.toe[0]) / 2;
      if (lastStanceLeg === leg && lastStanceX !== null) {
        var dx = lastStanceX - x;           // стопа йде назад відносно таза → поле рухається на стільки ж
        if (dx > 0) { groundV = groundV * 0.6 + dx * 0.4; scroll += dx; }
      }
      lastStanceX = x; lastStanceLeg = leg;
    } else {
      scroll += groundV; lastStanceLeg = null;   // політ: та сама швидкість
    }
    /* М'яч: дотик носком ближньої ноги раз на два цикли (t≈0.95),
       після дотику відкочується вперед, до наступного — гравець його наздоганяє */
    var d = (((cyc - TOUCH_T) % 2) + 2) % 2 / 2;
    var rel = BALL_R0 + 15 * Math.pow(Math.sin(Math.PI * d), 0.85);
    var dRel = rel - ballX;
    ballX = rel;
    ballRot += (groundV + dRel) / 7.2;
    return P;
  }

  /* Кістка як квадратична крива Без'є: точка на u з відступом v по нормалі.
     Нормаль завжди з одного боку кістки (side) — тінь не «перескакує» */
  function frameOf(A, B, bend, side) {
    var dx = B[0] - A[0], dy = B[1] - A[1], L = Math.sqrt(dx * dx + dy * dy) || 1;
    var nx = side * dy / L, ny = -side * dx / L;
    var C = [(A[0] + B[0]) / 2 + nx * bend, (A[1] + B[1]) / 2 + ny * bend];
    return function (u, v) {
      var iu = 1 - u;
      var px = iu * iu * A[0] + 2 * u * iu * C[0] + u * u * B[0];
      var py = iu * iu * A[1] + 2 * u * iu * C[1] + u * u * B[1];
      var tx = 2 * iu * (C[0] - A[0]) + 2 * u * (B[0] - C[0]);
      var ty = 2 * iu * (C[1] - A[1]) + 2 * u * (B[1] - C[1]);
      var tl = Math.sqrt(tx * tx + ty * ty) || 1;
      return [px + side * ty / tl * v, py - side * tx / tl * v];
    };
  }

  /* ---------------- Об'ємне тіло ----------------
     Кожна зона одягу/шкіри — гладкий контур з циліндричним світлом:
     світлий перед, тінь до спини і тонкий зелений контровий відблиск.
     Групи (дальні кінцівки / корпус / ближні) малюються в окремий шар
     і накладаються одним проходом — без плям у місцях перетину. */
  function X(p) { return CX + p[0] * S; }
  function Yy(p) { return GY + p[1] * S; }
  function shadeGrad(c, F, Bk, key, far) {
    var gr = c.createLinearGradient(X(F), Yy(F), X(Bk), Yy(Bk));
    gr.addColorStop(0, rgb(tone(key, 0, far)));
    gr.addColorStop(0.42, rgb(tone(key, 0.42, far)));
    gr.addColorStop(0.86, rgb(tone(key, 0.92, far)));
    gr.addColorStop(1, rgb(mix(tone(key, 0.92, far), RIM, far ? 0.18 : 0.5)));
    return gr;
  }
  function drawBoneSolid(c, bone, seg) {
    var fr = frameOf(seg[0], seg[1], bone.bend || 0, bone.side), far = bone.far;
    var u0 = 0, r, k;
    for (var i = 0; i < bone.reg.length; i++) {
      var key = bone.reg[i][1], u1 = bone.reg[i][0];
      var ua = Math.max(0, u0 - 0.008), ub = Math.min(1, u1 + 0.008);
      var um = (ua + ub) / 2;
      var gr = shadeGrad(c, fr(um, sampleProf(bone.pf, um)), fr(um, -sampleProf(bone.pb, um)), key, far);
      c.fillStyle = gr;
      var ST = Math.max(3, Math.ceil((ub - ua) * 18)), pt;
      c.beginPath();
      for (k = 0; k <= ST; k++) { r = ua + (ub - ua) * k / ST; pt = fr(r, sampleProf(bone.pf, r)); c[k ? 'lineTo' : 'moveTo'](X(pt), Yy(pt)); }
      for (k = ST; k >= 0; k--) { r = ua + (ub - ua) * k / ST; pt = fr(r, -sampleProf(bone.pb, r)); c.lineTo(X(pt), Yy(pt)); }
      c.closePath(); c.fill();
      /* Заокруглені суглоби */
      if (ua === 0 || ub === 1) {
        var ue = ua === 0 ? 0 : 1, f = sampleProf(bone.pf, ue), b = sampleProf(bone.pb, ue);
        var cc = fr(ue, (f - b) / 2);
        c.beginPath(); c.arc(X(cc), Yy(cc), (f + b) / 2 * S, 0, Math.PI * 2); c.fill();
      }
      u0 = u1;
    }
    if (bone.fist) {   // кулак
      var e = fr(1, 0), e0 = fr(0.9, 0), dx = e[0] - e0[0], dy = e[1] - e0[1], l = Math.sqrt(dx * dx + dy * dy) || 1;
      var hc = [e[0] + dx / l * 2.2, e[1] + dy / l * 2.2];
      var hg = c.createRadialGradient(X(hc) + 1.2 * S, Yy(hc) - 1.4 * S, 0.4 * S, X(hc), Yy(hc), 4.4 * S);
      hg.addColorStop(0, rgb(tone('skin', 0, far))); hg.addColorStop(0.6, rgb(tone('skin', 0.5, far))); hg.addColorStop(1, rgb(tone('skin', 0.95, far)));
      c.fillStyle = hg;
      c.beginPath(); c.ellipse(X(hc), Yy(hc), 3.9 * S, 3.3 * S, Math.atan2(dy, dx), 0, Math.PI * 2); c.fill();
    }
  }
  function headPath(c, H) {
    var hx = CX + H[0] * S, hy = GY + H[1] * S;
    c.beginPath();
    c.ellipse(hx - 0.4 * S, hy - 1.6 * S, 9.6 * S, 10.4 * S, 0, 0, Math.PI * 2);
    c.moveTo(hx + 9 * S, hy + 3.6 * S);
    c.ellipse(hx + 2.4 * S, hy + 3.6 * S, 6.6 * S, 7.2 * S, 0, 0, Math.PI * 2);
    c.moveTo(hx + 8.2 * S, hy - 1.4 * S);   // ніс
    c.quadraticCurveTo(hx + 11.2 * S, hy + 2.2 * S, hx + 8.6 * S, hy + 3.0 * S);
    c.closePath();
  }
  function drawHead(c, H) {
    var hx = CX + H[0] * S, hy = GY + H[1] * S;
    var g = c.createRadialGradient(hx + 5 * S, hy - 4 * S, 1 * S, hx, hy, 15 * S);
    g.addColorStop(0, rgb(tone('skin', 0, false))); g.addColorStop(0.5, rgb(tone('skin', 0.45, false)));
    g.addColorStop(0.9, rgb(tone('skin', 0.92, false))); g.addColorStop(1, rgb(mix(tone('skin', 0.92, false), RIM, 0.4)));
    c.fillStyle = g; headPath(c, H); c.fill();
    c.save(); headPath(c, H); c.clip();
    var hg = c.createLinearGradient(hx + 4 * S, hy - 12 * S, hx - 8 * S, hy + 2 * S);
    hg.addColorStop(0, rgb(KIT.hair.l)); hg.addColorStop(0.5, rgb(KIT.hair.b)); hg.addColorStop(1, rgb(KIT.hair.d));
    c.fillStyle = hg;
    c.beginPath(); c.ellipse(hx - 3.2 * S, hy - 6.2 * S, 9.6 * S, 7.0 * S, 0, 0, Math.PI * 2);
    c.rect(hx - 14 * S, hy - 8 * S, 8.6 * S, 11.6 * S); c.fill();
    c.fillStyle = rgb(tone('skin', 0.7, false));   // вухо
    c.beginPath(); c.ellipse(hx - 1.6 * S, hy + 0.8 * S, 1.9 * S, 2.8 * S, 0.15, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(20,14,10,.85)';           // око і брова
    c.beginPath(); c.ellipse(hx + 6.4 * S, hy - 0.6 * S, 0.9 * S, 0.7 * S, 0, 0, Math.PI * 2); c.fill();
    c.fillRect(hx + 4.8 * S, hy - 2.9 * S, 3.4 * S, 0.8 * S);
    c.restore();
  }

  var layer = document.createElement('canvas'), lctx = layer.getContext('2d');
  var glow = document.createElement('canvas'), gctx = glow.getContext('2d');
  function glowStart() {
    var gw = Math.max(1, Math.round(canvas.width / 10)), gh = Math.max(1, Math.round(canvas.height / 10));
    if (glow.width !== gw || glow.height !== gh) { glow.width = gw; glow.height = gh; }
    gctx.globalCompositeOperation = 'source-over';
    gctx.clearRect(0, 0, gw, gh);
  }
  function glowDraw(alpha) {
    gctx.globalCompositeOperation = 'source-in';
    gctx.fillStyle = '#47C63F'; gctx.fillRect(0, 0, glow.width, glow.height);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = alpha * 0.5;
    ctx.drawImage(glow, -canvas.width * 0.01, -canvas.height * 0.01, canvas.width * 1.02, canvas.height * 1.02);
    ctx.restore();
  }
  /* Групу малюємо у власний шар (без накладання на полотно) */
  var layers = [layer, document.createElement('canvas'), document.createElement('canvas')];
  function buildGroup(P, g) {
    var L = layers[g], c = L.getContext('2d');
    if (L.width !== canvas.width || L.height !== canvas.height) { L.width = canvas.width; L.height = canvas.height; }
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, L.width, L.height);
    c.setTransform(DPR, 0, 0, DPR, 0, 0);
    for (var i = 0; i < BONES.length; i++) {
      var bone = BONES[i];
      if (bone.g !== g) continue;
      if (bone.head) drawHead(c, P.head[0]);
      else drawBoneSolid(c, bone, P[bone.id]);
    }
    if (g > 0) gctx.drawImage(L, 0, 0, glow.width, glow.height);
  }
  function compositeGroup(g, alpha) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = alpha;
    ctx.drawImage(layers[g], 0, 0);
    ctx.restore();
  }

  /* Плитки мозаїки групи: розлітаються зорями, збираються в тіло */
  function drawTiles(now, Pg, P, g) {
    var sum = 0;
    for (var bI = 0; bI < BONES.length; bI++) {
      var bone = BONES[bI];
      if (bone.g !== g) continue;
      var seg = P[bone.id], fr = null, ang = 0;
      if (bone.head) ang = 0.1;
      else {
        fr = frameOf(seg[0], seg[1], bone.bend || 0, bone.side);
        ang = Math.atan2(seg[1][1] - seg[0][1], seg[1][0] - seg[0][0]);
      }
      var parts = bone.parts;
      for (var q = 0; q < parts.length; q++) {
        var p = parts[q];
        var lp = bone.head ? [seg[0][0] + p.u, seg[0][1] + p.v] : fr(p.u, p.v);
        var tx = CX + lp[0] * S, ty = GY + lp[1] * S;
        var f = ease(clamp01((Pg * 1.45 - p.d) / 0.55));
        sum += f;
        var sx = W_ / 2 + p.sx * W_ * 0.5, sy = H_ * 0.45 + p.sy * H_ * 0.5;
        var x = sx + (tx - sx) * f, y = sy + (ty - sy) * f;
        p.x = x; p.y = y;
        var h = p.sz * S * 0.5 * (0.55 + 0.45 * f);
        var tw = f < 1 ? 0.5 + 0.4 * Math.sin(now / 260 + p.tw) : 0.9 + 0.1 * Math.sin(now / 700 + p.tw);
        /* Поки летить — яскрава зірка; у тілі — напівпрозора фактура поверх об'єму */
        ctx.globalAlpha = ((1 - f) * 0.95 + f * (p.far ? 0.62 : 0.96)) * tw;
        ctx.fillStyle = p.col;
        /* Квадратні «пікселі» мозаїки рівно по екрану; у польоті — обертаються */
        if (f < 1) {
          var a = p.spin * (1 - f), cs = Math.cos(a), sn = Math.sin(a);
          ctx.setTransform(cs * DPR, sn * DPR, -sn * DPR, cs * DPR, x * DPR, y * DPR);
          ctx.fillRect(-h, -h, h * 2, h * 2);
        } else {
          ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
          ctx.fillRect(x - h, y - h, h * 2, h * 2);
        }
      }
    }
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalAlpha = 1;
    return sum;
  }

  function render(now, Pg, P) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W_, H_);

    for (var i = 0; i < bgStars.length; i++) {
      var s = bgStars[i];
      var a = 0.25 + 0.35 * Math.sin(now / 700 + s.t);
      ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
      ctx.fillRect(s.x * W_, s.y * H_, s.r, s.r);
    }

    drawPitch(clamp01(Pg * 1.6));

    for (var j = trail.length - 1; j >= 0; j--) {
      var tr = trail[j];
      tr.x += tr.vx; tr.y += tr.vy; tr.life -= 1;
      if (tr.life <= 0) { trail.splice(j, 1); continue; }
      ctx.globalAlpha = (tr.life / tr.max) * 0.75;
      ctx.fillStyle = tr.col;
      ctx.fillRect(tr.x, tr.y, tr.s, tr.s);
    }
    ctx.globalAlpha = 1;

    /* Тінь гравця на газоні */
    var bodyA = clamp01((Pg - 0.3) / 0.5);
    if (bodyA > 0) {
      var shx = CX + 4 * S;
      var sg = ctx.createRadialGradient(shx, GY + 1.5 * S, 0, shx, GY + 1.5 * S, 34 * S);
      sg.addColorStop(0, 'rgba(0,0,0,' + (0.55 * bodyA) + ')'); sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.ellipse(shx, GY + 1.5 * S, 34 * S, 4.5 * S, 0, 0, Math.PI * 2); ctx.fill();
    }

    var formSum = 0;
    /* Спершу — шари тіла і зелене сяйво з поточного силуету (позаду фігури) */
    if (bodyA > 0) {
      glowStart();
      for (var g0 = 0; g0 < 3; g0++) buildGroup(P, g0);
      glowDraw(bodyA);
    }
    for (var g = 0; g < 3; g++) {
      if (bodyA > 0) compositeGroup(g, bodyA * (g === 0 ? 0.35 : 0.5));
      formSum += drawTiles(now, Pg, P, g);
    }

    var formed = formSum / ALL.length;
    if (!reduced && formed > 0.2) {
      for (var k = 0; k < 3; k++) {
        var src = ALL[(Math.random() * ALL.length) | 0];
        trail.push({ x: src.x, y: src.y, vx: -(0.8 + Math.random() * 1.8) * S * 0.7, vy: (Math.random() - 0.5) * 0.5, life: 22 + Math.random() * 22, max: 44, s: Math.max(1.2, 1.7 * S * Math.random()), col: src.col });
      }
    }

    drawBall(clamp01((Pg - 0.45) / 0.3));
  }

  function fmt(ms) { return (ms / 1000).toFixed(2) + 's'; }

  var lastNow = performance.now(), hzS = 1.2;
  function frame(now) {
    if (done) return;
    if (window.__runnerFreeze) { requestAnimationFrame(frame); return; }
    var dt = Math.min(0.05, (now - lastNow) / 1000); lastNow = now;
    var elapsed = now - start;
    if (!loaded && elapsed > MAX) { loaded = true; target = 1; }
    if (target < 1 && shown >= target - 0.004) target = Math.min(target + 0.0006, 0.94);
    var cap = Math.min(1, elapsed / MIN);
    var goal = Math.min(target, cap);
    var before = shown;
    shown += (goal - shown) * (loaded ? 0.12 : 0.08);
    if (goal === 1 && shown > 0.996) shown = 1;
    if (HOLD) shown = 1;

    /* Каденс живого бігуна ≈ 160–175 кроків/хв (1.35–1.45 циклу/с);
       на старті — легкий біг, з прогресом — прискорення */
    var hzT = 1.08 + 0.2 * shown;
    hzS += (hzT - hzS) * Math.min(1, dt * 0.8);   // каденс змінюється плавно, без ривків
    var hz = hzS;
    var P = step(reduced ? 0 : hz * dt);

    root.style.setProperty('--p', shown.toFixed(4));
    pctEl.textContent = Math.round(shown * 100);
    if (!finishing) timeEl.textContent = fmt(elapsed);

    render(now, reduced ? 1 : shown, P);

    if (HOLD) { requestAnimationFrame(frame); return; }
    if (shown === 1 && !finishing) { finishing = true; doneAt = now; root.dataset.state = 'complete'; timeEl.textContent = fmt(elapsed); }
    if (finishing && now - doneAt > (reduced ? 150 : 700)) { exit(); return; }
    requestAnimationFrame(frame);
  }

  /* Для перевірки: window.__runnerAt(0..1) малює кадр у заданій фазі */
  if (HOLD) window.__runnerAt = function (t) { cyc = t; render(performance.now(), 1, pose(t)); };

  function exit() {
    done = true;
    clearInterval(measureTimer);
    root.dataset.state = 'leaving';
    de.classList.remove('is-loading');
    window.__loaderDone = true;
    window.dispatchEvent(new CustomEvent('loader:done'));
    setTimeout(function () { root.dataset.state = 'gone'; window.removeEventListener('resize', resize); }, reduced ? 250 : 950);
  }

  window.addEventListener('pageshow', function (e) {
    if (e.persisted && !done) exit();
  });

  requestAnimationFrame(frame);
})();
