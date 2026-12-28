// Procedural mine-site materials and props for the hero scene.
// Everything is generated at runtime (no texture downloads): value-noise fields painted into canvases.
import * as T from 'three';

/* ---------- noise ---------- */
function noise2(seed) {
  const hash = (x, y) => {
    let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 974634267)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    n ^= n >>> 16;
    return (n >>> 0) / 4294967296;
  };
  // p = period, so textures tile seamlessly
  return (x, y, p = 1 << 20) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const m = (v) => ((v % p) + p) % p;
    const a = hash(m(xi), m(yi)), b = hash(m(xi + 1), m(yi)), c = hash(m(xi), m(yi + 1)), d = hash(m(xi + 1), m(yi + 1));
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
function fbm(n, x, y, p, oct) {
  let s = 0, a = 0.5, f = 1, norm = 0;
  for (let o = 0; o < oct; o++) { s += a * n(x * f, y * f, p * f); norm += a; a *= 0.5; f *= 2; }
  return s / norm;
}
// '#rrggbb' → sRGB byte triple (canvas pixels are written in sRGB)
const srgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp01 = (v) => Math.min(1, Math.max(0, v));

function toTexture(size, data, colour) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  img.data.set(data);
  ctx.putImageData(img, 0, 0);
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 8;
  if (colour) t.colorSpace = T.SRGBColorSpace;
  return t;
}

// Paint an albedo + height pair. field(x,y) → [height 0..1, rgb]
function paint(size, field) {
  const col = new Uint8ClampedArray(size * size * 4), hgt = new Uint8ClampedArray(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const [h, rgb] = field(i / size, j / size);
      const k = (j * size + i) * 4;
      col[k] = rgb[0]; col[k + 1] = rgb[1]; col[k + 2] = rgb[2]; col[k + 3] = 255;
      const g = clamp01(h) * 255;
      hgt[k] = hgt[k + 1] = hgt[k + 2] = g; hgt[k + 3] = 255;
    }
  }
  return { col, hgt };
}

// Stamp pebbles into an albedo/height pair (wraps at the edges).
function pebbles(size, out, count, rMin, rMax, colours, seed) {
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let n = 0; n < count; n++) {
    const cx = rnd() * size, cy = rnd() * size, r = rMin + rnd() * (rMax - rMin);
    const c = colours[Math.floor(rnd() * colours.length)], shade = 0.85 + rnd() * 0.3;
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        const d = (x * x + y * y) / (r * r);
        if (d > 1) continue;
        const px = ((Math.round(cx + x) % size) + size) % size, py = ((Math.round(cy + y) % size) + size) % size;
        const k = (py * size + px) * 4, lit = (1 - d) * 0.35 + 0.8 - y / r * 0.12; // light from above
        out.col[k] = c[0] * shade * lit; out.col[k + 1] = c[1] * shade * lit; out.col[k + 2] = c[2] * shade * lit;
        out.hgt[k] = out.hgt[k + 1] = out.hgt[k + 2] = Math.max(out.hgt[k], 150 + Math.sqrt(1 - d) * 105);
      }
    }
  }
}

export function makeTextures() {
  const n1 = noise2(1), n2 = noise2(7), n3 = noise2(13);

  // packed haul-road earth: dusty ochre-grey with fine gravel
  const G = 512;
  const dark = srgb('#4b4036'), mid = srgb('#6d5e4e'), light = srgb('#8b7a66');
  const ground = paint(G, (x, y) => {
    const h = fbm(n1, x * 8, y * 8, 8, 6);
    const fine = fbm(n2, x * 64, y * 64, 64, 2);
    const t = clamp01((h - 0.3) * 1.8);
    let c = t < 0.5 ? mix(dark, mid, t * 2) : mix(mid, light, (t - 0.5) * 2);
    c = mix(c, dark, (1 - fine) * 0.25);
    return [h * 0.6 + fine * 0.4, c];
  });
  pebbles(G, ground, 1400, 0.8, 2.6, [srgb('#9a9186'), srgb('#5a5048'), srgb('#7d6a57'), srgb('#a89a88')], 3);

  // blasted gravel / ore for the stockpiles
  const P = 512;
  const gDark = srgb('#3f362f'), gMid = srgb('#6a5a4b'), gLight = srgb('#8e7f6f');
  const gravel = paint(P, (x, y) => {
    const h = fbm(n2, x * 12, y * 12, 12, 5);
    return [h * 0.5, mix(gDark, gMid, clamp01(h * 1.4 - 0.1))];
  });
  pebbles(P, gravel, 7000, 1, 3, [srgb('#7d6e60'), gMid, srgb('#5c524a'), srgb('#857868'), srgb('#6f5a47')], 11);

  // bench walls: horizontal strata, vertical weathering streaks
  const W = 512;
  const strata = [srgb('#6e5f50'), srgb('#857260'), srgb('#5d5148'), srgb('#93806a'), srgb('#6b5a49'), srgb('#7a6c60')];
  const rock = paint(W, (x, y) => {
    const warp = fbm(n3, x * 6, y * 6, 6, 4);
    const band = (y * 9 + warp * 1.6) % strata.length;
    const i = Math.floor(band), f = band - i;
    let c = mix(strata[i], strata[(i + 1) % strata.length], f * f);
    const streak = fbm(n1, x * 48, y * 3, 48, 3);
    c = c.map((v) => v * (0.84 + 0.22 * streak));
    const h = fbm(n2, x * 16, y * 16, 16, 5);
    return [h * 0.7 + streak * 0.3, c];
  });

  const mk = (p) => ({ map: toTexture(p.size, p.col, true), bump: toTexture(p.size, p.hgt, false) });
  ground.size = G; gravel.size = P; rock.size = W;

  // soft round puff for dust
  const pc = document.createElement('canvas');
  pc.width = pc.height = 64;
  const px = pc.getContext('2d');
  const grd = px.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.4, 'rgba(255,255,255,.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  px.fillStyle = grd;
  px.fillRect(0, 0, 64, 64);
  const puff = new T.CanvasTexture(pc);
  puff.colorSpace = T.SRGBColorSpace;

  return { ground: mk(ground), gravel: mk(gravel), rock: mk(rock), puff };
}

