import * as THREE from 'three';
import { GLTFLoader } from './vendor/three/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from './vendor/three/geometries/RoundedBoxGeometry.js';
import { createGlassMaterial } from './prism-optics.js';

const MODEL = new URL('./prism-model.glb', import.meta.url);
const MAX_YAW_SPEED = 2.25;
const MAX_PITCH = .92;
const DEFAULT_PALETTE = ['#ff6b35', '#2ec4b6', '#ff9a6c'];

function paintBackdrop(ctx, width, height, theme, tint, secondary) {
  const light = theme === 'light';
  ctx.fillStyle = light ? '#f5f3ed' : '#0c1019';
  ctx.fillRect(0, 0, width, height);

  const centerX = width * .51;
  const glow = ctx.createRadialGradient(centerX, height * .46, 0, centerX, height * .46, width * .52);
  glow.addColorStop(0, light ? '#fffdf8' : '#303a4d');
  glow.addColorStop(.62, light ? '#eff0ed' : '#172232');
  glow.addColorStop(1, light ? '#f5f3ed00' : '#0c101900');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.translate(centerX, height * .805);
  ctx.scale(1, .24);
  const shadow = ctx.createRadialGradient(0, 0, width * .012, 0, 0, width * .30);
  shadow.addColorStop(0, light ? '#4f638752' : '#000000a0');
  shadow.addColorStop(1, '#00000000');
  ctx.fillStyle = shadow;
  ctx.fillRect(-width * .31, -width * .31, width * .62, width * .62);
  ctx.restore();

  // The horizontal stripes and the wordmark share the real refracted texture.
  const band = ctx.createLinearGradient(width * .09, 0, width * .91, 0);
  band.addColorStop(0, '#00000000');
  band.addColorStop(.36, tint.getStyle());
  band.addColorStop(.64, secondary.getStyle());
  band.addColorStop(1, '#00000000');
  ctx.globalAlpha = light ? .39 : .45;
  ctx.fillStyle = band;
  ctx.fillRect(width * .09, height * .402, width * .82, Math.max(1.5, height * .004));
  ctx.fillRect(width * .09, height * .627, width * .82, Math.max(1.5, height * .004));
  ctx.globalAlpha = 1;

  const family = 'system-ui, "Segoe UI", sans-serif';
  ctx.font = `800 ${Math.round(height * .206)}px ${family}`;
  const measured = ctx.measureText('CHROMA').width;
  ctx.font = `800 ${Math.round(height * .206 * width * .86 / measured)}px ${family}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = light ? '#53617a' : '#b9c7e3';
  ctx.globalAlpha = light ? .68 : .75;
  ctx.fillText('CHROMA', centerX, height * .53);
  ctx.globalAlpha = 1;
}

function createFilmEdgeMask() {
  const size = 32;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const distance = Math.min(x, y, size - 1 - x, size - 1 - y);
      const value = Math.round(255 * THREE.MathUtils.smoothstep(distance, 0, 6));
      const index = (y * size + x) * 4;
      pixels.set([value, value, value, 255], index);
    }
  }
  const mask = new THREE.DataTexture(pixels, size, size);
  mask.minFilter = THREE.LinearFilter;
  mask.magFilter = THREE.LinearFilter;
  mask.needsUpdate = true;
  return mask;
}

function gltfGeometry(gltf) {
  const meshes = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(object => { if (object.isMesh) meshes.push(object); });
  if (meshes.length !== 1 || !meshes[0].geometry?.attributes.normal) {
    for (const mesh of meshes) {
      mesh.geometry?.dispose();
      for (const material of [mesh.material].flat()) material?.dispose();
    }
    throw new Error('The supplied GLB does not contain the expected glass mesh.');
  }
  const [mesh] = meshes;
  const geometry = mesh.geometry;
  for (const material of [mesh.material].flat()) material?.dispose();
  geometry.applyMatrix4(mesh.matrixWorld);
  geometry.computeBoundingBox();
  const span = geometry.boundingBox.getSize(new THREE.Vector3());
  geometry.center();
  const scale = 1.94 / Math.max(span.x, span.y, span.z);
  geometry.scale(scale, scale, scale);
  return geometry;
}

export async function mountPrism(stage, canvas, initialColors, canDrawFirstFrame) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(pointer: coarse)');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: false,
    antialias: !touch.matches,
    powerPreference: 'low-power',
  });
  renderer.autoClear = false;

  let abandoned = false;
  function releaseOnNavigation(event) {
    if (event.persisted) return;
    abandoned = true;
    renderer.dispose();
  }
  window.addEventListener('pagehide', releaseOnNavigation);
  let geometry;
  let modelSource = 'glb';
  try {
    geometry = gltfGeometry(await new GLTFLoader().loadAsync(MODEL.href));
  } catch {
    geometry = new RoundedBoxGeometry(1.94, 1.94, 1.94, 5, .13);
    modelSource = 'rounded-box';
  }
  window.removeEventListener('pagehide', releaseOnNavigation);
  if (abandoned) {
    geometry.dispose();
    return () => {};
  }


  const backdropCanvas = document.createElement('canvas');
  const backdropContext = backdropCanvas.getContext('2d');
  const backdropTexture = new THREE.CanvasTexture(backdropCanvas);
  backdropTexture.colorSpace = THREE.SRGBColorSpace;
  backdropTexture.generateMipmaps = false;
  backdropTexture.minFilter = THREE.LinearFilter;

  const backdrop = new THREE.Scene();
  const screen = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  screen.position.z = 1;
  const backdropGeometry = new THREE.PlaneGeometry(2, 2);
  const backdropMaterial = new THREE.MeshBasicMaterial({
    map: backdropTexture, depthTest: false, depthWrite: false, toneMapped: false,
  });
  backdrop.add(new THREE.Mesh(backdropGeometry, backdropMaterial));

  const rearScene = new THREE.Scene();
  const frontScene = new THREE.Scene();
  const filmScene = new THREE.Scene();
  const films = new THREE.Group();
  filmScene.add(films);
  const camera = new THREE.PerspectiveCamera(38, 1, .1, 40);
  camera.position.set(0, 0, 5.28);
  camera.updateMatrixWorld();
  const backgroundTarget = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const rearTarget = new THREE.WebGLRenderTarget(1, 1);
  const rearMaterial = createGlassMaterial(backgroundTarget.texture, true);
  const frontMaterial = createGlassMaterial(rearTarget.texture, false);
  const filmEdgeMask = createFilmEdgeMask();
  const daylightFilmOpacity = [.14, .18, .12];
  const studioFilmOpacity = [.048, .059, .042];
  let filmTheme;
  const filmGeometry = new THREE.PlaneGeometry(1.29, .88);
  const filmMaterials = Array.from({length: 3}, (_, i) => new THREE.MeshBasicMaterial({
    color: DEFAULT_PALETTE[i], transparent: true, opacity: daylightFilmOpacity[i],
    side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, toneMapped: false,
  }));
  filmMaterials.forEach((material, i) => {
    const film = new THREE.Mesh(filmGeometry, material);
    film.position.set(.045 * (i - 1), .17 * (i - 1), .34 * (i - 1));
    film.rotation.set(-.26, .12, -.29);
    films.add(film);
  });

  const rear = new THREE.Mesh(geometry, rearMaterial);
  const front = new THREE.Mesh(geometry, frontMaterial);
  rearScene.add(rear);
  frontScene.add(front);

  const targetColors = DEFAULT_PALETTE.map(hex => new THREE.Color(hex));
  const palette = targetColors.map(color => color.clone());
  const tint = new THREE.Color();
  const projection = new THREE.Vector3();
  const framebuffer = new THREE.Vector2();
  const listeners = new AbortController();
  const signal = listeners.signal;

  let viewWidth = 0, viewHeight = 0, viewRatio = 0;
  let dirtyBackdrop = true;
  let visible = true, disposed = false, contextLost = false;
  let frame = 0, previous = 0, runningTime = 0, idleTime = 0;
  let yaw = -.54, pitch = .34, yawSpeed = 0, pitchSpeed = 0;
  let gesture = null;

  function requestFrame() {
    if (!frame && visible && !disposed && !contextLost && !document.hidden) {
      frame = requestAnimationFrame(draw);
    }
  }

  function setColors(colors, immediately = false) {
    if (!colors.length) return;
    targetColors.forEach((color, i) => color.set(colors[i % colors.length]));
    if (immediately || motion.matches) {
      palette.forEach((color, i) => color.copy(targetColors[i]));
      dirtyBackdrop = true;
    }
    requestFrame();
  }

  function resize() {
    const width = Math.max(1, Math.round(stage.clientWidth));
    const height = Math.max(1, Math.round(stage.clientHeight));
    const pixelBudget = touch.matches ? 380 : 760;
    const ratio = Math.min(devicePixelRatio || 1, 2, pixelBudget / Math.max(width, height));
    if (width === viewWidth && height === viewHeight && ratio === viewRatio) return;
    viewWidth = width;
    viewHeight = height;
    viewRatio = ratio;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    renderer.getDrawingBufferSize(framebuffer);
    backgroundTarget.setSize(framebuffer.x, framebuffer.y);
    rearTarget.setSize(framebuffer.x, framebuffer.y);
    backdropCanvas.width = Math.min(1120, Math.max(420, framebuffer.x * 2));
    backdropCanvas.height = Math.max(1, Math.round(backdropCanvas.width * height / width));
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    dirtyBackdrop = true;
  }

  function renderGlass() {
    const theme = document.body.dataset.theme;
    if (filmTheme !== theme) {
      filmTheme = theme;
      const light = theme === 'light';
      filmMaterials.forEach((material, i) => {
        material.opacity = light ? daylightFilmOpacity[i] : studioFilmOpacity[i];
        material.alphaMap = light ? null : filmEdgeMask;
        material.needsUpdate = true;
      });
    }
    if (dirtyBackdrop) {
      paintBackdrop(backdropContext, backdropCanvas.width, backdropCanvas.height,
        theme, palette[0], palette[1]);
      backdropTexture.needsUpdate = true;
      renderer.setRenderTarget(backgroundTarget);
      renderer.clear();
      renderer.render(backdrop, screen);
      dirtyBackdrop = false;
    }
    rear.rotation.set(pitch, yaw, -.11);
    rear.position.y = motion.matches ? 0 : Math.sin(runningTime * .72) * .047;
    front.rotation.copy(rear.rotation);
    front.position.copy(rear.position);
    films.rotation.copy(rear.rotation);
    films.position.copy(rear.position);
    projection.copy(rear.position).project(camera);
    tint.copy(palette[0]).lerp(palette[1], .27);
    filmMaterials.forEach((material, i) => material.color.copy(palette[i]));
    for (const material of [rearMaterial, frontMaterial]) {
      const uniforms = material.uniforms;
      uniforms.uResolution.value.copy(framebuffer);
      uniforms.uCenter.value.set(projection.x * .5 + .5, projection.y * .5 + .5);
      uniforms.uFilmTint.value.copy(tint);
      uniforms.uLight.value = Number(theme === 'light');
    }

    // Rear surface refracts the original canvas capture. The front refracts that result.
    renderer.setRenderTarget(rearTarget);
    renderer.clear();
    renderer.render(backdrop, screen);
    renderer.render(rearScene, camera);
    renderer.render(filmScene, camera);
    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(backdrop, screen);
    renderer.render(frontScene, camera);
  }

  function draw(time) {
    frame = 0;
    if (!visible || document.hidden || disposed || contextLost) return;
    if (!stage.classList.contains('is-rendered') && !canDrawFirstFrame()) {
      requestFrame();
      return;
    }
    const reduce = motion.matches;
    const interval = touch.matches ? 1000 / 27 : 1000 / 42;
    if (!reduce && !gesture && previous && time - previous < interval - 1) {
      requestFrame();
      return;
    }
    const dt = previous ? Math.min((time - previous) / 1000, .07) : 0;
    previous = time;
    if (!reduce) {
      runningTime += dt;
      if (!gesture) {
        idleTime += dt;
        const decay = Math.exp(-dt * 3.9);
        yaw += yawSpeed * dt + (idleTime > 1.25 ? .13 * dt : 0);
        pitch = THREE.MathUtils.clamp(pitch + pitchSpeed * dt, -MAX_PITCH, MAX_PITCH);
        yawSpeed *= decay;
        pitchSpeed *= decay;
      }
    }
    const weight = reduce ? 1 : 1 - Math.exp(-8 * dt);
    palette.forEach((color, i) => {
      const next = targetColors[i];
      const delta = Math.abs(color.r - next.r) + Math.abs(color.g - next.g) + Math.abs(color.b - next.b);
      if (delta > .002) {
        color.lerp(next, weight);
        dirtyBackdrop = true;
      }
    });
    resize();
    renderGlass();
    if (!stage.classList.contains('is-rendered')) {
      stage.classList.add('is-rendered');
      stage.dataset.prismModel = modelSource;
      stage.tabIndex = 0;
    }
    if (!reduce) requestFrame();
  }

  stage.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || !stage.classList.contains('is-rendered')) return;
    stage.setPointerCapture(event.pointerId);
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
    yawSpeed = pitchSpeed = idleTime = 0;
    stage.classList.add('is-dragging');
  }, { signal });
  stage.addEventListener('pointermove', event => {
    if (gesture?.id !== event.pointerId) return;
    const turn = THREE.MathUtils.clamp((event.clientX - gesture.x) * .009, -.21, .21);
    const nod = THREE.MathUtils.clamp((event.clientY - gesture.y) * .006, -.14, .14);
    const duration = Math.max((event.timeStamp - gesture.time) / 1000, .012);
    yaw += turn;
    pitch = THREE.MathUtils.clamp(pitch + nod, -MAX_PITCH, MAX_PITCH);
    yawSpeed = THREE.MathUtils.clamp(turn / duration, -MAX_YAW_SPEED, MAX_YAW_SPEED);
    pitchSpeed = THREE.MathUtils.clamp(nod / duration, -1.4, 1.4);
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
    requestFrame();
  }, { signal });
  function endDrag(event) {
    if (gesture?.id !== event.pointerId) return;
    if (event.type !== 'pointerup' || event.timeStamp - gesture.time > 130 || motion.matches) yawSpeed = pitchSpeed = 0;
    gesture = null;
    stage.classList.remove('is-dragging');
    if (stage.hasPointerCapture(event.pointerId)) stage.releasePointerCapture(event.pointerId);
    requestFrame();
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(type, endDrag, { signal });
  stage.addEventListener('keydown', event => {
    if (!stage.classList.contains('is-rendered')) return;
    const turns = { ArrowLeft: [-.18, 0], ArrowRight: [.18, 0], ArrowUp: [0, -.14], ArrowDown: [0, .14] };
    const direction = turns[event.key];
    if (!direction) return;
    event.preventDefault();
    yaw += direction[0];
    pitch = THREE.MathUtils.clamp(pitch + direction[1], -MAX_PITCH, MAX_PITCH);
    yawSpeed = pitchSpeed = idleTime = 0;
    requestFrame();
  }, { signal });

  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    previous = 0;
    requestFrame();
  });
  const sizing = new ResizeObserver(requestFrame);
  const theme = new MutationObserver(() => { dirtyBackdrop = true; requestFrame(); });
  visibility.observe(stage);
  sizing.observe(stage);
  theme.observe(document.body, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('visibilitychange', () => { previous = 0; requestFrame(); }, { signal });
  motion.addEventListener('change', () => { yawSpeed = pitchSpeed = 0; requestFrame(); }, { signal });

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    contextLost = true;
    stage.classList.remove('is-rendered');
    stage.tabIndex = -1;
  }, { signal });
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    dirtyBackdrop = true;
    previous = 0;
    requestFrame();
  }, { signal });
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    disposed = true;
    if (frame) cancelAnimationFrame(frame);
    listeners.abort();
    visibility.disconnect();
    sizing.disconnect();
    theme.disconnect();
    geometry.dispose();
    backdropGeometry.dispose();
    filmGeometry.dispose();
    filmEdgeMask.dispose();
    backdropMaterial.dispose();
    rearMaterial.dispose();
    frontMaterial.dispose();
    filmMaterials.forEach(material => material.dispose());
    backdropTexture.dispose();
    backgroundTarget.dispose();
    rearTarget.dispose();
    renderer.dispose();
  }, { signal });

  setColors(initialColors, true);
  return setColors;
}

