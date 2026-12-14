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

  /* ---------------- Палітра клубу ---------------- */
  var G = '#47C63F', GD = '#2E8A29', GL = '#8FE388', Y = '#FFD700', W = '#FFFFFF', GDD = '#1D5A1A', SK = '#CFEFC9';
  function pick(weights) {
    var r = Math.random(), acc = 0;
    for (var i = 0; i < weights.length; i += 2) { acc += weights[i + 1]; if (r <= acc) return weights[i]; }
    return weights[weights.length - 2];
  }
  var PAL = {
    shirt: [G, .5, GD, .18, GL, .14, Y, .06, W, .12],
    shorts: [GDD, .5, GD, .3, W, .12, G, .08],
    skin: [SK, .45, W, .3, GL, .25],
    sock: [Y, .7, W, .15, G, .15],
    boot: [W, .75, Y, .25],
    hair: [GDD, .55, GD, .45],
    face: [SK, .55, W, .45]
  };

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

  /* ---------------- Анатомія (юніти, зріст ≈ 178) ----------------
     prof — радіус уздовж кістки (u = 0..1), off — зсув центру вперед. */
  var BONES = [
    { id: 'thighB', len: 44, prof: [7.6, 8.2, 7.6, 6.4, 5.2], pal: function (u) { return u < .42 ? 'shorts' : 'skin'; }, far: true },
    { id: 'shinB', len: 43, prof: [5, 6.2, 5.3, 3.9, 3.1], off: [0, -0.9, -0.6, 0, 0], pal: function (u) { return u > .22 ? 'sock' : 'skin'; }, far: true },
    { id: 'footB', len: 21, prof: [3.2, 3.6, 3.3, 2.6, 1.6], off: [-.6, -.5, -.3, -.1, 0], pal: function () { return 'boot'; }, far: true },
    { id: 'uarmB', len: 28, prof: [4.8, 4.6, 4.1, 3.6, 3.2], pal: function (u) { return u < .38 ? 'shirt' : 'skin'; }, far: true },
    { id: 'farmB', len: 26, prof: [3.4, 3.5, 3.1, 2.7, 2.9], pal: function () { return 'skin'; }, far: true },
    { id: 'torso', len: 54, prof: [9.6, 8.9, 9.6, 11.6, 10.4], off: [0, .3, 1.2, 2.2, 1.2], pal: function (u) { return u < .17 ? 'shorts' : 'shirt'; } },
    { id: 'neck', len: 9, prof: [4.2, 3.8, 3.6], off: [0, .4, .8], pal: function () { return 'face'; } },
    { id: 'head', circle: true, r: 9.4, pal: function (x, y) { return (y < -2.5 || x < -4.5) ? 'hair' : 'face'; } },
    { id: 'thighF', len: 44, prof: [7.6, 8.2, 7.6, 6.4, 5.2], pal: function (u) { return u < .42 ? 'shorts' : 'skin'; } },
    { id: 'shinF', len: 43, prof: [5, 6.2, 5.3, 3.9, 3.1], off: [0, -0.9, -0.6, 0, 0], pal: function (u) { return u > .22 ? 'sock' : 'skin'; } },
    { id: 'footF', len: 21, prof: [3.2, 3.6, 3.3, 2.6, 1.6], off: [-.6, -.5, -.3, -.1, 0], pal: function () { return 'boot'; } },
    { id: 'uarmF', len: 28, prof: [4.8, 4.6, 4.1, 3.6, 3.2], pal: function (u) { return u < .38 ? 'shirt' : 'skin'; } },
    { id: 'farmF', len: 26, prof: [3.4, 3.5, 3.1, 2.7, 2.9], pal: function () { return 'skin'; } }
  ];
  function sampleProf(p, u) {
    var x = u * (p.length - 1), i = Math.min(p.length - 2, Math.floor(x)), f = x - i;
    var s = f * f * (3 - 2 * f);
    return p[i] + (p[i + 1] - p[i]) * s;
  }

  var CELL = 2.7;
  BONES.forEach(function (b) {
    b.parts = [];
    if (b.circle) {
      for (var x = -b.r; x <= b.r; x += CELL) for (var y = -b.r; y <= b.r; y += CELL) {
        /* Голова трохи овальна, з потилицею */
        var ex = x / (b.r * (x < 0 ? 1.05 : 0.95)), ey = y / (b.r * 1.08);
        if (ex * ex + ey * ey > 1) continue;
        b.parts.push(mk(x, y, pick(PAL[b.pal(x, y)]), b.far));
      }
      return;
    }
    for (var s = 0; s <= b.len + 0.01; s += CELL * 0.9) {
      var u = s / b.len, r = sampleProf(b.prof, u), o = b.off ? sampleProf(b.off, u) : 0;
      for (var v = -r; v <= r; v += CELL * 0.9) {
        b.parts.push(mk(u, v + o, pick(PAL[b.pal(u)]), b.far));
      }
    }
  });
  function mk(u, v, col, far) {
    var ang = Math.random() * Math.PI * 2, rad = 0.35 + Math.random() * 0.75;
    return {
      u: u, v: v, col: col, far: !!far,
      sz: CELL * (0.7 + Math.random() * 0.28),
      sx: Math.cos(ang) * rad, sy: Math.sin(ang) * rad * 0.7,
      d: Math.random() * 0.62, tw: Math.random() * Math.PI * 2,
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

  function pose(t) {
    var lean = (9 + 2 * Math.sin(4 * Math.PI * (t - 0.1))) * RAD;  // нахил корпусу
    var LN = legLocal(t, [0, 0]), LF = legLocal(t + 0.5, [0, 0]);
    function low(L) { return Math.max(L.heel[1], L.toe[1], L.ankle[1] + 3.2); }
    /* Таз опускається до опорної стопи; у фазі польоту — підйом */
    var contact = Math.max(low(LN), low(LF));
    var tt = t % 0.5;
    var flight = tt > 0.37 && tt < 0.5 ? Math.sin(Math.PI * (tt - 0.37) / 0.13) * 4.2 : 0;
    var hipY = -contact - flight;
    var hip = [0, hipY];
    function shift(L) {
      return { knee: [L.knee[0], L.knee[1] + hipY], ankle: [L.ankle[0], L.ankle[1] + hipY], heel: [L.heel[0], L.heel[1] + hipY], toe: [L.toe[0], L.toe[1] + hipY] };
    }
    var N = shift(LN), F = shift(LF);
    var up = [Math.sin(lean), -Math.cos(lean)];
    var chest = add(hip, up, 54);
    var neckTop = add(chest, [Math.sin(lean * 0.4), -Math.cos(lean * 0.4)], 9);
    var head = [neckTop[0] + 1.5, neckTop[1] - 8.6];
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
    S = Math.min(H_ / 205, W_ / 220);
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

    /* М'яка «тілесна» підкладка: силует читається як людина ще до повного збору */
    var bodyA = clamp01((Pg - 0.35) / 0.5) * 0.16;
    var formSum = 0;
    for (var b = 0; b < BONES.length; b++) {
      var bone = BONES[b], seg = P[bone.id];
      var A = seg[0], B = seg[1] || seg[0];
      var dx = B[0] - A[0], dy = B[1] - A[1];
      var len = Math.sqrt(dx * dx + dy * dy) || 1;
      var nx = -dy / len, ny = dx / len;
      /* Перпендикуляр завжди дивиться «вперед» (+x), щоб литки/груди були з правильного боку */
      if (!bone.circle && nx < 0) { nx = -nx; ny = -ny; }

      if (bodyA > 0 && !bone.circle) {
        ctx.strokeStyle = 'rgba(71,198,63,' + (bodyA * (bone.far ? .6 : 1)) + ')';
        ctx.lineCap = 'round';
        ctx.lineWidth = sampleProf(bone.prof, .5) * 2 * S;
        ctx.beginPath(); ctx.moveTo(CX + A[0] * S, GY + A[1] * S); ctx.lineTo(CX + B[0] * S, GY + B[1] * S); ctx.stroke();
      }

      var parts = bone.parts;
      for (var q = 0; q < parts.length; q++) {
        var p = parts[q], lx, ly;
        if (bone.circle) { lx = A[0] + p.u; ly = A[1] + p.v; }
        else { lx = A[0] + dx * p.u + nx * p.v; ly = A[1] + dy * p.u + ny * p.v; }
        var tx = CX + lx * S, ty = GY + ly * S;
        var f = ease(clamp01((Pg * 1.45 - p.d) / 0.55));
        formSum += f;
        var sx = W_ / 2 + p.sx * W_ * 0.5, sy = H_ * 0.45 + p.sy * H_ * 0.5;
        var x = sx + (tx - sx) * f, y = sy + (ty - sy) * f;
        p.x = x; p.y = y;
        var size = p.sz * S * (0.45 + 0.55 * f);
        var tw = f < 1 ? 0.45 + 0.4 * Math.sin(now / 260 + p.tw) : 1;
        ctx.globalAlpha = (0.35 + 0.65 * f) * tw * (p.far ? 0.55 : 1);
        ctx.fillStyle = p.col;
        ctx.fillRect(x - size / 2, y - size / 2, size, size);
      }
    }
    ctx.globalAlpha = 1;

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

  var lastNow = performance.now();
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
    var hz = 1.18 + 0.27 * shown + Math.min(0.25, Math.max(0, shown - before) * 6);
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
