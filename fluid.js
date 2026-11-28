/* ============================================================
   CHROMA — interactive fluid distortion
   A dark, single-hue liquid field follows the pointer with a
   vortex/velocity wake. No grid, no rings, no cursor marker.
   ============================================================ */
'use strict';

(() => {
  const canvas = document.getElementById('fluid-canvas');
  if (!canvas) return;

  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance'
  });
  if (!gl) {
    canvas.remove();
    return;
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lowPower =
    window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;
  const toRgb = (hex, fallback = [1, 0.42, 0.21]) => {
    if (typeof hex !== 'string') return fallback;
    let value = hex.trim().replace('#', '');
    if (/^[0-9a-f]{3}$/i.test(value)) value = value.split('').map((ch) => ch + ch).join('');
    if (!/^[0-9a-f]{6}$/i.test(value)) return fallback;
    const n = parseInt(value, 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  };
  const mix = (a, b, t) => a.map((value, i) => value + (b[i] - value) * t);
  const cssColor = (name, fallback) => {
    const value = getComputedStyle(document.body).getPropertyValue(name).trim();
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) return toRgb(value, fallback);
    return fallback;
  };

  const vertexShader = `
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() {
      vUv = aPos * 0.5 + 0.5;
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  const fragmentShader = `
    precision highp float;

    varying vec2 vUv;
    uniform vec2 uRes;
    uniform float uTime;
    uniform vec2 uMouse;
    uniform vec2 uVel;
    uniform vec2 uTrail[6];
    uniform float uTrailW[6];
    uniform vec3 uAccent;
    uniform vec3 uHi;
    uniform vec3 uBase;
    uniform vec3 uNeutral;
    uniform float uMode;
    uniform float uColorAmount;

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash(i);
      float b = hash(i + vec2(1.0, 0.0));
      float c = hash(i + vec2(0.0, 1.0));
      float d = hash(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }

    float fbm(vec2 p) {
      float value = 0.0;
      float amp = 0.5;
      for (int i = 0; i < 4; i++) {
        value += amp * noise(p);
        p *= 2.03;
        amp *= 0.5;
      }
      return value;
    }

    mat2 rotate2d(float a) {
      float c = cos(a);
      float s = sin(a);
      return mat2(c, -s, s, c);
    }

    void main() {
      vec2 p = vUv - 0.5;
      p.x *= uRes.x / uRes.y;

      vec2 mouse = uMouse - 0.5;
      mouse.x *= uRes.x / uRes.y;
      vec2 delta = p - mouse;
      float dist = length(delta);
      float glow = exp(-dist * 3.2);

      float angle = glow * (0.3 + 0.1 * sin(uTime * 0.35));
      angle += dot(uVel, normalize(delta + 0.0001)) * glow * 0.35;
      p = mouse + rotate2d(angle) * (p - mouse);
      p += uVel * glow * 0.5;

      float trailColor = 0.0;
      for (int i = 0; i < 6; i++) {
        float tw = uTrailW[i];
        if (tw < 0.001) continue;
        vec2 trail = uTrail[i] - 0.5;
        trail.x *= uRes.x / uRes.y;
        vec2 td = p - trail;
        float tdist = length(td);
        float tg = exp(-tdist * 4.8) * tw;
        trailColor = max(trailColor, tg);
        p += normalize(td + 0.0001) * tg * 0.06;
      }

      float t = uTime * 0.018;
      vec2 q = vec2(
        fbm(p * 0.95 + vec2(0.0, t)),
        fbm(p * 0.95 + vec2(4.7, -t))
      );
      vec2 r = vec2(
        fbm(p * 1.25 + q * 2.2 + vec2(1.7, 9.2) + t * 0.3),
        fbm(p * 1.25 + q * 2.2 + vec2(8.3, 2.8) - t * 0.3)
      );
      float fluid = fbm(p * 1.6 + r * 2.0);
      float swirl = smoothstep(0.18, 0.82, fluid + q.x * 0.12);
      float ridge = smoothstep(0.34, 0.47, fluid) * (1.0 - smoothstep(0.53, 0.68, fluid));
      float spot = smoothstep(0.27, 0.02, dist);

      vec3 neutral = mix(uBase, uNeutral, 0.11 + swirl * 0.44);
      vec3 accentColor = mix(uBase, uAccent, 0.2 + swirl * 0.42);
      float colorPresence = clamp(max(spot, trailColor * 2.4), 0.0, 1.0) * uColorAmount;
      vec3 color = neutral;
      color = mix(color, accentColor, colorPresence * 0.94);
      color = mix(color, uHi, smoothstep(0.55, 0.9, r.x) * 0.16 * colorPresence);
      color += vec3(0.055) * ridge;
      color += mix(vec3(0.03), uHi, colorPresence) * ridge * 0.05;
      color += uHi * glow * (uMode > 0.5 ? 0.02 : 0.04) * colorPresence;
      float pool = glow * uColorAmount;
      color = mix(color, uMode > 0.5 ? vec3(1.0) : vec3(0.24, 0.22, 0.2), pool * (uMode > 0.5 ? 0.06 : 0.11));
      color = mix(color, uBase, smoothstep(0.3, 1.1, length(p) * 1.2) * 0.24);

      gl_FragColor = vec4(color, 1.0);
    }
  `;

  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  };

  const vs = compile(gl.VERTEX_SHADER, vertexShader);
  const fs = compile(gl.FRAGMENT_SHADER, fragmentShader);
  if (!vs || !fs) {
    canvas.remove();
    return;
  }
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    canvas.remove();
    return;
  }
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'aPos');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);

  const uniforms = {
    res: gl.getUniformLocation(program, 'uRes'),
    time: gl.getUniformLocation(program, 'uTime'),
    mouse: gl.getUniformLocation(program, 'uMouse'),
    vel: gl.getUniformLocation(program, 'uVel'),
    trail: gl.getUniformLocation(program, 'uTrail[0]'),
    trailWeights: gl.getUniformLocation(program, 'uTrailW[0]'),
    accent: gl.getUniformLocation(program, 'uAccent'),
    hi: gl.getUniformLocation(program, 'uHi'),
    base: gl.getUniformLocation(program, 'uBase'),
    neutral: gl.getUniformLocation(program, 'uNeutral'),
    mode: gl.getUniformLocation(program, 'uMode'),
    colorAmount: gl.getUniformLocation(program, 'uColorAmount')
  };

  const pointer = { x: 0.5, y: 0.5 };
  let width = 1;
  let height = 1;
  let startTime = performance.now();
  let raf = 0;
  let running = false;
  let themeMode = 0;
  let accent = [1, 0.42, 0.21];
  let hi = [1, 0.55, 0.38];
  let base = [0.03, 0.035, 0.045];
  let neutral = [0.15, 0.14, 0.13];
  let colorAmount = 0;
  let active = false;
  let lastMoveAt = 0;
  let velocity = [0, 0];
  let lastFrame = 0;
  let scrollUntil = 0;
  const TRAIL = 6;
  const trailSamples = [];
  const trailPositions = new Float32Array(TRAIL * 2);
  const trailWeights = new Float32Array(TRAIL);

  function resize() {
    const scale = lowPower ? 0.32 : 0.6;
    width = Math.max(1, Math.min(1100, Math.round(window.innerWidth * scale)));
    height = Math.max(1, Math.min(900, Math.round(window.innerHeight * scale)));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
      if (uniforms.res) gl.uniform2f(uniforms.res, width, height);
      draw();
    }
  }

  function setPalette(input = {}) {
    const mode = input.mode || document.body.dataset.theme || 'dark';
    themeMode = mode === 'light' ? 1 : 0;
    base = cssColor('--bg', themeMode ? [0.965, 0.95, 0.925] : [0.03, 0.035, 0.045]);
    const color = toRgb(input.accent);
    const white = [1, 1, 1];
    accent = themeMode ? mix(color, white, 0.36) : color;
    hi = themeMode ? mix(color, white, 0.16) : mix(color, white, 0.24);
    neutral = themeMode ? [0.8, 0.78, 0.74] : [0.19, 0.18, 0.16];
    draw();
  }

  function draw() {
    if (!gl.isContextLost()) {
      const now = performance.now();
      const idle = now - lastMoveAt;
      const target = active && idle < 900 ? 1 : 0;
      colorAmount += (target - colorAmount) * 0.07;
      if (Math.abs(colorAmount) < 0.002) colorAmount = 0;

      while (trailSamples.length && now - trailSamples[trailSamples.length - 1].t > 720) {
        trailSamples.pop();
      }
      for (let i = 0; i < TRAIL; i++) {
        const sample = trailSamples[i];
        if (sample) {
          trailPositions[i * 2] = sample.x;
          trailPositions[i * 2 + 1] = sample.y;
          trailWeights[i] = Math.max(0, 1 - (now - sample.t) / 720);
        } else {
          trailPositions[i * 2] = pointer.x;
          trailPositions[i * 2 + 1] = pointer.y;
          trailWeights[i] = 0;
        }
      }

      gl.uniform1f(uniforms.time, reducedMotion ? 0 : (now - startTime) / 1000);
      gl.uniform2f(uniforms.mouse, pointer.x, pointer.y);
      gl.uniform2f(uniforms.vel, velocity[0], velocity[1]);
      gl.uniform2fv(uniforms.trail, trailPositions);
      gl.uniform1fv(uniforms.trailWeights, trailWeights);
      gl.uniform3fv(uniforms.accent, accent);
      gl.uniform3fv(uniforms.hi, hi);
      gl.uniform3fv(uniforms.base, base);
      gl.uniform3fv(uniforms.neutral, neutral);
      gl.uniform1f(uniforms.mode, themeMode);
      gl.uniform1f(uniforms.colorAmount, colorAmount);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }

  function tick(now = performance.now()) {
    if (!running) return;

    // Touch devices render the fluid at a lower internal resolution and
    // 30fps, and skip GPU work while the page is being scrolled.
    const interval = lowPower ? 33 : 16;
    if (now - lastFrame < interval) {
      raf = window.requestAnimationFrame(tick);
      return;
    }
    lastFrame = now;
    // Keep wheel and touch scrolling smooth by pausing the background
    // while the page is actively scrolling, on every device class.
    if (now < scrollUntil) {
      raf = window.requestAnimationFrame(tick);
      return;
    }

    velocity[0] *= 0.9;
    velocity[1] *= 0.9;
    draw();
    raf = window.requestAnimationFrame(tick);
  }

  function start() {
    if (running || reducedMotion || document.hidden) return;
    running = true;
    startTime = performance.now();
    raf = window.requestAnimationFrame(tick);
  }

  function stop() {
    running = false;
    window.cancelAnimationFrame(raf);
  }

  let previous = { x: 0.5, y: 0.5 };
  function onPointerMove(event) {
    const nx = Math.min(1, Math.max(0, event.clientX / window.innerWidth));
    const ny = Math.min(1, Math.max(0, 1 - event.clientY / window.innerHeight));
    velocity[0] = Math.min(0.09, Math.max(-0.09, (nx - previous.x) * 2.2)) * (window.innerWidth / Math.max(window.innerHeight, 1));
    velocity[1] = Math.min(0.09, Math.max(-0.09, (ny - previous.y) * 2.2));
    if (!active) {
      previous = { x: nx, y: ny };
      active = true;
    }
    pointer.x = nx;
    pointer.y = ny;
    previous = { x: nx, y: ny };
    lastMoveAt = performance.now();
    const last = trailSamples[0];
    if (!last || Math.hypot(nx - last.x, ny - last.y) > 0.004 || lastMoveAt - last.t > 26) {
      trailSamples.unshift({ x: nx, y: ny, t: lastMoveAt });
      if (trailSamples.length > TRAIL) trailSamples.pop();
    }
  }

  function onPointerLeave() {
    active = false;
  }

  resize();
  gl.clearColor(0, 0, 0, 1);
  setPalette();
  draw();
  document.body.classList.add('fluid-ready');
  canvas.classList.add('is-ready');

  function onScroll() {
    scrollUntil = performance.now() + 180;
  }

  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('pointerleave', onPointerLeave, { passive: true });
  window.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else start();
  });
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    stop();
    document.body.classList.remove('fluid-ready');
    canvas.classList.remove('is-ready');
  });
  if (!reducedMotion) start();

  window.ChromaFluid = { setPalette };
})();