/* ---------- ground ---------- */
export function groundMaterial(tex) {
  tex.ground.map.repeat.set(40, 40);
  tex.ground.bump.repeat.set(40, 40);
  return new T.MeshStandardMaterial({
    map: tex.ground.map, bumpMap: tex.ground.bump, bumpScale: 1.2,
    vertexColors: true, roughness: 0.97,
  });
}

// Large-scale tone variation (wet patches, spill) as vertex colours on a dense plane.
export function groundGeometry() {
  const g = new T.PlaneGeometry(240, 240, 160, 160);
  const n = noise2(21), p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const v = 0.72 + 0.32 * fbm(n, x * 0.05, y * 0.05, 1 << 16, 4);
    col.set([v, v * 0.98, v * 0.95], i * 3);
  }
  g.setAttribute('color', new T.BufferAttribute(col, 3));
  return g;
}

/* ---------- stockpiles ---------- */
export function pileMaterial(tex) {
  return new T.MeshStandardMaterial({ map: tex.gravel.map, bumpMap: tex.gravel.bump, bumpScale: 3, roughness: 1 });
}

export function makePile(radius, height, seed, mat) {
  const g = new T.SphereGeometry(1, 96, 32, 0, Math.PI * 2, 0, Math.PI / 2);
  const n = noise2(seed), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const rn = Math.min(1, Math.hypot(x, z));
    const lump = fbm(n, x * 3 + 10, z * 3 + 10, 1 << 16, 4) - 0.5;
    // angle-of-repose cone with a rounded crest
    const yy = y > 0.001 ? height * Math.sqrt(Math.max(0, 1 - rn * rn)) * (1 - 0.38 * rn) * (1 + lump * 0.35) : 0;
    const k = radius * (1 + lump * 0.18);
    p.setXYZ(i, x * k, yy, z * k);
    uv.setXY(i, x * radius * 0.6 + 0.5, z * radius * 0.6 + 0.5);
  }
  g.computeVertexNormals();
  const m = new T.Mesh(g, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// An irregular chunk of rock for the falling-gravel instances.
export function rockGeometry() {
  const g = new T.IcosahedronGeometry(0.1, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const s = 0.75 + ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1 * 0.5;
    p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * 0.8, p.getZ(i) * s);
  }
  g.computeVertexNormals();
  return g;
}

