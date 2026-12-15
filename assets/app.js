/* ============================================================
   청연 靑緣 — interactions (v2)
   ============================================================ */
(function () {
  "use strict";

  var docEl = document.documentElement;
  var body = document.body;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var fine = window.matchMedia("(pointer: fine)").matches;
  var coarse = window.matchMedia("(pointer: coarse)").matches;
  var touch = coarse || navigator.maxTouchPoints > 0;
  /* lite = phone / touch device: native scroll, no pins, no scrub, fewer layers */
  var lite = coarse || touch || window.innerWidth < 1100;
  if (lite) docEl.classList.add("is-lite");
  var hasGSAP = typeof window.gsap !== "undefined";
  var hasST = hasGSAP && typeof window.ScrollTrigger !== "undefined";

  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  if (hasST) {
    gsap.registerPlugin(ScrollTrigger);
    /* Android/iOS URL bar show-hide must not trigger a full refresh mid-scroll */
    ScrollTrigger.config({ ignoreMobileResize: true, autoRefreshEvents: "visibilitychange,DOMContentLoaded,load" });
  }

  var loader = $("#loader");
  var nav = $("#nav");
  var heroSection = $(".hero");
  var lenis = null;
  var activeSec = null;
  var menuOpen = false;

  if (!hasGSAP) body.classList.add("no-gsap");

  /* ----------------------------------------------------------
     split text — word-level for long lines, per character for short
     headings (halves the DOM: one span per unit, no wrappers)
  ---------------------------------------------------------- */
  function splitElement(el) {
    var mode = el.getAttribute("data-split") || "chars";
    if (el.getAttribute("data-split-done")) {
      return $$(".ch-i", el);
    }
    var inners = [];
    var plain = (el.textContent || "").replace(/\s/g, "");
    var asChars = mode !== "words" && plain.length <= 20;

    function makeUnit(text) {
      var word = document.createElement("span");
      word.className = "word";
      if (asChars) {
        for (var i = 0; i < text.length; i++) {
          var ch = document.createElement("span");
          ch.className = "ch-i";
          ch.textContent = text[i];
          word.appendChild(ch);
          inners.push(ch);
        }
      } else {
        var one = document.createElement("span");
        one.className = "ch-i";
        one.textContent = text;
        word.appendChild(one);
        inners.push(one);
      }
      return word;
    }

    function wrapAtomic(node) {
      var inn = document.createElement("span");
      inn.className = "ch-i";
      inn.appendChild(node.cloneNode(true));
      inners.push(inn);
      node.parentNode.replaceChild(inn, node);
      return inn;
    }

    function walk(node) {
      var kids = Array.prototype.slice.call(node.childNodes);
      kids.forEach(function (child) {
        if (child.nodeType === 3) {
          var txt = child.nodeValue;
          if (!txt) return;
          var frag = document.createDocumentFragment();
          txt.split(/(\s+)/).forEach(function (token) {
            if (!token) return;
            if (/^\s+$/.test(token)) {
              frag.appendChild(document.createTextNode(" "));
            } else {
              frag.appendChild(makeUnit(token));
            }
          });
          node.replaceChild(frag, child);
        } else if (child.nodeType === 1) {
          if (child.tagName === "BR") return;
          if (child.classList && child.classList.contains("word")) return;
          if (child.classList && child.classList.contains("ch-i")) return;
          wrapAtomic(child);
        }
      });
    }

    walk(el);
    el.setAttribute("data-split-done", "1");
    el.classList.add("split");
    return inners;
  }

  var splitInners = new Map();
  $$("[data-split]").forEach(function (el) {
    splitInners.set(el, splitElement(el));
  });
  function innerOf(el) {
    return splitInners.get(el) || $$(".ch-i", el);
  }

  /* ----------------------------------------------------------
     smooth scroll — desktop wheel only. Touch devices keep native
     scrolling (JS lerp + touch momentum fight each other on Android)
  ---------------------------------------------------------- */
  if (typeof window.Lenis !== "undefined" && !reduce && fine && !touch) {
    lenis = new Lenis({
      lerp: 0.085,
      wheelMultiplier: 1,
      smoothWheel: true,
      smoothTouch: false,
      syncTouch: false,
      touchMultiplier: 1.4
    });
    docEl.setAttribute("data-lenis", "on");
    if (hasST) {
      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
      gsap.ticker.lagSmoothing(0);
    } else {
      var raf = function (t) { lenis.raf(t); requestAnimationFrame(raf); };
      requestAnimationFrame(raf);
    }
    lenis.stop();
    window.__lenis = lenis;   // QA hook: lets test scripts scroll exactly
  }

  var navHoldUntil = 0;

  function scrollToEl(el) {
    if (!el) return;
    navHoldUntil = Date.now() + 1800;
    nav.classList.remove("nav--hidden");
    if (lenis) {
      lenis.scrollTo(el, { offset: 0, duration: 1.3 });
    } else {
      window.scrollTo({ top: el.getBoundingClientRect().top + window.pageYOffset, behavior: "smooth" });
    }
  }

  /* ----------------------------------------------------------
     loader + hero intro
  ---------------------------------------------------------- */
  function introHero() {
    if (reduce || !hasGSAP) return;
    var chars = $$(".hero__title .ch-i");
    var en = $$(".hero__en .ch-i");
    var tl = gsap.timeline({ defaults: { ease: "power3.out" } });
    var st = lite ? 0.018 : 0.026;

    gsap.set(".hero__media img", { scale: lite ? 1.14 : 1.18 });
    /* GPU-only properties: translate + opacity (no per-glyph blur filter) */
    if (chars.length) {
      gsap.set(chars, { yPercent: 118, opacity: 0 });
    }
    if (en.length) {
      gsap.set(en, { yPercent: 110, opacity: 0 });
    }

    tl.to(".hero__media img", { scale: 1.06, duration: lite ? 1.5 : 3.4, ease: "power2.out" }, 0)
      .from(".hero__eyebrow", { y: 16, opacity: 0, duration: 1 }, 0.15);

    if (chars.length) {
      tl.to(chars, {
        yPercent: 0,
        opacity: 1,
        duration: lite ? 1.05 : 1.25,
        ease: "power4.out",
        stagger: st
      }, 0.22);
    }

    if (en.length) {
      tl.to(en, { yPercent: 0, opacity: 1, duration: 1.1, stagger: 0.04 }, 0.9);
    }

    tl.from(".hero__lead", { y: 18, opacity: 0, duration: 1 }, 1.0)
      .from(".hero__cta > *", { y: 14, opacity: 0, duration: 0.9, stagger: 0.09 }, 1.1)
      .from(".hero__scroll, .hero__votext, .hero__meta", { opacity: 0, duration: 1.1, stagger: 0.12 }, 1.2);
  }

  function finishLoad() {
    body.classList.remove("is-loading");
    if (loader) loader.style.display = "none";
    if (lenis) lenis.start();
    if (hasST) ScrollTrigger.refresh();
    measureGeometry();
    if (window.CYFX) {
      if (window.CYFX.remeasure) window.CYFX.remeasure();
      window.CYFX.fields.forEach(function (f) { f.start(); });
    }
  }

  if (reduce || !hasGSAP) {
    finishLoad();
    if (hasGSAP) introHero();
  } else {
    /* v4: the curtain lifts in under half a second — no 2.2s count-up */
    var counter = { v: 0 };
    var countEl = $("#loaderCount");
    var bar = $(".loader__bar span");
    var heroStarted = false;

    var loadTl = gsap.timeline({ onComplete: finishLoad });

    loadTl
      .to(counter, {
        v: 100,
        duration: 0.28,
        ease: "power2.out",
        onUpdate: function () {
          if (countEl) countEl.textContent = String(Math.round(counter.v)).padStart(3, "0");
        }
      }, 0)
      .to(bar, { scaleX: 1, duration: 0.28, ease: "power2.out" }, 0)
      .to(".loader__ko, .loader__count, .loader__bar, .loader__ring", { opacity: 0, duration: 0.14 }, 0.1)
      .to(loader, { yPercent: -100, duration: 0.34, ease: "power3.inOut" }, 0.12)
      .add(function () {
        if (!heroStarted) { heroStarted = true; introHero(); }
      }, 0.14);

    body.classList.remove("is-loading");

    window.setTimeout(function () {
      if (body.classList.contains("is-loading") || !heroStarted) {
        if (!heroStarted) { heroStarted = true; introHero(); }
        finishLoad();
      }
    }, 1400);
  }

  /* ----------------------------------------------------------
     custom cursor
  ---------------------------------------------------------- */
  if (fine && !reduce) {
    docEl.classList.add("has-cursor");
    var ring = $("#cursor");
    var dot = $("#cursorDot");
    var label = $("#cursorLabel");
    if (ring && dot) {
      var rx = gsap.quickTo(ring, "x", { duration: 0.45, ease: "power3" });
      var ry = gsap.quickTo(ring, "y", { duration: 0.45, ease: "power3" });
      var dx = gsap.quickTo(dot, "x", { duration: 0.1, ease: "power2" });
      var dy = gsap.quickTo(dot, "y", { duration: 0.1, ease: "power2" });

      window.addEventListener("mousemove", function (e) {
        rx(e.clientX); ry(e.clientY);
        dx(e.clientX); dy(e.clientY);
        if (ring.style.opacity !== "1") { ring.style.opacity = "1"; dot.style.opacity = "1"; }
      });

      document.addEventListener("mouseover", function (e) {
        var el = e.target.closest("a, button, [data-cursor]");
        if (!el) return;
        ring.classList.add("is-hover");
        var txt = el.getAttribute("data-cursor");
        if (label) label.textContent = txt || "view";
      });
      document.addEventListener("mouseout", function (e) {
        if (!e.target.closest("a, button, [data-cursor]")) return;
        ring.classList.remove("is-hover");
      });
      document.addEventListener("mouseleave", function () {
        ring.style.opacity = "0";
        dot.style.opacity = "0";
      });
    }
  }

  /* ----------------------------------------------------------
     navigation colour per section
  ---------------------------------------------------------- */
  function applyNav() {
    nav.classList.toggle("nav--dark", nav.getAttribute("data-section") === "dark");
  }

  function setActiveSection(sec) {
    if (!sec) return;
    activeSec = sec;
    var mode = sec.getAttribute("data-nav") || "light";
    if (nav.getAttribute("data-section") === mode) return;
    nav.setAttribute("data-section", mode);
    applyNav();
  }

  var navSections = $$("[data-nav]");
  /* section boxes + document height are measured once per layout change,
     never inside a scroll frame (getBoundingClientRect while scrolling
     forces a synchronous layout on Android) */
  var navRects = [];
  var geo = { docH: 1, heroH: 0 };

  function measureGeometry() {
    if (!navSections) return;   // called before the section list exists (reduced-motion boot)
    navRects = navSections.map(function (el) {
      var r = el.getBoundingClientRect();
      var top = r.top + window.pageYOffset;
      return { el: el, top: top, bottom: top + r.height };
    });
    geo.docH = Math.max(1, docEl.scrollHeight - window.innerHeight);
    geo.heroH = heroSection ? heroSection.offsetHeight : 0;
    updateNavColor();
  }

  function updateNavColor() {
    if (!navRects.length) return;
    var y = window.pageYOffset + 72;
    var current = navRects[0];
    for (var i = 0; i < navRects.length; i++) {
      if (navRects[i].top <= y && navRects[i].bottom > y) current = navRects[i];
    }
    setActiveSection(current.el);
  }

  setActiveSection(heroSection);

  var lastY = window.pageYOffset;
  var scrollTicking = false;
  var navReadAt = 0;

  function onScrollFrame() {
    scrollTicking = false;
    var y = window.pageYOffset;
    var now = Date.now();
    /* section lookup ~10x a second, from cached boxes */
    if (now - navReadAt > 90) {
      navReadAt = now;
      updateNavColor();
    }
    if (progressBar) {
      var p = geo.docH > 0 ? y / geo.docH : 0;
      progressBar.style.transform = "scaleX(" + (p < 0 ? 0 : p > 1 ? 1 : p) + ")";
    }
    if (heroSection && geo.heroH) {
      heroSection.classList.toggle("is-past", y > geo.heroH * 0.62);
    }
    var modalOpen = modal && modal.classList.contains("is-open");
    if (!menuOpen && !modalOpen && Date.now() > navHoldUntil) {
      if (y > lastY + 2 && y > 320) nav.classList.add("nav--hidden");
      else if (y < lastY - 2) nav.classList.remove("nav--hidden");
    }
    lastY = y;
  }

  function requestScrollFrame() {
    if (scrollTicking) return;
    scrollTicking = true;
    window.requestAnimationFrame(onScrollFrame);
  }

  var progressBar = $("#progressBar");

  window.addEventListener("scroll", requestScrollFrame, { passive: true });
  window.addEventListener("resize", requestScrollFrame, { passive: true });
  window.addEventListener("orientationchange", measureGeometry);

  measureGeometry();

  /* ----------------------------------------------------------
     hero — cinematic arch transition (desktop only)
     On phones the pinned, scrubbed arch is gone: it relaid out a
     full-screen box every frame. The hero is static there and the
     content leaves with one transform/opacity transition.
  ---------------------------------------------------------- */
  var heroFrame = $("#heroFrame");
  if (hasST && heroFrame && !lite) {
    var heroMM = gsap.matchMedia();

    heroMM.add("(min-width: 1100px) and (pointer: fine)", function () {
      gsap.set(heroFrame, {
        top: 0, bottom: 0, left: 0, right: 0,
        borderTopLeftRadius: 0, borderTopRightRadius: 0,
        borderBottomLeftRadius: 0, borderBottomRightRadius: 0
      });

      var tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: heroSection,
          start: "top top",
          end: function () { return "+=" + Math.round(window.innerHeight * 0.82); },
          pin: true,
          pinSpacing: true,
          anticipatePin: 1,
          scrub: 0.55,
          invalidateOnRefresh: true,
          onUpdate: function (self) {
            var p = self.progress;
            var next = p > 0.66 ? "dark" : "light";
            if (heroSection.getAttribute("data-nav") !== next) {
              heroSection.setAttribute("data-nav", next);
              updateNavColor();
            }
            var fx = $("#heroFx");
            if (fx) fx.style.opacity = String(Math.max(0, 1 - p * 3));
          }
        }
      });

      tl.to(heroFrame, {
        top: "12%",
        bottom: "4%",
        left: "11%",
        right: "11%",
        borderTopLeftRadius: function () { return Math.min(window.innerWidth * 0.39, 561); },
        borderTopRightRadius: function () { return Math.min(window.innerWidth * 0.39, 561); },
        duration: 1
      }, 0)
        .to(".hero__media img", { scale: 1.0, duration: 1, ease: "none" }, 0)
        .to(".hero__inner", { y: -70, opacity: 0, duration: 0.32, ease: "power1.in" }, 0)
        .to(".hero__votext, .hero__meta", { opacity: 0, duration: 0.22, ease: "power1.in" }, 0)
        .to(".hero__scroll", { opacity: 0, duration: 0.14 }, 0);

      return function () {
        gsap.set(heroFrame, { clearProps: "clipPath,top,bottom,left,right,borderRadius,borderTopLeftRadius,borderTopRightRadius" });
      };
    });

  }

  /* ----------------------------------------------------------
     reveal animations
  ---------------------------------------------------------- */
  if (hasST && !reduce) {
    $$("[data-reveal]").forEach(function (el) {
      gsap.from(el, {
        y: 38,
        opacity: 0,
        duration: 1.15,
        ease: "power3.out",
        scrollTrigger: { trigger: el, start: "top 90%", once: true }
      });
    });

    $$("[data-lines]").forEach(function (el) {
      var spans = $$(".line > span", el).filter(function (s) { return !s.classList.contains("split"); });
      if (!spans.length) return;
      gsap.from(spans, {
        yPercent: 112,
        duration: 1.25,
        ease: "power4.out",
        stagger: 0.09,
        scrollTrigger: { trigger: el, start: "top 86%", once: true }
      });
    });

    /* split-text reveals — translate + opacity only */
    splitInners.forEach(function (inners, el) {
      if (!inners.length) return;
      if (el.closest(".hero")) return;
      var trigger = el.closest("[data-lines]") || el;
      gsap.set(inners, { yPercent: 118, opacity: 0 });
      ScrollTrigger.create({
        trigger: trigger,
        start: "top 88%",
        once: true,
        onEnter: function () {
          gsap.to(inners, {
            yPercent: 0,
            opacity: 1,
            duration: 1.15,
            ease: "power4.out",
            stagger: lite ? 0.02 : 0.028
          });
        }
      });
    });

    /* counters */
    $$("[data-count]").forEach(function (el) {
      var target = parseFloat(el.getAttribute("data-count"));
      var dec = parseInt(el.getAttribute("data-decimals") || "0", 10);
      var obj = { v: 0 };
      ScrollTrigger.create({
        trigger: el,
        start: "top 94%",
        once: true,
        onEnter: function () {
          gsap.to(obj, {
            v: target,
            duration: 1.9,
            ease: "power2.out",
            onUpdate: function () { el.textContent = obj.v.toFixed(dec); }
          });
        }
      });
    });
  } else {
    $$("[data-count]").forEach(function (el) {
      var dec = parseInt(el.getAttribute("data-decimals") || "0", 10);
      el.textContent = parseFloat(el.getAttribute("data-count")).toFixed(dec);
    });
  }

  /* ----------------------------------------------------------
     marquee — CSS keyframes (compositor). The GSAP ticker version is
     gone: it wrote a transform on every frame from the main thread.
  ---------------------------------------------------------- */

  /* ----------------------------------------------------------
     story parallax + quote parallax (desktop only — these are scrub
     tweens and re-rasterise a full-bleed photo on every frame)
  ---------------------------------------------------------- */
  if (hasST && !reduce && !lite) {
    var storyImg = $(".story__media img");
    if (storyImg) {
      gsap.fromTo(storyImg, { scale: 1.16 }, {
        scale: 1.02,
        ease: "none",
        scrollTrigger: { trigger: ".story__media", start: "top bottom", end: "bottom top", scrub: true }
      });
    }

    var quoteImg = $(".quote__bg img");
    if (quoteImg) {
      gsap.fromTo(quoteImg, { yPercent: -8 }, {
        yPercent: 8,
        ease: "none",
        scrollTrigger: { trigger: ".quote", start: "top bottom", end: "bottom top", scrub: true }
      });
    }

    if (fine) {
      var heroMedia = $(".hero__media");
      if (heroMedia) {
        var hx = gsap.quickTo(heroMedia, "x", { duration: 1.1, ease: "power3" });
        var hy = gsap.quickTo(heroMedia, "y", { duration: 1.1, ease: "power3" });
        window.addEventListener("mousemove", function (e) {
          var nx = e.clientX / window.innerWidth - 0.5;
          var ny = e.clientY / window.innerHeight - 0.5;
          hx(nx * -20);
          hy(ny * -16);
        });
      }
    }
  }

  /* ----------------------------------------------------------
     harvest — horizontal scroll + tone crossfade
  ---------------------------------------------------------- */
  var harvest = $("#harvest");
  var harvestTime = $("#harvestTime");
  var harvestLabel = $("#harvestLabel");
  var toneEls = $$(".harvest__tone");
  var toneIndex = 0;
  var TONES = [
    { time: "04:30", label: "여명 · first light" },
    { time: "05:20", label: "서리 · first frost" },
    { time: "07:10", label: "황금빛 · golden hour" }
  ];

  function setTone(i, instant) {
    if (i === toneIndex && !instant) return;
    toneIndex = i;
    toneEls.forEach(function (el, k) { el.classList.toggle("is-on", k === i); });
    if (harvest) {
      harvest.classList.remove("tone-0", "tone-1", "tone-2");
      harvest.classList.add("tone-" + i);
    }
    if (!harvestTime || !harvestLabel) return;
    if (instant || !hasGSAP || reduce) {
      harvestTime.textContent = TONES[i].time;
      harvestLabel.textContent = TONES[i].label;
      return;
    }
    gsap.timeline()
      .to([harvestTime, harvestLabel], {
        yPercent: -105,
        opacity: 0,
        duration: 0.3,
        ease: "power2.in"
      })
      .add(function () {
        harvestTime.textContent = TONES[i].time;
        harvestLabel.textContent = TONES[i].label;
      })
      .fromTo([harvestTime, harvestLabel],
        { yPercent: 105, opacity: 0 },
        { yPercent: 0, opacity: 1, duration: 0.55, ease: "power3.out", stagger: 0.04 });
  }

  /* if the vendor scripts ever fail to load, the harvest matchMedia calls are
     inert instead of throwing and taking the rest of the page down with them */
  var mm = hasGSAP ? gsap.matchMedia() : { add: function () { return function () {}; } };

  mm.add("(min-width: 1100px)", function () {
    var track = $("#harvestTrack");
    var barEl = $("#harvestBar");
    if (!track) return;

    var last = track.lastElementChild;
    var gutter = parseFloat(getComputedStyle(docEl).getPropertyValue("--gutter")) || 60;

    var dist = function () {
      if (!last) return 0;
      return Math.max(0, (last.offsetLeft - track.offsetLeft) + last.offsetWidth + gutter - window.innerWidth);
    };

    var tween = gsap.to(track, {
      x: function () { return -dist(); },
      ease: "none",
      scrollTrigger: {
        trigger: "#harvest",
        start: "top top",
        end: function () { return "+=" + (dist() + window.innerHeight * 0.55); },
        pin: true,
        scrub: 0.7,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        onUpdate: function (self) {
          if (barEl) barEl.style.transform = "scaleX(" + self.progress + ")";
          setTone(Math.min(2, Math.floor(self.progress * 3)));
        }
      }
    });

    return function () {
      if (tween.scrollTrigger) tween.scrollTrigger.kill();
      tween.kill();
      gsap.set(track, { clearProps: "transform" });
    };
  });

  mm.add("(max-width: 1099px)", function () {
    var triggers = $$(".panel").map(function (panel, i) {
      return ScrollTrigger.create({
        trigger: panel,
        start: "top 62%",
        end: "bottom 38%",
        onEnter: function () { setTone(i); },
        onEnterBack: function () { setTone(i); }
      });
    });
    return function () {
      triggers.forEach(function (t) { t.kill(); });
    };
  });

  /* ----------------------------------------------------------
     collection viewer — tilt, sheen, tasting bars
  ---------------------------------------------------------- */
  var coll = $("#collection");
  var panes = $$(".pane", coll);
  var tabs = $$(".tab", coll);
  var collCount = $("#collCount");
  var collStage = $("#collStage");
  var ci = 0;
  var busy = false;

  /* build tasting ticks */
  $$(".bars").forEach(function (bars) {
    var level = parseInt(bars.getAttribute("data-level"), 10) || 0;
    for (var i = 0; i < 5; i++) {
      var tick = document.createElement("i");
      if (i < level) tick.className = "is-fill";
      bars.appendChild(tick);
    }
  });

  function pulseTaste(pane) {
    var ticks = $$(".bars i", pane);
    if (!ticks.length) return;
    ticks.forEach(function (t) {
      t.style.transform = "scaleX(0)";
      t.style.opacity = "0.25";
    });
    if (!hasGSAP || reduce) {
      ticks.forEach(function (t) { t.style.transform = ""; t.style.opacity = ""; });
      return;
    }
    gsap.to(ticks, {
      scaleX: 1,
      opacity: 1,
      duration: 0.55,
      ease: "power2.out",
      stagger: 0.035,
      delay: 0.25,
      onComplete: function () {
        ticks.forEach(function (t) { t.style.transform = ""; t.style.opacity = ""; });
      }
    });
  }

  function setTheme(i) {
    coll.classList.remove("theme-0", "theme-1", "theme-2");
    coll.classList.add("theme-" + i);
    coll.setAttribute("data-nav", i === 2 ? "light" : "dark");
    if (activeSec === coll) {
      nav.setAttribute("data-section", i === 2 ? "light" : "dark");
      applyNav();
    }
    if (collCount) collCount.textContent = String(i + 1).padStart(2, "0");
    tabs.forEach(function (t, k) {
      t.setAttribute("aria-selected", k === i ? "true" : "false");
    });
  }

  function goTo(n, dir) {
    n = (n + panes.length) % panes.length;
    if (n === ci || busy) return;

    if (!hasGSAP || reduce) {
      panes.forEach(function (p, k) { p.classList.toggle("is-active", k === n); });
      ci = n;
      setTheme(n);
      pulseTaste(panes[n]);
      measureGeometry();   // the swapped pane changes the page height
      return;
    }

    busy = true;
    var out = panes[ci];
    var inn = panes[n];
    var d = dir || (n > ci ? 1 : -1);
    var media = $(".pane__media", inn);
    var mediaImg = media ? $("img", media) : null;
    var parts = $$(".pane__no, .pane__name, .pane__en, .pane__desc, .pane__notes li, .pane__taste, .pane__meta, .pane__ask", inn);

    inn.classList.add("is-active");
    gsap.set(inn, { opacity: 0, y: 26 * d });
    gsap.set(parts, { y: 22 });

    /* phones: opacity/translate only — no clip-path wipe, no image rescale
       (both repaint a full-size photo on every frame of the swap) */
    var rich = !lite;
    if (rich && media) gsap.set(media, { clipPath: "inset(0% 0% 100% 0%)" });
    if (rich && mediaImg) gsap.set(mediaImg, { scale: 1.14 });
    var tl = gsap.timeline({
      onComplete: function () {
        gsap.set(out, { clearProps: "opacity,transform" });
        gsap.set(inn, { clearProps: "opacity,transform" });
        gsap.set(parts, { clearProps: "transform" });
        if (rich && media) gsap.set(media, { clearProps: "clipPath" });
        if (rich && mediaImg) gsap.set(mediaImg, { clearProps: "transform" });
        out.classList.remove("is-active");
        busy = false;
        measureGeometry();   // the swapped pane changes the page height
      }
    });

    tl.to(out, { opacity: 0, y: -22 * d, duration: lite ? 0.3 : 0.45, ease: "power2.in" }, 0)
      .to(inn, { opacity: 1, y: 0, duration: lite ? 0.5 : 0.8, ease: "power3.out" }, lite ? 0.06 : 0.16)
      .to(parts, { y: 0, duration: lite ? 0.55 : 0.9, stagger: lite ? 0.03 : 0.05, ease: "power3.out" }, lite ? 0.1 : 0.28);

    if (rich && media) tl.to(media, { clipPath: "inset(0% 0% 0% 0%)", duration: 1.2, ease: "power4.inOut" }, 0.16);
    if (rich && mediaImg) tl.to(mediaImg, { scale: 1.06, duration: 1.4, ease: "power2.out" }, 0.16);

    ci = n;
    setTheme(n);
    pulseTaste(inn);
  }

  /* 3D tilt + glass sheen (rAF lerp → CSS custom props) */
  if (fine && !reduce) {
    $$(".pane__media").forEach(function (media) {
      var sheen = $(".pane__sheen", media);
      var tx = 0, ty = 0, cx = 0, cy = 0;
      var hovering = false;
      var raf = 0;

      function tick() {
        cx += (tx - cx) * 0.14;
        cy += (ty - cy) * 0.14;
        media.style.setProperty("--ry", (cx * 11).toFixed(2) + "deg");
        media.style.setProperty("--rx", (-cy * 9).toFixed(2) + "deg");
        if (hovering || Math.abs(cx) > 0.0015 || Math.abs(cy) > 0.0015) {
          raf = requestAnimationFrame(tick);
        } else {
          media.style.setProperty("--ry", "0deg");
          media.style.setProperty("--rx", "0deg");
          raf = 0;
        }
      }

      function start() {
        if (!raf) raf = requestAnimationFrame(tick);
      }

      media.addEventListener("pointermove", function (e) {
        var r = media.getBoundingClientRect();
        tx = (e.clientX - r.left) / r.width - 0.5;
        ty = (e.clientY - r.top) / r.height - 0.5;
        hovering = true;
        if (sheen) {
          sheen.style.setProperty("--mx", (tx * 100 + 50).toFixed(1) + "%");
          sheen.style.setProperty("--my", (ty * 100 + 50).toFixed(1) + "%");
          sheen.style.opacity = "1";
        }
        start();
      });

      media.addEventListener("pointerleave", function () {
        hovering = false;
        tx = 0;
        ty = 0;
        if (sheen) sheen.style.opacity = "0";
        start();
      });
    });
  }

  tabs.forEach(function (t) {
    t.addEventListener("click", function () { goTo(parseInt(t.getAttribute("data-goto"), 10)); });
  });

  var prevBtn = $("#collPrev");
  var nextBtn = $("#collNext");
  if (prevBtn) prevBtn.addEventListener("click", function () { goTo(ci - 1, -1); });
  if (nextBtn) nextBtn.addEventListener("click", function () { goTo(ci + 1, 1); });

  if (collStage) {
    var sx = 0, sy = 0, tracking = false;
    collStage.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse") return;
      sx = e.clientX; sy = e.clientY; tracking = true;
    });
    collStage.addEventListener("pointerup", function (e) {
      if (!tracking) return;
      tracking = false;
      var ddx = e.clientX - sx;
      var ddy = e.clientY - sy;
      if (Math.abs(ddx) > 48 && Math.abs(ddx) > Math.abs(ddy)) {
        goTo(ci + (ddx < 0 ? 1 : -1), ddx < 0 ? 1 : -1);
      }
    });
  }

  $$("[data-goto-tab]").forEach(function (b) {
    b.addEventListener("click", function () {
      goTo(parseInt(b.getAttribute("data-goto-tab"), 10));
      scrollToEl(coll);
    });
  });

  /* initial tasting state */
  window.setTimeout(function () { pulseTaste(panes[0]); }, 900);

  /* ----------------------------------------------------------
     sound toggle
  ---------------------------------------------------------- */
  var soundBtn = $("#soundToggle");
  var soundState = $("#soundState");
  if (soundBtn) {
    soundBtn.addEventListener("click", function () {
      var on = window.CYFX ? window.CYFX.sound.toggle() : false;
      soundBtn.classList.toggle("is-on", !!on);
      soundBtn.setAttribute("aria-pressed", on ? "true" : "false");
      soundBtn.setAttribute("aria-label", on ? "앰비언트 사운드 끄기" : "앰비언트 사운드 켜기");
      if (soundState) soundState.textContent = on ? "On" : "Off";
      if (window.CYFX && window.CYFX.sound.ctx && window.CYFX.sound.ctx.state === "suspended") {
        window.CYFX.sound.ctx.resume();
      }
    });
  }

  /* ----------------------------------------------------------
     magnetic buttons
  ---------------------------------------------------------- */
  if (fine && !reduce && hasGSAP) {
    $$("[data-magnet]").forEach(function (el) {
      var xTo = gsap.quickTo(el, "x", { duration: 0.55, ease: "power3" });
      var yTo = gsap.quickTo(el, "y", { duration: 0.55, ease: "power3" });

      el.addEventListener("pointermove", function (e) {
        var r = el.getBoundingClientRect();
        var dx = e.clientX - (r.left + r.width / 2);
        var dy = e.clientY - (r.top + r.height / 2);
        var maxX = Math.min(r.width * 0.42, 22);
        var maxY = Math.min(r.height * 0.5, 16);
        xTo(Math.max(-maxX, Math.min(maxX, dx * 0.4)));
        yTo(Math.max(-maxY, Math.min(maxY, dy * 0.5)));
      });
      el.addEventListener("pointerleave", function () {
        gsap.to(el, { x: 0, y: 0, duration: 0.95, ease: "elastic.out(1, 0.38)" });
      });
    });
  }

  /* ----------------------------------------------------------
     menu
  ---------------------------------------------------------- */
  var menu = $("#menu");
  var menuOpenBtn = $("#menuOpen");
  var menuCloseBtn = $("#menuClose");

  function openMenu() {
    if (menuOpen) return;
    menuOpen = true;
    menu.classList.add("is-open");
    menu.setAttribute("aria-hidden", "false");
    menuOpenBtn.setAttribute("aria-expanded", "true");
    nav.classList.remove("nav--hidden");
    body.classList.add("no-scroll");
    if (lenis) lenis.stop();
    if (hasGSAP && !reduce) {
      gsap.fromTo(".menu__item", { yPercent: 120 }, { yPercent: 0, duration: 1.05, ease: "power4.out", stagger: 0.075, delay: 0.18 });
      gsap.fromTo(".menu__top, .menu__foot", { opacity: 0 }, { opacity: 1, duration: 0.9, delay: 0.3, stagger: 0.06 });
    }
  }

  function closeMenu() {
    if (!menuOpen) return;
    menuOpen = false;
    menu.classList.remove("is-open");
    menu.setAttribute("aria-hidden", "true");
    menuOpenBtn.setAttribute("aria-expanded", "false");
    body.classList.remove("no-scroll");
    if (lenis) lenis.start();
    if (hasGSAP) gsap.set(".menu__item", { clearProps: "transform" });
    updateNavColor();
  }

  if (menuOpenBtn) menuOpenBtn.addEventListener("click", openMenu);
  if (menuCloseBtn) menuCloseBtn.addEventListener("click", closeMenu);

  var previewImgs = $$(".menu__preview img");
  $$(".menu__item").forEach(function (item) {
    item.addEventListener("mouseenter", function () {
      var i = parseInt(item.getAttribute("data-preview"), 10) || 0;
      previewImgs.forEach(function (img, k) {
        img.classList.toggle("is-on", k === i);
      });
    });
  });

  /* ----------------------------------------------------------
     anchors
  ---------------------------------------------------------- */
  $$('a[href^="#"]').forEach(function (a) {
    a.addEventListener("click", function (e) {
      var href = a.getAttribute("href");
      if (!href || href.length < 2) return;
      var target = href === "#top" ? body : $(href);
      if (!target) return;
      e.preventDefault();
      var inMenu = menuOpen;
      if (inMenu) closeMenu();
      window.setTimeout(function () { scrollToEl(target); }, inMenu ? 380 : 0);
    });
  });

  /* ----------------------------------------------------------
     inquiry modal
  ---------------------------------------------------------- */
  var modal = $("#modal");
  var formWrap = $(".modal__form-wrap");
  var donePanel = $("#modalDone");
  var form = $("#inquiryForm");
  var lastFocus = null;

  function openModal(product) {
    lastFocus = document.activeElement;
    if (formWrap) formWrap.style.display = "";
    if (donePanel) donePanel.classList.remove("is-on");
    if (form) form.reset();
    if (product) {
      var msg = $("#fMessage");
      if (msg) msg.value = "「" + product + "」에 대해 문의드립니다.";
    }
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    body.classList.add("no-scroll");
    if (lenis) lenis.stop();
    if (hasGSAP && !reduce) {
      gsap.fromTo(modal, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4, ease: "power2.out" });
      gsap.fromTo(".modal__panel", { y: 28, opacity: 0, scale: 0.985 }, { y: 0, opacity: 1, scale: 1, duration: 0.65, ease: "power3.out", delay: 0.04 });
    } else {
      modal.style.visibility = "visible";
      modal.style.opacity = "1";
    }
    window.setTimeout(function () {
      var f = $("#fName");
      if (f) f.focus();
    }, 320);
  }

  function closeModal() {
    if (!modal.classList.contains("is-open")) return;
    var done = function () {
      modal.classList.remove("is-open");
      modal.setAttribute("aria-hidden", "true");
      body.classList.remove("no-scroll");
      if (lenis) lenis.start();
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    };
    if (hasGSAP && !reduce) {
      gsap.to(modal, { autoAlpha: 0, duration: 0.32, ease: "power2.in", onComplete: done });
    } else {
      done();
    }
  }

  $$("[data-open-modal]").forEach(function (b) {
    b.addEventListener("click", function () {
      openModal(b.getAttribute("data-product"));
    });
  });
  $$("[data-close-modal]").forEach(function (b) {
    b.addEventListener("click", closeModal);
  });

  if (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }
      if (formWrap) formWrap.style.display = "none";
      if (donePanel) {
        donePanel.classList.add("is-on");
        if (hasGSAP && !reduce) {
          gsap.fromTo(donePanel, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.6, ease: "power3.out" });
        }
      }
    });
  }

  /* ----------------------------------------------------------
     keyboard
  ---------------------------------------------------------- */
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      if (modal && modal.classList.contains("is-open")) closeModal();
      else if (menuOpen) closeMenu();
    }
    if (e.key === "ArrowRight" && coll && document.activeElement && coll.contains(document.activeElement)) {
      goTo(ci + 1, 1);
    }
    if (e.key === "ArrowLeft" && coll && document.activeElement && coll.contains(document.activeElement)) {
      goTo(ci - 1, -1);
    }
  });

  /* ----------------------------------------------------------
     refresh after media / fonts
  ---------------------------------------------------------- */
  window.addEventListener("load", function () {
    if (hasST) ScrollTrigger.refresh();
    measureGeometry();
    if (window.CYFX && window.CYFX.remeasure) window.CYFX.remeasure();
  });

  /* URL-bar show/hide changes the viewport: remeasure once it settles, not per event */
  var resizeTimer = 0;
  window.addEventListener("resize", function () {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(measureGeometry, 220);
  }, { passive: true });

  if (hasST) ScrollTrigger.addEventListener("refresh", measureGeometry);

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      if (hasST) ScrollTrigger.refresh();
      measureGeometry();
      if (window.CYFX) window.CYFX.fields.forEach(function (f) { f.resize(false); });
    });
  }
})();
