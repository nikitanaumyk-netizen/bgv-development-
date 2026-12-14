/* =========================================================
   ФК «Полісся» — поведінка сторінки (дизайн-код BGV)
   ========================================================= */
(function () {
  'use strict';
  var de = document.documentElement;
  var hasGsap = typeof window.gsap !== 'undefined';
  var hasST = typeof window.ScrollTrigger !== 'undefined';
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var y = document.getElementById('year');
  if (y) y.textContent = String(new Date().getFullYear());

  /* ---------- Header: фон при скролі + ховається при русі вниз ---------- */
  var header = document.getElementById('site-header');
  var lastY = window.scrollY;
  function onScroll() {
    var sy = window.scrollY;
    header.classList.toggle('is-scrolled', sy > 20);
    var menuOpen = document.body.classList.contains('is-locked');
    header.classList.toggle('is-hidden', !menuOpen && sy > 400 && sy > lastY + 4);
    if (sy < lastY - 4 || sy < 400) header.classList.remove('is-hidden');
    lastY = sy;
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- Активний пункт меню ---------- */
  var links = Array.prototype.slice.call(document.querySelectorAll('.nav-link'));
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var id = '#' + en.target.id;
        links.forEach(function (l) { l.classList.toggle('is-active', l.getAttribute('href') === id); });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    links.forEach(function (l) { var s = document.querySelector(l.getAttribute('href')); if (s) io.observe(s); });
  }

  /* ---------- Мова (візуально) ---------- */
  var langBtns = document.querySelectorAll('.lang-btn');
  langBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      langBtns.forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
    });
  });

  /* ---------- Мобільне меню ---------- */
  var burger = document.getElementById('burger-btn');
  var panel = document.getElementById('mobile-panel');
  var overlay = document.getElementById('mobile-overlay');
  var closeBtn = document.getElementById('mobile-close');
  function openMenu() {
    panel.classList.add('is-open'); overlay.classList.add('is-open');
    panel.setAttribute('aria-hidden', 'false'); burger.setAttribute('aria-expanded', 'true');
    document.body.classList.add('is-locked');
    var first = panel.querySelector('.mobile-link'); if (first) setTimeout(function () { first.focus(); }, 300);
  }
  function closeMenu(ret) {
    if (!panel.classList.contains('is-open')) return;
    panel.classList.remove('is-open'); overlay.classList.remove('is-open');
    panel.setAttribute('aria-hidden', 'true'); burger.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('is-locked');
    if (ret) burger.focus();
  }
  burger.addEventListener('click', openMenu);
  closeBtn.addEventListener('click', function () { closeMenu(true); });
  overlay.addEventListener('click', function () { closeMenu(true); });
  panel.querySelectorAll('a').forEach(function (a) { a.addEventListener('click', function () { closeMenu(false); }); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(true); });
  window.addEventListener('resize', function () { if (window.innerWidth >= 1180) closeMenu(false); });

  /* ---------- Кастомний курсор ---------- */
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (fine && !reduced) {
    var layer = document.getElementById('cursor-layer');
    var dot = document.getElementById('cursor-dot');
    var ring = document.getElementById('cursor-ring');
    var mx = -100, my = -100, rx = -100, ry = -100;
    de.classList.add('has-custom-cursor');
    document.addEventListener('pointermove', function (e) {
      mx = e.clientX; my = e.clientY;
      dot.style.transform = 'translate(' + mx + 'px,' + my + 'px)';
      layer.classList.add('is-shown');
    });
    document.addEventListener('pointerleave', function () { layer.classList.remove('is-shown'); });
    document.addEventListener('pointerover', function (e) {
      layer.classList.toggle('is-hover', !!(e.target.closest && e.target.closest('a, button')));
    });
    (function loop() {
      rx += (mx - rx) * 0.2; ry += (my - ry) * 0.2;
      ring.style.transform = 'translate(' + rx + 'px,' + ry + 'px)';
      requestAnimationFrame(loop);
    })();
  }

  /* ---------- Лічильники ---------- */
  function runCounter(el) {
    var target = parseFloat(el.getAttribute('data-target')) || 0;
    if (reduced) { el.textContent = String(target); return; }
    var from = el.hasAttribute('data-plain') ? Math.round(target * 0.97) : 0;
    var t0 = performance.now(), dur = 1600;
    (function step(now) {
      var p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = String(Math.round(from + (target - from) * e));
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  }

  /* ---------- Анімації появи ---------- */
  if (!hasGsap || !hasST || reduced) {
    de.classList.add('no-gsap');
    document.querySelectorAll('.stat__num').forEach(function (el) { el.textContent = el.getAttribute('data-target'); });
    document.querySelectorAll('#jersey-const .c-line').forEach(function (l) { l.style.strokeDashoffset = 0; });
    return;
  }

  gsap.registerPlugin(ScrollTrigger);
  de.classList.add('js-anim');

  function heroIn() {
    gsap.to('.hero-reveal', { y: 0, opacity: 1, duration: 1.1, ease: 'power4.out', stagger: 0.09, delay: 0.1 });
  }
  if (window.__loaderDone) heroIn(); else window.addEventListener('loader:done', heroIn, { once: true });

  gsap.utils.toArray('.reveal').forEach(function (el) {
    gsap.to(el, {
      y: 0, opacity: 1, duration: 1, ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 88%', once: true }
    });
  });

  ScrollTrigger.create({
    trigger: '#stats', start: 'top 80%', once: true,
    onEnter: function () { document.querySelectorAll('.stat__num').forEach(runCounter); }
  });

  /* Сузір'я на футболці «малюється» при скролі */
  var lines = document.querySelectorAll('#jersey-const .c-line');
  if (lines.length) {
    gsap.to(lines, {
      strokeDashoffset: 0, duration: 0.6, ease: 'power2.out', stagger: 0.05,
      scrollTrigger: { trigger: '#jersey', start: 'top 70%', once: true }
    });
    gsap.from('#jersey-const .c-star', {
      scale: 0, transformOrigin: 'center', transformBox: 'fill-box', duration: 0.5, ease: 'back.out(3)', stagger: 0.04,
      scrollTrigger: { trigger: '#jersey', start: 'top 70%', once: true }
    });
    gsap.to('#jersey', {
      yPercent: -6, rotate: -2, ease: 'none',
      scrollTrigger: { trigger: '#lupus', start: 'top bottom', end: 'bottom top', scrub: true }
    });
  }

  /* Вовк у секції «Фанам» — паралакс */
  gsap.fromTo('#fans-wolf', { yPercent: -44, rotate: 4 }, {
    yPercent: -56, rotate: -4, ease: 'none',
    scrollTrigger: { trigger: '#fans', start: 'top bottom', end: 'bottom top', scrub: true }
  });

  /* Hero: контент відпливає при скролі */
  gsap.to('.hero__content', {
    yPercent: -18, opacity: 0.2, ease: 'none',
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true }
  });
})();
