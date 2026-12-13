// Portfolio behaviour: page curtain, masked line reveals, custom cursor, work-index hover preview,
// count-up figures, scroll-scrubbed marquee, smooth scroll (Lenis) and scroll effects (GSAP).
// Everything is guarded: if a piece is missing on a page, the rest still runs.
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var root = document.documentElement;
  var RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
  window.__pf = true;

  // Curtain: open on load, close before leaving to another page of this site
  requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.add('ready'); }); });
  addEventListener('pageshow', function (e) { if (e.persisted) { root.classList.remove('leaving', 'go'); root.classList.add('ready'); } });
  if (!RM) document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank' || a.hasAttribute('download')) return;
    var u = new URL(a.href, location.href);
    if (u.origin !== location.origin && u.protocol !== 'file:') return;
    if (u.pathname === location.pathname) return;
    if (u.protocol === 'file:' && u.href.indexOf('file:') !== 0) return;
    e.preventDefault();
    root.classList.add('leaving');
    requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.add('go'); }); });
    setTimeout(function () { location.href = a.href; }, 520);
  });

  // Reveals
  var show = function (e) { e.classList.add('in'); };
  var targets = $$('.rv, .ln-wrap, .mega');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { show(e.target); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -8% 0px' });
    targets.forEach(function (e) { io.observe(e); });
  } else targets.forEach(show);
  setTimeout(function () { $$('.hero .rv, .sh .rv, .sh .ln-wrap, .mega').forEach(show); }, 450);

  // Header hide, edge progress
  var hd = $('.hd'), edge = $('.edge i'), ly = 0;
  var onScroll = function () {
    var y = window.scrollY;
    if (hd) { if (y > 300 && y > ly + 6) hd.classList.add('hide'); else if (y < ly - 6) hd.classList.remove('hide'); }
    ly = y;
    if (edge) { var m = root.scrollHeight - innerHeight; edge.style.transform = 'scaleY(' + (m > 0 ? y / m : 0) + ')'; }
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // Count-up: the final value is always the counted one
  var counts = $$('[data-count]');
  if (counts.length && 'IntersectionObserver' in window && !RM) {
    var cio = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return; cio.unobserve(e.target);
        var el = e.target, to = +el.getAttribute('data-count'), t0 = performance.now();
        var step = function (t) { var k = Math.min(1, (t - t0) / 1500), v = 1 - Math.pow(1 - k, 4); el.textContent = Math.round(to * v); if (k < 1) requestAnimationFrame(step); };
        requestAnimationFrame(step);
      });
    });
    counts.forEach(function (c) { cio.observe(c); });
  }

  // Table of contents highlight on case-study pages
  var toc = $$('.toc a');
  if (toc.length && 'IntersectionObserver' in window) {
    var secs = toc.map(function (a) { return $(a.getAttribute('href')); }).filter(Boolean);
    var tio = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) toc.forEach(function (a) { a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id); }); }); }, { rootMargin: '-35% 0px -55% 0px' });
    secs.forEach(function (s) { tio.observe(s); });
  }

  if (RM) { var sv = $('.fh'); if (sv && sv.pauseAnimations) sv.pauseAnimations(); return; }

  // Custom cursor + work-index preview (mouse only)
  if (FINE) {
    root.classList.add('cursor');
    var cur = document.createElement('div'); cur.className = 'cur'; document.body.appendChild(cur);
    var mx = innerWidth / 2, my = innerHeight / 2, cx = mx, cy = my;
    addEventListener('pointermove', function (e) { mx = e.clientX; my = e.clientY; }, { passive: true });
    document.addEventListener('pointerover', function (e) { cur.classList.toggle('big', !!(e.target.closest && e.target.closest('a, button, summary, label, input, textarea, select'))); });
    var peek = $('.peek'), rows = $$('.work .row'), pks = $$('.pk'), px = mx, py = my;
    if (peek) {
      rows.forEach(function (r, i) {
        r.addEventListener('mouseenter', function () { peek.classList.add('on'); pks.forEach(function (p, k) { p.classList.toggle('on', k === i); }); });
      });
      var list = $('.work .list'); if (list) list.addEventListener('mouseleave', function () { peek.classList.remove('on'); });
    }
    (function loop() {
      cx += (mx - cx) * 0.35; cy += (my - cy) * 0.35;
      cur.style.transform = 'translate(' + cx + 'px,' + cy + 'px)';
      if (peek) { px += (mx - px) * 0.12; py += (my - py) * 0.12; var x = Math.min(px + 34, innerWidth - 360), y = Math.max(16, Math.min(py - 90, innerHeight - 300)); peek.style.transform = 'translate(' + x + 'px,' + y + 'px) rotate(' + ((mx - px) * 0.02).toFixed(2) + 'deg)'; }
      requestAnimationFrame(loop);
    })();
  }

  // Smooth scroll + scroll effects
  if (!window.gsap || !window.ScrollTrigger || !window.Lenis) return;
  var gsap = window.gsap, ST = window.ScrollTrigger;
  gsap.registerPlugin(ST);
  var lenis = new window.Lenis({ lerp: 0.09 });
  lenis.on('scroll', ST.update);
  gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
  gsap.ticker.lagSmoothing(0);
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href*="#"]');
    if (!a) return;
    var u = new URL(a.href, location.href);
    if (u.pathname !== location.pathname || !u.hash) return;
    var el = u.hash === '#top' ? document.body : document.querySelector(u.hash);
    if (!el) return;
    e.preventDefault();
    lenis.scrollTo(u.hash === '#top' ? 0 : el, { offset: -20, duration: 1.4 });
  });

  if ($('.mega')) gsap.to('.mega', { yPercent: -10, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
  var tk = $$('.tk');
  tk.forEach(function (t, i) {
    gsap.fromTo(t, { xPercent: i % 2 ? -34 : 0 }, { xPercent: i % 2 ? 0 : -34, ease: 'none', scrollTrigger: { trigger: '.mq', start: 'top bottom', end: 'bottom top', scrub: 0.6 } });
  });
  $$('.fh .l').forEach(function (p) {
    p.style.strokeDasharray = 1; p.style.strokeDashoffset = 1;
    gsap.to(p, { strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: '.fit', start: 'top 65%', end: 'center 45%', scrub: true } });
  });
  $$('.numeral').forEach(function (n) { gsap.to(n, { yPercent: 25, ease: 'none', scrollTrigger: { trigger: '.sh', start: 'top top', end: 'bottom top', scrub: true } }); });
  addEventListener('load', function () { ST.refresh(); }, { once: true });
})();
