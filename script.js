(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const art = $('#art'), ctx = art.getContext('2d', { alpha: true });
  const pulse = $('#pulse'), pen = pulse.getContext('2d');
  const mobile = matchMedia('(max-aspect-ratio:4/5),(max-width:720px) and (orientation:portrait)');
  const sections = [...document.querySelectorAll('section')];
  const nav = [...document.querySelectorAll('nav a')];
  const modeBtns = [...document.querySelectorAll('.modes button')];
  const pauseBtn = $('#pause'), bloomBtn = $('#bloom');
  const reduce = matchMedia('(prefers-reduced-motion:reduce)');

  const TAU = 2 * Math.PI, sin = Math.sin, cos = Math.cos;
  const clamp = x => Math.max(0, Math.min(1, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = x => (x = clamp(x), x * x * (3 - 2 * x));

  let stopped = reduce.matches;
  let mode = 'ripple';
  let seed = 1208;
  const rand = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);

  let w = innerWidth, h = innerHeight, ratio = 1, midX = 0, midY = 0, size = 300;
  let centres = [], scroll = 0, lastMeasuredScroll = -1, chapter = 0;
  let clock = 0, last = 0, intro = stopped ? 1 : 0, dirty = true, active = -1;

  const WORDS = window.PORTRAIT_WORDS || ['Susmita', 'MBBS', 'Care', 'Heal'];
  const PALETTE = window.PORTRAIT_PALETTE || ['#fff3e8', '#ff997c'];
  const CELL_W = 116, CELL_H = 30;

  // Pre-rendered word-color atlas (28 words x 48 colors = 3248 x 1440)
  const atlas = document.createElement('canvas');
  atlas.width = WORDS.length * CELL_W;
  atlas.height = PALETTE.length * CELL_H;
  const actx = atlas.getContext('2d');

  function buildAtlas() {
    actx.clearRect(0, 0, atlas.width, atlas.height);
    actx.font = '700 22px Body, Arial, sans-serif';
    actx.textAlign = 'center';
    actx.textBaseline = 'middle';
    for (let r = 0; r < PALETTE.length; r++) {
      actx.fillStyle = PALETTE[r];
      const cy = r * CELL_H + CELL_H * 0.52;
      for (let c = 0; c < WORDS.length; c++) {
        actx.fillText(WORDS[c], c * CELL_W + CELL_W * 0.5, cy);
      }
    }
  }
  buildAtlas();

  // Build soft luminous silhouette underlay canvas from PORTRAIT_SIL
  const silCanvas = document.createElement('canvas');
  const [SW, SH] = window.PORTRAIT_SIL_SIZE || [120, 175];
  silCanvas.width = SW;
  silCanvas.height = SH;
  if (window.PORTRAIT_SIL) {
    const sctx = silCanvas.getContext('2d');
    const raw = atob(window.PORTRAIT_SIL);
    const img = sctx.createImageData(SW, SH);
    for (let i = 0; i < img.data.length; i++) img.data[i] = raw.charCodeAt(i);
    sctx.putImageData(img, 0, 0);
  }

  // Decode colored word tokens + assign Book (Education) and 3D Globe (Tutoring/Connect) targets
  const particles = [];
  const BOOK_WORDS = [2, 3, 4, 5, 7, 13, 14, 17, 19, 21, 11];
  const GLOBE_WORDS = [0, 6, 7, 8, 9, 13, 15, 16, 17, 18, 23, 24, 27];

  function makeBookTarget(i) {
    const side = rand() < 0.5 ? -1 : 1;
    const u = rand(), v = rand(), leaf = rand(), tilt = 0.14;
    let x = side * (0.44 * u * (0.86 + 0.21 * v));
    let y = (v - 0.52) * 0.49 - 0.115 * sin(u * 2.6) - 0.018 * u;
    let col = 40, sizeScale = 0.013, ang = side * (0.08 - 0.18 * u) + tilt;
    if (leaf < 0.22) {
      // Golden gilt page edges & binding
      const t = rand();
      if (rand() < 0.55) {
        x = side * 0.44 * (0.86 + 0.21 * v);
        y += 0.075 * t + 0.115 * (sin(u * 2.6) - sin(2.6)) + 0.018 * (u - 1);
      } else {
        y += (1 - v) * 0.49 + 0.075 * t;
        x = side * 0.44 * u * 1.07;
      }
      col = t > 0.65 ? 41 : 42;
      sizeScale = 0.011;
    } else if (leaf < 0.80) {
      // Structured lines of text across open pages
      const line = Math.floor(v * 16) / 16;
      y += (line - v) * 0.49;
      if (line < 0.16) { col = 42; sizeScale = 0.015; } // coral chapter title
      else if (u < 0.18 && side < 0) { col = 43; sizeScale = 0.012; } // teal margin note
      else { col = (i % 5 === 0) ? 41 : 40; sizeScale = 0.0115; }
    } else if (leaf < 0.93) {
      // Top & bottom page contours
      const edge = rand() < 0.5 ? 0 : 1;
      y += (edge - v) * 0.49;
      x = side * 0.44 * u * (0.86 + 0.21 * edge);
      col = 41;
      sizeScale = 0.012;
    } else {
      // Central spine
      x *= 0.04;
      y += 0.115 * sin(u * 2.6);
      col = 42;
      sizeScale = 0.013;
    }
    const rx = x * cos(tilt) - y * sin(tilt);
    const ry = x * sin(tilt) + y * cos(tilt);
    return {
      x: rx, y: ry, c: col,
      w: BOOK_WORDS[i % BOOK_WORDS.length],
      s: sizeScale, a: ang
    };
  }

  function makeGlobeTarget(i) {
    const ringPick = rand();
    const lon = rand() * TAU;
    const z = rand() * 2 - 1;
    const rad = Math.sqrt(Math.max(0, 1 - z * z));
    if (ringPick < 0.34) {
      // 3 tilted orbital rings around globe
      const c = i % 3;
      const r = 0.43 + c * 0.038;
      const tilt = -0.48 + c * 0.39;
      const col = c === 0 ? 41 : c === 1 ? 42 : 47;
      return {
        ring: true, r, lon, tilt,
        c: col, w: GLOBE_WORDS[i % GLOBE_WORDS.length],
        s: 0.0125, lat: 0, rad: 0
      };
    }
    // Sphere surface with continent-like color bands
    const isLand = sin(lon * 2.3 + z * 3.1) + cos(lon * 3.7 - z * 2.4) > 0.35;
    const col = isLand ? (z > 0.2 ? 46 : 41) : (Math.abs(z) > 0.72 ? 40 : (i % 2 === 0 ? 44 : 45));
    return {
      ring: false, r: 0.315, lon, z, rad, tilt: 0,
      c: col, w: GLOBE_WORDS[i % GLOBE_WORDS.length],
      s: isLand ? 0.013 : 0.011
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

      particles.push({
        x: sx, y: sy, w: wIdx, c: cIdx, s: sNorm, a: ang, al,
        face: inFace,
        delay: clamp(distCenter * 1.25),
        phase: rand() * TAU,
        spd: 0.7 + rand() * 0.9,
        dx: (rand() - 0.5) * 0.55,
        dy: (rand() - 0.5) * 0.55,
        b: makeBookTarget(i),
        g: makeGlobeTarget(i)
      });
    }
  }

  // Subtle ambient colored words & stardust in sky (only 110 items for zero lag)
  const sky = [];
  const SKY_COLORS = [40, 41, 42, 43, 44, 46];
  for (let i = 0; i < 110; i++) {
    sky.push({
      x: rand(), y: rand(),
      r: rand(), s: rand(),
      w: i % WORDS.length,
      c: SKY_COLORS[i % SKY_COLORS.length],
      isWord: i % 3 === 0
    });
  }

  const cursor = { x: -999, y: -999, amp: 0, target: 0 };
  const shock = { x: 0, y: 0, val: 0 };

  function triggerBloom(cx, cy) {
    if (stopped) return;
    shock.x = cx;
    shock.y = cy;
    shock.val = 1.0;
  }

  function resize() {
    w = innerWidth;
    h = $('#stage').clientHeight || innerHeight;
    ratio = Math.min(devicePixelRatio || 1, 1.5);
    art.width = Math.round(w * ratio);
    art.height = Math.round(h * ratio);
    centres = sections.map(s => s.offsetTop + s.offsetHeight / 2);
    lastMeasuredScroll = -1;
    dirty = true;
  }

  function measure() {
    scroll = scrollY;
    if (scroll === lastMeasuredScroll && !dirty) return;
    lastMeasuredScroll = scroll;

    const isMobile = mobile.matches;
    const focus = scroll + h * 0.5;
    let i = 0;
    while (i < 2 && focus > centres[i + 1]) i++;
    let progress = clamp((focus - centres[i]) / Math.max(1, centres[i + 1] - centres[i]));
    if (scroll < 2) progress = 0;
    if (scroll >= document.documentElement.scrollHeight - h - 2) { i = 2; progress = 1; }
    chapter = i + (stopped ? Math.round(progress) : smooth((progress - 0.12) / 0.76));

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
      const opacity = stopped ? 1 : (1 - smooth((Math.abs(dist) - 0.24) / 0.33));
      copy.style.opacity = opacity.toFixed(3);
      copy.style.pointerEvents = (stopped || opacity > 0.35) ? 'auto' : 'none';
      copy.style.transform = stopped ? 'none' : `translate3d(0,${(-dist * (isMobile ? h * 0.72 : 28)).toFixed(1)}px,0)`;
    }

    const ed = Math.max(0, 1 - Math.abs(chapter - 1));
    const first = Math.abs(chapter - 1.5) > 0.5 ? Math.abs(chapter - 1.5) - 0.5 : 0;
    if (isMobile) {
      size = mix(Math.min(w * 0.72, h * 0.34), Math.min(w * 0.80, h * 0.32), ed);
      midX = w * 0.5;
      midY = h * (0.295 - 0.055 * ed) + 8;
    } else {
      size = mix(Math.min(w * 0.41, h * 0.61), Math.min(w * 0.47, h * 0.64), first);
      midX = w * (0.742 + 0.004 * first);
      midY = h * (0.51 + 0.05 * first);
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

  function drawWord(wIdx, cIdx, x, y, pxSize, ang, alpha) {
    if (alpha < 0.025 || pxSize < 1.5 || x < -90 || x > w + 90 || y < -50 || y > h + 50) return;
    const scale = pxSize / 22;
    const dw = CELL_W * scale, dh = CELL_H * scale;
    const ca = cos(ang) * ratio, sa = sin(ang) * ratio;
    ctx.globalAlpha = clamp(alpha);
    ctx.setTransform(ca, sa, -sa, ca, x * ratio, y * ratio);
    ctx.drawImage(atlas, wIdx * CELL_W, cIdx * CELL_H, CELL_W, CELL_H, -dw * 0.5, -dh * 0.5, dw, dh);
  }

  function render() {
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const time = clock * 0.001;
    const m = mobile.matches;
    const part = Math.min(2, Math.floor(chapter));
    const p = chapter - part;
    const storm = 4 * p * (1 - p);
    const home = part === 0 ? 1 - p : part === 2 ? p : 0;
    const drift = stopped ? 0 : sin(time * 0.7) * 2.5;

    // 1. Subtle ambient background words & sparks
    const band = m ? h * 0.58 : h;
    for (let i = 0; i < sky.length; i++) {
      const s = sky[i];
      const xx = s.x * w + sin(time * 0.22 + s.s * 30) * 12;
      const yy = s.y * band + cos(time * 0.27 + s.r * 31) * 14;
      const vis = m
        ? 0.6 * smooth((h * (0.52 - 0.1 * Math.max(0, 1 - Math.abs(chapter - 1))) - yy) / 70)
        : smooth((s.x - 0.32) / 0.36);
      const alpha = (0.04 + s.r * s.r * 0.38) * vis * (0.55 + 0.45 * sin(time * 0.8 + s.s * 40));
      if (alpha < 0.025) continue;
      if (s.isWord) {
        drawWord(s.w, s.c, xx, yy, 6 + s.r * 5, sin(time * 0.3 + s.r * 10) * 0.15, alpha * 0.85);
      } else {
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.globalAlpha = clamp(alpha);
        ctx.fillStyle = PALETTE[s.c];
        ctx.beginPath();
        ctx.arc(xx, yy, 0.9 + s.r * 1.4, 0, TAU);
        ctx.fill();
      }
    }

    // 2. Soft luminous word-color silhouette aura (keeps face crystal clear, fades during morph/scatter)
    const silAlpha = home * (1 - storm * 0.85) * (1 - shock.val * 0.75) * smooth((intro - 0.2) / 0.8) * 0.54;
    if (silAlpha > 0.015) {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.globalAlpha = silAlpha;
      const silW = size;
      const silH = size * 1.46;
      ctx.drawImage(silCanvas, midX - silW * 0.5, midY + drift - silH * 0.5, silW, silH);
    }

    // 3. Draw & animate all colored word tokens!
    const rad = m ? 68 : 118;
    const rad2 = rad * rad;
    const globeActive = chapter > 1.15;
    const globeSpin = time * 0.28;
    const shockRad = (1 - shock.val) * (m ? 260 : 440);
    const hasShock = shock.val > 0.008;
    let bestWord = null, bestDist2 = m ? 1600 : 2800;

    for (let i = 0; i < particles.length; i++) {
      const a = particles[i];

      // Entrance draw-in progression
      const enter = intro >= 1 ? 1 : smooth((intro * 1.55 - a.delay) / 0.45);
      if (enter <= 0.01) continue;

      let x = a.x, y = a.y;
      let col = a.c, wIdx = a.w;
      let ang = a.a;
      let pxSize = a.s * size;
      let opacity = a.al * enter;

      // Living organic animation on portrait (eyes/smile stay steady for razor clarity)
      if (!stopped && home > 0.05) {
        const sway = a.face ? 0.0018 : 0.0065;
        x += sin(time * a.spd + a.phase) * sway * home;
        y += cos(time * a.spd * 0.85 + a.phase) * sway * home;
      }

      // Compute Book & Globe positions when scrolling to next pages
      if (home < 1) {
        let tx = a.b.x, ty = a.b.y, tc = a.b.c, tw = a.b.w, ta = a.b.a, ts = a.b.s * size, tal = 0.92;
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
            ts = mix(ts, g.s * size, p);
            tal = mix(0.9, tal, p);
          } else {
            tx = gx; ty = gy; tc = g.c; tw = g.w; ta = ga; ts = g.s * size;
          }
        }
        x = mix(tx, x, home) + storm * a.dx;
        y = mix(ty, y, home) + storm * a.dy;
        if (home < 0.5) {
          col = tc; wIdx = tw; ang = ta;
        } else {
          ang = mix(ta, ang, home);
        }
        pxSize = mix(ts, pxSize, home);
        opacity = mix(tal, opacity, home) * (1 - 0.38 * storm);
      }

      // Entrance spiral offset
      if (enter < 1) {
        const inv = 1 - enter;
        x += (a.dx * 0.65) * inv;
        y += (a.dy * 0.65 - 0.08) * inv;
        ang += inv * 1.2;
      }

      let xx = midX + size * x;
      let yy = midY + size * y + drift;

      // Diagonal living shimmer ribbon
      if (!stopped) {
        const wave = sin(time * 1.7 - x * 3.8 - y * 2.6);
        if (wave > 0.65) {
          const boost = (wave - 0.65) / 0.35;
          pxSize *= 1 + boost * 0.09;
          opacity = Math.min(1, opacity + boost * 0.14);
        }
      }

      // Click / Bloom shockwave physics
      if (hasShock) {
        const sx = xx - shock.x, sy = yy - shock.y;
        const dist = Math.hypot(sx, sy);
        const bandDist = Math.abs(dist - shockRad);
        if (bandDist < 120) {
          const force = (1 - bandDist / 120) * shock.val;
          const push = force * (m ? 42 : 76) / (dist || 1);
          xx += sx * push;
          yy += sy * push;
          pxSize *= 1 + force * 0.38;
          ang += force * (a.phase > Math.PI ? 0.6 : -0.6);
          opacity = Math.min(1, opacity + force * 0.3);
        }
      }

      // Interactive pointer field (Ripple / Attract / Swirl)
      if (cursor.amp > 0.01) {
        const dx = xx - cursor.x, dy = yy - cursor.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestDist2) {
          bestDist2 = d2;
          bestWord = { xx, yy, wIdx, cIdx: col, pxSize, ang, opacity };
        }
        if (d2 < rad2) {
          const d = Math.sqrt(d2);
          const falloff = Math.pow(1 - d / rad, 2) * cursor.amp;
          if (mode === 'ripple') {
            const push = falloff * rad * 0.42 / (d || 1);
            xx += dx * push;
            yy += dy * push;
            pxSize *= 1 + falloff * 0.42;
            ang += falloff * 0.32 * (dx > 0 ? 1 : -1);
          } else if (mode === 'attract') {
            const pull = falloff * 0.36;
            xx -= dx * pull;
            yy -= dy * pull;
            pxSize *= 1 + falloff * 0.38;
          } else {
            // swirl
            const spin = falloff * 0.68;
            const cs = cos(spin), sn = sin(spin);
            xx = cursor.x + dx * cs - dy * sn;
            yy = cursor.y + dx * sn + dy * cs;
            ang += spin * 0.65;
            pxSize *= 1 + falloff * 0.35;
          }
          opacity = Math.min(1, opacity + falloff * 0.35);
        }
      }

      // Soft viewport edge fade
      if (m) {
        opacity *= smooth((yy - 44) / 36) * smooth((h * (0.54 - 0.08 * Math.max(0, 1 - Math.abs(chapter - 1))) - yy) / 45);
      } else {
        opacity *= smooth((yy - 24) / 60) * smooth((h - yy) / 75) * smooth((xx / w - 0.40) / 0.09);
      }

      drawWord(wIdx, col, xx, yy, pxSize, ang, opacity);
    }

    // Highlight nearest hovered colored word with a subtle warm bloom
    if (bestWord && cursor.amp > 0.15) {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.globalAlpha = cursor.amp * 0.28;
      ctx.fillStyle = PALETTE[bestWord.cIdx];
      ctx.beginPath();
      ctx.arc(bestWord.xx, bestWord.yy, Math.max(14, bestWord.pxSize * 1.4), 0, TAU);
      ctx.fill();
      drawWord(bestWord.wIdx, 40, bestWord.xx, bestWord.yy, Math.max(13, bestWord.pxSize * 1.35), bestWord.ang * 0.3, 0.98);
    }

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.globalAlpha = 1;
    if (chapter < 0.9) heartbeat(clock);
  }

  function loop(t) {
    const elapsed = last ? Math.min(t - last, 50) : 16;
    last = t;
    if (!document.hidden) {
      if (!stopped) {
        clock += elapsed;
        if (intro < 1) intro = Math.min(1, intro + elapsed / 1350);
        shock.val *= Math.pow(0.92, elapsed / 16.6);
        if (shock.val < 0.005) shock.val = 0;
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
      shock.val = 0;
      intro = 1;
    }
    dirty = true;
  }

  pauseBtn.onclick = () => { stopped = !stopped; updateState(); };
  bloomBtn.onclick = () => {
    if (stopped) { stopped = false; updateState(); }
    triggerBloom(midX, midY);
  };
  modeBtns.forEach(btn => {
    btn.onclick = () => {
      mode = btn.dataset.mode;
      modeBtns.forEach(b => b.setAttribute('aria-checked', String(b === btn)));
      dirty = true;
    };
  });

  reduce.onchange = e => { stopped = e.matches; updateState(); };

  addEventListener('pointermove', e => {
    if (stopped) return;
    cursor.x = e.clientX;
    cursor.y = e.clientY;
    cursor.target = mobile.matches ? +(e.clientY < h * 0.56) : +(e.clientX > w * 0.43);
  }, { passive: true });

  addEventListener('pointerdown', e => {
    if (stopped || e.target.closest('a, button, header, footer')) return;
    cursor.x = e.clientX;
    cursor.y = e.clientY;
    cursor.target = mobile.matches ? +(e.clientY < h * 0.56) : +(e.clientX > w * 0.43);
    triggerBloom(e.clientX, e.clientY);
  }, { passive: true });

  for (const ev of ['pointerleave', 'pointercancel', 'blur']) {
    addEventListener(ev, () => { cursor.target = 0; });
  }

  addEventListener('scroll', () => { dirty = true; }, { passive: true });
  addEventListener('resize', resize);

  document.fonts.ready.then(() => {
    buildAtlas();
    resize();
  });

  resize();
  updateState();
  requestAnimationFrame(loop);
})();
