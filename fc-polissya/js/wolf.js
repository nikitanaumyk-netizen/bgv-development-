/* =========================================================
   ВОВК ІЗ СУЗІР'Я — головна фішка сайту.
   Геометрія повторює гранчасту голову вовка з герба клубу:
   два вуха, «щит» морди і гострий ніс; ліве око зелене, праве жовте.
   ========================================================= */
(function () {
  'use strict';

  /* Координати у полі 200 × 240 */
  var STARS = [
    /* 0 */ [38, 6, 2.2], /* 1 */ [162, 6, 2.2],          // кінчики вух
    /* 2 */ [82, 60, 1.6], /* 3 */ [118, 60, 1.6],        // внутрішня основа вух
    /* 4 */ [100, 76, 1.8],                               // тім'я
    /* 5 */ [20, 74, 1.7], /* 6 */ [180, 74, 1.7],        // зовнішня основа вух
    /* 7 */ [16, 126, 1.9], /* 8 */ [184, 126, 1.9],      // вилиці
    /* 9 */ [50, 182, 1.6], /* 10 */ [150, 182, 1.6],     // щелепа
    /* 11 */ [100, 236, 2.6],                             // кінчик носа (найяскравіша)
    /* 12 */ [68, 120, 3.4], /* 13 */ [132, 120, 3.4],    // очі
    /* 14 */ [54, 94, 1.3], /* 15 */ [146, 94, 1.3],      // брови
    /* 16 */ [82, 168, 1.4], /* 17 */ [118, 168, 1.4],    // морда
    /* 18 */ [100, 200, 1.8],                             // ніс
    /* 19 */ [46, 38, 1.2], /* 20 */ [154, 38, 1.2],      // вухо всередині
    /* 21 */ [100, 142, 1.5]                              // перенісся
  ];
  var EDGES = [
    // контур
    [0, 5], [5, 7], [7, 9], [9, 11], [11, 10], [10, 8], [8, 6], [6, 1], [1, 3], [3, 4], [4, 2], [2, 0],
    // вуха
    [0, 19], [19, 14], [1, 20], [20, 15],
    // очі та брови
    [14, 12], [15, 13], [2, 14], [3, 15], [12, 21], [13, 21], [4, 21],
    // морда
    [12, 16], [13, 17], [16, 18], [17, 18], [18, 11], [7, 12], [8, 13], [9, 16], [10, 17]
  ];
  var EYE_L = 12, EYE_R = 13;
  var GREEN = '71,198,63', YELLOW = '255,215,0', WHITE = '255,255,255';
  window.WOLF = { STARS: STARS, EDGES: EDGES };

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function starColor(i) { return i === EYE_L ? GREEN : i === EYE_R ? YELLOW : WHITE; }

  /* ---------------- 1. HERO: інтерактивне небо ---------------- */
  var cv = document.getElementById('wolf-canvas');
  if (cv) initHero(cv);

  function initHero(canvas) {
    var ctx = canvas.getContext('2d');
    var W = 0, H = 0, DPR = 1, scale = 1, ox = 0, oy = 0;
    var mouse = { x: -9999, y: -9999, tx: 0, ty: 0, px: 0, py: 0, inside: false };
    var field = [];
    var drawStart = null; // момент початку «малювання» ліній
    var visible = true;
    var shooting = null;

    var depth = STARS.map(function () { return 0.4 + Math.random() * 0.8; });
    var twk = STARS.map(function () { return Math.random() * Math.PI * 2; });

    function resize() {
      var r = canvas.getBoundingClientRect();
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      W = r.width; H = r.height;
      canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
      var mobile = W < 768;
      var boxH = mobile ? H * 0.36 : H * 0.66;
      scale = Math.min(boxH / 240, (mobile ? W * 0.82 : W * 0.42) / 200);
      ox = mobile ? (W - 200 * scale) / 2 : W * 0.74 - 100 * scale;
      oy = mobile ? H * 0.1 : (H - 240 * scale) / 2 - H * 0.01;
      /* Фонове поле зір — щільність від площі */
      var count = Math.round(Math.min(380, W * H / 5200));
      field = [];
      for (var i = 0; i < count; i++) {
        field.push({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.3 + 0.2, a: Math.random() * 0.6 + 0.15, t: Math.random() * 6, d: Math.random() * 0.6 + 0.1 });
      }
    }
    resize();
    window.addEventListener('resize', resize);

    canvas.parentElement.addEventListener('pointermove', function (e) {
      var r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; mouse.inside = true;
      mouse.tx = (mouse.x / W - 0.5); mouse.ty = (mouse.y / H - 0.5);
    });
    canvas.parentElement.addEventListener('pointerleave', function () { mouse.inside = false; mouse.tx = 0; mouse.ty = 0; });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) requestAnimationFrame(loop); }).observe(canvas);
    }

    function startDraw() { if (drawStart === null) drawStart = performance.now(); }
    if (window.__loaderDone) startDraw(); else window.addEventListener('loader:done', function () { setTimeout(startDraw, 350); });
    setTimeout(startDraw, 10000); // страховка

    function pos(i, now) {
      var s = STARS[i];
      var breathe = reduced ? 0 : Math.sin(now / 1800 + twk[i]) * 1.2;
      return [
        ox + s[0] * scale - mouse.px * 40 * depth[i],
        oy + s[1] * scale + breathe - mouse.py * 30 * depth[i]
      ];
    }

    function glow(x, y, r, rgb, a) {
      var g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')');
      g.addColorStop(1, 'rgba(' + rgb + ',0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }

    function loop(now) {
      if (!visible) return;
      mouse.px += (mouse.tx - mouse.px) * 0.05;
      mouse.py += (mouse.ty - mouse.py) * 0.05;

      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, W, H);

      /* Фонові зорі з паралаксом */
      for (var i = 0; i < field.length; i++) {
        var f = field[i];
        var a = f.a * (reduced ? 1 : 0.6 + 0.4 * Math.sin(now / 900 + f.t));
        ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(f.x - mouse.px * 24 * f.d, f.y - mouse.py * 18 * f.d, f.r, 0, Math.PI * 2);
        ctx.fill();
      }

      /* Падаюча зоря раз на кілька секунд */
      if (!reduced) {
        if (!shooting && Math.random() < 0.004) shooting = { x: Math.random() * W * 0.6 + W * 0.3, y: Math.random() * H * 0.3, life: 1 };
        if (shooting) {
          var sx = shooting.x, sy = shooting.y;
          var lg = ctx.createLinearGradient(sx, sy, sx + 120, sy - 50);
          lg.addColorStop(0, 'rgba(255,255,255,' + (0.8 * shooting.life) + ')');
          lg.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.strokeStyle = lg; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 120, sy - 50); ctx.stroke();
          shooting.x -= 9; shooting.y += 3.75; shooting.life -= 0.025;
          if (shooting.life <= 0) shooting = null;
        }
      }

      var P = STARS.map(function (_, k) { return pos(k, now); });

      /* Найближча до курсора зоря */
      var near = -1, nd = 140;
      if (mouse.inside) {
        for (var k = 0; k < P.length; k++) {
          var dx = P[k][0] - mouse.x, dy = P[k][1] - mouse.y, d = Math.sqrt(dx * dx + dy * dy);
          if (d < nd) { nd = d; near = k; }
        }
      }

      /* Лінії сузір'я: малюються по черзі */
      var t = drawStart === null ? 0 : (now - drawStart) / (reduced ? 1 : 90);
      ctx.lineCap = 'round';
      for (var e = 0; e < EDGES.length; e++) {
        var prog = Math.max(0, Math.min(1, t - e * 0.55));
        if (prog <= 0) continue;
        var A = P[EDGES[e][0]], B = P[EDGES[e][1]];
        var hot = near !== -1 && (EDGES[e][0] === near || EDGES[e][1] === near);
        var isOutline = e < 12;
        ctx.strokeStyle = hot ? 'rgba(' + YELLOW + ',0.85)' : isOutline ? 'rgba(' + GREEN + ',0.55)' : 'rgba(255,255,255,0.22)';
        ctx.lineWidth = hot ? 1.6 : isOutline ? 1.3 : 0.9;
        ctx.beginPath();
        ctx.moveTo(A[0], A[1]);
        ctx.lineTo(A[0] + (B[0] - A[0]) * prog, A[1] + (B[1] - A[1]) * prog);
        ctx.stroke();
      }

      /* Нитка від курсора до найближчої зорі */
      if (near !== -1) {
        ctx.setLineDash([3, 5]);
        ctx.strokeStyle = 'rgba(' + YELLOW + ',0.5)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(mouse.x, mouse.y); ctx.lineTo(P[near][0], P[near][1]); ctx.stroke();
        ctx.setLineDash([]);
      }

      /* Зорі */
      var appear = drawStart === null ? 0.25 : Math.min(1, (now - drawStart) / 700);
      for (var s = 0; s < STARS.length; s++) {
        var x = P[s][0], y = P[s][1], mag = STARS[s][2];
        var isEye = s === EYE_L || s === EYE_R;
        var pulse = reduced ? 1 : 0.75 + 0.25 * Math.sin(now / (isEye ? 520 : 1100) + twk[s]);
        var boost = s === near ? 1.8 : 1;
        var rgb = starColor(s);
        var core = mag * scale * 0.55 * boost;
        glow(x, y, core * (isEye ? 9 : 6) * pulse, rgb, (isEye ? 0.55 : 0.3) * appear);
        ctx.fillStyle = 'rgba(' + rgb + ',' + appear + ')';
        ctx.beginPath(); ctx.arc(x, y, Math.max(1.2, core), 0, Math.PI * 2); ctx.fill();
        /* Промені у яскравих зір */
        if (mag >= 2.2) {
          ctx.strokeStyle = 'rgba(' + rgb + ',' + (0.5 * appear * pulse) + ')';
          ctx.lineWidth = 1;
          var L = core * 5 * pulse;
          ctx.beginPath(); ctx.moveTo(x - L, y); ctx.lineTo(x + L, y); ctx.moveTo(x, y - L); ctx.lineTo(x, y + L); ctx.stroke();
        }
      }

      /* Позначки зір як на зоряній карті */
      if (appear > 0.5 && W >= 768) {
        ctx.font = '600 11px Manrope, sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.fillText('α Lupi', P[EYE_L][0] - 58, P[EYE_L][1] + 4);
        ctx.fillText('β Lupi', P[EYE_R][0] + 18, P[EYE_R][1] + 4);
      }

      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }

  /* ---------------- 2. SVG-сузір'я (футболка, секція «Фанам») ---------------- */
  var NS = 'http://www.w3.org/2000/svg';
  function svgConstellation(g, opts) {
    EDGES.forEach(function (e, i) {
      var a = STARS[e[0]], b = STARS[e[1]];
      var l = document.createElementNS(NS, 'line');
      l.setAttribute('x1', a[0]); l.setAttribute('y1', a[1]);
      l.setAttribute('x2', b[0]); l.setAttribute('y2', b[1]);
      l.setAttribute('stroke', i < 12 ? opts.outline : opts.inner);
      l.setAttribute('stroke-width', i < 12 ? opts.w : opts.w * 0.6);
      l.setAttribute('stroke-linecap', 'round');
      l.setAttribute('class', 'c-line');
      var len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      l.style.strokeDasharray = len; l.style.strokeDashoffset = opts.animate ? len : 0;
      g.appendChild(l);
    });
    STARS.forEach(function (s, i) {
      var c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', s[0]); c.setAttribute('cy', s[1]);
      c.setAttribute('r', (i === EYE_L || i === EYE_R ? s[2] * 1.4 : s[2]) * opts.r);
      c.setAttribute('fill', i === EYE_L ? opts.eyeL : i === EYE_R ? opts.eyeR : opts.star);
      if (opts.glow && (i === EYE_L || i === EYE_R || s[2] >= 2.2)) c.setAttribute('filter', 'url(#glow)');
      c.setAttribute('class', 'c-star');
      g.appendChild(c);
    });
  }

  var jg = document.getElementById('jersey-const');
  if (jg) svgConstellation(jg, { outline: '#47C63F', inner: 'rgba(255,255,255,.35)', star: '#fff', eyeL: '#47C63F', eyeR: '#FFD700', w: 1.6, r: 1.6, glow: true, animate: !reduced });

  var na = document.querySelector('.news-card__art--1');
  if (na) {
    var sv = document.createElementNS(NS, 'svg');
    sv.setAttribute('viewBox', '-10 -10 220 260');
    var g1 = document.createElementNS(NS, 'g'); sv.appendChild(g1); na.appendChild(sv);
    svgConstellation(g1, { outline: '#47C63F', inner: 'rgba(255,255,255,.3)', star: '#fff', eyeL: '#47C63F', eyeR: '#FFD700', w: 1.3, r: 1.5, glow: false, animate: false });
  }

  var fw = document.getElementById('fans-wolf');
  if (fw) {
    var g = document.createElementNS(NS, 'g');
    fw.appendChild(g);
    svgConstellation(g, { outline: '#000', inner: 'rgba(0,0,0,.45)', star: '#000', eyeL: '#FFFFFF', eyeR: '#FFD700', w: 1.4, r: 1.5, glow: false, animate: false });
  }

  /* ---------------- 3. Зорі на картці «Основний склад» ---------------- */
  document.querySelectorAll('.team-card__stars').forEach(function (c) {
    var ctx = c.getContext('2d');
    var pts = [], W = 0, H = 0, DPR = 1, hover = false, vis = true;
    function rs() {
      var r = c.getBoundingClientRect(); DPR = Math.min(window.devicePixelRatio || 1, 2);
      W = r.width; H = r.height; c.width = W * DPR; c.height = H * DPR;
      pts = [];
      var n = Math.round(W * H / 3800);
      for (var i = 0; i < n; i++) pts.push({ x: Math.random() * W, y: Math.random() * H * 0.7, vx: (Math.random() - .5) * .25, vy: (Math.random() - .5) * .25, r: Math.random() * 1.6 + .4 });
    }
    rs(); window.addEventListener('resize', rs);
    c.parentElement.addEventListener('pointerenter', function () { hover = true; });
    c.parentElement.addEventListener('pointerleave', function () { hover = false; });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { vis = en[0].isIntersecting; if (vis) requestAnimationFrame(loop); }).observe(c);
    function loop() {
      if (!vis) return;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
      var link = hover ? 110 : 70;
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        if (!reduced) { p.x += p.vx * (hover ? 2.2 : 1); p.y += p.vy * (hover ? 2.2 : 1); }
        if (p.x < 0 || p.x > W) p.vx *= -1; if (p.y < 0 || p.y > H * 0.7) p.vy *= -1;
        for (var j = i + 1; j < pts.length; j++) {
          var q = pts[j], d = Math.hypot(p.x - q.x, p.y - q.y);
          if (d < link) { ctx.strokeStyle = 'rgba(71,198,63,' + (0.5 * (1 - d / link)) + ')'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); }
        }
        ctx.fillStyle = i % 7 === 0 ? '#FFD700' : '#fff';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  });
})();
