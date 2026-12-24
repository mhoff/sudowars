/**
 * A small ray marcher for figures built from smoothly joined shapes. y points up, the figure stands
 * at the origin about 2 units tall and faces +z, towards the camera.
 */
const D = Math.PI / 180;
const { sqrt, abs, max, min, hypot, floor, sin, cos, exp } = Math;

export const rgb = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);

/** Rows of the inverse of a rotation about x, then y, then z, in degrees. */
function inverse([x, y, z]) {
  const [a, b, c, d, e, f] = [cos(x * D), sin(x * D), cos(y * D), sin(y * D), cos(z * D), sin(z * D)];
  return [e * c, f * c, -d, e * d * b - f * a, f * d * b + e * a, c * b, e * d * a + f * b, f * d * a - e * b, c * a];
}

const part = (color, o, p, reach, dist) => {
  const m = o.rot && inverse(o.rot);
  return {
    c: rgb(color), k: o.k ?? 0.03, glow: o.glow ?? 0, shine: o.shine ?? 0.15, grain: o.grain ?? 0.5, scale: o.scale ?? 9, p, reach,
    dist: (x, y, z) => {
      x -= p[0]; y -= p[1]; z -= p[2];
      return m ? dist(m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z) : dist(x, y, z);
    },
  };
};

export const ball = (p, r, color, o = {}) => {
  const [a, b, c] = typeof r === 'number' ? [r, r, r] : r;
  return part(color, o, p, max(a, b, c), (x, y, z) => {
    const k0 = hypot(x / a, y / b, z / c);
    const k1 = hypot(x / (a * a), y / (b * b), z / (c * c));
    return k1 < 1e-6 ? -min(a, b, c) : (k0 * (k0 - 1)) / k1;
  });
};

export const box = (p, [a, b, c], color, o = {}) => {
  const r = o.round ?? 0.04;
  return part(color, o, p, hypot(a, b, c), (x, y, z) => {
    x = abs(x) - a + r; y = abs(y) - b + r; z = abs(z) - c + r;
    return hypot(max(x, 0), max(y, 0), max(z, 0)) + min(max(x, y, z), 0) - r;
  });
};

/** A limb, tapering from r1 to r2. */
export const limb = (a, b, r1, r2, color, o = {}) => {
  const d = b.map((v, i) => v - a[i]);
  const l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  return part(color, { ...o, rot: undefined }, a, sqrt(l) + max(r1, r2), (x, y, z) => {
    const h = min(1, max(0, (x * d[0] + y * d[1] + z * d[2]) / l));
    return (hypot(x - d[0] * h, y - d[1] * h, z - d[2] * h) - r1 - (r2 - r1) * h) * 0.92;
  });
};

/** Horns, tails and hooks: a bent, tapering tube through the given points. */
export const horn = (pts, r1, r2, color, o = {}) => {
  // Catmull-Rom, so a few points give a smooth curve.
  const at = (i) => pts[max(0, min(pts.length - 1, i))];
  const curve = [];
  for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < 4; s++) {
    const t = s / 4;
    curve.push([0, 1, 2].map((a) => {
      const [p0, p1, p2, p3] = [at(i - 1)[a], at(i)[a], at(i + 1)[a], at(i + 2)[a]];
      return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3);
    }));
  }
  curve.push(pts.at(-1));
  const n = curve.length - 1;
  return curve.slice(1).map((b, i) => limb(curve[i], b, r1 + ((r2 - r1) * i) / n, r1 + ((r2 - r1) * (i + 1)) / n, color, { k: 0.02, ...o }));
};

export const ring = (p, R, r, color, o = {}) =>
  part(color, o, p, R + r, (x, y, z) => hypot(hypot(x, z) - R, y) - r);

