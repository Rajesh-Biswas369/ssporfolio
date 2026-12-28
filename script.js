(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const art = $('#art'), screen = art.getContext('2d', { alpha: true });
  const still = document.createElement('canvas'), layer = still.getContext('2d', { alpha: true });
  const pulse = $('#pulse'), pen = pulse.getContext('2d');
  const mobile = matchMedia('(max-aspect-ratio:4/5),(max-width:720px) and (orientation:portrait)');
  const sections = [...document.querySelectorAll('section')];
  const nav = [...document.querySelectorAll('nav a')];
  const pauseBtn = $('#pause');
  const reduce = matchMedia('(prefers-reduced-motion:reduce)');

  const TAU = 2 * Math.PI, sin = Math.sin, cos = Math.cos;
  const clamp = x => Math.max(0, Math.min(1, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = x => (x = clamp(x), x * x * (3 - 2 * x));

  let stopped = reduce.matches;
  let seed = 1208;
  const rand = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);

  let w = innerWidth, h = innerHeight, canvasW = 0, canvasH = 0, ratio = 1, midX = 0, midY = 0, size = 300;
  let centres = [], scroll = 0, scrollVel = 0, lastMeasuredScroll = -1, chapter = 0;
  let clock = 0, last = 0, intro = stopped ? 1 : 0, dirty = true, active = -1, cacheKey = '';

  // Initialize Lenis smooth scroll synchronized with our canvas rAF loop
  let lenis = null;
  function initLenis() {
    if (lenis || reduce.matches || typeof window.Lenis !== 'function') return;
    lenis = new window.Lenis({
      duration: 1.15,
      easing: t => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.15,
      syncTouch: false
    });
    lenis.on('scroll', ({ scroll: s, velocity: v }) => {
      scroll = s;
      scrollVel = v || 0;
      dirty = true;
    });
  }
  initLenis();

  // Route anchor links (#home, #education, #tutoring, #connect) through Lenis for synced transitions
  document.querySelectorAll('a[href^="#"]').forEach(link => {
    link.addEventListener('click', e => {
      const id = link.getAttribute('href');
      if (!id || id === '#') return;
      const target = document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      if (lenis && !reduce.matches) {
        lenis.scrollTo(id === '#home' ? 0 : target, { duration: 1.25 });
      } else {
        target.scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth' });
      }
    });
  });

  const GLYPHS = window.PORTRAIT_WORDS || ['S', 'u', 's', 'm', 'i', 't', 'a', '✦', '•', '+'];
  const PALETTE = window.PORTRAIT_PALETTE || ['#fff3e8', '#ff997c'];
  const CELL = 32;

  const atlas = document.createElement('canvas');
  atlas.width = GLYPHS.length * CELL;
  atlas.height = PALETTE.length * CELL;
  const actx = atlas.getContext('2d');

  function buildAtlas() {
    actx.clearRect(0, 0, atlas.width, atlas.height);
    actx.font = '700 22px Body, Arial, sans-serif';
    actx.textAlign = 'center';
    actx.textBaseline = 'middle';
    for (let r = 0; r < PALETTE.length; r++) {
      actx.fillStyle = PALETTE[r];
      const cy = r * CELL + CELL * 0.53;
      for (let c = 0; c < GLYPHS.length; c++) {
        actx.fillText(GLYPHS[c], c * CELL + CELL * 0.5, cy);
      }
    }
  }
  buildAtlas();

  const silCanvas = document.createElement('canvas');
  const [SW, SH] = window.PORTRAIT_SIL_SIZE || [160, 234];
  silCanvas.width = SW;
  silCanvas.height = SH;
  if (window.PORTRAIT_SIL) {
    const sctx = silCanvas.getContext('2d');
    const raw = atob(window.PORTRAIT_SIL);
    const img = sctx.createImageData(SW, SH);
    for (let i = 0; i < img.data.length; i++) img.data[i] = raw.charCodeAt(i);
    sctx.putImageData(img, 0, 0);
  }

  const particles = [];
  const BOOK_GLYPHS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 17, 19];
  const GLOBE_GLYPHS = [0, 4, 6, 14, 15, 16, 17, 18, 19, 20, 21, 26];

  function makeBookTarget(i) {
    const side = rand() < 0.5 ? -1 : 1;
    const u = rand(), v = rand(), leaf = rand(), tilt = 0.14;
    let x = side * (0.44 * u * (0.86 + 0.21 * v));
    let y = (v - 0.52) * 0.49 - 0.115 * sin(u * 2.6) - 0.018 * u;
    let col = 40, sizeScale = 0.014, ang = side * (0.08 - 0.18 * u) + tilt;
    if (leaf < 0.22) {
      const t = rand();
      if (rand() < 0.55) {
        x = side * 0.44 * (0.86 + 0.21 * v);
        y += 0.075 * t + 0.115 * (sin(u * 2.6) - sin(2.6)) + 0.018 * (u - 1);
      } else {
        y += (1 - v) * 0.49 + 0.075 * t;
        x = side * 0.44 * u * 1.07;
      }
      col = t > 0.65 ? 41 : 42;
      sizeScale = 0.012;
    } else if (leaf < 0.80) {
      const line = Math.floor(v * 18) / 18;
      y += (line - v) * 0.49;
      if (line < 0.15) { col = 42; sizeScale = 0.016; }
      else if (u < 0.18 && side < 0) { col = 43; sizeScale = 0.013; }
      else { col = (i % 5 === 0) ? 41 : 40; sizeScale = 0.0125; }
    } else if (leaf < 0.93) {
      const edge = rand() < 0.5 ? 0 : 1;
      y += (edge - v) * 0.49;
      x = side * 0.44 * u * (0.86 + 0.21 * edge);
      col = 41;
      sizeScale = 0.013;
    } else {
      x *= 0.035;
      y += 0.115 * sin(u * 2.6);
      col = 42;
      sizeScale = 0.014;
    }
    const rx = x * cos(tilt) - y * sin(tilt);
    const ry = x * sin(tilt) + y * cos(tilt);
    return {
      x: rx, y: ry, c: col,
      w: BOOK_GLYPHS[i % BOOK_GLYPHS.length],
      s: sizeScale, a: ang
    };
  }

  function makeGlobeTarget(i) {
    const ringPick = rand();
    const lon = rand() * TAU;
    const z = rand() * 2 - 1;
    const rad = Math.sqrt(Math.max(0, 1 - z * z));
    if (ringPick < 0.35) {
      const c = i % 3;
      const r = 0.43 + c * 0.038;
      const tilt = -0.48 + c * 0.39;
      const col = c === 0 ? 41 : c === 1 ? 42 : 47;
      return {
        ring: true, r, lon, tilt,
        c: col, w: GLOBE_GLYPHS[i % GLOBE_GLYPHS.length],
        s: 0.0135, z: 0, rad: 0
      };
    }
    const isLand = sin(lon * 2.3 + z * 3.1) + cos(lon * 3.7 - z * 2.4) > 0.35;
    const col = isLand ? (z > 0.2 ? 46 : 41) : (Math.abs(z) > 0.72 ? 40 : (i % 2 === 0 ? 44 : 45));
    return {
      ring: false, r: 0.315, lon, z, rad, tilt: 0,
      c: col, w: GLOBE_GLYPHS[i % GLOBE_GLYPHS.length],
      s: isLand ? 0.014 : 0.012
    };
  }

  if (window.PORTRAIT_TOKENS) {
    const raw = atob(window.PORTRAIT_TOKENS);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const dv = new DataView(bytes.buffer);
    const count = Math.floor(bytes.length / 9);
    for (let i = 0; i < count; i++) {
      const o = i * 9;
      const u = dv.getUint16(o, true) / 65535;
      const v = dv.getUint16(o + 2, true) / 65535;
      const wIdx = bytes[o + 4];
      const cIdx = bytes[o + 5];
      const sNorm = bytes[o + 6] / 4000;
      const ang = dv.getInt8(o + 7) / 100;
      const al = bytes[o + 8] / 255;

      const sx = u - 0.5;
      const sy = (v - 0.5) * 1.46;
      const distCenter = Math.hypot(u - 0.5, v - 0.32);
      const inFace = Math.hypot((u - 0.50) / 0.19, (v - 0.29) / 0.19) < 0.85;
      const ba = rand() * TAU;
      const br = 0.28 + rand() * 0.72;

      particles.push({
        x: sx, y: sy, w: wIdx, c: cIdx, s: sNorm, a: ang, al,
        face: inFace,
        delay: clamp(distCenter * 1.25),
        phase: rand() * TAU,
        spd: 0.7 + rand() * 0.9,
        bx: cos(ba) * br,
        by: sin(ba) * br,
        bSpin: (rand() - 0.5) * 5.2,
        dx: (rand() - 0.5) * 0.55,
        dy: (rand() - 0.5) * 0.55,
        b: makeBookTarget(i),
        g: makeGlobeTarget(i)
      });
    }
  }

  const sky = [];
  const SKY_COLORS = [40, 41, 42, 43, 44, 46];
  for (let i = 0; i < 80; i++) {
    sky.push({
      x: rand(), y: rand(),
      r: rand(), s: rand(),
      w: 14 + (i % Math.max(1, GLYPHS.length - 14)),
      c: SKY_COLORS[i % SKY_COLORS.length],
      isSym: i % 2 === 0
    });
  }

  const cursor = { x: -999, y: -999, amp: 0, target: 0 };
  const bloom = { active: false, t: 0, x: 0, y: 0 };

  function triggerBloom(cx, cy) {
    if (stopped) return;
    bloom.active = true;
    bloom.t = 0;
    bloom.x = cx;
    bloom.y = cy;
    cacheKey = '';
  }

  function resize() {
    const nw = innerWidth;
    const nh = $('#stage').clientHeight || innerHeight;
    const isMobile = mobile.matches;
    const nr = Math.min(devicePixelRatio || 1, isMobile ? 1.15 : 1.5);
    // Avoid reallocating GPU canvas buffers on mobile URL-bar height shifts during scroll
    if (nw !== canvasW || Math.abs(nh - canvasH) > 90 || nr !== ratio) {
      w = nw;
      h = nh;
      canvasW = nw;
      canvasH = nh;
      ratio = nr;
      art.width = Math.round(w * ratio);
      art.height = Math.round(h * ratio);
      still.width = art.width;
      still.height = art.height;
      cacheKey = '';
    } else {
      w = nw;
      h = nh;
    }
    centres = sections.map(s => s.offsetTop + s.offsetHeight / 2);
    lastMeasuredScroll = -1;
    dirty = true;
    if (lenis) lenis.resize();
  }

  function measure() {
    const curScroll = lenis ? lenis.scroll : scrollY;
    scroll = curScroll;
    if (Math.abs(scroll - lastMeasuredScroll) < 0.05 && !dirty) return;
    lastMeasuredScroll = scroll;

    const isMobile = mobile.matches;
    const focus = scroll + h * 0.5;
    let i = 0;
    while (i < 2 && focus > centres[i + 1]) i++;
    let progress = clamp((focus - centres[i]) / Math.max(1, centres[i + 1] - centres[i]));
    if (scroll < 2) progress = 0;
    if (scroll >= document.documentElement.scrollHeight - h - 2) { i = 2; progress = 1; }
    chapter = i + (stopped ? Math.round(progress) : smooth((progress - 0.14) / 0.72));

    const current = Math.round(chapter);
    if (current !== active) {
      active = current;
      nav.forEach((a, k) => k === current ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current'));
      $('#next').href = '#' + sections[(active + 1) % 4].id;
      $('#hint').textContent = ['Scroll to explore', 'Tutoring', 'Connect', 'Back to top'][active];
    }

    for (let k = 0; k < sections.length; k++) {
      const copy = sections[k].firstElementChild;
      const dist = (centres[k] - focus) / h;
      const opacity = stopped ? 1 : (1 - smooth((Math.abs(dist) - 0.28) / 0.32));
      copy.style.opacity = opacity.toFixed(3);
      copy.style.pointerEvents = (stopped || opacity > 0.35) ? 'auto' : 'none';
      // Keep gentle parallax so mobile text stays 1:1 synced with touch scroll
      copy.style.transform = stopped ? 'none' : `translate3d(0,${(-dist * (isMobile ? 16 : 28)).toFixed(1)}px,0)`;
    }

    const ed = Math.max(0, 1 - Math.abs(chapter - 1));
    const first = Math.abs(chapter - 1.5) > 0.5 ? Math.abs(chapter - 1.5) - 0.5 : 0;
    if (isMobile) {
      size = mix(Math.min(w * 0.80, h * 0.335), Math.min(w * 0.82, h * 0.31), ed);
      midX = w * 0.5;
      midY = h * (0.31 - 0.055 * ed) + 8;
    } else {
      size = mix(Math.min(w * 0.45, h * 0.64), Math.min(w * 0.54, h * 0.76), first);
      midX = w * (0.735 + 0.005 * first);
      midY = h * (0.51 + 0.045 * first);
    }
  }

  function heartbeat(time) {
    pen.clearRect(0, 0, 600, 180);
    const pts = [[0, 94], [100, 94], [121, 92], [133, 87], [146, 79], [157, 82], [171, 92], [202, 94], [214, 107], [231, 21], [250, 158], [268, 72], [282, 94], [318, 94], [335, 91], [353, 78], [368, 75], [384, 83], [401, 92], [423, 94], [598, 94]];
    const grad = pen.createLinearGradient(0, 0, 600, 0);
    grad.addColorStop(0, '#ff896300');
    grad.addColorStop(0.28, '#ff9573');
    grad.addColorStop(0.62, '#ff9573');
    grad.addColorStop(1, '#ff896300');
    pen.lineWidth = 3.5;
    pen.lineJoin = 'round';
    pen.strokeStyle = grad;
    pen.beginPath();
    for (const [x, y] of pts) pen.lineTo(x, y);
    pen.stroke();
    const sx = stopped ? 299 : 80 + ((time * 0.27) % 430);
    const j = pts.findIndex(p => p[0] > sx);
    const from = pts[j - 1], to = pts[j];
    const sy = mix(from[1], to[1], (sx - from[0]) / (to[0] - from[0]));
    pen.shadowBlur = 14;
    pen.shadowColor = '#ff7543';
    pen.fillStyle = '#ffc4a4';
    pen.beginPath();
    pen.arc(sx, sy, 5, 0, TAU);
    pen.fill();
    pen.shadowBlur = 0;
  }

  function drawGlyph(targetCtx, gIdx, cIdx, x, y, pxSize, ang, alpha) {
    if (alpha < 0.025 || pxSize < 1.5 || x < -40 || x > w + 40 || y < -40 || y > h + 40) return;
    const scale = pxSize / 22;
    const d = CELL * scale;
    const ca = cos(ang) * ratio, sa = sin(ang) * ratio;
    targetCtx.globalAlpha = clamp(alpha);
    targetCtx.setTransform(ca, sa, -sa, ca, x * ratio, y * ratio);
    targetCtx.drawImage(atlas, gIdx * CELL, cIdx * CELL, CELL, CELL, -d * 0.5, -d * 0.5, d, d);
  }

  function render() {
    screen.setTransform(ratio, 0, 0, ratio, 0, 0);
    screen.clearRect(0, 0, w, h);

    const time = clock * 0.001;
    const m = mobile.matches;
    const part = Math.min(2, Math.floor(chapter));
    const p = chapter - part;
    const storm = 4 * p * (1 - p);
    const home = part === 0 ? 1 - p : part === 2 ? p : 0;
    const drift = stopped ? 0 : sin(time * 0.7) * 2.2;

    let bloomEnv = 0;
    if (bloom.active) {
      if (bloom.t < 0.28) {
        const u = bloom.t / 0.28;
        bloomEnv = 1 - Math.pow(1 - u, 3);
      } else {
        const u = (bloom.t - 0.28) / 0.72;
        bloomEnv = 1 - smooth(u);
      }
    }

    // 1. Subtle ambient background symbols & stardust
    const band = m ? h * 0.56 : h;
    for (let i = 0; i < sky.length; i++) {
      const s = sky[i];
      const xx = s.x * w + sin(time * 0.22 + s.s * 30) * 10;
      const yy = s.y * band + cos(time * 0.27 + s.r * 31) * 12;
      const vis = m
        ? 0.55 * smooth((h * (0.50 - 0.08 * Math.max(0, 1 - Math.abs(chapter - 1))) - yy) / 65)
        : smooth((s.x - 0.32) / 0.36);
      const alpha = (0.04 + s.r * s.r * 0.40) * vis * (0.55 + 0.45 * sin(time * 0.8 + s.s * 40));
      if (alpha < 0.025) continue;
      if (s.isSym) {
        drawGlyph(screen, s.w, s.c, xx, yy, 7 + s.r * 5, sin(time * 0.3 + s.r * 10) * 0.3, alpha * 0.9);
      } else {
        screen.setTransform(ratio, 0, 0, ratio, 0, 0);
        screen.globalAlpha = clamp(alpha);
        screen.fillStyle = PALETTE[s.c];
        screen.beginPath();
        screen.arc(xx, yy, 0.9 + s.r * 1.4, 0, TAU);
        screen.fill();
      }
    }

    // Use static offscreen cache when resting on Home or Education (0.3ms/frame -> zero mobile lag!)
    const globeActive = chapter > 1.15;
    const isScrolling = Math.abs(scrollVel) > 0.08;
    const canCache = intro >= 1 && !bloom.active && storm === 0 && !isScrolling && cursor.amp < 0.015 && !globeActive;
    const key = canCache ? `${chapter}|${w}|${h}` : '';

    if (canCache && cacheKey === key) {
      screen.setTransform(ratio, 0, 0, ratio, 0, 0);
      screen.globalAlpha = 1;
      screen.drawImage(still, 0, drift, w, h);
      if (!m && chapter < 0.9) heartbeat(clock);
      return;
    }

    const drawCtx = canCache ? layer : screen;
    if (canCache) {
      layer.setTransform(ratio, 0, 0, ratio, 0, 0);
      layer.clearRect(0, 0, w, h);
      cacheKey = key;
    }

    // 2. Smooth luminous silhouette aura
    const silAlpha = home * (1 - storm * 0.85) * (1 - clamp(bloomEnv * 1.35)) * smooth((intro - 0.2) / 0.8) * 0.52;
    if (silAlpha > 0.015) {
      drawCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
      drawCtx.globalAlpha = silAlpha;
      const silW = size, silH = size * 1.46;
      drawCtx.drawImage(silCanvas, midX - silW * 0.5, midY + (canCache ? 0 : drift) - silH * 0.5, silW, silH);
    }

    // On mobile during live scroll/bloom/globe, step=2 halves draw calls for 60fps fluidity
    const step = (!canCache && m) ? 2 : 1;
    const sizeBoost = step === 2 ? 1.24 : 1;
    const rad = m ? 62 : 115;
    const rad2 = rad * rad;
    const globeSpin = time * 0.28;

    for (let i = 0; i < particles.length; i += step) {
      const a = particles[i];
      const enter = intro >= 1 ? 1 : smooth((intro * 1.55 - a.delay) / 0.45);
      if (enter <= 0.01) continue;

      let x = a.x, y = a.y;
      let col = a.c, gIdx = a.w;
      let ang = a.a;
      let pxSize = a.s * size * sizeBoost;
      let opacity = a.al * enter;

      if (!canCache && !stopped && home > 0.05) {
        const sway = a.face ? 0.0022 : 0.007;
        x += sin(time * a.spd + a.phase) * sway * home;
        y += cos(time * a.spd * 0.85 + a.phase) * sway * home;
      }

      if (home < 1) {
        let tx = a.b.x, ty = a.b.y, tc = a.b.c, tw = a.b.w, ta = a.b.a, ts = a.b.s * size * sizeBoost, tal = 0.92;
        if (globeActive) {
          const g = a.g;
          let gx, gy, gz, ga = 0;
          if (g.ring) {
            const rl = g.lon + globeSpin * (g.tilt > 0 ? 1.2 : -0.9);
            const rx = cos(rl) * g.r;
            const ry = sin(rl) * g.r * 0.33;
            gx = rx * cos(g.tilt) - ry * sin(g.tilt);
            gy = rx * sin(g.tilt) + ry * cos(g.tilt);
            gz = sin(rl);
            ga = -g.tilt * 0.4;
            tal = (gz < 0 && Math.hypot(gx, gy) < 0.30) ? 0.08 : (0.65 + 0.32 * gz);
          } else {
            const gl = g.lon + globeSpin;
            gx = cos(gl) * g.rad * g.r;
            gy = g.z * g.r;
            gz = sin(gl);
            tal = gz < -0.1 ? 0.18 : (0.45 + 0.55 * clamp((gz + 0.1) / 1.1));
          }
          if (part === 1) {
            tx = mix(tx, gx, p);
            ty = mix(ty, gy, p);
            tc = p > 0.5 ? g.c : tc;
            tw = p > 0.5 ? g.w : tw;
            ta = mix(ta, ga, p);
            ts = mix(ts, g.s * size * sizeBoost, p);
            tal = mix(0.9, tal, p);
          } else {
            tx = gx; ty = gy; tc = g.c; tw = g.w; ta = ga; ts = g.s * size * sizeBoost;
          }
        }
        x = mix(tx, x, home) + storm * a.dx;
        y = mix(ty, y, home) + storm * a.dy;
        if (home < 0.5) {
          col = tc; gIdx = tw; ang = ta;
        } else {
          ang = mix(ta, ang, home);
        }
        pxSize = mix(ts, pxSize, home);
        opacity = mix(tal, opacity, home) * (1 - 0.38 * storm);
      }

      if (enter < 1) {
        const inv = 1 - enter;
        x += (a.dx * 0.65) * inv;
        y += (a.dy * 0.65 - 0.08) * inv;
        ang += inv * 1.4;
      }

      let xx = midX + size * x;
      let yy = midY + size * y + (canCache ? 0 : drift);

      // Subtle kinetic inertia from Lenis scroll velocity
      if (!canCache && !stopped && isScrolling) {
        const vKick = Math.max(-28, Math.min(28, scrollVel * 0.45));
        yy -= vKick * (0.25 + (a.phase / TAU) * 0.75);
        ang += vKick * 0.004 * (a.phase > Math.PI ? 1 : -1);
      }

      if (!canCache && !stopped) {
        const wave = sin(time * 1.7 - x * 3.8 - y * 2.6);
        if (wave > 0.65) {
          const boost = (wave - 0.65) / 0.35;
          pxSize *= 1 + boost * 0.12;
          opacity = Math.min(1, opacity + boost * 0.16);
        }
      }

      if (bloomEnv > 0.004) {
        const dx = xx - bloom.x, dy = yy - bloom.y;
        const dist = Math.hypot(dx, dy) || 1;
        const nearBoost = 1 + 0.7 * Math.exp(-dist / (size * 0.45));
        const burst = bloomEnv * size * 0.42 * nearBoost;
        xx += (dx / dist) * burst * 0.55 + a.bx * bloomEnv * size * 0.48;
        yy += (dy / dist) * burst * 0.55 + a.by * bloomEnv * size * 0.48;
        ang += a.bSpin * bloomEnv;
        pxSize *= 1 + bloomEnv * 0.55;
        opacity = Math.min(1, opacity * (1 + bloomEnv * 0.45));
      }

      if (cursor.amp > 0.01) {
        const dx = xx - cursor.x, dy = yy - cursor.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < rad2) {
          const d = Math.sqrt(d2);
          const falloff = Math.pow(1 - d / rad, 2) * cursor.amp;
          const push = falloff * rad * 0.45 / (d || 1);
          xx += dx * push;
          yy += dy * push;
          pxSize *= 1 + falloff * 0.45;
          ang += falloff * 0.45 * (dx > 0 ? 1 : -1);
          opacity = Math.min(1, opacity + falloff * 0.35);
        }
      }

      const edgeScale = 1 - bloomEnv * 0.7;
      if (m) {
        const fade = smooth((yy - 68) / 30) * smooth((h * (0.515 - 0.075 * Math.max(0, 1 - Math.abs(chapter - 1))) - yy) / 44);
        opacity *= mix(1, fade, edgeScale);
      } else {
        const fade = smooth((yy - 20) / 56) * smooth((h - yy) / 68) * smooth((xx / w - 0.41) / 0.09);
        opacity *= mix(1, fade, edgeScale);
      }

      drawGlyph(drawCtx, gIdx, col, xx, yy, pxSize, ang, opacity);
    }

    if (canCache) {
      screen.setTransform(ratio, 0, 0, ratio, 0, 0);
      screen.globalAlpha = 1;
      screen.drawImage(still, 0, drift, w, h);
    }
    screen.setTransform(ratio, 0, 0, ratio, 0, 0);
    screen.globalAlpha = 1;
    if (!m && chapter < 0.9) heartbeat(clock);
  }

  function loop(t) {
    const elapsed = last ? Math.min(t - last, 50) : 16;
    last = t;
    if (!document.hidden) {
      if (lenis) lenis.raf(t);
      if (!stopped) {
        clock += elapsed;
        scrollVel *= Math.pow(0.88, elapsed / 16.6);
        if (Math.abs(scrollVel) < 0.02) scrollVel = 0;
        if (intro < 1) intro = Math.min(1, intro + elapsed / 1350);
        if (bloom.active) {
          bloom.t += elapsed / 2150;
          if (bloom.t >= 1) { bloom.active = false; bloom.t = 0; }
        }
        cursor.amp += (cursor.target - cursor.amp) * Math.min(1, 0.22 * (elapsed / 16.6));
      }
      if (dirty || !stopped) {
        measure();
        dirty = false;
        render();
      }
    }
    requestAnimationFrame(loop);
  }

  function updateState() {
    const label = stopped ? 'Play animation' : 'Pause animation';
    pauseBtn.title = label;
    pauseBtn.setAttribute('aria-label', label);
    document.body.classList.toggle('rest', stopped);
    if (stopped) {
      cursor.amp = cursor.target = 0;
      bloom.active = false;
      bloom.t = 0;
      intro = 1;
    }
    cacheKey = '';
    dirty = true;
  }

  pauseBtn.onclick = () => { stopped = !stopped; updateState(); };
  reduce.onchange = e => {
    stopped = e.matches;
    if (e.matches && lenis) { lenis.destroy(); lenis = null; }
    else if (!e.matches) initLenis();
    updateState();
  };

  addEventListener('pointermove', e => {
    if (stopped || e.pointerType === 'touch') return;
    cursor.x = e.clientX;
    cursor.y = e.clientY;
    cursor.target = mobile.matches ? +(e.clientY < h * 0.56) : +(e.clientX > w * 0.43);
  }, { passive: true });

  addEventListener('pointerdown', e => {
    if (stopped || e.target.closest('a, button, header, footer')) return;
    if (e.pointerType !== 'touch') {
      cursor.x = e.clientX;
      cursor.y = e.clientY;
      cursor.target = mobile.matches ? +(e.clientY < h * 0.56) : +(e.clientX > w * 0.43);
    }
    // Only bloom when tapping/clicking near the artwork area (above text on mobile, right side on desktop)
    const inArt = mobile.matches ? (e.clientY < h * 0.54) : (e.clientX > w * 0.42);
    if (inArt) triggerBloom(e.clientX, e.clientY);
  }, { passive: true });

  for (const ev of ['pointerleave', 'pointercancel', 'blur']) {
    addEventListener(ev, () => { cursor.target = 0; });
  }

  addEventListener('scroll', () => { dirty = true; }, { passive: true });
  addEventListener('resize', resize);

  document.fonts.ready.then(() => {
    buildAtlas();
    cacheKey = '';
    resize();
  });

  resize();
  updateState();
  requestAnimationFrame(loop);
})();
