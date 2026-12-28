import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { makeTextures, groundMaterial, groundGeometry, pileMaterial, makePile, rockGeometry, makePitWalls, makeTracks, makeDust } from './terrain.js';

const BASE = import.meta.env.BASE_URL;
const loader = new GLTFLoader();
const cache = new Map();

// Load a .glb once; every caller gets its own clone.
function loadModel(file) {
  if (!cache.has(file)) {
    cache.set(file, new Promise((res, rej) => loader.load(BASE + 'models/' + file, (g) => res(g.scene), undefined, rej)));
  }
  return cache.get(file).then((s) => s.clone(true));
}

// Put the model on the ground (y=0), centred on x/z, scaled to a given length.
function normalize(obj, length) {
  obj.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  const box = new T.Box3().setFromObject(obj);
  const size = box.getSize(new T.Vector3());
  const k = length / Math.max(size.x, size.z);
  obj.scale.setScalar(k);
  const c = box.getCenter(new T.Vector3());
  obj.position.set(-c.x * k, -box.min.y * k, -c.z * k);
  const wrap = new T.Group();
  wrap.add(obj);
  return { wrap, height: size.y * k, length };
}

function makeRenderer(cv) {
  const r = new T.WebGLRenderer({ canvas: cv, antialias: true });
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  r.outputColorSpace = T.SRGBColorSpace;
  r.toneMapping = T.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  r.shadowMap.enabled = true;
  r.shadowMap.type = T.PCFShadowMap;
  return r;
}