/** A flat piece cut from an outline in the x-y plane: blades, wings, capes. */
export const plate = (p, outline, depth, color, o = {}) => {
  const n = outline.length;
  return part(color, { k: 0.01, ...o }, p, max(...outline.map(([x, y]) => hypot(x, y))) + depth, (x, y, z) => {
    let d = Infinity;
    let s = 1;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [ax, ay] = outline[i];
      const [bx, by] = outline[j];
      const ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay;
      const t = min(1, max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
      d = min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2);
      const c1 = y >= ay, c2 = y < by, c3 = ex * wy > ey * wx;
      if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
    }
    d = s * sqrt(d);
    // Thinner towards the edge, like a ground blade.
    const w = abs(z) - depth * min(1, 0.25 + max(0, -d) * 6);
    return (min(max(d, w), 0) + hypot(max(d, 0), max(w, 0)) - 0.008) * 0.8;
  });
};

const hash = (x, y, z) => { const n = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - floor(n); };
function noise(x, y, z) {
  const [i, j, k] = [floor(x), floor(y), floor(z)];
  const f = (t) => t * t * (3 - 2 * t);
  const [u, v, w] = [f(x - i), f(y - j), f(z - k)];
  const mix = (a, b, t) => a + (b - a) * t;
  const face = (kk) => mix(mix(hash(i, j, kk), hash(i + 1, j, kk), u), mix(hash(i, j + 1, kk), hash(i + 1, j + 1, kk), u), v);
  return mix(face(k), face(k + 1), w);
}
const norm = (v) => { const l = hypot(...v); return v.map((a) => a / l); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Renders to RGBA bytes. `view` is where the camera looks and how much of the scene is in height. */
export function render({ parts, bg, yaw = 0 }, size, view, samples = 2) {
  const solid = parts.flat(9);
  const lamps = solid.filter((q) => q.glow);
  const turn = [cos(yaw * D), sin(yaw * D)];
  let hit = null;
  const scene = (X, y, Z) => {
    const x = X * turn[0] - Z * turn[1];
    const z = X * turn[1] + Z * turn[0];
    let d = 1e3;
    let best = 1e3;
    for (const q of solid) {
      const far = hypot(x - q.p[0], y - q.p[1], z - q.p[2]) - q.reach;
      if (far > d + q.k) continue;
      const e = q.dist(x, y, z);
      if (e < best) { best = e; hit = q; }
      const h = max(q.k - abs(d - e), 0);
      d = min(d, e) - (h * h) / (4 * q.k);
    }
    return d;
  };
  const back = rgb(bg);
  const tilt = 12 * D;
  const eyeAt = [view.x ?? 0, view.y + 7 * sin(tilt), 7 * cos(tilt)];
  const fwd = [0, -sin(tilt), -cos(tilt)];
  const up = [0, cos(tilt), -sin(tilt)];
  const key = norm([-0.55, 0.75, 0.6]);
  const rim = norm([0.75, 0.45, -0.65]);

  const shade = (u, v) => {
    const dir = norm([fwd[0] + (u * view.size) / 14, fwd[1] + (up[1] * v * view.size) / 14, fwd[2] + (up[2] * v * view.size) / 14]);
    let t = 4;
    let halo = [0, 0, 0];
    let found = false;
    const near = lamps.map(() => 9);
    for (let i = 0; i < 110 && t < 11; i++) {
      const P = [eyeAt[0] + dir[0] * t, eyeAt[1] + dir[1] * t, eyeAt[2] + dir[2] * t];
      const lx = P[0] * turn[0] - P[2] * turn[1], lz = P[0] * turn[1] + P[2] * turn[0];
      lamps.forEach((q, n) => { near[n] = min(near[n], max(0, q.dist(lx, P[1], lz))); });
      const d = min(scene(...P), P[1]);
      if (d < 0.002) { found = true; break; }
      t += d * 0.85;
    }
    lamps.forEach((q, n) => { const g = q.glow * 0.45 * min(1, q.reach * 5) * exp(-near[n] * 11); halo = halo.map((h, i) => h + q.c[i] * g); });
    // A spotlight on a coloured backdrop, dark towards the corners.
    const spot = exp(-(u * u + (v - 0.15) ** 2) * 1.5);
    let col = back.map((c) => c * (0.12 + 1.25 * spot));
    if (found) {
      const P = [eyeAt[0] + dir[0] * t, eyeAt[1] + dir[1] * t, eyeAt[2] + dir[2] * t];
      const d0 = scene(...P);
      const ground = P[1] < d0;
      const q = hit;
      const e = 0.004;
      const N = ground ? [0, 1, 0] : norm([
        scene(P[0] + e, P[1], P[2]) - scene(P[0] - e, P[1], P[2]),
        scene(P[0], P[1] + e, P[2]) - scene(P[0], P[1] - e, P[2]),
        scene(P[0], P[1], P[2] + e) - scene(P[0], P[1], P[2] - e)]);
      let sh = 1;
      for (let s = 0.04; s < 2.2;) {
        const d = scene(P[0] + key[0] * s + N[0] * 0.01, P[1] + key[1] * s + N[1] * 0.01, P[2] + key[2] * s + N[2] * 0.01);
        sh = min(sh, (9 * d) / s);
        if (sh < 0.01) break;
        s += max(0.03, d);
      }
      sh = max(0, sh);
      const near2 = (s) => max(0, min(1, scene(P[0] + N[0] * s, P[1] + N[1] * s, P[2] + N[2] * s) / s));
      const ao = 0.35 + 0.65 * near2(0.08) * (0.5 + 0.5 * near2(0.3));
      const lit = max(0, dot(N, key)) * sh;
      if (ground) {
        const r = hypot(P[0], P[2]);
        const plinth = r < 1.05 ? 1 : exp(-(r - 1.05) * 2.2);
        col = back.map((c) => (c * 0.9 + 0.035) * (0.25 + 1.5 * lit) * ao * plinth + c * 0.12);
      } else {
        const x = P[0] * turn[0] - P[2] * turn[1], z = P[0] * turn[1] + P[2] * turn[0];
        const g = 1 + q.grain * 2 * (0.55 * noise(x * q.scale, P[1] * q.scale, z * q.scale) + 0.45 * noise(x * q.scale * 3, P[1] * q.scale * 3, z * q.scale * 3) - 0.5);
        const half = norm([key[0] - dir[0], key[1] - dir[1], key[2] - dir[2]]);
        const spec = q.shine * max(0, dot(N, half)) ** 22 * sh * 1.1 * g;
        const edge = (1 + dot(N, dir)) ** 2.5;
        const back2 = max(0, dot(N, rim)) * 0.9 + edge * 0.45;
        const sky = 0.5 + 0.5 * N[1];
        col = q.c.map((c, i) => {
          const a = c * g;
          return q.glow ? c * (0.7 + 0.9 * max(0, -dot(N, dir))) : a * (1.75 * lit * [1.1, 1, 0.86][i] + (0.12 + 0.3 * sky) * ao * ao) + spec + back2 * ao * (a * 0.9 + 0.05) * [0.8, 0.95, 1.2][i];
        });
      }
    }
    return col.map((c, i) => c + halo[i]);
  };

  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const sum = [0, 0, 0];
    for (let s = 0; s < samples * samples; s++) {
      const u = ((x + ((s % samples) + 0.5) / samples) / size) * 2 - 1;
      const v = 1 - ((y + (floor(s / samples) + 0.5) / samples) / size) * 2;
      shade(u, v).forEach((c, i) => { sum[i] += min(1.5, c); });
    }
    const o = (y * size + x) * 4;
    sum.forEach((c, i) => {
      const a = c / (samples * samples);
      out[o + i] = 255 * min(1, max(0, ((a * (1 + a * 0.18)) / (1 + a * 0.55)) * 1.25)) ** (1 / 2.2);
    });
    out[o + 3] = 255;
  }
  return out;
}
