/* =========================================================
   ЛОАДЕР у стилі референсу (internationalclubnetwork.at):
   світлий екран з точковою сіткою, людина з піксельної мозаїки
   йде кроком і розганяється в біг разом із реальним прогресом,
   пікселі відлітають назад; шкала: словесний знак, %, піксельна
   доріжка з іскрою, підпис, таймер; вихід — шторка вгору.
   Фігура — власна процедурна анімація (не відео референсу),
   кольори — «Полісся».
   ========================================================= */
(function () {
  'use strict';
  var root = document.getElementById('loader');
  if (!root) return;
  var de = document.documentElement;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var HOLD = /[?&]runner=hold/.test(location.search);
  de.classList.add('is-loading');

  var pctEl = document.getElementById('loader-pct');
  var timeEl = document.getElementById('loader-time');
  var canvas = document.getElementById('runner-canvas');
  var ctx = canvas.getContext('2d');

  var repeat = false;
  try { repeat = sessionStorage.getItem('polissya-loaded') === '1'; sessionStorage.setItem('polissya-loaded', '1'); } catch (e) {}
  var MIN = reduced ? 500 : (repeat ? 1600 : 3200);
  var MAX = 9000;

  /* ---------------- Реальний прогрес (як у референсі) ---------------- */
  var target = 0.06, shown = 0, loaded = false, finishing = false, done = false, doneAt = 0;
  var start = performance.now();
  var items = [];
  function track(el) {
    if (el.__tracked) return; el.__tracked = 1;
    if (el.tagName === 'IMG') { if (el.loading === 'lazy' && !el.complete) return; items.push(function () { return el.complete; }); return; }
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
    var t = 0.06 + 0.16 * (domReady ? 1 : 0) + 0.06 * (fontsReady ? 1 : 0) + 0.66 * (n ? ok / n : 0);
    if (loaded) t = 1;
    if (t > target) target = t;
  }
  measure();
  var measureTimer = setInterval(measure, 90);

  /* ---------------- Палітра мозаїки («Полісся» на світлому тлі) ---------------- */
  var C = {
    g: [71, 198, 63], gd: [46, 138, 41], gdd: [29, 90, 26], y: [255, 215, 0], yd: [214, 170, 0],
    k: [17, 21, 17], gl: [143, 227, 136], gr: [120, 128, 118]
  };
  function pick(w) {
    var r = Math.random(), acc = 0;
    for (var i = 0; i < w.length; i += 2) { acc += w[i + 1]; if (r <= acc) return C[w[i]]; }
    return C[w[w.length - 2]];
  }
  var PAL = {
    shirt: ['g', .34, 'gd', .2, 'y', .14, 'gdd', .1, 'gl', .12, 'k', .1],
    shorts: ['k', .4, 'gdd', .3, 'gd', .2, 'y', .1],
    skin: ['gl', .26, 'g', .22, 'y', .18, 'gd', .14, 'gr', .1, 'yd', .1],
    sock: ['y', .5, 'yd', .2, 'g', .2, 'k', .1],
    boot: ['k', .55, 'gdd', .25, 'y', .2],
    hair: ['k', .45, 'gdd', .35, 'gd', .2],
    face: ['gl', .3, 'g', .22, 'y', .2, 'gd', .14, 'gr', .14]
  };
  function shade(rgb, f) { return 'rgb(' + Math.round(rgb[0] * f) + ',' + Math.round(rgb[1] * f) + ',' + Math.round(rgb[2] * f) + ')'; }

  /* ---------------- Ключові кадри: КРОК і БІГ ----------------
     Цикл 0..1 від торкання п'ятою ближньої ноги. Градуси.
     Стегно + вперед, коліно + згин, стопа + носок угору. */
  var WALK = {
    hip: [[0, 21], [.12, 16], [.3, 2], [.5, -13], [.6, -9], [.72, 6], [.85, 20], [.93, 23], [1, 21]],
    knee: [[0, 3], [.12, 16], [.25, 8], [.42, 6], [.55, 28], [.67, 58], [.78, 42], [.9, 8], [1, 3]],
    ank: [[0, 2], [.08, -6], [.3, 6], [.48, 8], [.6, -16], [.72, -4], [.86, 2], [1, 2]],
    sh: [[0, -16], [.25, -4], [.5, 16], [.75, 4], [1, -16]],
    el: [[0, 18], [.25, 26], [.5, 38], [.75, 26], [1, 18]]
  };
  var RUN = {
    hip: [[0, 27], [.08, 22], [.18, 10], [.28, -3], [.38, -15], [.46, -18], [.55, -8], [.65, 14], [.75, 33], [.85, 41], [.93, 34], [1, 27]],
    knee: [[0, 12], [.08, 30], [.16, 40], [.26, 30], [.38, 16], [.48, 48], [.58, 92], [.68, 118], [.76, 108], [.85, 62], [.93, 20], [1, 12]],
    ank: [[0, 4], [.08, 12], [.18, 20], [.3, 8], [.38, -24], [.48, -20], [.6, -6], [.72, 6], [.86, 10], [1, 4]],
    sh: [[0, -36], [.15, -22], [.3, 4], [.5, 30], [.65, 16], [.8, -16], [1, -36]],
    el: [[0, 72], [.25, 88], [.5, 112], [.75, 92], [1, 72]]
  };
  function kf(K, t) {
    t = ((t % 1) + 1) % 1;
    for (var i = 0; i < K.length - 1; i++) {
      if (t >= K[i][0] && t <= K[i + 1][0]) {
        var p0 = K[i === 0 ? K.length - 2 : i - 1][1], p1 = K[i][1], p2 = K[i + 1][1], p3 = K[i + 2 < K.length ? i + 2 : 1][1];
        var u = (t - K[i][0]) / (K[i + 1][0] - K[i][0]), u2 = u * u, u3 = u2 * u;
        return 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
      }
    }
    return K[0][1];
  }
  var RAD = Math.PI / 180;
  var gait = 0; // 0 — крок, 1 — біг
  function J(name, t) { var w = kf(WALK[name], t), r = kf(RUN[name], t); return (w + (r - w) * gait) * RAD; }

  /* ---------------- Анатомія ---------------- */
  var BONES = [
    { id: 'uarmB', len: 28, bend: 0.5, prof: [5, 4.7, 4.2, 3.7, 3.3], pal: function (u) { return u < .38 ? 'shirt' : 'skin'; }, far: true },
    { id: 'farmB', len: 26, bend: 0, prof: [3.5, 3.6, 3.2, 2.8, 3.1], pal: function () { return 'skin'; }, far: true },
    { id: 'thighB', len: 44, bend: 1.2, prof: [7.8, 8.4, 7.8, 6.6, 5.4], pal: function (u) { return u < .42 ? 'shorts' : 'skin'; }, far: true },
    { id: 'shinB', len: 43, bend: -0.9, prof: [5.2, 6.3, 5.4, 4, 3.3], off: [0, -0.9, -0.6, 0, 0], pal: function (u) { return u > .22 ? 'sock' : 'skin'; }, far: true },
    { id: 'footB', len: 21, bend: -0.6, prof: [3.4, 3.8, 3.4, 2.7, 1.8], off: [-.6, -.5, -.3, -.1, 0], pal: function () { return 'boot'; }, far: true },
    { id: 'torso', len: 54, bend: -3.2, prof: [9.8, 9.2, 9.8, 11.4, 10.6, 9.2], off: [-.4, .4, 1.4, 2, 1.2, .4], pal: function (u) { return u < .17 ? 'shorts' : 'shirt'; } },
    { id: 'neck', len: 10, bend: 0.8, prof: [5.4, 4.3, 4.1], off: [0, .5, .9], pal: function () { return 'face'; } },
    { id: 'head', head: true },
    { id: 'thighF', len: 44, bend: 1.2, prof: [7.8, 8.4, 7.8, 6.6, 5.4], pal: function (u) { return u < .42 ? 'shorts' : 'skin'; } },
    { id: 'shinF', len: 43, bend: -0.9, prof: [5.2, 6.3, 5.4, 4, 3.3], off: [0, -0.9, -0.6, 0, 0], pal: function (u) { return u > .22 ? 'sock' : 'skin'; } },
    { id: 'footF', len: 21, bend: -0.6, prof: [3.4, 3.8, 3.4, 2.7, 1.8], off: [-.6, -.5, -.3, -.1, 0], pal: function () { return 'boot'; } },
    { id: 'uarmF', len: 28, bend: 0.5, prof: [5, 4.7, 4.2, 3.7, 3.3], pal: function (u) { return u < .38 ? 'shirt' : 'skin'; } },
    { id: 'farmF', len: 26, bend: 0, prof: [3.5, 3.6, 3.2, 2.8, 3.1], pal: function () { return 'skin'; } }
  ];
  function sampleProf(p, u) {
    var x = u * (p.length - 1), i = Math.min(p.length - 2, Math.floor(x)), f = x - i, s = f * f * (3 - 2 * f);
    return p[i] + (p[i + 1] - p[i]) * s;
  }
  function inHead(x, y) {
    var a = (x + 0.4) / 10.4, b = (y + 1.6) / 10.8, c = (x - 2.6) / 7.2, d = (y - 4.2) / 7.6;
    return a * a + b * b <= 1 || c * c + d * d <= 1;
  }

  /* Мозаїка: щільна сітка плиток у локальних координатах кістки — кольори
     «прикріплені» до тіла; затінення по краях дає об'єм як у 3D-моделі */
  var CELL = 2.15;
  var ALL = [];
  BONES.forEach(function (b) {
    b.tiles = [];
    var x, y;
    if (b.head) {
      for (x = -11; x <= 10.5; x += CELL) for (y = -12.6; y <= 12; y += CELL) {
        if (!inHead(x, y)) continue;
        var hair = y < -3.2 + x * 0.22 || (x < -5 && y < 4);
        var rr = Math.min(1, Math.sqrt(((x + .4) / 10.4) * ((x + .4) / 10.4) + ((y + 1.6) / 10.8) * ((y + 1.6) / 10.8)));
        var sh = 0.66 + 0.34 * Math.sqrt(Math.max(0, 1 - rr * rr));
        tile(b, x, y, pick(PAL[hair ? 'hair' : 'face']), sh);
      }
      return;
    }
    var step = CELL * 0.92;
    for (var s = 0; s <= b.len + 0.01; s += step) {
      var u = s / b.len, r = sampleProf(b.prof, u), o = b.off ? sampleProf(b.off, u) : 0;
      var n = Math.max(1, Math.round((2 * r) / step));
      for (var j = 0; j <= n; j++) {
        var v = -r + (2 * r) * (j / n);
        var c = v / r; // -1 (спина) .. 1 (перед)
        var shd = 0.6 + 0.4 * Math.sqrt(Math.max(0, 1 - c * c)) + 0.06 * c;
        tile(b, u, v + o, pick(PAL[b.pal(u)]), shd);
      }
    }
  });
  function tile(b, u, v, rgb, sh) {
    var f = Math.min(1.08, sh * (b.far ? 0.8 : 1) * (0.94 + Math.random() * 0.12));
    var t = { u: u, v: v, col: shade(rgb, f), sz: CELL * (0.8 + Math.random() * 0.12), x: 0, y: 0 };
    b.tiles.push(t); ALL.push(t);
  }

  /* ---------------- Поза ---------------- */
  function dir(a) { return [Math.sin(a), Math.cos(a)]; }
  function add(p, d, l) { return [p[0] + d[0] * l, p[1] + d[1] * l]; }
  function legLocal(t) {
    var a = J('hip', t), k = J('knee', t), an = J('ank', t);
    var knee = add([0, 0], dir(a), 44);
    var sA = a - k;
    var ankle = add(knee, dir(sA), 43);
    var fd = dir(sA + Math.PI / 2 + an);
    return { knee: knee, ankle: ankle, heel: add(ankle, fd, -5), toe: add(ankle, fd, 16) };
  }
  function pose(t) {
    var lean = (3 + 6 * gait + 2 * gait * Math.sin(4 * Math.PI * (t - 0.1))) * RAD;
    var LN = legLocal(t), LF = legLocal(t + 0.5);
    function low(L) { return Math.max(L.heel[1], L.toe[1], L.ankle[1] + 3.2); }
    var contact = Math.max(low(LN), low(LF));
    var tt = t % 0.5;
    var flight = tt > 0.37 && tt < 0.5 ? Math.sin(Math.PI * (tt - 0.37) / 0.13) * 4.2 * gait : 0;
    var hipY = -contact - flight;
    var hip = [0, hipY];
    function sh(L) { return { knee: [L.knee[0], L.knee[1] + hipY], ankle: [L.ankle[0], L.ankle[1] + hipY], heel: [L.heel[0], L.heel[1] + hipY], toe: [L.toe[0], L.toe[1] + hipY] }; }
    var N = sh(LN), F = sh(LF);
    var up = [Math.sin(lean), -Math.cos(lean)];
    var chest = add(hip, up, 54);
    var neckTop = add(chest, [Math.sin(lean * 1.6 + .12), -Math.cos(lean * 1.6 + .12)], 10);
    var head = [neckTop[0] + 0.6, neckTop[1] - 8.4];
    var sw = Math.sin(2 * Math.PI * t) * 1.6;
    var s0 = add(hip, up, 48), shN = [s0[0] - sw, s0[1]], shF = [s0[0] + sw, s0[1]];
    function arm(sp, ph) {
      var ua = J('sh', ph) + 4 * RAD, el = J('el', ph);
      var elbow = add(sp, dir(ua), 28);
      return [elbow, add(elbow, dir(ua + el), 26)];
    }
    var aN = arm(shN, t + 0.5), aF = arm(shF, t);
    return {
      torso: [hip, chest], neck: [chest, neckTop], head: [head],
      thighF: [hip, N.knee], shinF: [N.knee, N.ankle], footF: [N.heel, N.toe],
      thighB: [hip, F.knee], shinB: [F.knee, F.ankle], footB: [F.heel, F.toe],
      uarmF: [shN, aN[0]], farmF: [aN[0], aN[1]], uarmB: [shF, aF[0]], farmB: [aF[0], aF[1]]
    };
  }
  function frameOf(A, B, bend) {
    var dx = B[0] - A[0], dy = B[1] - A[1], L = Math.sqrt(dx * dx + dy * dy) || 1;
    var nx = -dy / L, ny = dx / L;
    if (nx < -0.05 || (Math.abs(nx) <= 0.05 && ny < 0)) { nx = -nx; ny = -ny; }
    var Cc = [(A[0] + B[0]) / 2 + nx * bend, (A[1] + B[1]) / 2 + ny * bend];
    return function (u, v) {
      var iu = 1 - u;
      var px = iu * iu * A[0] + 2 * u * iu * Cc[0] + u * u * B[0];
      var py = iu * iu * A[1] + 2 * u * iu * Cc[1] + u * u * B[1];
      var tx = 2 * iu * (Cc[0] - A[0]) + 2 * u * (B[0] - Cc[0]);
      var ty = 2 * iu * (Cc[1] - A[1]) + 2 * u * (B[1] - Cc[1]);
      var tl = Math.sqrt(tx * tx + ty * ty) || 1;
      var mx = -ty / tl, my = tx / tl;
      if (mx * nx + my * ny < 0) { mx = -mx; my = -my; }
      return [px + mx * v, py + my * v];
    };
  }

  /* ---------------- Полотно ---------------- */
  var W_ = 0, H_ = 0, DPR = 1, S = 1, CX = 0, GY = 0;
  function resize() {
    var r = canvas.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W_ = Math.max(1, r.width); H_ = Math.max(1, r.height);
    canvas.width = Math.round(W_ * DPR); canvas.height = Math.round(H_ * DPR);
    S = Math.min(H_ / 222, W_ / 122);
    CX = W_ * 0.5; GY = H_ * 0.86;
  }
  resize();
  window.addEventListener('resize', resize);

  var shed = [];
  var cyc = 0;

  function render(P, fade) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W_, H_);

    /* Пікселі, що відлітають позаду */
    for (var j = shed.length - 1; j >= 0; j--) {
      var d = shed[j];
      d.x += d.vx; d.y += d.vy; d.vy -= 0.004; d.life -= 1;
      if (d.life <= 0) { shed.splice(j, 1); continue; }
      ctx.globalAlpha = Math.min(1, d.life / d.max * 1.4) * fade;
      ctx.fillStyle = d.col;
      ctx.fillRect(d.x, d.y, d.s, d.s);
    }
    ctx.globalAlpha = fade;

    for (var b = 0; b < BONES.length; b++) {
      var bone = BONES[b], seg = P[bone.id], tiles = bone.tiles, k, t, lp, sz;
      var fr = bone.head ? null : frameOf(seg[0], seg[1], bone.bend || 0);
      for (k = 0; k < tiles.length; k++) {
        t = tiles[k];
        lp = bone.head ? [seg[0][0] + t.u, seg[0][1] + t.v] : fr(t.u, t.v);
        t.x = CX + lp[0] * S; t.y = GY + lp[1] * S;
        sz = t.sz * S;
        ctx.fillStyle = t.col;
        ctx.fillRect(t.x - sz / 2, t.y - sz / 2, sz, sz);
      }
    }
    ctx.globalAlpha = 1;

    if (!reduced) {
      var n = 2 + Math.round(gait * 3);
      for (var q = 0; q < n; q++) {
        var src = ALL[(Math.random() * ALL.length) | 0];
        if (src.x > CX + 6 * S) continue; // з задньої половини тіла
        shed.push({ x: src.x, y: src.y, vx: -(0.4 + Math.random() * (0.8 + gait * 1.6)) * S * 0.5, vy: -(Math.random() * 0.35) * S * 0.3,
          life: 30 + Math.random() * 40, max: 70, s: Math.max(1.5, CELL * S * (0.35 + Math.random() * 0.5)), col: src.col });
      }
    }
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
    var goal = Math.min(target, Math.min(1, elapsed / MIN));
    shown += (goal - shown) * (loaded ? 0.16 : 0.085);
    if (goal === 1 && shown > 0.997) shown = 1;
    if (HOLD) shown = Math.min(1, (elapsed % 9000) / 4500);

    /* Крок → біг: як у відео референсу, фігура розганяється з прогресом */
    var gT = Math.max(0, Math.min(1, (shown - 0.2) / 0.55));
    gT = gT * gT * (3 - 2 * gT);
    gait += (gT - gait) * 0.05;
    var hz = 0.95 + 0.47 * gait;
    if (!reduced) cyc += hz * dt;

    root.style.setProperty('--p', shown.toFixed(4));
    pctEl.textContent = Math.round(shown * 100);
    if (!finishing) timeEl.textContent = fmt(elapsed);
    render(pose(cyc % 1), Math.min(1, elapsed / 350));

    if (HOLD) { requestAnimationFrame(frame); return; }
    if (shown === 1 && !finishing) { finishing = true; doneAt = now; root.dataset.state = 'complete'; timeEl.textContent = fmt(elapsed); }
    if (finishing && now - doneAt > (reduced ? 150 : 1100)) { exit(); return; }
    requestAnimationFrame(frame);
  }

  if (HOLD) window.__runnerAt = function (t, g) { gait = g; render(pose(t), 1); };

  function exit() {
    done = true;
    clearInterval(measureTimer);
    root.dataset.state = 'leaving';
    de.classList.remove('is-loading');
    window.__loaderDone = true;
    window.dispatchEvent(new CustomEvent('loader:done'));
    setTimeout(function () { root.dataset.state = 'gone'; window.removeEventListener('resize', resize); }, reduced ? 250 : 950);
  }
  window.addEventListener('pageshow', function (e) { if (e.persisted && !done) exit(); });
  requestAnimationFrame(frame);
})();
