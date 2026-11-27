/* Qingzhou Motion v2 · plain script, with no runtime dependencies */
(function (window) {
  'use strict';

  const doc = window.document;
  const preference = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reduced = () => Boolean(preference && preference.matches);
  const animateRuns = new WeakMap();
  const numberRuns = new WeakMap();
  const ease = 'cubic-bezier(.18,.75,.24,1)';
  const defaultColors = ['#ffce76', '#d1fff0', '#ff9291', '#91b8ff'];

  function clamp(input, fallback, low, high) {
    const n = typeof input === 'number' && Number.isFinite(input) ? input : fallback;
    return Math.max(low, Math.min(n, high));
  }

  function play(el, frames, { duration, delay = 0 }) {
    if (!el || typeof el.animate !== 'function') return Promise.resolve(true);
    const previous = animateRuns.get(el);
    if (previous) previous.cancel();
    if (reduced() || !(duration > 0)) return Promise.resolve(true);

    const run = el.animate(frames, {
      duration,
      delay,
      easing: ease,
      fill: 'backwards'
    });
    animateRuns.set(el, run);
    const complete = (normal) => {
      if (animateRuns.get(el) === run) animateRuns.delete(el);
      return normal;
    };
    return run.finished.then(() => complete(true), () => complete(false));
  }

  function reveal(el, opts = {}) {
    const x = clamp(opts.x, 0, -240, 240);
    const y = clamp(opts.y, 12, -240, 240);
    const scale = clamp(opts.fromScale, .98, .65, 1.25);
    return play(el, [
      { opacity: 0, transform: 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')' },
      { opacity: 1, transform: 'none' }
    ], {
      duration: clamp(opts.duration, 360, 0, 2200),
      delay: clamp(opts.delay, 0, 0, 900)
    });
  }

  function impact(el, opts = {}) {
    const strength = clamp(opts.strength, .55, 0, 1);
    const expand = 1 + strength * .135;
    const rebound = 1 - strength * .045;
    return play(el, [
      { transform: 'scale(1)' },
      { transform: 'scale(' + expand + ',' + rebound + ')', offset: .34 },
      { transform: 'scale(' + rebound + ',' + expand + ')', offset: .62 },
      { transform: 'none' }
    ], { duration: clamp(opts.duration, 240, 0, 800) });
  }

  // Start cues on one clock. The caller owns the durable state and renders it first.
  function createCueTrack() {
    let active = null;

    function release(run) {
      if (active !== run) return;
      active = null;
      doc.removeEventListener('visibilitychange', stopIfQuiet);
      preference?.removeEventListener?.('change', stopIfQuiet);
    }

    function cancel() {
      if (!active) return;
      const run = active;
      release(run);
      for (const animation of run) animation.cancel();
    }

    function stopIfQuiet() {
      if (doc.hidden || reduced()) cancel();
    }

    async function play(cues) {
      cancel();
      if (doc.hidden || reduced() || !Array.isArray(cues) || !cues.length) return true;
      const animations = [];
      const completions = [];
      active = animations;
      doc.addEventListener('visibilitychange', stopIfQuiet);
      preference?.addEventListener?.('change', stopIfQuiet);
      try {
        for (const cue of cues) {
          if (!cue || typeof cue.el?.animate !== 'function' || !cue.frames) continue;
          const duration = clamp(cue.duration, 320, 0, 4000);
          if (!duration) continue;
          const animation = cue.el.animate(cue.frames, {
            delay: clamp(cue.at, 0, 0, 4000), duration,
            easing: cue.easing || ease, fill: 'backwards'
          });
          animations.push(animation);
          completions.push(animation.finished.then(() => true, () => false));
        }
        const results = await Promise.all(completions);
        return active === animations && results.every(Boolean);
      } catch (_) {
        if (active === animations) cancel();
        return false;
      } finally {
        release(animations);
      }
    }
    return { play, cancel };
  }

  function counter(el, to, opts = {}) {
    if (!el || !Number.isFinite(to)) return Promise.resolve(true);
    const previous = numberRuns.get(el);
    const displayed = Number(el.textContent);
    const from = Number.isFinite(opts.from) ? opts.from
      : previous ? previous.current : Number.isFinite(displayed) ? displayed : 0;
    if (previous) previous.cancel();
    const format = typeof opts.format === 'function' ? opts.format : Math.round;
    const duration = clamp(opts.duration, 240, 0, 1200);
    if (reduced() || !duration || from === to) {
      el.textContent = String(format(to));
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      const start = window.performance.now();
      const active = {
        current: from,
        frame: 0,
        cancel() { end(false); }
      };
      numberRuns.set(el, active);
      function end(ok) {
        if (active.frame) window.cancelAnimationFrame(active.frame);
        if (numberRuns.get(el) === active) numberRuns.delete(el);
        resolve(ok);
      }
      function tick(now) {
        const t = reduced() ? 1 : clamp((now - start) / duration, 1, 0, 1);
        active.current = from + (to - from) * (1 - Math.pow(1 - t, 3));
        el.textContent = String(format(active.current));
        if (t < 1) active.frame = window.requestAnimationFrame(tick);
        else end(true);
      }
      active.frame = window.requestAnimationFrame(tick);
    });
  }

  function createBurstField(canvas, opts = {}) {
    const none = {
      burst: () => 0, burstAtClient: () => 0, burstAtElement: () => 0,
      clear() {}, destroy() {}, get size() { return 0; }
    };
    let ctx;
    try { ctx = canvas && canvas.getContext('2d'); } catch (_) { return none; }
    if (!ctx) return none;

    const max = Math.floor(clamp(opts.maxParticles, 140, 1, 550));
    const dprLimit = clamp(opts.pixelRatio, 1.75, 1, 2.5);
    const particles = [];
    const fullTurn = 2 * Math.PI;
    let frame = 0;
    let oldTime = 0;
    let ww = 0;
    let hh = 0;
    let disposed = false;
    let observer;

    function fit() {
      const box = canvas.getBoundingClientRect();
      if (!box.width || !box.height) return null;
      const ratio = Math.min(window.devicePixelRatio || 1, dprLimit,
        Math.sqrt(3000000 / (box.width * box.height)), 3400 / Math.max(box.width, box.height));
      const w = Math.max(1, Math.round(box.width * ratio));
      const h = Math.max(1, Math.round(box.height * ratio));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      ww = box.width;
      hh = box.height;
      ctx.setTransform(w / ww, 0, 0, h / hh, 0, 0);
      return box;
    }

    function clear() {
      if (frame) window.cancelAnimationFrame(frame);
      frame = 0;
      oldTime = 0;
      particles.length = 0;
      ctx.clearRect(0, 0, ww, hh);
    }

    function drawStar(size) {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const angle = fullTurn * i / 8;
        const arm = i % 2 ? size * .34 : size;
        const x = Math.cos(angle) * arm;
        const y = Math.sin(angle) * arm;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    }

    function draw(now) {
      frame = 0;
      if (disposed || doc.hidden || reduced()) { clear(); return; }
      const elapsed = oldTime ? Math.max(0, (now - oldTime) / 1000) : 1 / 60;
      const dt = Math.min(elapsed, .045);
      oldTime = now;
      const damp = Math.pow(.28, dt);
      ctx.clearRect(0, 0, ww, hh);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += elapsed;
        if (p.age >= p.life) {
          // Swap with the last entry rather than shifting the rest of the array.
          const tail = particles.pop();
          if (i < particles.length) particles[i] = tail;
          continue;
        }
        p.vx *= damp;
        p.vy = p.vy * damp + p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.spin * dt;
        ctx.globalAlpha = Math.pow(1 - p.age / p.life, .78);
        if (p.mode === 'spark') {
          ctx.strokeStyle = p.color;
          ctx.lineCap = 'round';
          ctx.lineWidth = Math.max(.65, p.size * .53);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * p.trail, p.y - p.vy * p.trail);
          ctx.stroke();
        } else {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          if (p.mode === 'star') drawStar(p.size);
          else ctx.fillRect(-p.size * .76, -p.size * .32, p.size * 1.52, p.size * .64);
          ctx.restore();
        }
      }

      ctx.globalAlpha = 1;
      if (particles.length) frame = window.requestAnimationFrame(draw);
      else oldTime = 0;
    }

    function emit(x, y, props, box) {
      if (!box || !Number.isFinite(x) || !Number.isFinite(y)) return 0;
      const amount = Math.min(max, Math.floor(clamp(props.count, 24, 0, 550)));
      if (!amount) return 0;
      const speed = clamp(props.speed, 165, 0, 490);
      const gravity = clamp(props.gravity, 175, -310, 760);
      const life = clamp(props.life, 670, 160, 2200) / 1000;
      const size = clamp(props.size, 3, 1, 14);
      const trail = clamp(props.trail, .034, .012, .12);
      const colors = Array.isArray(props.colors)
        ? props.colors.filter((color) => typeof color === 'string' && color.length < 90).slice(0, 14)
        : defaultColors;
      const swatches = colors.length ? colors : defaultColors;
      const mode = ['spark', 'star', 'confetti'].includes(props.mode) ? props.mode : 'spark';
      const route = Math.random() * fullTurn;
      const excess = amount + particles.length - max;
      if (excess > 0) particles.splice(0, excess);
      for (let i = 0; i < amount; i++) {
        const angle = route + fullTurn * (i + .7 * Math.random()) / amount;
        const velocity = speed * (.35 + .65 * Math.sqrt(Math.random()));
        particles.push({
          x, y, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity,
          size: size * (.52 + Math.random() * .9),
          age: 0, life: life * (.62 + Math.random() * .38),
          color: swatches[i % swatches.length], mode, trail, gravity,
          rot: Math.random() * fullTurn, spin: (Math.random() - .5) * 9
        });
      }
      if (!frame) frame = window.requestAnimationFrame(draw);
      return amount;
    }

    const live = () => !disposed && !doc.hidden && !reduced();
    function burst(x, y, props = {}) {
      return live() ? emit(x, y, props, fit()) : 0;
    }
    function burstAtClient(x, y, props = {}) {
      if (!live()) return 0;
      const box = fit();
      return box ? emit(x - box.left, y - box.top, props, box) : 0;
    }
    function burstAtElement(el, props = {}) {
      if (!el || typeof el.getBoundingClientRect !== 'function') return 0;
      const box = el.getBoundingClientRect();
      return burstAtClient(box.left + box.width / 2, box.top + box.height / 2, props);
    }
    function onVisibility() { if (doc.hidden) clear(); }

    if (typeof window.ResizeObserver === 'function') {
      observer = new window.ResizeObserver(() => { if (!disposed && particles.length) fit(); });
      observer.observe(canvas);
    }
    doc.addEventListener('visibilitychange', onVisibility);
    return {
      burst, burstAtClient, burstAtElement, clear,
      destroy() {
        if (disposed) return;
        clear();
        disposed = true;
        if (observer) observer.disconnect();
        doc.removeEventListener('visibilitychange', onVisibility);
      },
      get size() { return particles.length; }
    };
  }

  window.QZMotion = Object.freeze({ reveal, impact, counter, createBurstField, createCueTrack, reduced });
})(window);