function makeStage(bgHex, grid = true) {
  const sc = new T.Scene();
  const bg = new T.Color(bgHex);
  sc.background = bg;
  sc.fog = new T.Fog(bg, 16, 38);
  sc.add(new T.HemisphereLight('#d7dde6', '#141414', 0.7));
  const sun = new T.DirectionalLight('#ffe4c2', 2.6);
  sun.position.set(6, 11, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 34 });
  sun.shadow.bias = -0.0004;
  sc.add(sun);
  const rim = new T.DirectionalLight('#8fb0ff', 1.4);
  rim.position.set(-6, 4, -8);
  sc.add(rim);
  const ground = new T.Mesh(new T.PlaneGeometry(120, 120), new T.MeshStandardMaterial({ color: '#222a30', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  sc.add(ground);
  if (grid) {
    const g = new T.GridHelper(60, 60, '#3d4952', '#2b343a');
    g.position.y = 0.002;
    g.material.transparent = true;
    g.material.opacity = 0.35;
    sc.add(g);
  }
  sc.userData = { sun, rim, ground };
  return sc;
}

/* ---------- Hero backdrop: open pit on the steppe at dusk ---------- */
const DUSK = { top: '#12161a', mid: '#262a2e', horizon: '#6a4836', glow: '#e08a4a' };
// low sun behind the work site, to the right of frame (keeps the headline side dark)
const GLOW_DIR = new T.Vector3(0.22, 0.05, -1).normalize();

function makeSky() {
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new T.Color(DUSK.top) },
      mid: { value: new T.Color(DUSK.mid) },
      horizon: { value: new T.Color(DUSK.horizon) },
      glow: { value: new T.Color(DUSK.glow) },
      glowDir: { value: GLOW_DIR },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 top, mid, horizon, glow, glowDir;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 c = mix(horizon, mid, smoothstep(-0.02, 0.16, h));
        c = mix(c, top, smoothstep(0.14, 0.55, h));
        float g = max(dot(d, glowDir), 0.0);
        float band = exp(-abs(h - 0.02) * 9.0);              // light hugs the horizon
        c += glow * (pow(g, 10.0) * 0.9 + pow(g, 3.0) * 0.22) * band;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new T.Mesh(new T.SphereGeometry(150, 48, 24), mat);
  m.renderOrder = -1;
  m.frustumCulled = false;
  return m;
}

// A ring of low hills on the horizon; flat-coloured so they read as silhouettes.
function makeRidge(radius, base, amp, seed, color) {
  const SEG = 220, pos = [], idx = [];
  for (let i = 0; i <= SEG; i++) {
    const a = (i / SEG) * Math.PI * 2;
    const h = base + amp * (0.55 + 0.3 * Math.sin(a * 3 + seed) + 0.18 * Math.sin(a * 7.3 + seed * 2.1) + 0.08 * Math.sin(a * 19 + seed * 0.7));
    const x = Math.cos(a) * radius, z = Math.sin(a) * radius;
    pos.push(x, -1, z, x, Math.max(0.2, h), z);
    if (i < SEG) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const m = new T.Mesh(g, new T.MeshBasicMaterial({ color, side: T.DoubleSide, fog: false }));
  m.frustumCulled = false;
  return m;
}

// Size the drawing buffer to the canvas' own CSS box (not its parent, which may be taller).
function fitOnResize(box, r, cam, offset, shift = 0.17) {
  const size = () => {
    const w = box.clientWidth || 1, h = box.clientHeight || 1;
    r.setSize(w, h, false);
    cam.aspect = w / h;
    if (offset && w > 860) cam.setViewOffset(w, h, -w * shift, -h * 0.04, w, h);
    else cam.clearViewOffset();
    cam.updateProjectionMatrix();
  };
  size();
  const ro = new ResizeObserver(size);
  ro.observe(box);
  return ro;
}

const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------------- Hero: TL-855 wheel loader at work ---------------- */
// Pivot points measured from the model (model units, see LG856T-E.glb)
const ARM_PIVOT = new T.Vector3(0.8, 2.03, 0);   // lift arms ↔ frame
const BKT_PIVOT = new T.Vector3(4.23, 4.43, 0);  // bucket ↔ arm tips
const WHEEL_R = 0.91;
const SCALE = 0.6;

// Work cycle. x/z: machine position, yaw: heading (0 = facing +x),
// arm: lift-arm angle (0 = fully raised as modelled), bkt: bucket angle relative to the arms,
// load: how full the bucket is.
const DIG = -0.96, CARRY = -0.74, UP = 0;
const FLAT = 0.06, CURL = 0.4, HIGH = 0.05, DUMP = -1.5;
// V-pattern loading: dig at the pile ahead, reverse while turning, drive to the dump pile, back again.
const DUMP_YAW = 1.15; // heading towards the dump pile (radians, towards -z)
const KEYS = [
  { t: 0.0, x: -0.4, z: 0, yaw: 0, arm: DIG, bkt: FLAT, load: 0 },
  { t: 2.4, x: 1.6, z: 0, yaw: 0, arm: DIG, bkt: FLAT, load: 0.15 },          // push into the pile
  { t: 3.6, x: 1.8, z: 0, yaw: 0, arm: CARRY + 0.1, bkt: CURL, load: 1 },     // scoop
  { t: 6.2, x: -1.4, z: 0.7, yaw: DUMP_YAW, arm: CARRY, bkt: CURL, load: 1 },  // reverse + swing round
  { t: 8.8, x: -0.5, z: -1.4, yaw: DUMP_YAW, arm: UP, bkt: HIGH, load: 1 },    // drive to the dump pile, lifting
  { t: 10.4, x: -0.45, z: -1.55, yaw: DUMP_YAW, arm: UP, bkt: DUMP, load: 0 }, // dump
  { t: 11.4, x: -0.45, z: -1.55, yaw: DUMP_YAW, arm: UP, bkt: HIGH, load: 0 },
  { t: 14.0, x: -1.4, z: 0.7, yaw: DUMP_YAW * 0.15, arm: CARRY, bkt: CURL, load: 0 }, // reverse back
  { t: 16.4, x: -0.4, z: 0, yaw: 0, arm: DIG, bkt: FLAT, load: 0 },            // line up again
];
const CYCLE = KEYS[KEYS.length - 1].t;
const ease = (u) => u * u * (3 - 2 * u);
function poseAt(time) {
  const tt = time % CYCLE;
  let i = 0;
  while (i < KEYS.length - 2 && tt > KEYS[i + 1].t) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const u = ease(Math.min(1, Math.max(0, (tt - a.t) / (b.t - a.t))));
  const o = {};
  for (const k of ['x', 'z', 'yaw', 'arm', 'bkt', 'load']) o[k] = a[k] + (b[k] - a[k]) * u;
  o.dumping = a.bkt === HIGH && b.bkt === DUMP && u > 0.35;
  return o;
}

export function initScene(cv) {
  if (!cv) return;
  let r;
  try { r = makeRenderer(cv); } catch (e) { console.warn('WebGL unavailable', e); return; }
  const box = cv.parentNode;
  const still = reduce();
  const sc = makeStage('#1D2328', false);
  // dusk backdrop: sky dome, two ridges of hills, packed-earth ground fading into the haze
  sc.background = null;
  sc.fog = new T.Fog(DUSK.horizon, 30, 120);
  const sky = makeSky();
  sc.add(sky);
  sc.add(makeRidge(110, 4, 7, 1.3, '#3a2e28'));
  sc.add(makeRidge(96, 1.5, 4.5, 4.2, '#2a231f'));
  const tex = makeTextures();
  const { ground, sun, rim } = sc.userData;
  ground.geometry.dispose();
  ground.geometry = groundGeometry();
  ground.material = groundMaterial(tex);
  // stepped open-pit walls behind the work area, open towards the sunset
  const glowAng = Math.atan2(GLOW_DIR.z, GLOW_DIR.x);
  sc.add(makePitWalls(tex, glowAng - 2.5, glowAng - 0.12));
  // image-based light from the dusk sky, so the paintwork picks up the warm horizon
  const envScene = new T.Scene();
  envScene.add(makeSky());
  const pm = new T.PMREMGenerator(r);
  sc.environment = pm.fromScene(envScene, 0.02).texture;
  sc.environmentIntensity = 0.9;
  pm.dispose();
  // low, warm key light from the side; orange backlight from the sunset; dim sky fill
  sc.children.find((o) => o.isHemisphereLight).intensity = 0.35;
  sun.color.set('#ffd2a1');
  sun.intensity = 2.4;
  sun.position.set(10, 6.5, 4);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 45 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.02;
  rim.color.set('#ffa25e');
  rim.intensity = 2.4;
  rim.position.copy(GLOW_DIR).multiplyScalar(14).setY(3.5);
  const cam = new T.PerspectiveCamera(32, 1, 0.1, 400);

  // hanging dust haze: a few large, very faint puffs drifting low over the site
  const N = 140, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 40;
    pos[i * 3 + 1] = Math.random() * Math.random() * 4;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 40;
  }
  const dg = new T.BufferGeometry();
  dg.setAttribute('position', new T.BufferAttribute(pos, 3));
  const dust = new T.Points(dg, new T.PointsMaterial({ map: tex.puff, color: '#c29a74', size: 3.2, transparent: true, opacity: 0.07, depthWrite: false }));
  sc.add(dust);
  const kick = makeDust(tex.puff);
  sc.add(kick.group);

  // material piles: where it digs, and where it dumps
  const pileMat = pileMaterial(tex);
  const srcPile = makePile(2.3, 1.35, 1, pileMat);
  srcPile.position.set(5.9, 0, 0);
  sc.add(srcPile);
  // a big stockpile further back gives the scale of a working mine
  const stock = makePile(8, 4, 9, pileMat);
  stock.position.set(18, 0, -30);
  sc.add(stock);
  const dumpPile = makePile(1.6, 0.85, 4, pileMat);
  dumpPile.position.set(-0.45 + Math.cos(DUMP_YAW) * 4.3, 0, -1.55 - Math.sin(DUMP_YAW) * 4.3);
  sc.add(dumpPile);

  // falling gravel when dumping
  const ROCKS = 220;
  const rockMat = new T.MeshStandardMaterial({ color: '#8a7764', roughness: 1, flatShading: true });
  const rocks = new T.InstancedMesh(rockGeometry(), rockMat, ROCKS);
  rocks.castShadow = true;
  rocks.frustumCulled = false; // instances move every frame; the cached bounds would hide them
  sc.add(rocks);
  const rk = Array.from({ length: ROCKS }, () => ({ alive: false, p: new T.Vector3(), v: new T.Vector3(), life: 0, s: 0.7 + Math.random() * 1.1 }));
  const sv = new T.Vector3();
  const m4 = new T.Matrix4(), hidden = new T.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < ROCKS; i++) rocks.setMatrixAt(i, hidden);
  let nextRock = 0;

  // the machine
  const machine = new T.Group();
  sc.add(machine);
  let armPivot = null, bktPivot = null, wheels = [], rearWheels = [], loadMesh = null, ready = false, fade = 0;
  const lip = new T.Vector3(1.75, 0.9, 0); // bucket cutting edge, relative to the bucket pivot (model units)

  loadModel('tl-855.glb').then((root) => {
    root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const find = (n) => root.getObjectByName(T.PropertyBinding.sanitizeNodeName(n));
    root.updateMatrixWorld(true);
    armPivot = new T.Group();
    armPivot.position.copy(ARM_PIVOT);
    root.add(armPivot);
    armPivot.updateMatrixWorld(true);
    armPivot.attach(find('Lift arms'));
    bktPivot = new T.Group();
    bktPivot.position.copy(BKT_PIVOT).sub(ARM_PIVOT);
    armPivot.add(bktPivot);
    bktPivot.updateMatrixWorld(true);
    bktPivot.attach(find('Bucket'));
    wheels = ['Rear left wheel', 'Rear right wheel', 'Front left wheel', 'Front right wheel'].map(find).filter(Boolean);

    // heaped load inside the bucket
    const lg = new T.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    loadMesh = new T.Mesh(lg, pileMat);
    loadMesh.position.set(0.85, 0.55, 0);
    loadMesh.rotation.z = 0.75;
    loadMesh.castShadow = true;
    bktPivot.add(loadMesh);

    root.scale.setScalar(SCALE);
    root.position.y = 0.02 * SCALE;
    machine.add(root);
    // tyre tracks: trace each wheel's contact point through the whole work cycle
    root.updateMatrixWorld(true);
    const offs = wheels.map((wh) => { const v = new T.Vector3(); wh.getWorldPosition(v); return v; });
    const paths = offs.map((o) => {
      const pts = [];
      for (let tt = 0; tt <= CYCLE; tt += 0.08) {
        const q = poseAt(tt), c = Math.cos(q.yaw), sn = Math.sin(q.yaw);
        pts.push([q.x + o.x * c + o.z * sn, q.z - o.x * sn + o.z * c]);
      }
      return { pts, width: 0.42 };
    });
    sc.add(makeTracks(paths, new T.Vector3(0.5, 0, -0.5)));
    rearWheels = wheels.filter((wh) => /Rear/.test(wh.name));
    ready = true;
    box.classList.add('has-3d');
  }).catch((e) => console.warn('Model failed to load', e));

  const qs = new URLSearchParams(location.search);
  const CAM0 = 0.3;
  let yaw = CAM0, tyaw = CAM0, drag = null, visible = true, last = performance.now();
  // ?t=seconds freezes the work cycle at that moment (handy for checking poses)
  const freeze = qs.get('t');
  let t = freeze !== null ? +freeze : 0;
  const tgt = new T.Vector3(0.8, 1.2, 0);
  const follow = new T.Vector3();
  cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y0: tyaw }; cv.style.cursor = 'grabbing'; });
  window.addEventListener('pointermove', (e) => { if (drag) tyaw = drag.y0 + (e.clientX - drag.x) * 0.008; });
  window.addEventListener('pointerup', () => { drag = null; cv.style.cursor = 'grab'; });

  fitOnResize(cv, r, cam, true, 0.29);
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; }).observe(box);

  const prev = new T.Vector3(), now3 = new T.Vector3(), fwd = new T.Vector3(), w = new T.Vector3();
  let first = true;
  const apply = (p, dt) => {
    machine.position.set(p.x, 0, p.z);
    machine.rotation.y = p.yaw;
    armPivot.rotation.z = p.arm;
    bktPivot.rotation.z = p.bkt;
    const l = Math.max(0, p.load);
    loadMesh.visible = l > 0.02;
    loadMesh.scale.set(0.8 * (0.5 + 0.5 * l), 0.42 * l, 1.25);
    // roll the wheels by the distance travelled, forwards or backwards
    now3.set(p.x, 0, p.z);
    if (!first) {
      fwd.set(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
      const d = now3.clone().sub(prev).dot(fwd);
      wheels.forEach((wh) => { wh.rotation.z -= d / (WHEEL_R * SCALE); });
      // tyres throw up dust in proportion to speed
      const speed = dt > 0 ? Math.abs(d) / dt : 0;
      if (speed > 0.25 && Math.random() < speed * dt * 7) {
        rearWheels.forEach((wh) => { wh.getWorldPosition(w); w.y = 0.25; kick.emit(w, { size: 0.9, peak: 0.22 }); });
      }
    }
    first = false;
    prev.copy(now3);
    // spill gravel from the cutting edge while dumping
    if (p.dumping && dt > 0) {
      for (let n = 0; n < 4; n++) {
        const s = rk[nextRock];
        nextRock = (nextRock + 1) % ROCKS;
        bktPivot.localToWorld(w.copy(lip).add(new T.Vector3(0, 0, (Math.random() - 0.5) * 2.4)));
        s.p.copy(w);
        s.v.set((Math.random() - 0.5) * 0.6, -0.3 - Math.random() * 0.5, (Math.random() - 0.5) * 0.6);
        s.alive = true;
        s.life = 0;
      }
      if (Math.random() < 0.35) {
        bktPivot.localToWorld(w.copy(lip));
        w.y = 0.3;
        kick.emit(w, { size: 1.6, peak: 0.3, rise: 0.5, spread: 0.9, life: 2.8 });
      }
    }
  };

  const stepRocks = (dt) => {
    for (let i = 0; i < ROCKS; i++) {
      const s = rk[i];
      if (!s.alive) continue;
      s.life += dt;
      s.v.y -= 9.8 * dt;
      s.p.addScaledVector(s.v, dt);
      if (s.p.y < 0.05 || s.life > 2) { s.alive = false; rocks.setMatrixAt(i, hidden); continue; }
      m4.makeRotationY(i).scale(sv.setScalar(s.s)).setPosition(s.p);
      rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
  };

  const loop = (nowMs) => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (nowMs - last) / 1000);
    last = nowMs;
    if (!visible) return;
    const run = !still && freeze === null;
    if (run) t += dt;
    // camera sways gently around a three-quarter view; dragging takes over
    if (!still && !drag) tyaw += (CAM0 + Math.sin(t * 0.12) * 0.35 - tyaw) * Math.min(1, dt * 0.8);
    yaw += (tyaw - yaw) * 0.08;
    const k = Math.min(1, (window.scrollY || 0) / 700);
    // follow the machine (a point just ahead of it) so it stays framed
    if (ready) {
      follow.set(machine.position.x + Math.cos(machine.rotation.y) * 1.4, 1.2, machine.position.z - Math.sin(machine.rotation.y) * 1.4);
      tgt.lerp(follow, Math.min(1, dt * 1.2));
    }
    // narrow (portrait) screens: step back so the whole machine fits
    const fit = Math.max(1, 1.45 / cam.aspect);
    const rad = (14.5 + k * 4) * fit, hgt = (3.1 + k * 2.6) * Math.sqrt(fit);
    cam.position.set(tgt.x + Math.sin(yaw) * rad, hgt, tgt.z + Math.cos(yaw) * rad);
    cam.lookAt(tgt.x, tgt.y + 0.55 + k * 0.2, tgt.z);
    if (ready) {
      // still mode: park it in the carry pose
      apply(still ? { ...KEYS[3], dumping: false } : poseAt(t), dt);
      if (fade < 1) { fade = Math.min(1, fade + dt * 1.5); machine.position.y = (1 - ease(fade)) * -0.4; }
    }
    stepRocks(dt);
    kick.step(dt);
    dust.rotation.y += dt * 0.01;
    dust.position.y = Math.sin(nowMs / 1000 * 0.3) * 0.15;
    sky.position.copy(cam.position);
    r.render(sc, cam);
  };
  requestAnimationFrame(loop);
}