/* ---------- open-pit benches ---------- */
// Stepped pit walls rising behind the work area. They cover the arc [a0, a1] (radians, in the x/z plane)
// and taper down to nothing at both ends, leaving the sunset side open.
export function makePitWalls(tex, a0, a1) {
  const BENCHES = 4, FACE_H = 3.2, FACE_RUN = 0.9, BENCH_W = 5.2;
  const prof = [];
  let r = 50, y = 0;
  prof.push([r - 2, -0.2]);
  for (let k = 0; k < BENCHES; k++) {
    prof.push([r, y]);
    r += FACE_RUN; y += FACE_H;
    prof.push([r, y]);
    r += BENCH_W;
  }
  prof.push([r, y]);
  prof.push([r + 30, y + 1]);

  const SEG = 220, n = noise2(5);
  const taper = (a) => {
    const t = Math.min((a - a0) / 0.55, (a1 - a) / 0.7, 1);
    return t <= 0 ? 0 : t * t * (3 - 2 * t);
  };
  // displaced vertex for (segment i, profile point j); shared by neighbouring strips so there are no cracks
  const vert = (i, j) => {
    const a = a0 + (a1 - a0) * (i / SEG);
    const [pr, py] = prof[j];
    const face = j > 0 && j < prof.length - 2;
    const d = (fbm(n, a * 22, py * 0.35 + j, 1 << 16, 5) - 0.5) * (face ? 2.6 : 1.2);
    const tp = taper(a);
    const rr = pr + d;
    return [Math.cos(a) * rr, py * tp + (fbm(n, a * 40, j * 3, 1 << 16, 3) - 0.5) * 0.5 * tp, Math.sin(a) * rr, a * pr, py];
  };
  const pos = [], uv = [], col = [], idx = [];
  // one strip per profile segment so bench edges stay crisp.
  // Faces are darker rock with a shadowed toe; bench tops carry lighter settled dust.
  for (let j = 0; j < prof.length - 1; j++) {
    const base = pos.length / 3;
    const isFace = prof[j + 1][1] - prof[j][1] > 1;
    for (let i = 0; i <= SEG; i++) {
      for (const jj of [j, j + 1]) {
        const v = vert(i, jj);
        pos.push(v[0], v[1], v[2]);
        uv.push(v[3] / 10, v[4] / 9);
        const k = isFace ? (jj === j ? 0.42 : 0.8) : 1.25;
        col.push(k, k * (isFace ? 0.97 : 0.96), k * (isFace ? 0.97 : 0.9));
      }
      if (i < SEG) {
        const k = base + i * 2;
        idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new T.Mesh(g, new T.MeshStandardMaterial({
    vertexColors: true,
    map: tex.rock.map, bumpMap: tex.rock.bump, bumpScale: 2, roughness: 0.95, side: T.DoubleSide,
  }));
  m.receiveShadow = true;
  return m;
}

/* ---------- tyre tracks ---------- */
// Paint the wheel paths of the work cycle onto a transparent decal lying on the ground.
export function makeTracks(paths, centre, size = 26) {
  const R = 1024, c = document.createElement('canvas');
  c.width = c.height = R;
  const ctx = c.getContext('2d');
  const toPx = (x, z) => [((x - centre.x) / size + 0.5) * R, ((z - centre.z) / size + 0.5) * R];
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const { pts, width } of paths) {
    const w = (width / size) * R;
    // compacted rut
    ctx.strokeStyle = 'rgba(30,22,16,.16)';
    ctx.lineWidth = w;
    ctx.setLineDash([]);
    ctx.beginPath();
    pts.forEach(([x, z], i) => { const [px, py] = toPx(x, z); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
    ctx.stroke();
    // tread lugs
    ctx.strokeStyle = 'rgba(25,18,12,.22)';
    ctx.lineWidth = w * 0.8;
    ctx.setLineDash([w * 0.22, w * 0.3]);
    ctx.stroke();
  }
  // fade out towards the edges
  ctx.globalCompositeOperation = 'destination-in';
  const g = ctx.createRadialGradient(R / 2, R / 2, R * 0.25, R / 2, R / 2, R / 2);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, R, R);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  const m = new T.Mesh(new T.PlaneGeometry(size, size), new T.MeshStandardMaterial({
    map: tex, transparent: true, depthWrite: false, roughness: 1,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(centre.x, 0.01, centre.z);
  m.receiveShadow = true;
  return m;
}

/* ---------- dust ---------- */
// A pool of soft sprites: kicked up behind the tyres and where material lands.
export function makeDust(puff, max = 90) {
  const group = new T.Group();
  const parts = [];
  for (let i = 0; i < max; i++) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: puff, color: '#b39676', transparent: true, depthWrite: false, opacity: 0 }));
    s.visible = false;
    group.add(s);
    parts.push({ s, life: 0, max: 1, v: new T.Vector3(), size: 1, peak: 0.3 });
  }
  let next = 0;
  const emit = (p, { size = 1, life = 2.2, peak = 0.28, rise = 0.35, spread = 0.4 } = {}) => {
    const d = parts[next];
    next = (next + 1) % max;
    d.s.position.copy(p);
    d.v.set((Math.random() - 0.5) * spread, rise * (0.6 + Math.random() * 0.6), (Math.random() - 0.5) * spread);
    d.life = 0;
    d.max = life * (0.75 + Math.random() * 0.5);
    d.size = size * (0.8 + Math.random() * 0.5);
    d.peak = peak;
    d.s.material.rotation = Math.random() * Math.PI * 2;
    d.s.visible = true;
  };
  const step = (dt) => {
    for (const d of parts) {
      if (!d.s.visible) continue;
      d.life += dt;
      const u = d.life / d.max;
      if (u >= 1) { d.s.visible = false; continue; }
      d.s.position.addScaledVector(d.v, dt);
      d.v.multiplyScalar(1 - dt * 0.6);
      d.s.scale.setScalar(d.size * (0.5 + u * 2.2));
      d.s.material.opacity = d.peak * Math.min(1, u * 6) * (1 - u) * (1 - u);
    }
  };
  return { group, emit, step };
}

