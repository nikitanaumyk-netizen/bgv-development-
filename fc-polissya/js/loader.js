/* =========================================================
   ЛОАДЕР: футболіст із «зірок» біжить полем.
   Механіка як у референсу (ICN): реальний прогрес завантаження
   керує анімацією фігури, лічильником % і таймером; вихід — шторка вгору.
   Фігура — власна процедурна анімація на canvas (без відео/сторонніх ассетів):
   зорі злітаються у гравця в міру завантаження — «з сузір'я у зграю».
   ========================================================= */
(function () {
  'use strict';
  var root = document.getElementById('loader');
  if (!root) return;
  var de = document.documentElement;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  de.classList.add('is-loading');

  var pctEl = document.getElementById('loader-pct');
  var timeEl = document.getElementById('loader-time');
  var canvas = document.getElementById('runner-canvas');
  var ctx = canvas.getContext('2d');

  /* Повторний візит у межах сесії — коротший лоадер */
  var repeat = false;
  try { repeat = sessionStorage.getItem('polissya-loaded') === '1'; sessionStorage.setItem('polissya-loaded', '1'); } catch (e) {}
  var MIN = reduced ? 500 : (repeat ? 1300 : 2600);
  var MAX = 9000;

  /* ---------------- Вимір реального прогресу ---------------- */
  var target = 0.05, shown = 0, prevShown = 0, loaded = false, finishing = false, done = false, doneAt = 0;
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
  var G = '#47C63F', GD = '#2E8A29', GL = '#8FE388', Y = '#FFD700', W = '#FFFFFF', GDD = '#1D5A1A';
  function pick(weights) {
    var r = Math.random(), acc = 0;
    for (var i = 0; i < weights.length; i += 2) { acc += weights[i + 1]; if (r <= acc) return weights[i]; }
    return weights[weights.length - 2];
  }
  var PAL = {
    shirt: [G, .46, GD, .2, GL, .12, Y, .1, W, .12],
    shorts: [GDD, .45, GD, .25, W, .2, G, .1],
    skin: [GL, .35, G, .3, W, .25, Y, .1],
    sock: [Y, .55, G, .25, W, .2],
    boot: [W, .6, Y, .4],
    head: [W, .45, GL, .25, Y, .15, G, .15]
  };

  /* ---------------- Скелет ---------------- */
  /* Одиниці — «юніти» фігури (~175 у висоту). Кути: 0 = вниз, + = вперед. */
  var BONES = [
    // name, length, r0, r1, palette(u) , layer
    { id: 'thighF', len: 44, r0: 8.5, r1: 6, pal: function (u) { return u < .42 ? 'shorts' : 'skin'; }, side: 1 },
    { id: 'shinF', len: 42, r0: 5.8, r1: 4, pal: function (u) { return u > .3 ? 'sock' : 'skin'; }, side: 1 },
    { id: 'footF', len: 15, r0: 3.6, r1: 2.6, pal: function () { return 'boot'; }, side: 1 },
    { id: 'thighB', len: 44, r0: 8.5, r1: 6, pal: function (u) { return u < .42 ? 'shorts' : 'skin'; }, side: -1 },
    { id: 'shinB', len: 42, r0: 5.8, r1: 4, pal: function (u) { return u > .3 ? 'sock' : 'skin'; }, side: -1 },
    { id: 'footB', len: 15, r0: 3.6, r1: 2.6, pal: function () { return 'boot'; }, side: -1 },
    { id: 'torso', len: 58, r0: 11, r1: 13.5, pal: function (u) { return u < .2 ? 'shorts' : 'shirt'; }, side: 0 },
    { id: 'uarmF', len: 27, r0: 5, r1: 4, pal: function (u) { return u < .45 ? 'shirt' : 'skin'; }, side: 1 },
    { id: 'farmF', len: 25, r0: 4, r1: 3.4, pal: function () { return 'skin'; }, side: 1 },
    { id: 'uarmB', len: 27, r0: 5, r1: 4, pal: function (u) { return u < .45 ? 'shirt' : 'skin'; }, side: -1 },
    { id: 'farmB', len: 25, r0: 4, r1: 3.4, pal: function () { return 'skin'; }, side: -1 },
    { id: 'head', len: 0, r0: 11, r1: 11, pal: function () { return 'head'; }, side: 0, circle: true }
  ];
  /* Порядок малювання: дальні кінцівки → тулуб → ближні */
  var ORDER = ['uarmB', 'farmB', 'thighB', 'shinB', 'footB', 'torso', 'head', 'thighF', 'shinF', 'footF', 'uarmF', 'farmF'];

  var CELL = 3.3;
  var particles = [];
  function buildParticles() {
    particles = [];
    BONES.forEach(function (b, bi) {
      if (b.circle) {
        for (var x = -b.r0; x <= b.r0; x += CELL) for (var y = -b.r0; y <= b.r0; y += CELL) {
          if (x * x + y * y > b.r0 * b.r0) continue;
          particles.push(mk(bi, x, y, pick(PAL.head), b.side));
        }
        return;
      }
      for (var s = 0; s <= b.len; s += CELL) {
        var u = s / b.len, r = b.r0 + (b.r1 - b.r0) * u;
        for (var v = -r; v <= r; v += CELL) {
          particles.push(mk(bi, u, v, pick(PAL[b.pal(u)]), b.side));
        }
      }
    });
    function mk(bi, u, v, col, side) {
      var ang = Math.random() * Math.PI * 2, rad = 0.35 + Math.random() * 0.75;
      return {
        b: bi, u: u, v: v, col: col,
        dim: side === -1,
        sz: CELL * (0.62 + Math.random() * 0.3),
        sx: Math.cos(ang) * rad, sy: Math.sin(ang) * rad * 0.7, // розкид у частках розміру полотна
        d: Math.random() * 0.62,
        tw: Math.random() * Math.PI * 2,
        x: 0, y: 0
      };
    }
  }
  buildParticles();
  var boneIndex = {};
  BONES.forEach(function (b, i) { boneIndex[b.id] = i; });

  /* ---------------- Поза бігу ---------------- */
  function dir(a) { return [Math.sin(a), Math.cos(a)]; }
  function pose(t) {
    var P = {};
    var lean = 0.2;
    var bounce = 3.2 * Math.cos(2 * t);
    var hip = [0, -84 + bounce];
    var up = [Math.sin(lean), -Math.cos(lean)];
    var neck = [hip[0] + up[0] * 58, hip[1] + up[1] * 58];
    var shoulder = [hip[0] + up[0] * 52, hip[1] + up[1] * 52];
    P.torso = [hip, neck];
    P.head = [[neck[0] + up[0] * 13 + 2.5, neck[1] + up[1] * 13]];

    function leg(ph, key) {
      var a = 0.12 + 0.64 * Math.sin(ph);
      var k = 0.22 + 1.3 * Math.pow(Math.max(0, Math.cos(ph + 0.5)), 1.2);
      var s = a - k;
      var d1 = dir(a), knee = [hip[0] + d1[0] * 44, hip[1] + d1[1] * 44];
      var d2 = dir(s), ankle = [knee[0] + d2[0] * 42, knee[1] + d2[1] * 42];
      var fa = s + Math.PI / 2 - 0.15 + 0.35 * Math.max(0, -Math.sin(ph));
      var d3 = dir(fa), toe = [ankle[0] + d3[0] * 15, ankle[1] + d3[1] * 15];
      P['thigh' + key] = [hip, knee];
      P['shin' + key] = [knee, ankle];
      P['foot' + key] = [ankle, toe];
    }
    function arm(ph, key) {
      var u = -0.78 * Math.sin(ph) + 0.08;
      var f = u + 1.45 + 0.25 * Math.cos(ph);
      var d1 = dir(u), elbow = [shoulder[0] + d1[0] * 27, shoulder[1] + d1[1] * 27];
      var d2 = dir(f), hand = [elbow[0] + d2[0] * 25, elbow[1] + d2[1] * 25];
      P['uarm' + key] = [shoulder, elbow];
      P['farm' + key] = [elbow, hand];
    }
    leg(t, 'F'); leg(t + Math.PI, 'B');
    arm(t, 'F'); arm(t + Math.PI, 'B');
    return P;
  }

  /* ---------------- Полотно ---------------- */
  var W_ = 0, H_ = 0, DPR = 1, S = 1, CX = 0, GY = 0;
  function resize() {
    var r = canvas.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W_ = Math.max(1, r.width); H_ = Math.max(1, r.height);
    canvas.width = Math.round(W_ * DPR); canvas.height = Math.round(H_ * DPR);
    S = Math.min(H_ / 200, W_ / 220);
    CX = W_ * 0.47; GY = H_ * 0.84;
  }
  resize();
  window.addEventListener('resize', resize);

  /* Задній план: дрібні зорі */
  var bgStars = [];
  for (var i = 0; i < 70; i++) bgStars.push({ x: Math.random(), y: Math.random() * 0.75, r: Math.random() * 1.2 + 0.3, t: Math.random() * 6 });

  var trail = [];
  var phase = 0, scroll = 0;

  function ease(x) { return 1 - Math.pow(1 - x, 3); }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

  function drawPitch(alphaAll) {
    /* Тінь під гравцем */
    var sh = ctx.createRadialGradient(CX, GY + 2 * S, 0, CX, GY + 2 * S, 70 * S);
    sh.addColorStop(0, 'rgba(71,198,63,' + (0.28 * alphaAll) + ')');
    sh.addColorStop(1, 'rgba(71,198,63,0)');
    ctx.fillStyle = sh;
    ctx.beginPath(); ctx.ellipse(CX, GY + 2 * S, 70 * S, 9 * S, 0, 0, Math.PI * 2); ctx.fill();

    /* Смуги газону в перспективі (рухаються назустріч) */
    var bandH = 34 * S, stripe = 46 * S;
    var off = -(scroll % (stripe * 2));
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

    /* Лінія поля */
    var lg = ctx.createLinearGradient(0, 0, W_, 0);
    lg.addColorStop(0, 'rgba(255,255,255,0)');
    lg.addColorStop(0.5, 'rgba(255,255,255,' + (0.45 * alphaAll) + ')');
    lg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, GY, W_, Math.max(1, 1.2 * S));

    /* Розмітка, що пробігає: штрафна точка та дуга */
    var period = 420 * S;
    var mx = W_ + 60 * S - ((scroll * 0.9) % (W_ + period));
    var fadeM = Math.max(0, 1 - Math.abs(mx - W_ / 2) / (W_ * 0.55)) * alphaAll;
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.28 * fadeM) + ')';
    ctx.lineWidth = Math.max(1, 1.2 * S);
    ctx.beginPath(); ctx.ellipse(mx, GY + bandH * 0.55, 46 * S, 10 * S, 0, Math.PI * 1.02, Math.PI * 1.98, true); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,' + (0.5 * fadeM) + ')';
    ctx.beginPath(); ctx.ellipse(mx, GY + bandH * 0.55, 2.4 * S, 1.1 * S, 0, 0, Math.PI * 2); ctx.fill();
  }

  function drawBall(t, alpha) {
    if (alpha <= 0) return;
    var r = 7 * S;
    var bx = CX + (34 + 6 * Math.sin(t)) * S;
    var hop = Math.max(0, Math.sin(t * 2 + 0.6)) * 3 * S;
    var by = GY - r - hop;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.ellipse(bx, GY + 1, r * 0.9, r * 0.25, 0, 0, Math.PI * 2); ctx.fill();
    ctx.translate(bx, by); ctx.rotate(scroll / r);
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

  function render(now, P) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W_, H_);

    /* Фонові зорі */
    for (var i = 0; i < bgStars.length; i++) {
      var s = bgStars[i];
      var a = 0.25 + 0.35 * Math.sin(now / 700 + s.t);
      ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
      ctx.fillRect(s.x * W_, s.y * H_, s.r, s.r);
    }

    drawPitch(clamp01(P * 1.6));

    var pp = pose(phase);
    var formAll = 0, n = particles.length;

    /* Пил/зорі, що злітають позаду гравця */
    for (var j = trail.length - 1; j >= 0; j--) {
      var tr = trail[j];
      tr.x += tr.vx; tr.y += tr.vy; tr.life -= 1;
      if (tr.life <= 0) { trail.splice(j, 1); continue; }
      ctx.globalAlpha = (tr.life / tr.max) * 0.8;
      ctx.fillStyle = tr.col;
      ctx.fillRect(tr.x, tr.y, tr.s, tr.s);
    }
    ctx.globalAlpha = 1;

    for (var o = 0; o < ORDER.length; o++) {
      var bi = boneIndex[ORDER[o]], bone = BONES[bi], seg = pp[bone.id];
      var A = seg[0], B = seg[1] || seg[0];
      var dx = B[0] - A[0], dy = B[1] - A[1];
      var len = Math.sqrt(dx * dx + dy * dy) || 1;
      var nx = -dy / len, ny = dx / len;
      for (var q = 0; q < n; q++) {
        var p = particles[q];
        if (p.b !== bi) continue;
        var lx, ly;
        if (bone.circle) { lx = A[0] + p.u; ly = A[1] + p.v; }
        else { lx = A[0] + dx * p.u + nx * p.v; ly = A[1] + dy * p.u + ny * p.v; }
        var tx = CX + lx * S, ty = GY + ly * S;
        var f = ease(clamp01((P * 1.45 - p.d) / 0.55));
        formAll += f;
        var sx = W_ / 2 + p.sx * W_ * 0.5, sy = H_ * 0.45 + p.sy * H_ * 0.5;
        var x = sx + (tx - sx) * f, y = sy + (ty - sy) * f;
        p.x = x; p.y = y;
        var size = p.sz * S * (0.45 + 0.55 * f);
        var tw = f < 1 ? 0.45 + 0.4 * Math.sin(now / 260 + p.tw) : 1;
        ctx.globalAlpha = (0.35 + 0.65 * f) * tw * (p.dim ? 0.62 : 1);
        ctx.fillStyle = p.col;
        ctx.fillRect(x - size / 2, y - size / 2, size, size);
      }
    }
    ctx.globalAlpha = 1;

    /* Спавн шлейфу */
    var formed = formAll / n;
    if (!reduced && formed > 0.2) {
      for (var k = 0; k < 3; k++) {
        var src = particles[(Math.random() * n) | 0];
        trail.push({ x: src.x, y: src.y, vx: -(1.2 + Math.random() * 2.6) * S * 0.6, vy: (Math.random() - 0.5) * 0.6, life: 26 + Math.random() * 22, max: 48, s: Math.max(1.2, 1.8 * S * Math.random()), col: src.col });
      }
    }

    drawBall(phase, clamp01((P - 0.45) / 0.3));
  }

  function fmt(ms) { return (ms / 1000).toFixed(2) + 's'; }

  function frame(now) {
    if (done) return;
    var elapsed = now - start;
    if (!loaded && elapsed > MAX) { loaded = true; target = 1; }
    if (target < 1 && shown >= target - 0.004) target = Math.min(target + 0.0006, 0.94);
    var cap = Math.min(1, elapsed / MIN);
    var goal = Math.min(target, cap);
    prevShown = shown;
    shown += (goal - shown) * (loaded ? 0.12 : 0.08);
    if (goal === 1 && shown > 0.996) shown = 1;

    /* Швидкість бігу: базова + прискорення, коли прогрес росте */
    var dp = Math.max(0, shown - prevShown);
    var dPhase = reduced ? 0 : 0.085 + dp * 14;
    phase += dPhase;
    scroll += dPhase / (Math.PI * 2) * 150 * S;

    root.style.setProperty('--p', shown.toFixed(4));
    pctEl.textContent = Math.round(shown * 100);
    if (!finishing) timeEl.textContent = fmt(elapsed);

    render(now, reduced ? 1 : shown);

    if (shown === 1 && !finishing) { finishing = true; doneAt = now; root.dataset.state = 'complete'; timeEl.textContent = fmt(elapsed); }
    if (finishing && now - doneAt > (reduced ? 150 : 650)) { exit(); return; }
    requestAnimationFrame(frame);
  }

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