/* ---------------- Detail page viewer ---------------- */
// Returns a dispose() function; call it when leaving the page.
export function initViewer(cv, file, onReady) {
  let r;
  try { r = makeRenderer(cv); } catch (e) { console.warn('WebGL unavailable', e); return () => {}; }
  const box = cv.parentNode;
  const sc = makeStage('#1D2328');
  const cam = new T.PerspectiveCamera(30, 1, 0.1, 100);
  cam.position.set(7.2, 3.6, 8.2);

  const ctl = new OrbitControls(cam, cv);
  ctl.enableDamping = true;
  ctl.enableZoom = false; // keep the page wheel-scroll working
  ctl.enablePan = false;
  ctl.minPolarAngle = 0.35;
  ctl.maxPolarAngle = 1.45;
  ctl.autoRotate = !reduce();
  ctl.autoRotateSpeed = 0.8;
  cv.addEventListener('pointerdown', () => { ctl.autoRotate = false; });

  let dead = false;
  loadModel(file).then((root) => {
    if (dead) return;
    const { wrap, height } = normalize(root, 6.4);
    sc.add(wrap);
    ctl.target.set(0, height * 0.42, 0);
    if (onReady) onReady();
  }).catch((e) => console.warn('Model failed to load', e));

  const ro = fitOnResize(cv, r, cam, false);
  let raf;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    ctl.update();
    r.render(sc, cam);
  };
  loop();

  return () => {
    dead = true;
    cancelAnimationFrame(raf);
    ro.disconnect();
    ctl.dispose();
    r.dispose();
  };
}
