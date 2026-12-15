/* ============================================================
   청연 靑緣 — fx.js  (v3 · performance)
   A. Canvas light-field — baked once, blitted per frame
   B. Generative ambience (Web Audio, no external files)
   ============================================================ */
(function () {
  "use strict";

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var smallMq = window.matchMedia("(max-width: 760px)");
  var coarseMq = window.matchMedia("(pointer: coarse)");
  /* "lite" = phones and touch devices: lowest cost path */
  var isLite = smallMq.matches || coarseMq.matches;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rgba(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + (a < 0 ? 0 : a).toFixed(3) + ")"; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function setCanvasSize(cv, w, h) { cv.width = Math.max(1, Math.round(w)); cv.height = Math.max(1, Math.round(h)); }

  /* ------------------------------------------------------------
     A. light field
  ------------------------------------------------------------ */

  var PALETTES = {
    dawn: {
      beams: [[255, 238, 205], [255, 226, 178], [214, 231, 255]],
      glow: [255, 247, 226],
      motes: [[255, 240, 208], [255, 251, 240], [250, 224, 172]],
      main: 2.28,          // radians — shafts fall to the lower left
      glowAlpha: 0.34
    },
    moon: {
      beams: [[196, 216, 255], [222, 234, 255], [255, 244, 220]],
      glow: [226, 238, 255],
      motes: [[214, 228, 255], [255, 255, 255], [200, 214, 246]],
      main: 1.62,
      glowAlpha: 0.22
    }
  };

  function LightField(canvas) {
    this.canvas = canvas;
    /* desynchronized lets the phone compositor pick the frame up without a
       main-thread sync — cheaper for a full-screen alpha canvas */
    this.ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
    this.moon = canvas.getAttribute("data-fx") === "moon";
    this.palette = PALETTES[this.moon ? "moon" : "dawn"];
    this.lite = isLite;
    this.moteCount = this.moon ? (this.lite ? 2 : 16) : (this.lite ? 4 : 20);
    this.w = 0; this.h = 0; this.dpr = 1;
    this.beams = [];
    this.motes = [];
    this.pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, active: false };
    this.rect = null;
    this.t = 0;
    this.last = 0;
    this.running = false;
    /* stays false until the IntersectionObserver says the canvas is on screen,
       so an off-screen field is never started by a boot-time nudge */
    this.visible = !("IntersectionObserver" in window);
    this.raf = 0;
    this.bake = document.createElement("canvas");
    this.bakeCtx = this.bake.getContext("2d");
    this.halo = this.buildHalo();
    this.init();
  }

  /* a small pre-rendered radial sprite — drawn with drawImage, never re-created */
  LightField.prototype.buildHalo = function () {
    var size = 96;
    var cv = document.createElement("canvas");
    cv.width = cv.height = size;
    var c = cv.getContext("2d");
    var g = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    var col = this.palette.glow;
    g.addColorStop(0, rgba(col, 0.13));
    g.addColorStop(0.45, rgba(col, 0.04));
    g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);
    return cv;
  };

  LightField.prototype.init = function () {
    var self = this;
    var pal = this.palette;
    var n = this.moon ? 14 : this.lite ? 3 : 8;
    var soft = this.moon ? 0.55 : 1;

    for (var i = 0; i < n; i++) {
      var c = pal.beams[i % pal.beams.length];
      this.beams.push({
        off: (i - (n - 1) / 2) * (this.moon ? 0.034 : 0.062) + rnd(-0.012, 0.012),
        spread: this.moon ? rnd(0.005, 0.016) : rnd(0.022, 0.062) * (i % 4 === 0 ? 0.45 : 1),
        alpha: this.moon
          ? rnd(0.02, 0.05)
          : rnd(0.04, 0.12) * (i % 4 === 0 ? 1.6 : 1) * soft,
        color: c
      });
    }

    this.resize(true);

    if ("ResizeObserver" in window) {
      var ro = new ResizeObserver(function () { self.resize(false); });
      ro.observe(this.canvas);
    }
    window.addEventListener("resize", function () { self.resize(false); }, { passive: true });

    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (es) {
        self.visible = es[0].isIntersecting;
        if (self.visible && !document.hidden) self.start(); else self.stop();
      }, { threshold: 0 });
      io.observe(this.canvas);
    }

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) self.stop(); else if (self.visible) self.start();
    });

    /* touch devices: freeze the layer while the page is scrolling, resume when it rests */
    if (this.lite) {
      var idle = 0;
      window.addEventListener("scroll", function () {
        self.stop();
        window.clearTimeout(idle);
        idle = window.setTimeout(function () {
          if (self.visible && !document.hidden) self.start();
        }, 300);
      }, { passive: true });
      window.addEventListener("scroll", function () {
        window.clearTimeout(self.rectTimer);
        self.rectTimer = window.setTimeout(function () { self.measure(); }, 260);
      }, { passive: true });
    }

    if (!coarseMq.matches) this.bindPointer();
  };

  LightField.prototype.measure = function () {
    this.rect = this.canvas.getBoundingClientRect();
  };

  LightField.prototype.bindPointer = function () {
    var self = this;
    window.addEventListener("pointermove", function (e) {
      var r = self.rect;
      if (!r || !r.width) { self.measure(); r = self.rect; if (!r || !r.width) return; }
      self.pointer.tx = clamp((e.clientX - r.left) / r.width, 0, 1);
      self.pointer.ty = clamp((e.clientY - r.top) / r.height, 0, 1);
      self.pointer.active = true;
    }, { passive: true });
  };

  LightField.prototype.resize = function (force) {
    var r = this.canvas.getBoundingClientRect();
    var w = Math.round(r.width), h = Math.round(r.height);
    if (!w || !h) return;
    if (!force && w === this.w && h === this.h) return;
    /* phones: the URL bar collapsing changes the height only — re-baking the
       light field for that is pure waste, so small height-only changes are ignored */
    if (!force && this.lite && w === this.w && Math.abs(h - this.h) < 120) return;

    this.w = w;
    this.h = h;
    this.rect = r;
    /* phones render the field at half resolution and let the GPU upscale the
       soft gradients — a quarter of the pixels to clear, blend and upload */
    this.dpr = this.lite ? 0.5 : Math.min(window.devicePixelRatio || 1, 1.75);
    setCanvasSize(this.canvas, w * this.dpr, h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    this.bakeField();
    this.seedMotes();

    if (!this.running) this.draw(0);
  };

  /* draw the shafts + source glow ONCE into an offscreen canvas */
  LightField.prototype.bakeField = function () {
    var w = this.w, h = this.h;
    var pal = this.palette;
    var scale = this.lite ? 0.4 : 1;      // phones bake at a third of a res, desktops keep it crisp
    var bw = Math.max(1, Math.round(w * scale));
    var bh = Math.max(1, Math.round(h * scale));

    setCanvasSize(this.bake, bw, bh);
    var ctx = this.bakeCtx;
    ctx.setTransform(bw / w, 0, 0, bh / h, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = "lighter";

    var ox = w * 0.76, oy = h * 0.02;
    var len = Math.max(w, h) * 1.6;

    for (var i = 0; i < this.beams.length; i++) {
      var b = this.beams[i];
      var ang = pal.main + b.off;
      var a1 = ang - b.spread, a2 = ang + b.spread;
      var x1 = ox + Math.cos(a1) * len, y1 = oy + Math.sin(a1) * len;
      var x2 = ox + Math.cos(a2) * len, y2 = oy + Math.sin(a2) * len;
      var mx = (x1 + x2) * 0.5, my = (y1 + y2) * 0.5;
      var g = ctx.createLinearGradient(ox, oy, mx, my);
      /* 0.74 = the mean of the old per-frame breathing (0.72 + 0.28·sin) */
      var al = b.alpha * 0.80;
      var c = b.color;
      g.addColorStop(0, rgba(c, al));
      g.addColorStop(0.28, rgba(c, al * 0.6));
      g.addColorStop(0.68, rgba(c, al * 0.2));
      g.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.closePath();
      ctx.fill();
    }

    // source glow
    var gr = Math.max(w, h) * 0.62;
    var ga = pal.glowAlpha * 0.98;
    var gg = ctx.createRadialGradient(ox, oy, 0, ox, oy, gr);
    gg.addColorStop(0, rgba(pal.glow, ga));
    gg.addColorStop(0.22, rgba(pal.glow, ga * 0.42));
    gg.addColorStop(0.55, rgba(pal.glow, ga * 0.1));
    gg.addColorStop(1, rgba(pal.glow, 0));
    ctx.fillStyle = gg;
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = "source-over";
  };

  LightField.prototype.seedMotes = function () {
    var w = this.w, h = this.h;
    this.motes.length = 0;
    for (var i = 0; i < this.moteCount; i++) {
      this.motes.push({
        x: rnd(0, w),
        y: rnd(0, h),
        r: rnd(0.5, 1.7),
        vx: rnd(-0.09, 0.09),
        vy: rnd(-0.26, -0.05),
        a: rnd(0.1, 0.46),
        ph: rnd(0, Math.PI * 2),
        color: this.palette.motes[(Math.random() * this.palette.motes.length) | 0]
      });
    }
  };

  LightField.prototype.start = function () {
    if (this.running || reduce || !this.visible) return;
    this.running = true;
    this.last = performance.now();
    var self = this;
    /* phones: a slow drift only needs ~20fps, so the loop is frame-limited
       and the GPU is free for the scroll compositor */
    var minStep = this.lite ? 48 : 0;
    var acc = 0;
    var tick = function (now) {
      if (!self.running) return;
      var dt = now - self.last;
      self.last = now;
      if (minStep) {
        acc += dt;
        if (acc >= minStep) {
          self.draw(acc > 160 ? 32 : acc);
          acc = 0;
        }
      } else {
        self.draw(dt > 96 ? 32 : dt);   // clamp after a stall so the motion stays calm
      }
      self.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  };

  LightField.prototype.stop = function () {
    this.running = false;
    cancelAnimationFrame(this.raf);
  };

  LightField.prototype.draw = function (dt) {
    var ctx = this.ctx, w = this.w, h = this.h;
    if (!ctx || !w || !h) return;
    var pal = this.palette;
    var t = this.t += (dt || 0) * 0.001;

    ctx.clearRect(0, 0, w, h);

    /* baked shafts + glow: one blit, gently drifting and breathing */
    var driftX = Math.sin(t * 0.11) * w * 0.014;
    var driftY = Math.cos(t * 0.09) * h * 0.009;
    ctx.globalAlpha = 0.9 + 0.1 * Math.sin(t * 0.42);
    ctx.drawImage(this.bake, driftX - w * 0.03, driftY - h * 0.02, w * 1.06, h * 1.04);
    ctx.globalAlpha = 1;

    /* pointer halo — fine pointers only, one sprite blit */
    if (this.pointer.active && !coarseMq.matches) {
      this.pointer.x += (this.pointer.tx - this.pointer.x) * 0.05;
      this.pointer.y += (this.pointer.ty - this.pointer.y) * 0.05;
      var hr = Math.max(w, h) * 0.3;
      ctx.drawImage(this.halo, this.pointer.x * w - hr, this.pointer.y * h - hr, hr * 2, hr * 2);
    }

    /* motes */
    var count = this.motes.length;
    for (var k = 0; k < count; k++) {
      var m = this.motes[k];
      m.x += (m.vx + Math.sin(t * 0.5 + m.ph) * 0.12) * dt * 0.06;
      m.y += m.vy * dt * 0.06;
      if (m.y < -8) { m.y = h + 8; m.x = rnd(0, w); }
      if (m.y > h + 8) { m.y = -8; m.x = rnd(0, w); }
      if (m.x < -8) m.x = w + 8;
      if (m.x > w + 8) m.x = -8;

      var tw = 0.55 + 0.45 * Math.sin(t * 1.6 + m.ph * 3);
      ctx.globalAlpha = clamp(m.a * tw, 0, 1);
      ctx.fillStyle = rgba(m.color, 1);
      ctx.beginPath();
      /* half-res phones: draw the mote a touch larger so it survives the upscale */
      ctx.arc(m.x, m.y, m.r * (this.lite ? 3.4 : 1.9), 0, 6.2832);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  var fields = [];
  function mountFields() {
    var nodes = document.querySelectorAll("canvas.fx");
    for (var i = 0; i < nodes.length; i++) {
      fields.push(new LightField(nodes[i]));
    }
  }

  /* ------------------------------------------------------------
     B. generative ambience
  ------------------------------------------------------------ */

  function noiseBuffer(ctx, secs) {
    var len = Math.floor(ctx.sampleRate * secs);
    var buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (var ch = 0; ch < 2; ch++) {
      var d = buf.getChannelData(ch);
      var last = 0;
      for (var i = 0; i < len; i++) {
        var white = Math.random() * 2 - 1;
        last = (last + 0.018 * white) / 1.018;
        d[i] = last * 3.2;
      }
    }
    return buf;
  }

  function impulse(ctx, secs, decay) {
    var len = Math.floor(ctx.sampleRate * secs);
    var buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (var ch = 0; ch < 2; ch++) {
      var d = buf.getChannelData(ch);
      for (var i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }

  function Ambience() {
    this.ctx = null;
    this.master = null;
    this.on = false;
    this.timer = 0;
    this.suspendTimer = 0;
    this.pings = [];
  }

  Ambience.prototype.build = function () {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    var ctx = this.ctx = new AC();
    var self = this;

    var master = this.master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);

    var bus = ctx.createGain();
    bus.gain.value = 1;

    var conv = ctx.createConvolver();
    conv.buffer = impulse(ctx, 3.8, 2.5);
    var wet = ctx.createGain();
    wet.gain.value = 0.62;

    var send = ctx.createGain();
    send.gain.value = 0.5;

    bus.connect(master);
    bus.connect(send);
    send.connect(conv);
    conv.connect(wet);
    wet.connect(master);

    // --- wind / orchard air
    var air = ctx.createBufferSource();
    air.buffer = noiseBuffer(ctx, 5);
    air.loop = true;
    var lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 480;
    lp.Q.value = 0.6;
    var airGain = ctx.createGain();
    airGain.gain.value = 0.075;
    air.connect(lp);
    lp.connect(airGain);
    airGain.connect(bus);

    var lfo1 = ctx.createOscillator();
    lfo1.frequency.value = 0.043;
    var lfo1g = ctx.createGain();
    lfo1g.gain.value = 210;
    lfo1.connect(lfo1g);
    lfo1g.connect(lp.frequency);

    var lfo2 = ctx.createOscillator();
    lfo2.frequency.value = 0.071;
    var lfo2g = ctx.createGain();
    lfo2g.gain.value = 0.028;
    lfo2.connect(lfo2g);
    lfo2g.connect(airGain.gain);

    // --- singing bowl pad (soft C chord)
    var pad = [
      { f: 130.81, g: 0.024, det: -3 },
      { f: 196.0, g: 0.015, det: 2 },
      { f: 261.63, g: 0.012, det: -2 },
      { f: 329.63, g: 0.008, det: 4 },
      { f: 392.0, g: 0.006, det: -4 },
      { f: 1046.5, g: 0.0032, det: 6 }
    ];
    pad.forEach(function (p, i) {
      var osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = p.f;
      osc.detune.value = p.det;
      var g = ctx.createGain();
      g.gain.value = p.g;
      var trem = ctx.createOscillator();
      trem.frequency.value = 0.028 + i * 0.011;
      var tg = ctx.createGain();
      tg.gain.value = p.g * 0.5;
      trem.connect(tg);
      tg.connect(g.gain);
      osc.connect(g);
      g.connect(bus);
      osc.start();
      trem.start();
    });

    air.start();
    lfo1.start();
    lfo2.start();

    this.ping();
    return true;
  };

  /* a single soft water-drop tone */
  Ambience.prototype.ping = function () {
    if (!this.ctx || !this.on) return;
    var ctx = this.ctx;
    if (ctx.state !== "running") return;
    var scale = [523.25, 587.33, 698.46, 783.99, 880.0, 1046.5];
    var f = scale[(Math.random() * scale.length) | 0];
    var osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = f;
    var g = ctx.createGain();
    var now = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.028 + Math.random() * 0.018, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 2.8);
    var self = this;
    this.timer = window.setTimeout(function () { self.ping(); }, 5200 + Math.random() * 7000);
  };

  Ambience.prototype.fade = function (to, secs) {
    var ctx = this.ctx;
    if (!ctx) return;
    var now = ctx.currentTime;
    var g = this.master.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(g.value, 0.0001), now);
    g.linearRampToValueAtTime(to, now + secs);
  };

  Ambience.prototype.enable = function () {
    if (!this.ctx && !this.build()) return false;
    var ctx = this.ctx;
    window.clearTimeout(this.suspendTimer);
    if (ctx.state === "suspended" && ctx.resume) ctx.resume();
    this.on = true;
    this.fade(0.9, 2.2);
    if (!this.timer) this.ping();
    return true;
  };

  Ambience.prototype.disable = function () {
    var self = this;
    this.on = false;
    window.clearTimeout(this.timer);
    this.timer = 0;
    this.fade(0.0001, 1.0);
    this.suspendTimer = window.setTimeout(function () {
      if (!self.on && self.ctx && self.ctx.suspend) self.ctx.suspend();
    }, 1250);
  };

  Ambience.prototype.toggle = function () {
    if (this.on) { this.disable(); return false; }
    return this.enable();
  };

  Ambience.prototype.state = function () {
    return {
      on: this.on,
      ctx: this.ctx ? this.ctx.state : "none",
      gain: this.ctx ? Math.round(this.master.gain.value * 1000) / 1000 : 0
    };
  };

  var ambience = new Ambience();

  /* ------------------------------------------------------------
     boot
  ------------------------------------------------------------ */
  window.CYFX = {
    fields: fields,
    sound: ambience,
    lite: isLite,
    mount: function () {
      if (!reduce) mountFields();
    },
    remeasure: function () {
      fields.forEach(function (f) { if (f.measure) f.measure(); });
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", window.CYFX.mount);
  } else {
    window.CYFX.mount();
  }
})();
