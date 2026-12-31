"use strict";

const Pose = (() => {
  const EPS = 1e-6;
  const PI = Math.PI;
  const TAU = PI * 2;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const wrapPi = (a) => {
    let r = (a + PI) % TAU;
    if (r < 0) r += TAU;
    return r - PI;
  };
  const defaultT = (zh, en) => en || zh;

  // --- Vector3 & Matrix4 math (column-major Float32Array(16) for WebGL) ---

  const v3 = (x = 0, y = 0, z = 0) => [x, y, z];
  const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const scale3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross3 = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
  const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const lerp3 = (a, b, t) => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
  const norm3 = (a) => {
    const l = Math.hypot(a[0], a[1], a[2]);
    return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0];
  };

  function m4Identity(out = new Float32Array(16)) {
    out.fill(0);
    out[0] = out[5] = out[10] = out[15] = 1;
    return out;
  }

  function m4Mul(a, b, out = new Float32Array(16)) {
    const r = out === a || out === b ? new Float32Array(16) : out;
    for (let c = 0; c < 4; c++) {
      const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
      r[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
      r[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
      r[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      r[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    if (r !== out) out.set(r);
    return out;
  }

  function m4Invert(m, out = new Float32Array(16)) {
    const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
    const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
    const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
    const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];

    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10;
    const b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31;
    const b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;

    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (Math.abs(det) < 1e-12) return null;
    det = 1 / det;

    out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
    out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
    out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
    out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
    out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
    out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
    out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
    out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
    out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
    out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
    out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
    out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
    out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
    out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
    out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
    out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
    return out;
  }

  function m4Translate(x, y, z, out = new Float32Array(16)) {
    m4Identity(out);
    out[12] = x; out[13] = y; out[14] = z;
    return out;
  }

  function m4Scale(x, y, z, out = new Float32Array(16)) {
    out.fill(0);
    out[0] = x; out[5] = y; out[10] = z; out[15] = 1;
    return out;
  }

  function m4RotateX(a, out = new Float32Array(16)) {
    m4Identity(out);
    const c = Math.cos(a), s = Math.sin(a);
    out[5] = c; out[6] = s; out[9] = -s; out[10] = c;
    return out;
  }

  function m4RotateY(a, out = new Float32Array(16)) {
    m4Identity(out);
    const c = Math.cos(a), s = Math.sin(a);
    out[0] = c; out[2] = -s; out[8] = s; out[10] = c;
    return out;
  }

  function m4RotateZ(a, out = new Float32Array(16)) {
    m4Identity(out);
    const c = Math.cos(a), s = Math.sin(a);
    out[0] = c; out[1] = s; out[4] = -s; out[5] = c;
    return out;
  }

  // YXZ order matches intuitive yaw -> pitch -> roll for head, torso, and limbs.
  function m4FromEulerYXZ(rx, ry, rz, out = new Float32Array(16)) {
    const cx = Math.cos(rx), sx = Math.sin(rx);
    const cy = Math.cos(ry), sy = Math.sin(ry);
    const cz = Math.cos(rz), sz = Math.sin(rz);
    out[0] = cy * cz + sy * sx * sz;
    out[1] = cx * sz;
    out[2] = -sy * cz + cy * sx * sz;
    out[3] = 0;
    out[4] = -cy * sz + sy * sx * cz;
    out[5] = cx * cz;
    out[6] = sy * sz + cy * sx * cz;
    out[7] = 0;
    out[8] = sy * cx;
    out[9] = -sx;
    out[10] = cy * cx;
    out[11] = 0;
    out[12] = 0; out[13] = 0; out[14] = 0; out[15] = 1;
    return out;
  }

  function m4ToEulerYXZ(m) {
    const s = clamp(-m[9], -1, 1);
    const rx = Math.asin(s);
    if (Math.abs(s) < 0.99999) {
      return [rx, Math.atan2(m[8], m[10]), Math.atan2(m[1], m[5])];
    }
    return [rx, Math.atan2(-m[2], m[0]), 0];
  }

  function m4TRS(pos, rot, scale, out = new Float32Array(16)) {
    m4FromEulerYXZ(rot[0], rot[1], rot[2], out);
    out[0] *= scale[0]; out[1] *= scale[0]; out[2] *= scale[0];
    out[4] *= scale[1]; out[5] *= scale[1]; out[6] *= scale[1];
    out[8] *= scale[2]; out[9] *= scale[2]; out[10] *= scale[2];
    out[12] = pos[0]; out[13] = pos[1]; out[14] = pos[2];
    return out;
  }

  // 24mm vertical height of a 35mm full-frame sensor maps lens mm to vertical FOV.
  function lensToFov(lensMm) {
    const mm = clamp(lensMm, 15, 120);
    return 2 * Math.atan(12 / mm);
  }

  function m4Perspective(fovy, aspect, near, far, out = new Float32Array(16)) {
    out.fill(0);
    const f = 1 / Math.tan(fovy * 0.5);
    const nf = 1 / (near - far);
    out[0] = f / Math.max(aspect, 1e-4);
    out[5] = f;
    out[10] = (far + near) * nf;
    out[11] = -1;
    out[14] = 2 * far * near * nf;
    return out;
  }

  function m4LookAt(eye, target, up = [0, 1, 0], out = new Float32Array(16)) {
    const z = norm3(sub3(eye, target));
    let x = cross3(up, z);
    if (len3(x) < 1e-6) x = cross3([0, 0, 1], z);
    x = norm3(x);
    const y = cross3(z, x);
    out[0] = x[0]; out[1] = y[0]; out[2] = z[0]; out[3] = 0;
    out[4] = x[1]; out[5] = y[1]; out[6] = z[1]; out[7] = 0;
    out[8] = x[2]; out[9] = y[2]; out[10] = z[2]; out[11] = 0;
    out[12] = -dot3(x, eye);
    out[13] = -dot3(y, eye);
    out[14] = -dot3(z, eye);
    out[15] = 1;
    return out;
  }

  function m4TransformPoint(m, p) {
    const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
    const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
    const z = m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14];
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    if (Math.abs(w) > 1e-12 && w !== 1) return [x / w, y / w, z / w];
    return [x, y, z];
  }

  function m4TransformDir(m, d) {
    return [
      m[0] * d[0] + m[4] * d[1] + m[8] * d[2],
      m[1] * d[0] + m[5] * d[1] + m[9] * d[2],
      m[2] * d[0] + m[6] * d[1] + m[10] * d[2],
    ];
  }

  // Inverse-transpose upper 3x3 keeps normals perpendicular under non-uniform scale.
  function m4NormalMat3(m, out = new Float32Array(9)) {
    const a00 = m[0], a01 = m[1], a02 = m[2];
    const a10 = m[4], a11 = m[5], a12 = m[6];
    const a20 = m[8], a21 = m[9], a22 = m[10];
    const b01 = a22 * a11 - a12 * a21;
    const b11 = -a22 * a10 + a12 * a20;
    const b21 = a21 * a10 - a11 * a20;
    let det = a00 * b01 + a01 * b11 + a02 * b21;
    if (Math.abs(det) < 1e-12) {
      out[0] = 1; out[1] = 0; out[2] = 0;
      out[3] = 0; out[4] = 1; out[5] = 0;
      out[6] = 0; out[7] = 0; out[8] = 1;
      return out;
    }
    det = 1 / det;
    out[0] = b01 * det;
    out[1] = (-a22 * a01 + a02 * a21) * det;
    out[2] = (a12 * a01 - a02 * a11) * det;
    out[3] = b11 * det;
    out[4] = (a22 * a00 - a02 * a20) * det;
    out[5] = (-a12 * a00 + a02 * a10) * det;
    out[6] = b21 * det;
    out[7] = (-a21 * a00 + a01 * a20) * det;
    out[8] = (a11 * a00 - a01 * a10) * det;
    return out;
  }

  function m4AxisAngle(axis, angle, out = new Float32Array(16)) {
    const [x, y, z] = norm3(axis);
    const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
    out[0] = t * x * x + c; out[1] = t * x * y + s * z; out[2] = t * x * z - s * y; out[3] = 0;
    out[4] = t * x * y - s * z; out[5] = t * y * y + c; out[6] = t * y * z + s * x; out[7] = 0;
    out[8] = t * x * z + s * y; out[9] = t * y * z - s * x; out[10] = t * z * z + c; out[11] = 0;
    out[12] = 0; out[13] = 0; out[14] = 0; out[15] = 1;
    return out;
  }

  // --- Ray casting & intersections ---

  function screenRay(ndcX, ndcY, invVP) {
    const pNear = m4TransformPoint(invVP, [ndcX, ndcY, -1]);
    const pFar = m4TransformPoint(invVP, [ndcX, ndcY, 1]);
    return { origin: pNear, dir: norm3(sub3(pFar, pNear)) };
  }

  function rayPlane(ray, planePoint, planeNormal) {
    const denom = dot3(ray.dir, planeNormal);
    if (Math.abs(denom) < 1e-8) return null;
    const t = dot3(sub3(planePoint, ray.origin), planeNormal) / denom;
    if (t < 0) return null;
    return { t, point: add3(ray.origin, scale3(ray.dir, t)) };
  }

  function raySphere(ray, center, radius) {
    const oc = sub3(ray.origin, center);
    const b = dot3(oc, ray.dir);
    const c = dot3(oc, oc) - radius * radius;
    const disc = b * b - c;
    if (disc < 0) return null;
    const sq = Math.sqrt(disc);
    let t = -b - sq;
    if (t < 0) t = -b + sq;
    if (t < 0) return null;
    return { t, point: add3(ray.origin, scale3(ray.dir, t)) };
  }

  function rayBox(ray, min, max) {
    let tmin = -Infinity, tmax = Infinity;
    for (let i = 0; i < 3; i++) {
      const o = ray.origin[i], d = ray.dir[i];
      if (Math.abs(d) < 1e-12) {
        if (o < min[i] || o > max[i]) return null;
      } else {
        let t1 = (min[i] - o) / d;
        let t2 = (max[i] - o) / d;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        if (t1 > tmin) tmin = t1;
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) return null;
      }
    }
    const t = tmin >= 0 ? tmin : tmax;
    if (t < 0) return null;
    return { t, point: add3(ray.origin, scale3(ray.dir, t)) };
  }

  function rayTriangle(ray, a, b, c) {
    const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
    const e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
    const px = ray.dir[1] * e2z - ray.dir[2] * e2y;
    const py = ray.dir[2] * e2x - ray.dir[0] * e2z;
    const pz = ray.dir[0] * e2y - ray.dir[1] * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-10) return null;
    const invDet = 1 / det;
    const tx = ray.origin[0] - a[0], ty = ray.origin[1] - a[1], tz = ray.origin[2] - a[2];
    const u = (tx * px + ty * py + tz * pz) * invDet;
    if (u < -1e-6 || u > 1 + 1e-6) return null;
    const qx = ty * e1z - tz * e1y;
    const qy = tz * e1x - tx * e1z;
    const qz = tx * e1y - ty * e1x;
    const v = (ray.dir[0] * qx + ray.dir[1] * qy + ray.dir[2] * qz) * invDet;
    if (v < -1e-6 || u + v > 1 + 1e-6) return null;
    const t = (e2x * qx + e2y * qy + e2z * qz) * invDet;
    if (t < 0) return null;
    return { t, u, v, point: add3(ray.origin, scale3(ray.dir, t)) };
  }

  function rayMesh(ray, mesh, modelMat) {
    const inv = m4Invert(modelMat);
    if (!inv) return null;
    const lOrigin = m4TransformPoint(inv, ray.origin);
    const lDirRaw = m4TransformDir(inv, ray.dir);
    const lDirLen = len3(lDirRaw);
    if (lDirLen < 1e-12) return null;
    const localRay = { origin: lOrigin, dir: scale3(lDirRaw, 1 / lDirLen) };
    if (!rayBox(localRay, mesh.bounds.min, mesh.bounds.max)) return null;

    const pos = mesh.positions;
    const idx = mesh.indices;
    let bestT = Infinity;
    let bestTri = -1;
    const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0];
    for (let i = 0; i < idx.length; i += 3) {
      const ia = idx[i] * 3, ib = idx[i + 1] * 3, ic = idx[i + 2] * 3;
      a[0] = pos[ia]; a[1] = pos[ia + 1]; a[2] = pos[ia + 2];
      b[0] = pos[ib]; b[1] = pos[ib + 1]; b[2] = pos[ib + 2];
      c[0] = pos[ic]; c[1] = pos[ic + 1]; c[2] = pos[ic + 2];
      const hit = rayTriangle(localRay, a, b, c);
      if (hit && hit.t < bestT) {
        bestT = hit.t;
        bestTri = i / 3;
      }
    }
    if (bestTri < 0) return null;
    const localPt = add3(localRay.origin, scale3(localRay.dir, bestT));
    const worldPt = m4TransformPoint(modelMat, localPt);
    const worldT = dot3(sub3(worldPt, ray.origin), ray.dir);
    if (worldT < 0) return null;
    return { t: worldT, point: worldPt, triIndex: bestTri };
  }

  // --- Mesh utilities & closed procedural primitives ---

  // Averaging normals across coincident positions prevents inverted-hull seams on sharp edges.
  function computeSmoothNormals(positions, indices) {
    const vCount = positions.length / 3;
    const accum = new Map();
    const keyOf = (i) => {
      const o = i * 3;
      return `${Math.round(positions[o] * 1e4)},${Math.round(positions[o + 1] * 1e4)},${Math.round(positions[o + 2] * 1e4)}`;
    };
    const keys = new Array(vCount);
    for (let i = 0; i < vCount; i++) {
      const k = keyOf(i);
      keys[i] = k;
      if (!accum.has(k)) accum.set(k, [0, 0, 0]);
    }
    for (let i = 0; i < indices.length; i += 3) {
      const i0 = indices[i], i1 = indices[i + 1], i2 = indices[i + 2];
      const o0 = i0 * 3, o1 = i1 * 3, o2 = i2 * 3;
      const e1x = positions[o1] - positions[o0], e1y = positions[o1 + 1] - positions[o0 + 1], e1z = positions[o1 + 2] - positions[o0 + 2];
      const e2x = positions[o2] - positions[o0], e2y = positions[o2 + 1] - positions[o0 + 1], e2z = positions[o2 + 2] - positions[o0 + 2];
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      const s0 = accum.get(keys[i0]), s1 = accum.get(keys[i1]), s2 = accum.get(keys[i2]);
      s0[0] += nx; s0[1] += ny; s0[2] += nz;
      s1[0] += nx; s1[1] += ny; s1[2] += nz;
      s2[0] += nx; s2[1] += ny; s2[2] += nz;
    }
    const smooth = new Float32Array(positions.length);
    for (let i = 0; i < vCount; i++) {
      const s = accum.get(keys[i]);
      const l = Math.hypot(s[0], s[1], s[2]);
      const o = i * 3;
      if (l > 1e-12) {
        smooth[o] = s[0] / l; smooth[o + 1] = s[1] / l; smooth[o + 2] = s[2] / l;
      } else {
        smooth[o] = 0; smooth[o + 1] = 1; smooth[o + 2] = 0;
      }
    }
    return smooth;
  }

  function computeBounds(positions) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i], y = positions[i + 1], z = positions[i + 2];
      if (x < min[0]) min[0] = x; if (x > max[0]) max[0] = x;
      if (y < min[1]) min[1] = y; if (y > max[1]) max[1] = y;
      if (z < min[2]) min[2] = z; if (z > max[2]) max[2] = z;
    }
    return { min, max };
  }

  function finalizeMesh(posArr, normArr, idxArr, smoothOpt) {
    const positions = posArr instanceof Float32Array ? posArr : new Float32Array(posArr);
    const normals = normArr instanceof Float32Array ? normArr : new Float32Array(normArr);
    const indices = idxArr instanceof Uint16Array ? idxArr : new Uint16Array(idxArr);
    const smoothNormals = smoothOpt || computeSmoothNormals(positions, indices);
    return { positions, normals, smoothNormals, indices, bounds: computeBounds(positions) };
  }

  // Closed surface of revolution around Y; profile runs bottom-to-top with outward (nr, ny).
  function buildLathe(profile, segs) {
    const pos = [];
    const norm = [];
    const idx = [];
    const cosA = new Float64Array(segs);
    const sinA = new Float64Array(segs);
    for (let j = 0; j < segs; j++) {
      const a = (j / segs) * TAU;
      cosA[j] = Math.cos(a);
      sinA[j] = Math.sin(a);
    }

    const ringBase = new Int32Array(profile.length);
    for (let i = 0; i < profile.length; i++) {
      const p = profile[i];
      ringBase[i] = pos.length / 3;
      if (p.pole) {
        pos.push(0, p.y, 0);
        norm.push(0, p.ny >= 0 ? 1 : -1, 0);
      } else {
        for (let j = 0; j < segs; j++) {
          pos.push(p.r * cosA[j], p.y, p.r * sinA[j]);
          const nl = Math.hypot(p.nr, p.ny) || 1;
          const nr = p.nr / nl, ny = p.ny / nl;
          norm.push(nr * cosA[j], ny, nr * sinA[j]);
        }
      }
    }

    for (let i = 0; i < profile.length - 1; i++) {
      const p0 = profile[i], p1 = profile[i + 1];
      if (p0.splitAfter) continue;
      const b0 = ringBase[i], b1 = ringBase[i + 1];
      if (p0.pole && !p1.pole) {
        for (let j = 0; j < segs; j++) {
          idx.push(b0, b1 + j, b1 + ((j + 1) % segs));
        }
      } else if (!p0.pole && p1.pole) {
        for (let j = 0; j < segs; j++) {
          idx.push(b0 + j, b1, b0 + ((j + 1) % segs));
        }
      } else if (!p0.pole && !p1.pole) {
        for (let j = 0; j < segs; j++) {
          const jn = (j + 1) % segs;
          const v00 = b0 + j, v01 = b0 + jn, v10 = b1 + j, v11 = b1 + jn;
          idx.push(v00, v10, v11, v00, v11, v01);
        }
      }
    }
    return finalizeMesh(pos, norm, idx);
  }

  const CUBE_FACES = [
    { o: [0.5, 0, 0], u: [0, 0, -1], v: [0, 1, 0], n: [1, 0, 0] },
    { o: [-0.5, 0, 0], u: [0, 0, 1], v: [0, 1, 0], n: [-1, 0, 0] },
    { o: [0, 0.5, 0], u: [1, 0, 0], v: [0, 0, -1], n: [0, 1, 0] },
    { o: [0, -0.5, 0], u: [1, 0, 0], v: [0, 0, 1], n: [0, -1, 0] },
    { o: [0, 0, 0.5], u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1] },
    { o: [0, 0, -0.5], u: [-1, 0, 0], v: [0, 1, 0], n: [0, 0, -1] },
  ];

  function makeBox(w = 1, h = 1, d = 1, round = 0) {
    const rNorm = clamp(round, 0, 1);
    const pos = [];
    const norm = [];
    const idx = [];
    if (rNorm < 1e-3) {
      const hx = w * 0.5, hy = h * 0.5, hz = d * 0.5;
      for (const f of CUBE_FACES) {
        const base = pos.length / 3;
        const cs = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
        for (const [su, sv] of cs) {
          const px = (f.o[0] + f.u[0] * su + f.v[0] * sv) * w;
          const py = (f.o[1] + f.u[1] * su + f.v[1] * sv) * h + hy;
          const pz = (f.o[2] + f.u[2] * su + f.v[2] * sv) * d;
          pos.push(px, py, pz);
          norm.push(f.n[0], f.n[1], f.n[2]);
        }
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
      return finalizeMesh(pos, norm, idx);
    }

    const r = rNorm * 0.5 * Math.min(w, h, d);
    const sx = Math.max(0, w * 0.5 - r);
    const sy = Math.max(0, h * 0.5 - r);
    const sz = Math.max(0, d * 0.5 - r);
    const k = 4;

    const axisSamples = (s, half) => {
      const arr = [];
      const rad = half - s;
      for (let i = k; i >= 1; i--) arr.push(-(s + rad * Math.tan((i / k) * PI * 0.25)));
      if (s > 1e-6) {
        arr.push(-s, s);
      } else {
        arr.push(0);
      }
      for (let i = 1; i <= k; i++) arr.push(s + rad * Math.tan((i / k) * PI * 0.25));
      return arr;
    };
    const gx = axisSamples(sx, w * 0.5);
    const gy = axisSamples(sy, h * 0.5);
    const gz = axisSamples(sz, d * 0.5);

    const gridForAxis = (a) => (Math.abs(a[0]) > 0.5 ? gx : Math.abs(a[1]) > 0.5 ? gy : gz);
    const signOfAxis = (a) => (a[0] + a[1] + a[2] >= 0 ? 1 : -1);

    for (const f of CUBE_FACES) {
      const us = gridForAxis(f.u);
      const vs = gridForAxis(f.v);
      const su = signOfAxis(f.u), sv = signOfAxis(f.v);
      const nu = us.length, nv = vs.length;
      const base = pos.length / 3;
      for (let j = 0; j < nv; j++) {
        const vv = vs[j] * sv;
        for (let i = 0; i < nu; i++) {
          const uu = us[i] * su;
          const x = f.o[0] * w + Math.abs(f.u[0]) * uu + Math.abs(f.v[0]) * vv;
          const y = f.o[1] * h + Math.abs(f.u[1]) * uu + Math.abs(f.v[1]) * vv;
          const z = f.o[2] * d + Math.abs(f.u[2]) * uu + Math.abs(f.v[2]) * vv;
          const cx = clamp(x, -sx, sx), cy = clamp(y, -sy, sy), cz = clamp(z, -sz, sz);
          const dx = x - cx, dy = y - cy, dz = z - cz;
          const dl = Math.hypot(dx, dy, dz) || 1;
          const nx = dx / dl, ny = dy / dl, nz = dz / dl;
          pos.push(cx + nx * r, cy + ny * r + h * 0.5, cz + nz * r);
          norm.push(nx, ny, nz);
        }
      }
      for (let j = 0; j < nv - 1; j++) {
        for (let i = 0; i < nu - 1; i++) {
          const v00 = base + j * nu + i;
          const v10 = v00 + 1;
          const v01 = v00 + nu;
          const v11 = v01 + 1;
          idx.push(v00, v10, v11, v00, v11, v01);
        }
      }
    }
    return finalizeMesh(pos, norm, idx);
  }

  function makeSphere(radius = 0.5, segs = 24, rings = 16) {
    const profile = [{ r: 0, y: 0, nr: 0, ny: -1, pole: true }];
    for (let i = 1; i < rings; i++) {
      const a = -PI * 0.5 + (i / rings) * PI;
      const c = Math.cos(a), s = Math.sin(a);
      profile.push({ r: radius * c, y: radius * (1 + s), nr: c, ny: s });
    }
    profile.push({ r: 0, y: radius * 2, nr: 0, ny: 1, pole: true });
    return buildLathe(profile, segs);
  }

  function makeCylinder(radius = 0.5, height = 1, round = 0, segs = 24) {
    const rNorm = clamp(round, 0, 1);
    if (rNorm < 1e-3) {
      return buildLathe([
        { r: 0, y: 0, nr: 0, ny: -1, pole: true },
        { r: radius, y: 0, nr: 0, ny: -1, splitAfter: true },
        { r: radius, y: 0, nr: 1, ny: 0 },
        { r: radius, y: height, nr: 1, ny: 0, splitAfter: true },
        { r: radius, y: height, nr: 0, ny: 1 },
        { r: 0, y: height, nr: 0, ny: 1, pole: true },
      ], segs);
    }
    const r = rNorm * Math.min(radius, height * 0.5) * 0.99;
    const ri = radius - r;
    const arcSegs = 5;
    const profile = [{ r: 0, y: 0, nr: 0, ny: -1, pole: true }];
    for (let i = 0; i <= arcSegs; i++) {
      const a = -PI * 0.5 + (i / arcSegs) * (PI * 0.5);
      if (i === 0 && ri < 1e-5) continue;
      profile.push({ r: ri + r * Math.cos(a), y: r + r * Math.sin(a), nr: Math.cos(a), ny: Math.sin(a) });
    }
    for (let i = 0; i <= arcSegs; i++) {
      const a = (i / arcSegs) * (PI * 0.5);
      if (i === arcSegs && ri < 1e-5) continue;
      if (i === 0 && Math.abs(height - 2 * r) < 1e-5) continue;
      profile.push({ r: ri + r * Math.cos(a), y: height - r + r * Math.sin(a), nr: Math.cos(a), ny: Math.sin(a) });
    }
    profile.push({ r: 0, y: height, nr: 0, ny: 1, pole: true });
    return buildLathe(profile, segs);
  }

  function makeCone(radius = 0.5, height = 1, round = 0, segs = 24) {
    const rNorm = clamp(round, 0, 1);
    if (rNorm < 1e-3) {
      const sl = Math.hypot(radius, height);
      const nx = height / sl, ny = radius / sl;
      return buildLathe([
        { r: 0, y: 0, nr: 0, ny: -1, pole: true },
        { r: radius, y: 0, nr: 0, ny: -1, splitAfter: true },
        { r: radius, y: 0, nr: nx, ny: ny },
        { r: 0, y: height, nr: 0, ny: 1, pole: true },
      ], segs);
    }
    const r = rNorm * Math.min(radius, height * 0.5) * 0.96;
    const ri = radius - r;
    const dy = height - 2 * r;
    const sl = Math.hypot(ri, dy);
    const theta = Math.atan2(ri / sl, dy / sl);
    const arcSegs = 5;
    const profile = [{ r: 0, y: 0, nr: 0, ny: -1, pole: true }];
    for (let i = 0; i <= arcSegs; i++) {
      const a = -PI * 0.5 + (i / arcSegs) * (theta + PI * 0.5);
      if (i === 0 && ri < 1e-5) continue;
      profile.push({ r: ri + r * Math.cos(a), y: r + r * Math.sin(a), nr: Math.cos(a), ny: Math.sin(a) });
    }
    for (let i = 0; i < arcSegs; i++) {
      const a = theta + (i / arcSegs) * (PI * 0.5 - theta);
      profile.push({ r: r * Math.cos(a), y: height - r + r * Math.sin(a), nr: Math.cos(a), ny: Math.sin(a) });
    }
    profile.push({ r: 0, y: height, nr: 0, ny: 1, pole: true });
    return buildLathe(profile, segs);
  }

  // Exact closest point on triangle (Voronoi regions) for rounded convex polyhedra.
  function closestPointOnTri(p, a, b, c) {
    const ab = sub3(b, a), ac = sub3(c, a), ap = sub3(p, a);
    const d1 = dot3(ab, ap), d2 = dot3(ac, ap);
    if (d1 <= 0 && d2 <= 0) return a;
    const bp = sub3(p, b);
    const d3 = dot3(ab, bp), d4 = dot3(ac, bp);
    if (d3 >= 0 && d4 <= d3) return b;
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) return add3(a, scale3(ab, d1 / (d1 - d3)));
    const cp = sub3(p, c);
    const d5 = dot3(ab, cp), d6 = dot3(ac, cp);
    if (d6 >= 0 && d5 <= d6) return c;
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) return add3(a, scale3(ac, d2 / (d2 - d6)));
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
      return add3(b, scale3(sub3(c, b), (d4 - d3) / ((d4 - d3) + (d5 - d6))));
    }
    const denom = 1 / (va + vb + vc);
    const v = vb * denom, w = vc * denom;
    return [
      a[0] + ab[0] * v + ac[0] * w,
      a[1] + ab[1] * v + ac[1] * w,
      a[2] + ab[2] * v + ac[2] * w,
    ];
  }

  function makePyramid(width = 1, height = 1, round = 0) {
    const rNorm = clamp(round, 0, 1);
    const pos = [], norm = [], idx = [];
    const hw = width * 0.5;
    if (rNorm < 1e-3) {
      const b0 = [-hw, 0, -hw], b1 = [hw, 0, -hw], b2 = [hw, 0, hw], b3 = [-hw, 0, hw];
      const apex = [0, height, 0];
      const pushTri = (p0, p1, p2) => {
        const n = norm3(cross3(sub3(p1, p0), sub3(p2, p0)));
        const base = pos.length / 3;
        pos.push(...p0, ...p1, ...p2);
        norm.push(...n, ...n, ...n);
        idx.push(base, base + 1, base + 2);
      };
      // Base faces downward (-Y).
      pushTri(b0, b1, b2);
      pushTri(b0, b2, b3);
      // Four slanted sides face outward.
      pushTri(b0, apex, b1);
      pushTri(b1, apex, b2);
      pushTri(b2, apex, b3);
      pushTri(b3, apex, b0);
      return finalizeMesh(pos, norm, idx);
    }

    // Minkowski sum of an inner shrunk pyramid with a sphere of radius r.
    const r = rNorm * Math.min(hw, height * 0.5) * 0.92;
    const s = hw - r;
    const b0 = [-s, r, -s], b1 = [s, r, -s], b2 = [s, r, s], b3 = [-s, r, s];
    const apex = [0, height - r, 0];
    const innerTris = [
      [b0, b1, b2], [b0, b2, b3],
      [b0, apex, b1], [b1, apex, b2], [b2, apex, b3], [b3, apex, b0],
    ];
    const N = 7;
    const grid = [];
    for (let i = 0; i <= N; i++) grid.push(-0.5 + i / N);

    for (const f of CUBE_FACES) {
      const base = pos.length / 3;
      const nu = grid.length;
      for (let j = 0; j < nu; j++) {
        const vv = grid[j];
        for (let i = 0; i < nu; i++) {
          const uu = grid[i];
          const p = [
            (f.o[0] + f.u[0] * uu + f.v[0] * vv) * width,
            (f.o[1] + f.u[1] * uu + f.v[1] * vv + 0.5) * height,
            (f.o[2] + f.u[2] * uu + f.v[2] * vv) * width,
          ];
          let bestC = innerTris[0][0], bestD2 = Infinity;
          for (let t = 0; t < innerTris.length; t++) {
            const c = closestPointOnTri(p, innerTris[t][0], innerTris[t][1], innerTris[t][2]);
            const dx = p[0] - c[0], dy = p[1] - c[1], dz = p[2] - c[2];
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 < bestD2) { bestD2 = d2; bestC = c; }
          }
          const n = norm3(sub3(p, bestC));
          pos.push(bestC[0] + n[0] * r, bestC[1] + n[1] * r, bestC[2] + n[2] * r);
          norm.push(n[0], n[1], n[2]);
        }
      }
      for (let j = 0; j < N; j++) {
        for (let i = 0; i < N; i++) {
          const v00 = base + j * nu + i;
          idx.push(v00, v00 + 1, v00 + nu + 1, v00, v00 + nu + 1, v00 + nu);
        }
      }
    }
    return finalizeMesh(pos, norm, idx);
  }

  function makeTorus(majorR = 0.35, minorR = 0.15, segs = 28, tubeSegs = 16) {
    const pos = [], norm = [], idx = [];
    for (let i = 0; i < tubeSegs; i++) {
      const phi = (i / tubeSegs) * TAU;
      const cp = Math.cos(phi), sp = Math.sin(phi);
      const rad = majorR + minorR * cp;
      const y = minorR + minorR * sp;
      for (let j = 0; j < segs; j++) {
        const a = (j / segs) * TAU;
        const ca = Math.cos(a), sa = Math.sin(a);
        pos.push(rad * ca, y, rad * sa);
        norm.push(cp * ca, sp, cp * sa);
      }
    }
    for (let i = 0; i < tubeSegs; i++) {
      const inx = (i + 1) % tubeSegs;
      const b0 = i * segs, b1 = inx * segs;
      for (let j = 0; j < segs; j++) {
        const jn = (j + 1) % segs;
        const v00 = b0 + j, v01 = b0 + jn, v10 = b1 + j, v11 = b1 + jn;
        idx.push(v00, v10, v11, v00, v11, v01);
      }
    }
    return finalizeMesh(pos, norm, idx);
  }

  function makePlane(w = 1.6, d = 1.6, round = 0) {
    return makeBox(w, 0.024, d, round * 0.5);
  }

  // Extruded stepped block using a single star-fan per side so there are zero T-junctions.
  function makeStairs(steps = 6, w = 1.2, h = 1.2, d = 1.5) {
    const pos = [], norm = [], idx = [];
    const hw = w * 0.5, hd = d * 0.5;
    const sh = h / steps, sd = d / steps;
    const poly = [[0, -hd], [0, hd]];
    for (let i = 0; i < steps; i++) {
      const yTop = (i + 1) * sh;
      poly.push([yTop, hd - i * sd]);
      poly.push([yTop, hd - (i + 1) * sd]);
    }
    const pushTri = (p0, p1, p2, n) => {
      const base = pos.length / 3;
      pos.push(...p0, ...p1, ...p2);
      norm.push(...n, ...n, ...n);
      idx.push(base, base + 1, base + 2);
    };

    const p0 = poly[0];
    for (let k = 1; k < poly.length - 1; k++) {
      const pk = poly[k], pn = poly[k + 1];
      pushTri([-hw, p0[0], p0[1]], [-hw, pk[0], pk[1]], [-hw, pn[0], pn[1]], [-1, 0, 0]);
      pushTri([hw, p0[0], p0[1]], [hw, pn[0], pn[1]], [hw, pk[0], pk[1]], [1, 0, 0]);
    }
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k], b = poly[(k + 1) % poly.length];
      const l0 = [-hw, a[0], a[1]], l1 = [-hw, b[0], b[1]];
      const r0 = [hw, a[0], a[1]], r1 = [hw, b[0], b[1]];
      const n = norm3(cross3(sub3(l0, l1), sub3(r0, l1)));
      pushTri(l1, l0, r0, n);
      pushTri(l1, r0, r1, n);
    }
    return finalizeMesh(pos, norm, idx);
  }

  // Three-wall U-shaped alcove extruded cleanly as one watertight 2-manifold.
  function makeRoom(w = 3.0, h = 2.4, d = 2.6, thick = 0.1) {
    const pos = [], norm = [], idx = [];
    const ix = w * 0.5, ox = ix + thick;
    const zf = d * 0.5, zi = -d * 0.5, zo = zi - thick;
    const pushQuad = (a, b, c, dPt, n) => {
      const base = pos.length / 3;
      pos.push(...a, ...b, ...c, ...dPt);
      norm.push(...n, ...n, ...n, ...n);
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };

    // Five non-overlapping footprint rectangles share exact corner vertices.
    const rects = [
      [[-ox, zf], [-ix, zf], [-ix, zi], [-ox, zi]],
      [[-ox, zi], [-ix, zi], [-ix, zo], [-ox, zo]],
      [[-ix, zi], [ix, zi], [ix, zo], [-ix, zo]],
      [[ix, zi], [ox, zi], [ox, zo], [ix, zo]],
      [[ix, zf], [ox, zf], [ox, zi], [ix, zi]],
    ];
    for (const r of rects) {
      pushQuad([r[0][0], h, r[0][1]], [r[1][0], h, r[1][1]], [r[2][0], h, r[2][1]], [r[3][0], h, r[3][1]], [0, 1, 0]);
      pushQuad([r[0][0], 0, r[0][1]], [r[3][0], 0, r[3][1]], [r[2][0], 0, r[2][1]], [r[1][0], 0, r[1][1]], [0, -1, 0]);
    }
    // Perimeter loop in CCW order when viewed from +Y matches top/bottom cap edges.
    const perim = [
      [-ox, zf], [-ix, zf], [-ix, zi], [ix, zi], [ix, zf], [ox, zf],
      [ox, zi], [ox, zo], [ix, zo], [-ix, zo], [-ox, zo], [-ox, zi],
    ];
    for (let i = 0; i < perim.length; i++) {
      const p0 = perim[i], p1 = perim[(i + 1) % perim.length];
      const b0 = [p0[0], 0, p0[1]], b1 = [p1[0], 0, p1[1]];
      const t0 = [p0[0], h, p0[1]], t1 = [p1[0], h, p1[1]];
      const n = norm3(cross3(sub3(b1, b0), sub3(t1, b0)));
      pushQuad(b0, b1, t1, t0, n);
    }
    return finalizeMesh(pos, norm, idx);
  }

  // Artist's planar head built from symmetric rings so facets read clearly and stay closed.
  function makeHead(height = 1.0) {
    // Half-ring templates for 7 symmetric stations from center-front (+Z) to center-back (-Z).
    const halfRings = [
      { y: 0.00, pts: [[0, 0.12], [0.09, 0.09], [0.15, 0.01], [0.15, -0.08], [0.11, -0.15], [0.06, -0.19], [0, -0.20]] },
      { y: 0.14, pts: [[0, 0.11], [0.08, 0.08], [0.14, 0.00], [0.14, -0.08], [0.11, -0.14], [0.06, -0.18], [0, -0.19]] },
      { y: 0.23, pts: [[0, 0.29], [0.10, 0.24], [0.21, 0.05], [0.21, -0.07], [0.16, -0.16], [0.09, -0.20], [0, -0.21]] },
      { y: 0.36, pts: [[0, 0.32], [0.13, 0.27], [0.25, 0.09], [0.25, -0.05], [0.21, -0.18], [0.12, -0.24], [0, -0.26]] },
      { y: 0.49, pts: [[0, 0.39], [0.11, 0.29], [0.28, 0.13], [0.29, -0.03], [0.26, -0.19], [0.16, -0.29], [0, -0.32]] },
      { y: 0.60, pts: [[0, 0.31], [0.13, 0.24], [0.27, 0.14], [0.30, -0.02], [0.28, -0.20], [0.18, -0.32], [0, -0.35]] },
      { y: 0.70, pts: [[0, 0.35], [0.15, 0.31], [0.27, 0.18], [0.31, -0.02], [0.29, -0.21], [0.19, -0.33], [0, -0.36]] },
      { y: 0.85, pts: [[0, 0.29], [0.16, 0.25], [0.26, 0.12], [0.29, -0.03], [0.26, -0.19], [0.16, -0.29], [0, -0.31]] },
      { y: 0.96, pts: [[0, 0.15], [0.10, 0.12], [0.16, 0.04], [0.17, -0.04], [0.14, -0.14], [0.08, -0.20], [0, -0.21]] },
    ];
    // Expand each half-ring into 12 full CCW stations around Y (matching lathe winding).
    const rings = halfRings.map((r) => {
      const p = r.pts;
      const full = [
        [p[3][0], r.y, p[3][1]],
        [p[2][0], r.y, p[2][1]],
        [p[1][0], r.y, p[1][1]],
        [p[0][0], r.y, p[0][1]],
        [-p[1][0], r.y, p[1][1]],
        [-p[2][0], r.y, p[2][1]],
        [-p[3][0], r.y, p[3][1]],
        [-p[4][0], r.y, p[4][1]],
        [-p[5][0], r.y, p[5][1]],
        [p[6][0], r.y, p[6][1]],
        [p[5][0], r.y, p[5][1]],
        [p[4][0], r.y, p[4][1]],
      ];
      return full.map((v) => [v[0] * height, v[1] * height, v[2] * height]);
    });

    const bPole = [0, 0, -0.04 * height];
    const tPole = [0, height, -0.02 * height];
    const pos = [], norm = [], idx = [];
    const pushTri = (a, b, c) => {
      const n = norm3(cross3(sub3(b, a), sub3(c, a)));
      const base = pos.length / 3;
      pos.push(...a, ...b, ...c);
      norm.push(...n, ...n, ...n);
      idx.push(base, base + 1, base + 2);
    };

    const segs = 12;
    for (let j = 0; j < segs; j++) {
      const jn = (j + 1) % segs;
      pushTri(bPole, rings[0][j], rings[0][jn]);
    }
    for (let i = 0; i < rings.length - 1; i++) {
      const r0 = rings[i], r1 = rings[i + 1];
      for (let j = 0; j < segs; j++) {
        const jn = (j + 1) % segs;
        pushTri(r0[j], r1[j], r1[jn]);
        pushTri(r0[j], r1[jn], r0[jn]);
      }
    }
    const last = rings[rings.length - 1];
    for (let j = 0; j < segs; j++) {
      const jn = (j + 1) % segs;
      pushTri(last[j], tPole, last[jn]);
    }
    return finalizeMesh(pos, norm, idx);
  }

  // Smooth tapered capsule along +Y from y=0 (sphere r0) to y=len (sphere r1).
  function makeCapsule(r0, r1, len, segs = 16, capRings = 5) {
    const safeLen = Math.max(len, 1e-3);
    const diff = clamp(r0 - r1, -safeLen * 0.85, safeLen * 0.85);
    const alpha = Math.asin(diff / safeLen);
    const profile = [{ r: 0, y: -r0, nr: 0, ny: -1, pole: true }];
    for (let i = 1; i <= capRings; i++) {
      const a = -PI * 0.5 + (i / capRings) * (alpha + PI * 0.5);
      profile.push({ r: r0 * Math.cos(a), y: r0 * Math.sin(a), nr: Math.cos(a), ny: Math.sin(a) });
    }
    for (let i = 0; i < capRings; i++) {
      const a = alpha + (i / capRings) * (PI * 0.5 - alpha);
      profile.push({ r: r1 * Math.cos(a), y: safeLen + r1 * Math.sin(a), nr: Math.cos(a), ny: Math.sin(a) });
    }
    profile.push({ r: 0, y: safeLen + r1, nr: 0, ny: 1, pole: true });
    return buildLathe(profile, segs);
  }

  function makeEllipsoid(rx, ry, rz, segs = 16, rings = 10) {
    const base = makeSphere(1, segs, rings);
    const pos = new Float32Array(base.positions.length);
    const norm = new Float32Array(base.normals.length);
    for (let i = 0; i < pos.length; i += 3) {
      const sx = base.positions[i], sy = base.positions[i + 1] - 1, sz = base.positions[i + 2];
      pos[i] = sx * rx; pos[i + 1] = sy * ry; pos[i + 2] = sz * rz;
      const nx = sx / rx, ny = sy / ry, nz = sz / rz;
      const nl = Math.hypot(nx, ny, nz) || 1;
      norm[i] = nx / nl; norm[i + 1] = ny / nl; norm[i + 2] = nz / nl;
    }
    return finalizeMesh(pos, norm, base.indices, norm);
  }

  function buildMesh(kind, opts = {}) {
    const r = clamp(opts.round || 0, 0, 1);
    switch (kind) {
      case "box": return makeBox(1, 1, 1, r);
      case "sphere": return makeSphere(0.5);
      case "cylinder": return makeCylinder(0.5, 1, r);
      case "cone": return makeCone(0.5, 1, r);
      case "pyramid": return makePyramid(1, 1, r);
      case "torus": return makeTorus(0.35, 0.15);
      case "plane": return makePlane(1.6, 1.6, r);
      case "stairs": return makeStairs(6, 1.2, 1.2, 1.5);
      case "room": return makeRoom(3.0, 2.4, 2.6, 0.1);
      case "head": return makeHead(1.0);
      default: return makeBox(1, 1, 1, r);
    }
  }

  // --- Figure skeleton, joint limits, body sliders, 12 ready poses & 2-bone IK ---

  const DEFAULT_BODY = { height: 1.7, heads: 7.5, build: 0.5, shoulders: 0.5, hips: 0.5, sex: 0, muscle: 0.5 };

  // 21 joints; limits are [rx, ry, rz] in radians (YXZ Euler, figure faces +Z, left is +X).
  const JOINT_DEFS = {
    hips:      { parent: null,        min: [-PI, -PI, -PI],       max: [PI, PI, PI],          ikLimb: null,   label: ["骨盆", "Hips"] },
    spine:     { parent: "hips",      min: [-0.6, -0.75, -0.55],  max: [0.9, 0.75, 0.55],     ikLimb: null,   label: ["腰椎", "Spine"] },
    chest:     { parent: "spine",     min: [-0.55, -0.75, -0.5],  max: [0.7, 0.75, 0.5],      ikLimb: null,   label: ["胸廓", "Chest"] },
    neck:      { parent: "chest",     min: [-0.65, -0.75, -0.5],  max: [0.7, 0.75, 0.5],      ikLimb: null,   label: ["頸部", "Neck"] },
    head:      { parent: "neck",      min: [-0.7, -1.05, -0.55],  max: [0.7, 1.05, 0.55],     ikLimb: null,   label: ["頭部", "Head"] },
    shoulderL: { parent: "chest",     min: [-2.85, -1.5, -0.55],  max: [1.4, 1.5, 2.9],       ikLimb: null,   label: ["左肩", "Left Shoulder"] },
    elbowL:    { parent: "shoulderL", min: [-2.55, -0.45, -0.2],  max: [0.05, 0.45, 0.2],     ikLimb: null,   label: ["左肘", "Left Elbow"] },
    wristL:    { parent: "elbowL",    min: [-1.25, -1.35, -0.65], max: [1.25, 1.35, 0.65],    ikLimb: "armL", label: ["左腕", "Left Wrist"] },
    handL:     { parent: "wristL",    min: [-0.75, -0.25, -0.3],  max: [0.95, 0.25, 0.3],     ikLimb: "armL", label: ["左手", "Left Hand"] },
    shoulderR: { parent: "chest",     min: [-2.85, -1.5, -2.9],   max: [1.4, 1.5, 0.55],      ikLimb: null,   label: ["右肩", "Right Shoulder"] },
    elbowR:    { parent: "shoulderR", min: [-2.55, -0.45, -0.2],  max: [0.05, 0.45, 0.2],     ikLimb: null,   label: ["右肘", "Right Elbow"] },
    wristR:    { parent: "elbowR",    min: [-1.25, -1.35, -0.65], max: [1.25, 1.35, 0.65],    ikLimb: "armR", label: ["右腕", "Right Wrist"] },
    handR:     { parent: "wristR",    min: [-0.75, -0.25, -0.3],  max: [0.95, 0.25, 0.3],     ikLimb: "armR", label: ["右手", "Right Hand"] },
    hipL:      { parent: "hips",      min: [-2.25, -0.95, -0.5],  max: [0.95, 0.95, 1.55],    ikLimb: null,   label: ["左髖", "Left Hip"] },
    kneeL:     { parent: "hipL",      min: [0.0, -0.2, -0.15],    max: [2.55, 0.2, 0.15],     ikLimb: null,   label: ["左膝", "Left Knee"] },
    ankleL:    { parent: "kneeL",     min: [-0.85, -0.45, -0.5],  max: [1.0, 0.45, 0.5],      ikLimb: "legL", label: ["左踝", "Left Ankle"] },
    toeL:      { parent: "ankleL",    min: [-0.85, -0.2, -0.2],   max: [0.65, 0.2, 0.2],      ikLimb: "legL", label: ["左足尖", "Left Foot"] },
    hipR:      { parent: "hips",      min: [-2.25, -0.95, -1.55], max: [0.95, 0.95, 0.5],     ikLimb: null,   label: ["右髖", "Right Hip"] },
    kneeR:     { parent: "hipR",      min: [0.0, -0.2, -0.15],    max: [2.55, 0.2, 0.15],     ikLimb: null,   label: ["右膝", "Right Knee"] },
    ankleR:    { parent: "kneeR",     min: [-0.85, -0.45, -0.5],  max: [1.0, 0.45, 0.5],      ikLimb: "legR", label: ["右踝", "Right Ankle"] },
    toeR:      { parent: "ankleR",    min: [-0.85, -0.2, -0.2],   max: [0.65, 0.2, 0.2],      ikLimb: "legR", label: ["右足尖", "Right Foot"] },
  };
  const JOINT_ORDER = Object.keys(JOINT_DEFS);

  const IK_CHAINS = {
    armL: { parent: "chest", j1: "shoulderL", j2: "elbowL", end: "wristL", hingeSign: -1, poleLocal: [0.35, -0.25, -1] },
    armR: { parent: "chest", j1: "shoulderR", j2: "elbowR", end: "wristR", hingeSign: -1, poleLocal: [-0.35, -0.25, -1] },
    legL: { parent: "hips",  j1: "hipL",      j2: "kneeL",  end: "ankleL", hingeSign: 1,  poleLocal: [0.1, 0, 1] },
    legR: { parent: "hips",  j1: "hipR",      j2: "kneeR",  end: "ankleR", hingeSign: 1,  poleLocal: [-0.1, 0, 1] },
  };

  function clampJointAngles(name, rot) {
    const def = JOINT_DEFS[name];
    if (!def) return [rot[0] || 0, rot[1] || 0, rot[2] || 0];
    return [
      clamp(rot[0] || 0, def.min[0], def.max[0]),
      clamp(rot[1] || 0, def.min[1], def.max[1]),
      clamp(rot[2] || 0, def.min[2], def.max[2]),
    ];
  }

  function makeZeroJoints() {
    const out = {};
    for (const name of JOINT_ORDER) out[name] = [0, 0, 0];
    return out;
  }

  function sanitizeBody(body) {
    const b = body || DEFAULT_BODY;
    return {
      height: clamp(Number.isFinite(b.height) ? b.height : DEFAULT_BODY.height, 0.8, 2.4),
      heads: clamp(Number.isFinite(b.heads) ? b.heads : DEFAULT_BODY.heads, 4, 9),
      build: clamp(Number.isFinite(b.build) ? b.build : DEFAULT_BODY.build, 0, 1),
      shoulders: clamp(Number.isFinite(b.shoulders) ? b.shoulders : DEFAULT_BODY.shoulders, 0, 1),
      hips: clamp(Number.isFinite(b.hips) ? b.hips : DEFAULT_BODY.hips, 0, 1),
      sex: clamp(Number.isFinite(b.sex) ? b.sex : DEFAULT_BODY.sex, 0, 1),
      muscle: clamp(Number.isFinite(b.muscle) ? b.muscle : DEFAULT_BODY.muscle, 0, 1),
    };
  }

  // --- The skinned body (doll.bin, made from the CC0 base mesh and shapes of MakeHuman) ---
  let doll = null;

  /// Reads the body; without it the figure of capsules stays.
  async function useDoll(bytes) {
    const raw = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
    const v = new DataView(raw.buffer);
    if (raw.length < 20 || v.getUint32(0) !== 0x444f4c4c) throw new Error("not a doll");
    const n = v.getUint32(4, true), t = v.getUint32(8, true), shapes = v.getUint32(12, true), unit = v.getFloat32(16, true);
    const need = 20 + shapes * 23 * 12 + t * 6 + n * 6 + shapes * n * 6;
    if (shapes !== 10 || n > 65535 || raw.length !== need) throw new Error("damaged doll");
    let at = 20;
    const points = new Float32Array(raw.slice(at, at + shapes * 23 * 12).buffer); at += shapes * 23 * 12;
    const indices = new Uint16Array(raw.slice(at, at + t * 6).buffer); at += t * 6;
    const bones = raw.slice(at, at + n * 3); at += n * 3;
    const weights = raw.slice(at, at + n * 3); at += n * 3;
    const half = shapes * n * 3, form = [];
    for (let s = 0, i = at; s < shapes; s++) {
      const f = new Int16Array(n * 3);
      for (let c = 0; c < 3; c++) for (let k = 0, sum = 0; k < n; k++, i++) { sum = (sum + (raw[i] | (raw[i + half] << 8))) << 16 >> 16; f[k * 3 + c] = sum; }
      form.push(f);
    }
    let chin = Infinity, top = 0;
    for (let k = 0; k < n; k++) if (bones[k * 3] === 4 && weights[k * 3] > 240) { chin = Math.min(chin, form[0][k * 3 + 1]); top = Math.max(top, form[0][k * 3 + 1]); }
    doll = { n, unit, points, indices, bones, weights, form, chin: chin / top, last: null };
    return true;
  }

  /// Shares of the ten shapes for a body: female or male, each with weight and muscle.
  function dollShares(b) {
    const w = b.build * 2 - 1, m = b.muscle * 2 - 1, k = [1 - b.sex, b.sex], o = new Float32Array(10);
    for (let g = 0; g < 2; g++) { o[g * 5 + 1] = k[g] * Math.max(0, w); o[g * 5 + 2] = k[g] * Math.max(0, -w); o[g * 5 + 3] = k[g] * Math.max(0, m); o[g * 5 + 4] = k[g] * Math.max(0, -m); }
    o[0] = 1; o[5] = b.sex;
    return o;
  }

  /// The body before it is posed: points of the joints, vertices, sizes and how each limb is brought upright.
  function dollBody(bodyInput) {
    const b = sanitizeBody(bodyInput), key = [b.height, b.heads, b.build, b.sex, b.muscle].join();
    if (doll.last && doll.last.key === key) return doll.last;
    const o = dollShares(b), n3 = doll.n * 3, pos = new Float32Array(n3), P = new Float32Array(69);
    for (let s = 0; s < 10; s++) if (o[s]) { const f = doll.form[s], q = o[s] * doll.unit; for (let i = 0; i < n3; i++) pos[i] += f[i] * q; }
    // The points are kept whole for every shape, not as differences.
    const whole = new Float32Array(10); for (let g = 0; g < 2; g++) { const a = g * 5, k = g ? b.sex : 1 - b.sex; let rest = k; for (let j = 1; j < 5; j++) { whole[a + j] = o[a + j]; rest -= o[a + j]; } whole[a] = rest; }
    for (let s = 0; s < 10; s++) for (let i = 0; i < 69; i++) P[i] += doll.points[s * 69 + i] * whole[s];
    let top = 0, foot = Infinity; for (let i = 1; i < n3; i += 3) { if (pos[i] > top) top = pos[i]; if (pos[i] < foot) foot = pos[i]; }
    const chin = top * doll.chin, head = b.height / b.heads, k = (b.height - head) / (chin - foot), kh = head / (top - chin);
    const at = (j) => [P[j * 3], P[j * 3 + 1], P[j * 3 + 2]], to = (a, c) => { const d = sub3(at(c), at(a)), l = Math.hypot(d[0], d[1], d[2]); return { l, d: [d[0] / l, d[1] / l, d[2] / l] }; };
    // The smallest turn that brings a direction to straight down.
    const down = (d) => { const c = -d[1], x = d[0], z = d[2], q = 1 / (1 + c); return [1 - x * x * q, x, -x * z * q, -x, c, -z, -x * z * q, z, 1 - z * z * q]; }, I = [1, 0, 0, 0, 1, 0, 0, 0, 1], up = [], len = {};
    for (let j = 0; j < 21; j++) up.push(I);
    for (const s of [0, 1]) { const a = 5 + s * 4, l = 13 + s * 4; for (const [j, c] of [[a, a + 1], [a + 1, a + 2], [a + 2, a + 3], [a + 3, 21 + s], [l, l + 1], [l + 1, l + 2]]) { const q = to(j, c); up[j] = down(q.d); len[j] = q.l * k; } const f = to(l + 2, l + 3).d, h = Math.hypot(f[0], f[2]); up[l + 2] = up[l + 3] = [f[2] / h, 0, -f[0] / h, 0, 1, 0, f[0] / h, 0, f[2] / h]; }
    return (doll.last = { key, b, pos, P, k, kh, up, len, at, normals: null });
  }

  function dollLayout(bodyInput) {
    const D = dollBody(bodyInput), { k, at, len, up, b } = D, off = (a, c) => sub3(at(c), at(a)).map((v) => v * k), O = {};
    O.hips = at(0).map((v) => v * k); O.spine = off(0, 1); O.chest = off(1, 2); O.neck = off(2, 3); O.head = off(3, 4);
    for (const [s, a, l] of [["L", 5, 13], ["R", 9, 17]]) {
      O["shoulder" + s] = off(2, a); O["elbow" + s] = [0, -len[a], 0]; O["wrist" + s] = [0, -len[a + 1], 0]; O["hand" + s] = [0, -len[a + 2], 0];
      O["hip" + s] = off(0, l); O["knee" + s] = [0, -len[l], 0]; O["ankle" + s] = [0, -len[l + 1], 0]; const t = off(l + 2, l + 3), m = up[l + 2]; O["toe" + s] = [m[0] * t[0] + m[2] * t[2], t[1], m[6] * t[0] + m[8] * t[2]];
    }
    // Legs hang straight now: the hips stand as high as they are long.
    const thighLen = len[13], shinLen = len[14], footH = at(15)[1] * k; O.hips = [0, footH + shinLen + thighLen - O.hipL[1], 0];
    return { body: b, headH: b.height / b.heads, bodyH: b.height * (1 - 1 / b.heads), footH, thighLen, shinLen, upperArmLen: len[5], forearmLen: len[6], handLen: len[7] + len[8], groundHipY: O.hips[1], footLen: b.height * 0.15, neckLen: O.head[1], chestLen: O.neck[1], spineLen: O.chest[1], pelvisH: O.spine[1], buildScale: 1, shoulderHalfW: O.shoulderL[0], hipHalfW: O.hipL[0], offsets: O };
  }

  /// Vertices of the posed body, in the space of the item.
  function dollPosed(bodyInput, joints, hipOffset, out) {
    const D = dollBody(bodyInput), skel = computeSkeleton(bodyInput, joints, m4Identity(), hipOffset), M = [], { n, bones, weights } = doll, pos = D.pos;
    JOINT_ORDER.forEach((name) => { const j = DOLL_JOINT[name], w = skel.worldMat[name], u = D.up[j], q = j === 4 ? D.kh : D.k, m = new Float64Array(12), p = D.at(j); for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) m[r * 4 + c] = q * (w[r] * u[c] + w[4 + r] * u[3 + c] + w[8 + r] * u[6 + c]); m[r * 4 + 3] = w[12 + r] - (m[r * 4] * p[0] + m[r * 4 + 1] * p[1] + m[r * 4 + 2] * p[2]); } M[j] = m; });
    const o = out || new Float32Array(n * 3);
    for (let i = 0, t = 0; i < n; i++, t += 3) { const x = pos[t], y = pos[t + 1], z = pos[t + 2]; let a = 0, b = 0, c = 0; for (let k = 0; k < 3; k++) { const w = weights[t + k]; if (!w) continue; const m = M[bones[t + k]], f = w / 255; a += f * (m[0] * x + m[1] * y + m[2] * z + m[3]); b += f * (m[4] * x + m[5] * y + m[6] * z + m[7]); c += f * (m[8] * x + m[9] * y + m[10] * z + m[11]); } o[t] = a; o[t + 1] = b; o[t + 2] = c; }
    return o;
  }

  function dollNormals(p, out) {
    const o = out || new Float32Array(p.length), I = doll.indices; o.fill(0);
    for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const k of [a, b, c]) { o[k] += x; o[k + 1] += y; o[k + 2] += z; } }
    for (let i = 0; i < o.length; i += 3) { const l = Math.hypot(o[i], o[i + 1], o[i + 2]) || 1; o[i] /= l; o[i + 1] /= l; o[i + 2] /= l; }
    return o;
  }

  const DOLL_JOINT = Object.fromEntries(["hips", "spine", "chest", "neck", "head", "shoulderL", "elbowL", "wristL", "handL", "shoulderR", "elbowR", "wristR", "handR", "hipL", "kneeL", "ankleL", "toeL", "hipR", "kneeR", "ankleR", "toeR"].map((n, i) => [n, i]));

  function computeFigureLayout(bodyInput) {
    if (doll) return dollLayout(bodyInput);
    const b = sanitizeBody(bodyInput);
    const headH = b.height / b.heads;
    const bodyH = b.height - headH;
    const t = clamp((b.heads - 4) / 5, 0, 1);
    const legFrac = 0.45 + 0.11 * t;
    const footH = bodyH * 0.045;
    const legSpan = bodyH * (legFrac - 0.045);
    const thighLen = legSpan * 0.51;
    const shinLen = legSpan * 0.49;
    const torsoTotal = bodyH * (1 - legFrac);
    const neckLen = torsoTotal * 0.14;
    const pelvisH = torsoTotal * 0.22;
    const spineLen = torsoTotal * 0.26;
    const chestLen = torsoTotal * 0.38;
    const pelvisDrop = pelvisH * 0.45;
    const pelvisUp = pelvisH * 0.55;
    const groundHipY = footH + shinLen + thighLen + pelvisDrop;

    const upperArmLen = torsoTotal * 0.46;
    const forearmLen = torsoTotal * 0.40;
    const handLen = torsoTotal * 0.19;
    const footLen = headH * 1.08;

    const buildScale = 0.72 + b.build * 0.62;
    const shoulderHalfW = headH * (0.68 + b.shoulders * 0.62) * (0.85 + b.build * 0.28);
    const hipHalfW = headH * (0.40 + b.hips * 0.48) * (0.85 + b.build * 0.25);

    const offsets = {
      hips:      [0, groundHipY, 0],
      spine:     [0, pelvisUp, 0],
      chest:     [0, spineLen, 0],
      neck:      [0, chestLen, 0],
      head:      [0, neckLen, 0],
      shoulderL: [shoulderHalfW, chestLen * 0.86, 0],
      elbowL:    [0, -upperArmLen, 0],
      wristL:    [0, -forearmLen, 0],
      handL:     [0, -handLen * 0.48, 0],
      shoulderR: [-shoulderHalfW, chestLen * 0.86, 0],
      elbowR:    [0, -upperArmLen, 0],
      wristR:    [0, -forearmLen, 0],
      handR:     [0, -handLen * 0.48, 0],
      hipL:      [hipHalfW, -pelvisDrop, 0],
      kneeL:     [0, -thighLen, 0],
      ankleL:    [0, -shinLen, 0],
      toeL:      [0, -footH * 0.55, footLen * 0.52],
      hipR:      [-hipHalfW, -pelvisDrop, 0],
      kneeR:     [0, -thighLen, 0],
      ankleR:    [0, -shinLen, 0],
      toeR:      [0, -footH * 0.55, footLen * 0.52],
    };

    return {
      body: b, headH, bodyH, footH, thighLen, shinLen, neckLen, pelvisH, spineLen, chestLen,
      pelvisDrop, pelvisUp, groundHipY, upperArmLen, forearmLen, handLen, footLen,
      buildScale, shoulderHalfW, hipHalfW, offsets,
    };
  }

  // Rounded wooden-mannequin parts (all closed capsules & ellipsoids).
  function buildFigureParts(bodyInput) {
    const L = computeFigureLayout(bodyInput);
    const u = L.headH * L.buildScale;
    const parts = [];
    const addEllip = (joint, rx, ry, rz, ox, oy, oz) => {
      parts.push({ joint, mesh: makeEllipsoid(rx, ry, rz, 14, 9), offset: [ox, oy, oz], rot: [0, 0, 0] });
    };
    const addCap = (joint, r0, r1, len, ox, oy, oz, flipY) => {
      parts.push({
        joint,
        mesh: makeCapsule(r0, r1, len, 14, 4),
        offset: [ox, oy, oz],
        rot: flipY ? [PI, 0, 0] : [0, 0, 0],
      });
    };

    // Core torso & head (no facial details).
    addEllip("hips", L.hipHalfW * 1.18, L.pelvisH * 0.62, u * 0.36, 0, 0, 0);
    addCap("spine", u * 0.30, u * 0.33, L.spineLen * 0.85, 0, L.spineLen * 0.08, 0, false);
    addEllip("chest", L.shoulderHalfW * 0.92, L.chestLen * 0.56, u * 0.42, 0, L.chestLen * 0.52, 0);
    addCap("neck", u * 0.17, u * 0.15, L.neckLen * 0.9, 0, L.neckLen * 0.05, 0, false);
    addEllip("head", L.headH * 0.36, L.headH * 0.50, L.headH * 0.42, 0, L.headH * 0.50, L.headH * 0.02);

    const armR1 = u * 0.165, armR2 = u * 0.135, armR3 = u * 0.10;
    const legR1 = u * 0.25, legR2 = u * 0.165, legR3 = u * 0.115;

    for (const side of ["L", "R"]) {
      addEllip("shoulder" + side, armR1 * 1.05, armR1 * 1.05, armR1 * 1.05, 0, 0, 0);
      addCap("shoulder" + side, armR1 * 0.95, armR2, L.upperArmLen * 0.82, 0, -L.upperArmLen * 0.09, 0, true);
      addEllip("elbow" + side, armR2 * 0.95, armR2 * 0.95, armR2 * 0.95, 0, 0, 0);
      addCap("elbow" + side, armR2 * 0.92, armR3, L.forearmLen * 0.82, 0, -L.forearmLen * 0.09, 0, true);
      addEllip("wrist" + side, armR3 * 0.92, L.handLen * 0.28, armR3 * 0.65, 0, -L.handLen * 0.22, 0);
      addEllip("hand" + side, armR3 * 0.88, L.handLen * 0.30, armR3 * 0.46, 0, -L.handLen * 0.24, 0);

      addEllip("hip" + side, legR1 * 0.9, legR1 * 0.9, legR1 * 0.9, 0, 0, 0);
      addCap("hip" + side, legR1, legR2, L.thighLen * 0.84, 0, -L.thighLen * 0.08, 0, true);
      addEllip("knee" + side, legR2 * 0.98, legR2 * 0.98, legR2 * 0.98, 0, 0, 0);
      addCap("knee" + side, legR2 * 0.92, legR3, L.shinLen * 0.84, 0, -L.shinLen * 0.08, 0, true);
      addEllip("ankle" + side, legR3 * 0.95, L.footH * 0.52, L.footLen * 0.32, 0, -L.footH * 0.48, L.footLen * 0.16);
      addEllip("toe" + side, legR3 * 1.02, L.footH * 0.45, L.footLen * 0.30, 0, 0, L.footLen * 0.14);
    }
    return { layout: L, parts };
  }

  function computeSkeleton(bodyInput, joints, rootMat, hipOffset = [0, 0, 0]) {
    const L = computeFigureLayout(bodyInput);
    const root = rootMat || m4Identity();
    const worldMat = {};
    const worldPos = {};
    const localMat = new Float32Array(16);

    for (const name of JOINT_ORDER) {
      const def = JOINT_DEFS[name];
      const off = L.offsets[name];
      const r = joints && joints[name] ? joints[name] : [0, 0, 0];
      m4FromEulerYXZ(r[0], r[1], r[2], localMat);
      if (name === "hips") {
        localMat[12] = off[0] + (hipOffset[0] || 0);
        localMat[13] = off[1] + (hipOffset[1] || 0);
        localMat[14] = off[2] + (hipOffset[2] || 0);
      } else {
        localMat[12] = off[0];
        localMat[13] = off[1];
        localMat[14] = off[2];
      }
      const parentM = def.parent ? worldMat[def.parent] : root;
      const wm = m4Mul(parentM, localMat);
      worldMat[name] = wm;
      worldPos[name] = [wm[12], wm[13], wm[14]];
    }
    return { layout: L, worldMat, worldPos };
  }

  function computePoseGroundOffset(bodyInput, joints, lift = 0) {
    if (doll) { const p = dollPosed(bodyInput, joints, [0, 0, 0]); let low = Infinity; for (let i = 1; i < p.length; i += 3) if (p[i] < low) low = p[i]; return [0, lift - low, 0]; }
    const { parts } = buildFigureParts(bodyInput);
    const skel = computeSkeleton(bodyInput, joints, m4Identity(), [0, 0, 0]);
    let minY = Infinity;
    for (const p of parts) {
      const wm = skel.worldMat[p.joint];
      const m = m4Mul(wm, m4TRS(p.offset, p.rot, [1, 1, 1]));
      const b = p.mesh.bounds;
      for (let ix = 0; ix < 2; ix++) {
        for (let iy = 0; iy < 2; iy++) {
          for (let iz = 0; iz < 2; iz++) {
            const pt = m4TransformPoint(m, [
              ix ? b.max[0] : b.min[0],
              iy ? b.max[1] : b.min[1],
              iz ? b.max[2] : b.min[2],
            ]);
            if (pt[1] < minY) minY = pt[1];
          }
        }
      }
    }
    return [0, (Number.isFinite(minY) ? -minY : 0) + lift, 0];
  }

  // 12 natural ready poses; every angle sits inside JOINT_DEFS limits.
  const POSE_DEFS = {
    standing: {
      label: ["站立", "Standing"],
      joints: {
        hips: [0, 0.08, -0.04], spine: [0.02, -0.04, 0.04], chest: [-0.02, -0.06, 0.02],
        neck: [0.03, -0.02, -0.02], head: [-0.02, -0.06, -0.03],
        shoulderL: [0.04, 0.05, 0.14], elbowL: [-0.24, 0, 0], wristL: [0, 0, -0.06],
        shoulderR: [-0.04, -0.05, -0.14], elbowR: [-0.18, 0, 0], wristR: [0, 0, 0.06],
        hipL: [-0.06, 0.08, 0.08], kneeL: [0.08, 0, 0], ankleL: [-0.02, 0, -0.04],
        hipR: [0.04, -0.06, -0.05], kneeR: [0.04, 0, 0], ankleR: [-0.06, 0, 0.04],
      },
    },
    walking: {
      label: ["行走", "Walking"],
      joints: {
        hips: [0.04, 0.14, 0.02], spine: [0.06, -0.08, -0.02], chest: [0.04, -0.18, -0.02],
        neck: [-0.05, 0.08, 0], head: [-0.05, 0.06, 0],
        shoulderL: [0.36, 0.05, 0.10], elbowL: [-0.36, 0, 0],
        shoulderR: [-0.44, -0.05, -0.10], elbowR: [-0.56, 0, 0],
        hipL: [-0.46, 0.05, 0.04], kneeL: [0.18, 0, 0], ankleL: [-0.12, 0, 0],
        hipR: [0.34, -0.05, -0.04], kneeR: [0.34, 0, 0], ankleR: [0.24, 0, 0], toeR: [-0.32, 0, 0],
      },
    },
    running: {
      label: ["奔跑", "Running"],
      joints: {
        hips: [0.22, 0.18, -0.04], spine: [0.16, -0.12, 0.03], chest: [0.10, -0.26, 0.03],
        neck: [-0.16, 0.12, 0], head: [-0.22, 0.10, 0],
        shoulderL: [0.76, 0.12, 0.18], elbowL: [-1.55, 0, 0],
        shoulderR: [-0.96, -0.14, -0.16], elbowR: [-1.68, 0, 0],
        hipL: [-1.12, 0.06, 0.06], kneeL: [1.22, 0, 0], ankleL: [0.22, 0, 0],
        hipR: [0.62, -0.06, -0.06], kneeR: [0.95, 0, 0], ankleR: [0.52, 0, 0], toeR: [-0.45, 0, 0],
      },
    },
    sitting: {
      label: ["坐姿", "Sitting"],
      joints: {
        hips: [0.06, 0, 0], spine: [0.08, 0, 0], chest: [0.04, 0, 0],
        neck: [-0.05, 0, 0], head: [-0.06, 0.05, 0],
        shoulderL: [-0.38, -0.12, 0.16], elbowL: [-0.82, 0, 0], wristL: [0.15, 0, 0],
        shoulderR: [-0.38, 0.12, -0.16], elbowR: [-0.82, 0, 0], wristR: [0.15, 0, 0],
        hipL: [-1.52, 0.08, 0.10], kneeL: [1.52, 0, 0], ankleL: [0.0, 0, 0],
        hipR: [-1.52, -0.08, -0.10], kneeR: [1.52, 0, 0], ankleR: [0.0, 0, 0],
      },
    },
    kneeling: {
      label: ["跪姿", "Kneeling"],
      joints: {
        hips: [0.08, -0.10, 0], spine: [0.06, 0.06, 0], chest: [0.04, 0.08, 0],
        neck: [-0.08, -0.04, 0], head: [-0.06, -0.04, 0],
        shoulderL: [-0.46, -0.15, 0.16], elbowL: [-0.88, 0, 0],
        shoulderR: [-0.18, 0.10, -0.16], elbowR: [-0.46, 0, 0],
        hipL: [-1.45, 0.08, 0.12], kneeL: [1.48, 0, 0], ankleL: [-0.06, 0, 0],
        hipR: [0.06, -0.06, -0.08], kneeR: [1.62, 0, 0], ankleR: [0.68, 0, 0], toeR: [-0.55, 0, 0],
      },
    },
    jumping: {
      label: ["跳躍", "Jumping"],
      lift: 0.28,
      joints: {
        hips: [-0.10, 0.05, 0], spine: [-0.14, 0, 0], chest: [-0.12, -0.05, 0],
        neck: [-0.12, 0, 0], head: [-0.14, 0, 0],
        shoulderL: [-2.35, -0.12, 0.48], elbowL: [-0.46, 0, 0],
        shoulderR: [-2.35, 0.12, -0.48], elbowR: [-0.46, 0, 0],
        hipL: [-0.96, 0.10, 0.22], kneeL: [1.58, 0, 0], ankleL: [0.55, 0, 0],
        hipR: [-0.66, -0.10, -0.20], kneeR: [1.35, 0, 0], ankleR: [0.55, 0, 0],
      },
    },
    leaning: {
      label: ["斜倚", "Leaning"],
      joints: {
        hips: [0.02, -0.12, 0.16], spine: [-0.02, 0.08, -0.16], chest: [0, 0.10, -0.12],
        neck: [0.02, 0.06, 0.08], head: [0.04, 0.10, 0.10],
        shoulderL: [0.16, -0.35, 0.65], elbowL: [-1.46, 0, 0], wristL: [0, 0, -0.3],
        shoulderR: [-0.08, -0.05, -0.18], elbowR: [-0.26, 0, 0],
        hipL: [-0.05, 0.08, -0.16], kneeL: [0.06, 0, 0], ankleL: [0, 0, 0.08],
        hipR: [-0.20, -0.12, -0.24], kneeR: [0.30, 0, 0], ankleR: [0.12, 0, 0.06],
      },
    },
    armsCrossed: {
      label: ["雙手抱胸", "Arms Crossed"],
      joints: {
        hips: [-0.02, 0.14, -0.03], spine: [-0.03, -0.06, 0.03], chest: [-0.06, -0.12, 0.02],
        neck: [0.04, 0.02, 0], head: [0.03, -0.04, -0.04],
        shoulderL: [-0.72, -0.82, 0.24], elbowL: [-1.68, 0, 0], wristL: [0.15, 0, 0],
        shoulderR: [-0.84, 0.86, -0.24], elbowR: [-1.74, 0, 0], wristR: [0.15, 0, 0],
        hipL: [-0.04, 0.12, 0.12], kneeL: [0.04, 0, 0],
        hipR: [0.02, -0.12, -0.12], kneeR: [0.04, 0, 0],
      },
    },
    pointing: {
      label: ["指向", "Pointing"],
      joints: {
        hips: [0.02, -0.26, 0], spine: [0.02, 0.12, 0], chest: [0.04, 0.24, 0],
        neck: [0, 0.08, 0], head: [-0.04, 0.14, 0],
        shoulderR: [-1.52, -0.10, -0.12], elbowR: [-0.10, 0, 0], wristR: [0.05, 0, 0],
        shoulderL: [0.16, -0.26, 0.45], elbowL: [-1.18, 0, 0],
        hipL: [-0.16, 0.12, 0.12], kneeL: [0.18, 0, 0], ankleL: [-0.04, 0, 0],
        hipR: [0.18, -0.14, -0.14], kneeR: [0.10, 0, 0], ankleR: [-0.12, 0, 0],
      },
    },
    lying: {
      label: ["躺臥", "Lying"],
      joints: {
        hips: [-1.52, 0.06, 0.06], spine: [0.06, 0, -0.04], chest: [0.08, -0.05, -0.04],
        neck: [0.16, 0.10, 0], head: [0.12, 0.26, -0.06],
        shoulderL: [0.10, 0.12, 0.52], elbowL: [-0.36, 0, 0],
        shoulderR: [-0.16, -0.18, -0.35], elbowR: [-0.86, 0, 0],
        hipL: [-0.76, 0.10, 0.12], kneeL: [1.46, 0, 0], ankleL: [0.22, 0, 0],
        hipR: [-0.12, -0.08, -0.16], kneeR: [0.24, 0, 0], ankleR: [0.35, 0, 0],
      },
    },
    reachingUp: {
      label: ["向上伸展", "Reaching Up"],
      joints: {
        hips: [-0.08, -0.08, -0.04], spine: [-0.12, 0.06, 0.05], chest: [-0.14, 0.08, 0.06],
        neck: [-0.24, 0, 0], head: [-0.34, 0.05, -0.04],
        shoulderR: [-2.65, 0.10, -0.22], elbowR: [-0.12, 0, 0], wristR: [-0.15, 0, 0],
        shoulderL: [-2.12, -0.10, 0.36], elbowL: [-0.38, 0, 0],
        hipL: [-0.16, 0.06, 0.08], kneeL: [0.14, 0, 0], ankleL: [0.35, 0, 0], toeL: [-0.30, 0, 0],
        hipR: [0.14, -0.06, -0.08], kneeR: [0.08, 0, 0], ankleR: [0.45, 0, 0], toeR: [-0.35, 0, 0],
      },
    },
    fightingStance: {
      label: ["格鬥架勢", "Fighting Stance"],
      joints: {
        hips: [0.12, 0.64, -0.04], spine: [0.12, -0.18, 0.04], chest: [0.10, -0.24, 0.04],
        neck: [-0.06, -0.10, 0], head: [-0.10, -0.24, 0.04],
        hipL: [-0.68, 0.18, 0.28], kneeL: [0.85, 0, 0], ankleL: [-0.18, 0, 0],
        hipR: [0.22, -0.24, -0.32], kneeR: [0.58, 0, 0], ankleR: [-0.14, 0, 0],
        shoulderL: [-1.15, -0.35, 0.26], elbowL: [-1.75, 0, 0], wristL: [0.1, 0, 0],
        shoulderR: [-0.95, 0.45, -0.28], elbowR: [-1.95, 0, 0], wristR: [0.1, 0, 0],
      },
    },
  };
  const POSE_NAMES = Object.keys(POSE_DEFS);

  function applyPose(poseName, bodyInput) {
    const def = POSE_DEFS[poseName] || POSE_DEFS.standing;
    const joints = makeZeroJoints();
    for (const k of Object.keys(def.joints)) {
      joints[k] = clampJointAngles(k, def.joints[k]);
    }
    const hipOffset = computePoseGroundOffset(bodyInput || DEFAULT_BODY, joints, def.lift || 0);
    return { joints, hipOffset, pose: POSE_DEFS[poseName] ? poseName : "standing" };
  }

  // Analytical two-bone IK with pole vector so knees and elbows bend cleanly.
  function solveTwoBoneIK(rootPos, len1, len2, targetPos, poleDir) {
    const diff = sub3(targetPos, rootPos);
    const dist = len3(diff);
    const maxReach = len1 + len2;
    const minReach = Math.abs(len1 - len2);

    let dir = dist > 1e-8 ? scale3(diff, 1 / dist) : [0, -1, 0];
    let proj = sub3(poleDir || [0, 0, 1], scale3(dir, dot3(poleDir || [0, 0, 1], dir)));
    if (len3(proj) < 1e-5) {
      const fb = Math.abs(dir[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1];
      proj = cross3(dir, fb);
    }
    const bendDir = norm3(proj);

    if (dist >= maxReach - 1e-7) {
      return {
        midPos: add3(rootPos, scale3(dir, len1)),
        endPos: add3(rootPos, scale3(dir, maxReach)),
        bendDir,
        reachable: false,
        distance: dist,
      };
    }

    const d = Math.max(dist, minReach + 1e-5);
    const cosA = clamp((len1 * len1 + d * d - len2 * len2) / (2 * len1 * d), -1, 1);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    const midPos = add3(
      add3(rootPos, scale3(dir, len1 * cosA)),
      scale3(bendDir, len1 * sinA)
    );
    const endPos = dist <= minReach + 1e-5
      ? add3(rootPos, scale3(dir, d))
      : [targetPos[0], targetPos[1], targetPos[2]];

    return {
      midPos,
      endPos,
      bendDir,
      reachable: dist >= minReach,
      distance: dist,
    };
  }

  // Pick between the two equivalent YXZ Euler representations to avoid gimbal-flip limit clipping.
  function chooseBestEuler(mat, jointName, prevRot) {
    const e1 = m4ToEulerYXZ(mat);
    const e2 = [wrapPi(PI - e1[0]), wrapPi(e1[1] + PI), wrapPi(e1[2] + PI)];
    const def = JOINT_DEFS[jointName];
    const score = (e) => {
      let viol = 0, dist = 0;
      for (let i = 0; i < 3; i++) {
        let a = e[i];
        // Unwrap +-2pi toward the joint's limit center.
        const mid = (def.min[i] + def.max[i]) * 0.5;
        while (a - mid > PI) a -= TAU;
        while (a - mid < -PI) a += TAU;
        e[i] = a;
        if (a < def.min[i]) viol += (def.min[i] - a) * (def.min[i] - a);
        else if (a > def.max[i]) viol += (a - def.max[i]) * (a - def.max[i]);
        if (prevRot) dist += (a - prevRot[i]) * (a - prevRot[i]);
      }
      return viol * 100 + dist * 0.01;
    };
    const chosen = score(e2) < score(e1) ? e2 : e1;
    return clampJointAngles(jointName, chosen);
  }

  function solveFigureIK(bodyInput, joints, rootMat, limb, targetWorld, hipOffset = [0, 0, 0], useLimits = true) {
    const chain = IK_CHAINS[limb];
    if (!chain) return joints;
    const next = {};
    for (const k of JOINT_ORDER) next[k] = joints[k] ? [...joints[k]] : [0, 0, 0];

    const root = rootMat || m4Identity();
    const invRoot = m4Invert(root) || m4Identity();
    // Solve in unscaled figure local space so item transforms do not skew bone lengths.
    const targetLocal = m4TransformPoint(invRoot, targetWorld);
    const skel = computeSkeleton(bodyInput, next, m4Identity(), hipOffset);
    const L = skel.layout;
    const len1 = limb.startsWith("arm") ? L.upperArmLen : L.thighLen;
    const len2 = limb.startsWith("arm") ? L.forearmLen : L.shinLen;

    const pMat = skel.worldMat[chain.parent];
    const rootPos = skel.worldPos[chain.j1];
    const poleLocal = norm3(m4TransformDir(pMat, chain.poleLocal));
    const ik = solveTwoBoneIK(rootPos, len1, len2, targetLocal, poleLocal);

    const invP = m4Invert(pMat) || m4Identity();
    const u1 = norm3(m4TransformDir(invP, sub3(ik.midPos, rootPos)));
    const u2 = norm3(m4TransformDir(invP, sub3(ik.endPos, ik.midPos)));
    const pBend = norm3(m4TransformDir(invP, ik.bendDir));

    const colY = scale3(u1, -1);
    const rawZ = scale3(pBend, chain.hingeSign);
    let colZ = sub3(rawZ, scale3(colY, dot3(rawZ, colY)));
    if (len3(colZ) < 1e-5) {
      colZ = cross3(colY, Math.abs(colY[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1]);
    }
    colZ = norm3(colZ);
    const colX = norm3(cross3(colY, colZ));

    const rotMat = new Float32Array(16);
    rotMat[0] = colX[0]; rotMat[1] = colX[1]; rotMat[2] = colX[2];
    rotMat[4] = colY[0]; rotMat[5] = colY[1]; rotMat[6] = colY[2];
    rotMat[8] = colZ[0]; rotMat[9] = colZ[1]; rotMat[10] = colZ[2];
    rotMat[15] = 1;

    const bendAngle = Math.acos(clamp(dot3(u1, u2), -1, 1));
    if (useLimits) {
      next[chain.j1] = chooseBestEuler(rotMat, chain.j1, next[chain.j1]);
      next[chain.j2] = clampJointAngles(chain.j2, [chain.hingeSign * bendAngle, 0, 0]);
    } else {
      next[chain.j1] = m4ToEulerYXZ(rotMat);
      next[chain.j2] = [chain.hingeSign * bendAngle, 0, 0];
    }
    return next;
  }

  // --- Pure scene state (items, camera, light, undo/redo, JSON save/load) ---

  const KIND_LABELS = {
    box: ["方塊", "Box"],
    sphere: ["球體", "Sphere"],
    cylinder: ["圓柱", "Cylinder"],
    cone: ["圓錐", "Cone"],
    pyramid: ["金字塔", "Pyramid"],
    torus: ["圓環", "Torus"],
    plane: ["平面", "Plane"],
    stairs: ["階梯", "Stairs"],
    room: ["房間", "Room"],
    head: ["頭部切面", "Head"],
    figure: ["人偶", "Figure"],
  };
  const KINDS = Object.keys(KIND_LABELS);
  // An object made of primitives (from the library): it comes with its parts, so it is no kind to choose.
  KIND_LABELS.model = ["立體物件", "Object"];

  function cleanParts(list) {
    const n3 = (v, d) => [0, 1, 2].map((i) => (Number.isFinite(v && v[i]) ? v[i] : d));
    return (Array.isArray(list) ? list : []).slice(0, 200).filter((q) => q && KINDS.includes(q.k) && q.k !== "figure").map((q) => ({ k: q.k, p: n3(q.p, 0), s: n3(q.s, 1), r: n3(q.r, 0), c: clamp(Math.round(q.c) || 0, 0, 3) }));
  }

  /// The parts of an object as one mesh for each shade.
  function modelMeshes(parts) {
    const out = [];
    for (let c = 0; c < 4; c++) {
      const P = [], N = [], I = [];
      for (const q of parts.filter((x) => x.c === c)) {
        const m = buildMesh(q.k, {}), b = m.bounds, base = P.length / 3, e = [0, 1, 2].map((i) => b.max[i] - b.min[i] || 1), mid = [0, 1, 2].map((i) => (b.max[i] + b.min[i]) / 2), R = m4TRS(q.p, q.r, [1, 1, 1]), k = [0, 1, 2].map((i) => q.s[i] / e[i]);
        for (let i = 0; i < m.positions.length; i += 3) {
          const v = m4TransformPoint(R, [(m.positions[i] - mid[0]) * k[0], (m.positions[i + 1] - mid[1]) * k[1], (m.positions[i + 2] - mid[2]) * k[2]]); P.push(v[0], v[1], v[2]);
          const n = [m.normals[i] / k[0], m.normals[i + 1] / k[1], m.normals[i + 2] / k[2]], x = R[0] * n[0] + R[4] * n[1] + R[8] * n[2], y = R[1] * n[0] + R[5] * n[1] + R[9] * n[2], z = R[2] * n[0] + R[6] * n[1] + R[10] * n[2], l = Math.hypot(x, y, z) || 1; N.push(x / l, y / l, z / l);
        }
        for (const i of m.indices) I.push(base + i);
      }
      if (I.length && P.length / 3 < 65536) { const n = new Float32Array(N); out.push({ shade: [1, 0.8, 0.52, 0.66][c], mesh: { positions: new Float32Array(P), normals: n, smoothNormals: n, indices: new Uint16Array(I) } }); }
    }
    return out;
  }

  function normalizeColor(c, fallback) {
    if (Array.isArray(c) && c.length >= 3) {
      return [
        clamp(Math.round(c[0]), 0, 255),
        clamp(Math.round(c[1]), 0, 255),
        clamp(Math.round(c[2]), 0, 255),
        c.length >= 4 ? clamp(Math.round(c[3]), 0, 255) : 255,
      ];
    }
    if (typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c)) {
      return [
        parseInt(c.slice(1, 3), 16),
        parseInt(c.slice(3, 5), 16),
        parseInt(c.slice(5, 7), 16),
        255,
      ];
    }
    return [...fallback];
  }

  function createSceneState(opts = {}) {
    const T = typeof opts.T === "function" ? opts.T : defaultT;
    let nextId = 1;
    const items = [];
    let selectedId = null;
    let selectedJoint = null;
    const undoStack = [];
    const redoStack = [];
    const MAX_HISTORY = 60;
    const onDirty = typeof opts.onDirty === "function" ? opts.onDirty : () => {};

    const cameraState = {
      target: [0, 0.85, 0],
      yaw: 0.45,
      pitch: 0.22,
      roll: 0,
      distance: 4.2,
      lens: 50,
      near: 0.05,
      far: 200,
    };

    const lightState = {
      dir: norm3([0.55, 0.72, 0.42]),
      steps: 0,
      shadow: true,
      outline: true,
      outlineWidth: 1.0,
      grid: true,
      horizon: true,
      ambient: 0.32,
    };

    function snapshotData() {
      return {
        v: 1,
        nextId,
        selectedId,
        selectedJoint,
        camera: {
          target: [...cameraState.target],
          yaw: cameraState.yaw,
          pitch: cameraState.pitch,
          roll: cameraState.roll,
          distance: cameraState.distance,
          lens: cameraState.lens,
        },
        light: {
          dir: [...lightState.dir],
          steps: lightState.steps,
          shadow: !!lightState.shadow,
          outline: !!lightState.outline,
          outlineWidth: lightState.outlineWidth,
          grid: !!lightState.grid,
          horizon: !!lightState.horizon,
          ambient: lightState.ambient,
        },
        items: items.map((it) => {
          const out = {
            id: it.id,
            kind: it.kind,
            position: [...it.position],
            rotation: [...it.rotation],
            scale: [...it.scale],
            color: [...it.color],
            round: it.round,
          };
          if (it.kind === "model") { out.parts = it.parts; out.name = it.name; }
          if (it.kind === "figure") {
            out.body = { ...it.body };
            out.pose = it.pose;
            out.hipOffset = [...it.hipOffset];
            out.joints = {};
            for (const k of JOINT_ORDER) out.joints[k] = [...it.joints[k]];
          }
          return out;
        }),
      };
    }

    function pushUndo(beforeJson) {
      const snap = beforeJson || JSON.stringify(snapshotData());
      undoStack.push(snap);
      if (undoStack.length > MAX_HISTORY) undoStack.shift();
      redoStack.length = 0;
    }

    function applySnapshot(data) {
      if (!data || typeof data !== "object") return;
      items.length = 0;
      const list = Array.isArray(data.items) ? data.items : [];
      let maxNum = 0;
      for (const raw of list) {
        if (!raw || !KIND_LABELS[raw.kind]) continue;
        const id = String(raw.id || `item_${nextId++}`);
        const m = /^item_(\d+)$/.exec(id);
        if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
        const defColor = raw.kind === "figure" ? [196, 203, 212, 255] : [208, 210, 214, 255];
        const it = {
          id,
          kind: raw.kind,
          name: T(KIND_LABELS[raw.kind][0], KIND_LABELS[raw.kind][1]),
          position: Array.isArray(raw.position) ? [raw.position[0] || 0, raw.position[1] || 0, raw.position[2] || 0] : [0, 0, 0],
          rotation: Array.isArray(raw.rotation) ? [raw.rotation[0] || 0, raw.rotation[1] || 0, raw.rotation[2] || 0] : [0, 0, 0],
          scale: Array.isArray(raw.scale) ? [raw.scale[0] || 1, raw.scale[1] || 1, raw.scale[2] || 1] : [1, 1, 1],
          color: normalizeColor(raw.color, defColor),
          round: clamp(Number(raw.round) || 0, 0, 1),
        };
        if (it.kind === "model") { it.parts = cleanParts(raw.parts); if (raw.name) it.name = raw.name; }
        if (it.kind === "figure") {
          it.body = sanitizeBody(raw.body);
          it.pose = typeof raw.pose === "string" ? raw.pose : "standing";
          it.joints = makeZeroJoints();
          if (raw.joints && typeof raw.joints === "object") {
            for (const k of JOINT_ORDER) {
              if (Array.isArray(raw.joints[k])) it.joints[k] = clampJointAngles(k, raw.joints[k]);
            }
          } else {
            const p = applyPose(it.pose, it.body);
            it.joints = p.joints;
          }
          it.hipOffset = Array.isArray(raw.hipOffset)
            ? [raw.hipOffset[0] || 0, raw.hipOffset[1] || 0, raw.hipOffset[2] || 0]
            : computePoseGroundOffset(it.body, it.joints, 0);
        }
        items.push(it);
      }
      nextId = Math.max(Number(data.nextId) || 1, maxNum + 1);
      selectedId = items.some((x) => x.id === data.selectedId) ? data.selectedId : null;
      selectedJoint = selectedId && JOINT_DEFS[data.selectedJoint] ? data.selectedJoint : null;

      if (data.camera) {
        const c = data.camera;
        if (Array.isArray(c.target)) cameraState.target = [c.target[0] || 0, c.target[1] || 0, c.target[2] || 0];
        if (Number.isFinite(c.yaw)) cameraState.yaw = c.yaw;
        if (Number.isFinite(c.pitch)) cameraState.pitch = clamp(c.pitch, -1.52, 1.52);
        if (Number.isFinite(c.roll)) cameraState.roll = c.roll;
        if (Number.isFinite(c.distance)) cameraState.distance = clamp(c.distance, 0.4, 50);
        if (Number.isFinite(c.lens)) cameraState.lens = clamp(c.lens, 15, 120);
      }
      if (data.light) {
        const l = data.light;
        if (Array.isArray(l.dir)) lightState.dir = norm3(l.dir);
        if (Number.isFinite(l.steps)) lightState.steps = clamp(Math.round(l.steps), 0, 4);
        if (typeof l.shadow === "boolean") lightState.shadow = l.shadow;
        if (typeof l.outline === "boolean") lightState.outline = l.outline;
        if (Number.isFinite(l.outlineWidth)) lightState.outlineWidth = clamp(l.outlineWidth, 0.2, 4);
        if (typeof l.grid === "boolean") lightState.grid = l.grid;
        if (typeof l.horizon === "boolean") lightState.horizon = l.horizon;
        if (Number.isFinite(l.ambient)) lightState.ambient = clamp(l.ambient, 0.05, 0.85);
      }
      onDirty();
    }

    function getItem(idOrObj) {
      if (!idOrObj) return null;
      const id = typeof idOrObj === "string" ? idOrObj : idOrObj.id;
      return items.find((it) => it.id === id) || null;
    }

    function add(kind, itemOpts = {}) {
      if (!KIND_LABELS[kind]) throw new Error(`Unknown kind: ${kind}`);
      pushUndo();
      const id = `item_${nextId++}`;
      const defColor = kind === "figure" ? [196, 203, 212, 255] : [208, 210, 214, 255];
      const it = {
        id,
        kind,
        name: T(KIND_LABELS[kind][0], KIND_LABELS[kind][1]),
        position: Array.isArray(itemOpts.position) ? [...itemOpts.position] : [0, 0, 0],
        rotation: Array.isArray(itemOpts.rotation) ? [...itemOpts.rotation] : [0, 0, 0],
        scale: Array.isArray(itemOpts.scale) ? [...itemOpts.scale] : [1, 1, 1],
        color: normalizeColor(itemOpts.color, defColor),
        round: clamp(Number(itemOpts.round) || 0, 0, 1),
      };
      if (kind === "figure") {
        it.body = sanitizeBody(itemOpts.body);
        const posed = applyPose(itemOpts.pose || "standing", it.body);
        it.pose = posed.pose;
        it.joints = posed.joints;
        it.hipOffset = posed.hipOffset;
      }
      if (kind === "model") { it.parts = cleanParts(itemOpts.parts); if (itemOpts.name) it.name = itemOpts.name; }
      items.push(it);
      selectedId = id;
      selectedJoint = null;
      onDirty();
      return it;
    }

    function remove(idOrObj) {
      const target = getItem(idOrObj);
      if (!target) return false;
      pushUndo();
      const idx = items.indexOf(target);
      items.splice(idx, 1);
      if (selectedId === target.id) {
        selectedId = null;
        selectedJoint = null;
      }
      onDirty();
      return true;
    }

    function select(idOrNull, jointName = null) {
      if (!idOrNull) {
        selectedId = null;
        selectedJoint = null;
      } else {
        const it = getItem(idOrNull);
        selectedId = it ? it.id : null;
        selectedJoint = it && it.kind === "figure" && jointName && JOINT_DEFS[jointName] ? jointName : null;
      }
      onDirty();
      return selectedId;
    }

    function setPose(idOrObj, poseName) {
      const it = getItem(idOrObj);
      if (!it || it.kind !== "figure") return false;
      pushUndo();
      const posed = applyPose(poseName, it.body);
      it.pose = posed.pose;
      it.joints = posed.joints;
      it.hipOffset = posed.hipOffset;
      onDirty();
      return true;
    }

    function setBody(idOrObj, partial) {
      const it = getItem(idOrObj);
      if (!it || it.kind !== "figure") return false;
      pushUndo();
      it.body = sanitizeBody({ ...it.body, ...partial });
      const lift = POSE_DEFS[it.pose] && POSE_DEFS[it.pose].lift ? POSE_DEFS[it.pose].lift : 0;
      it.hipOffset = computePoseGroundOffset(it.body, it.joints, lift);
      onDirty();
      return true;
    }

    function setJoint(idOrObj, jointName, rot) {
      const it = getItem(idOrObj);
      if (!it || it.kind !== "figure" || !JOINT_DEFS[jointName]) return false;
      pushUndo();
      it.joints[jointName] = clampJointAngles(jointName, rot);
      it.pose = "custom";
      onDirty();
      return true;
    }

    function updateItem(idOrObj, patch) {
      const it = getItem(idOrObj);
      if (!it || !patch) return false;
      pushUndo();
      if (Array.isArray(patch.position)) it.position = [...patch.position];
      if (Array.isArray(patch.rotation)) it.rotation = [...patch.rotation];
      if (Array.isArray(patch.scale)) it.scale = [...patch.scale];
      if (patch.color) it.color = normalizeColor(patch.color, it.color);
      if (Number.isFinite(patch.round)) it.round = clamp(patch.round, 0, 1);
      if (it.kind === "figure" && patch.body) {
        it.body = sanitizeBody({ ...it.body, ...patch.body });
        it.hipOffset = computePoseGroundOffset(it.body, it.joints, 0);
      }
      if (it.kind === "figure" && patch.pose && POSE_DEFS[patch.pose]) {
        const posed = applyPose(patch.pose, it.body);
        it.pose = posed.pose;
        it.joints = posed.joints;
        it.hipOffset = posed.hipOffset;
      }
      onDirty();
      return true;
    }

    function save() {
      return JSON.stringify(snapshotData(), (k, v) => (typeof v === "number" ? +v.toFixed(6) : v));
    }

    function load(json) {
      const data = typeof json === "string" ? JSON.parse(json) : json;
      pushUndo();
      applySnapshot(data);
    }

    function undo() {
      if (!undoStack.length) return false;
      redoStack.push(JSON.stringify(snapshotData()));
      applySnapshot(JSON.parse(undoStack.pop()));
      return true;
    }

    function redo() {
      if (!redoStack.length) return false;
      undoStack.push(JSON.stringify(snapshotData()));
      applySnapshot(JSON.parse(redoStack.pop()));
      return true;
    }

    function getItemBoundsWorld(it) {
      const m = m4TRS(it.position, it.rotation, it.scale);
      if (it.kind === "figure") {
        const h = it.body.height * Math.max(it.scale[1], 0.1);
        const r = h * 0.35;
        return {
          center: [it.position[0], it.position[1] + h * 0.5, it.position[2]],
          radius: Math.max(h * 0.55, r),
        };
      }
      const mesh = buildMesh(it.kind, { round: it.round });
      const b = mesh.bounds;
      const cLocal = [
        (b.min[0] + b.max[0]) * 0.5,
        (b.min[1] + b.max[1]) * 0.5,
        (b.min[2] + b.max[2]) * 0.5,
      ];
      const center = m4TransformPoint(m, cLocal);
      const ext = [
        (b.max[0] - b.min[0]) * 0.5 * Math.abs(it.scale[0]),
        (b.max[1] - b.min[1]) * 0.5 * Math.abs(it.scale[1]),
        (b.max[2] - b.min[2]) * 0.5 * Math.abs(it.scale[2]),
      ];
      return { center, radius: Math.max(len3(ext), 0.35) };
    }

    function cameraEye() {
      const cp = Math.cos(cameraState.pitch);
      return [
        cameraState.target[0] + cameraState.distance * cp * Math.sin(cameraState.yaw),
        cameraState.target[1] + cameraState.distance * Math.sin(cameraState.pitch),
        cameraState.target[2] + cameraState.distance * cp * Math.cos(cameraState.yaw),
      ];
    }

    function cameraMatrices(aspect) {
      const eye = cameraEye();
      const viewBase = m4LookAt(eye, cameraState.target, [0, 1, 0]);
      const view = Math.abs(cameraState.roll) > 1e-6
        ? m4Mul(m4RotateZ(cameraState.roll), viewBase)
        : viewBase;
      const fovy = lensToFov(cameraState.lens);
      const proj = m4Perspective(fovy, aspect, cameraState.near, cameraState.far);
      const vp = m4Mul(proj, view);
      const invVP = m4Invert(vp) || m4Identity();
      return { eye, view, proj, vp, invVP, fovy };
    }

    const camera = {
      get target() { return cameraState.target; },
      set target(v) { if (Array.isArray(v)) { cameraState.target = [v[0] || 0, v[1] || 0, v[2] || 0]; onDirty(); } },
      get yaw() { return cameraState.yaw; },
      set yaw(v) { if (Number.isFinite(v)) { cameraState.yaw = v; onDirty(); } },
      get pitch() { return cameraState.pitch; },
      set pitch(v) { if (Number.isFinite(v)) { cameraState.pitch = clamp(v, -1.52, 1.52); onDirty(); } },
      get roll() { return cameraState.roll; },
      set roll(v) { if (Number.isFinite(v)) { cameraState.roll = v; onDirty(); } },
      get tilt() { return cameraState.roll; },
      set tilt(v) { if (Number.isFinite(v)) { cameraState.roll = v; onDirty(); } },
      get distance() { return cameraState.distance; },
      set distance(v) { if (Number.isFinite(v)) { cameraState.distance = clamp(v, 0.4, 50); onDirty(); } },
      get lens() { return cameraState.lens; },
      set lens(v) { if (Number.isFinite(v)) { cameraState.lens = clamp(v, 15, 120); onDirty(); } },
      get fov() { return lensToFov(cameraState.lens); },
      setLens(mm) { cameraState.lens = clamp(mm, 15, 120); onDirty(); },
      setTilt(rad) { cameraState.roll = rad; onDirty(); },
      view(name) {
        cameraState.roll = 0;
        if (name === "front") { cameraState.yaw = 0; cameraState.pitch = 0.02; }
        else if (name === "back") { cameraState.yaw = PI; cameraState.pitch = 0.02; }
        else if (name === "side" || name === "right") { cameraState.yaw = PI * 0.5; cameraState.pitch = 0.02; }
        else if (name === "left") { cameraState.yaw = -PI * 0.5; cameraState.pitch = 0.02; }
        else if (name === "top") { cameraState.yaw = 0; cameraState.pitch = 1.50; }
        else { cameraState.yaw = 0.45; cameraState.pitch = 0.22; }
        onDirty();
      },
      frame(targetItem) {
        const it = targetItem ? getItem(targetItem) : getItem(selectedId);
        let center = [0, 0.85, 0], radius = 1.0;
        if (it) {
          const b = getItemBoundsWorld(it);
          center = b.center; radius = b.radius;
        } else if (items.length > 0) {
          let sx = 0, sy = 0, sz = 0;
          const bs = items.map(getItemBoundsWorld);
          for (const b of bs) { sx += b.center[0]; sy += b.center[1]; sz += b.center[2]; }
          center = [sx / bs.length, sy / bs.length, sz / bs.length];
          radius = 0.5;
          for (const b of bs) radius = Math.max(radius, dist3(center, b.center) + b.radius);
        }
        const halfFov = lensToFov(cameraState.lens) * 0.5;
        cameraState.target = center;
        cameraState.distance = clamp((radius * 1.45) / Math.sin(halfFov), 0.6, 40);
        onDirty();
      },
      eye: cameraEye,
      matrices: cameraMatrices,
    };

    const light = {
      get dir() { return lightState.dir; },
      set dir(v) { if (Array.isArray(v)) { lightState.dir = norm3(v); onDirty(); } },
      get steps() { return lightState.steps; },
      set steps(v) { if (Number.isFinite(v)) { lightState.steps = clamp(Math.round(v), 0, 4); onDirty(); } },
      get shadow() { return lightState.shadow; },
      set shadow(v) { lightState.shadow = !!v; onDirty(); },
      get outline() { return lightState.outline; },
      set outline(v) { lightState.outline = !!v; onDirty(); },
      get outlineWidth() { return lightState.outlineWidth; },
      set outlineWidth(v) { if (Number.isFinite(v)) { lightState.outlineWidth = clamp(v, 0.2, 4); onDirty(); } },
      get grid() { return lightState.grid; },
      set grid(v) { lightState.grid = !!v; onDirty(); },
      get horizon() { return lightState.horizon; },
      set horizon(v) { lightState.horizon = !!v; onDirty(); },
      get ambient() { return lightState.ambient; },
      set ambient(v) { if (Number.isFinite(v)) { lightState.ambient = clamp(v, 0.05, 0.85); onDirty(); } },
      setDirection(x, y, z) { lightState.dir = norm3([x, y, z]); onDirty(); },
      setSteps(n) { lightState.steps = clamp(Math.round(n), 0, 4); onDirty(); },
    };

    return {
      items,
      camera,
      light,
      add,
      remove,
      select,
      setPose,
      setBody,
      setJoint,
      update: updateItem,
      save,
      load,
      undo,
      redo,
      getItem,
      getItemBoundsWorld,
      pushUndo,
      snapshotData,
      get selectedId() { return selectedId; },
      get selectedJoint() { return selectedJoint; },
    };
  }

  // --- WebGL 1 shaders & renderer ---

  const SHADED_VS = `
    attribute vec3 aPos;
    attribute vec3 aNorm;
    uniform mat4 uVP;
    uniform mat4 uModel;
    uniform mat3 uNormMat;
    varying vec3 vNorm;
    varying vec3 vWorldPos;
    void main() {
      vec4 wp = uModel * vec4(aPos, 1.0);
      vWorldPos = wp.xyz;
      vNorm = normalize(uNormMat * aNorm);
      gl_Position = uVP * wp;
    }
  `;

  const SHADED_FS = `
    precision mediump float;
    uniform vec4 uColor;
    uniform vec3 uLightDir;
    uniform vec3 uCamPos;
    uniform float uSteps;
    uniform float uAmbient;
    uniform float uUnlit;
    uniform float uSelected;
    varying vec3 vNorm;
    varying vec3 vWorldPos;
    void main() {
      if (uUnlit > 0.5) {
        gl_FragColor = uColor;
        return;
      }
      vec3 n = normalize(vNorm);
      float ndl = dot(n, normalize(uLightDir));
      float lit = ndl * 0.5 + 0.5;
      float shade;
      if (uSteps < 0.5) {
        shade = mix(uAmbient, 1.0, smoothstep(0.05, 0.95, lit));
      } else {
        float s = lit * uSteps;
        float band = floor(s) + smoothstep(0.42, 0.58, fract(s));
        shade = mix(uAmbient, 1.0, clamp(band / uSteps, 0.0, 1.0));
      }
      vec3 col = uColor.rgb * shade;
      if (uSelected > 0.5) {
        vec3 vDir = normalize(uCamPos - vWorldPos);
        float rim = pow(1.0 - max(0.0, dot(n, vDir)), 2.5);
        col = mix(col, vec3(0.32, 0.62, 1.0), rim * 0.35);
      }
      gl_FragColor = vec4(col, uColor.a);
    }
  `;

  const OUTLINE_VS = `
    attribute vec3 aPos;
    attribute vec3 aSmoothNorm;
    uniform mat4 uVP;
    uniform mat4 uModel;
    uniform mat3 uNormMat;
    uniform vec3 uCamPos;
    uniform float uWidth;
    void main() {
      vec3 wp = (uModel * vec4(aPos, 1.0)).xyz;
      vec3 wn = normalize(uNormMat * aSmoothNorm);
      float dist = length(uCamPos - wp);
      wp += wn * (uWidth * max(0.004, dist * 0.0042));
      gl_Position = uVP * vec4(wp, 1.0);
    }
  `;

  const FLAT_FS = `
    precision mediump float;
    uniform vec4 uColor;
    void main() {
      gl_FragColor = uColor;
    }
  `;

  const LINE_VS = `
    attribute vec3 aPos;
    uniform mat4 uVP;
    uniform mat4 uModel;
    void main() {
      gl_Position = uVP * uModel * vec4(aPos, 1.0);
    }
  `;

  const CONTACT_VS = `
    attribute vec3 aPos;
    uniform mat4 uVP;
    uniform mat4 uModel;
    varying vec2 vUv;
    void main() {
      vUv = aPos.xz * 2.0;
      gl_Position = uVP * uModel * vec4(aPos, 1.0);
    }
  `;

  const CONTACT_FS = `
    precision mediump float;
    uniform vec4 uColor;
    varying vec2 vUv;
    void main() {
      float r2 = dot(vUv, vUv);
      float a = exp(-r2 * 3.4) * smoothstep(1.0, 0.25, r2);
      gl_FragColor = vec4(uColor.rgb, uColor.a * a);
    }
  `;

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const msg = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error(`Shader error: ${msg}`);
    }
    return sh;
  }

  function linkProgram(gl, vsSrc, fsSrc) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const msg = gl.getProgramInfoLog(prog);
      gl.deleteProgram(prog);
      throw new Error(`Program link error: ${msg}`);
    }
    return prog;
  }

  // --- Interactive WebGL scene entry point ---

  function open(canvas, opts = {}) {
    if (!canvas || typeof canvas.getContext !== "function") {
      throw new Error("Pose.open requires a canvas element");
    }
    const T = typeof opts.T === "function" ? opts.T : defaultT;
    let dark = !!opts.dark;
    let closed = false;
    let contextLost = false;
    let dirty = true;
    let rafId = 0;

    const prevTouchAction = canvas.style ? canvas.style.touchAction : "";
    if (canvas.style) canvas.style.touchAction = "none";

    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: true,
      depth: true,
      stencil: true,
      premultipliedAlpha: true,
    }) || canvas.getContext("experimental-webgl", { alpha: true, antialias: true, depth: true, stencil: true });
    if (!gl) throw new Error("WebGL 1 context unavailable");

    let progs = null;
    const meshCache = new Map();
    const figureCache = new Map();
    let staticBuffers = null;

    const state = createSceneState({
      T,
      onDirty: () => scheduleRender(),
    });

    function scheduleRender() {
      if (closed || contextLost) return;
      dirty = true;
      if (!rafId && typeof requestAnimationFrame === "function") {
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          if (!closed && !contextLost && dirty) render();
        });
      }
    }

    function uploadMesh(mesh) {
      const posBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);

      const normBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.STATIC_DRAW);

      const smoothBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, smoothBuf);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.smoothNormals, gl.STATIC_DRAW);

      const idxBuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);

      return { mesh, posBuf, normBuf, smoothBuf, idxBuf, count: mesh.indices.length };
    }

    function deleteGpuMesh(g) {
      if (!g) return;
      gl.deleteBuffer(g.posBuf);
      gl.deleteBuffer(g.normBuf);
      gl.deleteBuffer(g.smoothBuf);
      gl.deleteBuffer(g.idxBuf);
    }

    function clearGpuCaches() {
      for (const g of meshCache.values()) deleteGpuMesh(g);
      meshCache.clear();
      for (const fc of figureCache.values()) {
        for (const p of fc.gpuParts) deleteGpuMesh(p.gpu);
      }
      figureCache.clear();
      if (staticBuffers) {
        gl.deleteBuffer(staticBuffers.gridMinor);
        gl.deleteBuffer(staticBuffers.gridMajor);
        gl.deleteBuffer(staticBuffers.axisX);
        gl.deleteBuffer(staticBuffers.axisZ);
        gl.deleteBuffer(staticBuffers.horizon);
        gl.deleteBuffer(staticBuffers.ring);
        gl.deleteBuffer(staticBuffers.contactQuad);
        deleteGpuMesh(staticBuffers.unitSphere);
        staticBuffers = null;
      }
    }

    function initGL() {
      progs = {
        shaded: linkProgram(gl, SHADED_VS, SHADED_FS),
        outline: linkProgram(gl, OUTLINE_VS, FLAT_FS),
        line: linkProgram(gl, LINE_VS, FLAT_FS),
        contact: linkProgram(gl, CONTACT_VS, CONTACT_FS),
      };
      for (const p of Object.values(progs)) {
        p.loc = {
          aPos: gl.getAttribLocation(p, "aPos"),
          aNorm: gl.getAttribLocation(p, "aNorm"),
          aSmoothNorm: gl.getAttribLocation(p, "aSmoothNorm"),
          uVP: gl.getUniformLocation(p, "uVP"),
          uModel: gl.getUniformLocation(p, "uModel"),
          uNormMat: gl.getUniformLocation(p, "uNormMat"),
          uColor: gl.getUniformLocation(p, "uColor"),
          uLightDir: gl.getUniformLocation(p, "uLightDir"),
          uCamPos: gl.getUniformLocation(p, "uCamPos"),
          uSteps: gl.getUniformLocation(p, "uSteps"),
          uAmbient: gl.getUniformLocation(p, "uAmbient"),
          uUnlit: gl.getUniformLocation(p, "uUnlit"),
          uSelected: gl.getUniformLocation(p, "uSelected"),
          uWidth: gl.getUniformLocation(p, "uWidth"),
        };
      }

      const makeLineBuf = (arr) => {
        const b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
        return b;
      };

      const minor = [], major = [];
      const extent = 10;
      for (let i = -extent * 2; i <= extent * 2; i++) {
        if (i === 0) continue;
        const v = i * 0.5;
        const dst = i % 2 === 0 ? major : minor;
        dst.push(-extent, 0, v, extent, 0, v);
        dst.push(v, 0, -extent, v, 0, extent);
      }

      const horizonPts = [];
      const hSegs = 96;
      const hRad = 140;
      for (let i = 0; i < hSegs; i++) {
        const a0 = (i / hSegs) * TAU;
        const a1 = ((i + 1) / hSegs) * TAU;
        horizonPts.push(Math.cos(a0) * hRad, 0, Math.sin(a0) * hRad);
        horizonPts.push(Math.cos(a1) * hRad, 0, Math.sin(a1) * hRad);
      }

      const ringPts = [];
      const rSegs = 64;
      for (let i = 0; i < rSegs; i++) {
        const a0 = (i / rSegs) * TAU;
        const a1 = ((i + 1) / rSegs) * TAU;
        ringPts.push(Math.cos(a0), Math.sin(a0), 0, Math.cos(a1), Math.sin(a1), 0);
      }

      staticBuffers = {
        gridMinor: makeLineBuf(minor),
        gridMinorCount: minor.length / 3,
        gridMajor: makeLineBuf(major),
        gridMajorCount: major.length / 3,
        axisX: makeLineBuf([-extent, 0, 0, extent, 0, 0]),
        axisZ: makeLineBuf([0, 0, -extent, 0, 0, extent]),
        horizon: makeLineBuf(horizonPts),
        horizonCount: horizonPts.length / 3,
        ring: makeLineBuf(ringPts),
        ringCount: ringPts.length / 3,
        contactQuad: makeLineBuf([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5]),
        unitSphere: uploadMesh(makeEllipsoid(1, 1, 1, 16, 12)),
      };
    }

    initGL();

    function getPrimitiveGpu(kind, round) {
      const rKey = Math.round(clamp(round || 0, 0, 1) * 40) / 40;
      const key = `${kind}:${rKey}`;
      let g = meshCache.get(key);
      if (!g) {
        g = uploadMesh(buildMesh(kind, { round: rKey }));
        meshCache.set(key, g);
      }
      return g;
    }

    function getModelGpu(item) {
      let e = figureCache.get(item.id);
      if (!e) { e = { key: "model", gpuParts: modelMeshes(item.parts).map((m) => ({ joint: null, localMat: m4Identity(), gpu: uploadMesh(m.mesh), shade: m.shade })) }; figureCache.set(item.id, e); }
      return e;
    }

    // One closed skin: its vertices follow the pose, so there are no gaps at the joints.
    function getSkin(item) {
      const key = JSON.stringify([item.body, item.joints, item.hipOffset]);
      let e = figureCache.get(item.id);
      if (e && e.key === key) return e;
      const fresh = !e;
      if (fresh) { e = { layout: null, pos: new Float32Array(doll.n * 3), norm: new Float32Array(doll.n * 3) }; figureCache.set(item.id, e); }
      dollPosed(item.body, item.joints, item.hipOffset, e.pos);
      dollNormals(e.pos, e.norm);
      if (fresh) e.gpuParts = [{ joint: null, localMat: m4Identity(), gpu: uploadMesh({ positions: e.pos, normals: e.norm, smoothNormals: e.norm, indices: doll.indices }) }];
      else {
        const g = e.gpuParts[0].gpu;
        for (const [buf, d] of [[g.posBuf, e.pos], [g.normBuf, e.norm], [g.smoothBuf, e.norm]]) { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); }
      }
      e.key = key; e.layout = computeFigureLayout(item.body);
      return e;
    }

    function getFigureGpu(item) {
      if (doll) return getSkin(item);
      const b = item.body;
      const key = `${b.height.toFixed(3)}:${b.heads.toFixed(3)}:${b.build.toFixed(3)}:${b.shoulders.toFixed(3)}:${b.hips.toFixed(3)}`;
      let entry = figureCache.get(item.id);
      if (entry && entry.key === key) return entry;
      if (entry) {
        for (const p of entry.gpuParts) deleteGpuMesh(p.gpu);
      }
      const built = buildFigureParts(b);
      const gpuParts = built.parts.map((p) => ({
        joint: p.joint,
        localMat: m4TRS(p.offset, p.rot, [1, 1, 1]),
        gpu: uploadMesh(p.mesh),
      }));
      entry = { key, layout: built.layout, gpuParts };
      figureCache.set(item.id, entry);
      return entry;
    }

    function drawMeshShaded(gpu, modelMat, vp, camPos, colorRgba, unlit, selected) {
      const p = progs.shaded;
      gl.useProgram(p);
      gl.uniformMatrix4fv(p.loc.uVP, false, vp);
      gl.uniformMatrix4fv(p.loc.uModel, false, modelMat);
      gl.uniformMatrix3fv(p.loc.uNormMat, false, m4NormalMat3(modelMat));
      gl.uniform4f(p.loc.uColor, colorRgba[0], colorRgba[1], colorRgba[2], colorRgba[3]);
      gl.uniform3fv(p.loc.uLightDir, state.light.dir);
      gl.uniform3fv(p.loc.uCamPos, camPos);
      gl.uniform1f(p.loc.uSteps, state.light.steps);
      gl.uniform1f(p.loc.uAmbient, state.light.ambient);
      gl.uniform1f(p.loc.uUnlit, unlit ? 1 : 0);
      gl.uniform1f(p.loc.uSelected, selected ? 1 : 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, gpu.posBuf);
      gl.enableVertexAttribArray(p.loc.aPos);
      gl.vertexAttribPointer(p.loc.aPos, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, gpu.normBuf);
      gl.enableVertexAttribArray(p.loc.aNorm);
      gl.vertexAttribPointer(p.loc.aNorm, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gpu.idxBuf);
      gl.drawElements(gl.TRIANGLES, gpu.count, gl.UNSIGNED_SHORT, 0);
      gl.disableVertexAttribArray(p.loc.aNorm);
    }

    function drawMeshOutline(gpu, modelMat, vp, camPos, outlineColor, widthMul) {
      const p = progs.outline;
      gl.useProgram(p);
      gl.uniformMatrix4fv(p.loc.uVP, false, vp);
      gl.uniformMatrix4fv(p.loc.uModel, false, modelMat);
      gl.uniformMatrix3fv(p.loc.uNormMat, false, m4NormalMat3(modelMat));
      gl.uniform3fv(p.loc.uCamPos, camPos);
      gl.uniform1f(p.loc.uWidth, state.light.outlineWidth * widthMul * (gpu.count > 60000 ? 0.4 : 1));
      gl.uniform4f(p.loc.uColor, outlineColor[0], outlineColor[1], outlineColor[2], outlineColor[3]);

      gl.bindBuffer(gl.ARRAY_BUFFER, gpu.posBuf);
      gl.enableVertexAttribArray(p.loc.aPos);
      gl.vertexAttribPointer(p.loc.aPos, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, gpu.smoothBuf);
      gl.enableVertexAttribArray(p.loc.aSmoothNorm);
      gl.vertexAttribPointer(p.loc.aSmoothNorm, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gpu.idxBuf);
      gl.drawElements(gl.TRIANGLES, gpu.count, gl.UNSIGNED_SHORT, 0);
      gl.disableVertexAttribArray(p.loc.aSmoothNorm);
    }

    function drawLines(buf, count, vp, modelMat, color) {
      const p = progs.line;
      gl.useProgram(p);
      gl.uniformMatrix4fv(p.loc.uVP, false, vp);
      gl.uniformMatrix4fv(p.loc.uModel, false, modelMat);
      gl.uniform4f(p.loc.uColor, color[0], color[1], color[2], color[3]);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(p.loc.aPos);
      gl.vertexAttribPointer(p.loc.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.LINES, 0, count);
    }

    function buildRenderList() {
      const drawables = [];
      for (const it of state.items) {
        const col = [it.color[0] / 255, it.color[1] / 255, it.color[2] / 255, it.color[3] / 255];
        const model = m4TRS(it.position, it.rotation, it.scale);
        const sel = it.id === state.selectedId;
        if (it.kind === "figure") {
          const fig = getFigureGpu(it);
          const skel = computeSkeleton(it.body, it.joints, model, it.hipOffset);
          for (const part of fig.gpuParts) {
            const pm = part.joint ? m4Mul(skel.worldMat[part.joint], part.localMat) : model;
            drawables.push({ gpu: part.gpu, model: pm, color: col, selected: sel });
          }
        } else if (it.kind === "model") {
          for (const part of getModelGpu(it).gpuParts) drawables.push({ gpu: part.gpu, model, color: [col[0] * part.shade, col[1] * part.shade, col[2] * part.shade, col[3]], selected: sel });
        } else {
          const gpu = getPrimitiveGpu(it.kind, it.round);
          drawables.push({ gpu, model, color: col, selected: sel });
        }
      }
      return drawables;
    }

    // Planar shadow matrix onto y = 0.002 along directional light.
    function makeShadowMatrix(ldir) {
      const ly = Math.max(ldir[1], 0.18);
      const sx = clamp(-ldir[0] / ly, -3.5, 3.5);
      const sz = clamp(-ldir[2] / ly, -3.5, 3.5);
      const m = m4Identity();
      m[4] = sx; m[5] = 0; m[6] = sz;
      m[13] = 0.002;
      return m;
    }

    function gizmoCenterAndRadius(cam) {
      const sel = state.getItem(state.selectedId);
      if (!sel) return null;
      let center;
      if (sel.kind === "figure" && state.selectedJoint) {
        const model = m4TRS(sel.position, sel.rotation, sel.scale);
        const skel = computeSkeleton(sel.body, sel.joints, model, sel.hipOffset);
        center = skel.worldPos[state.selectedJoint];
      } else {
        center = state.getItemBoundsWorld(sel).center;
      }
      const dist = dist3(cam.eye, center);
      const radius = clamp(dist * 0.16, 0.18, 2.2);
      return { center, radius, item: sel };
    }

    function lightBallRect(vpW, vpH, dpr) {
      const size = Math.round(58 * dpr);
      const margin = Math.round(14 * dpr);
      return { x: vpW - size - margin, y: margin, size };
    }

    function drawScene(vpW, vpH, options) {
      const { showUI, lines, shade, transparent, hasStencil } = options;
      const dpr = (typeof window !== "undefined" && window.devicePixelRatio) ? window.devicePixelRatio : 1;
      const aspect = vpW / Math.max(vpH, 1);
      const cam = state.camera.matrices(aspect);
      const bg = dark ? [0.13, 0.14, 0.16, 1] : [0.94, 0.94, 0.95, 1];
      const outlineCol = dark ? [0.05, 0.05, 0.07, 1] : [0.12, 0.12, 0.15, 1];

      gl.viewport(0, 0, vpW, vpH);
      gl.clearColor(transparent ? 0 : bg[0], transparent ? 0 : bg[1], transparent ? 0 : bg[2], transparent ? 0 : 1);
      gl.clearStencil(0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | (hasStencil ? gl.STENCIL_BUFFER_BIT : 0));

      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      // Horizon line sits at eye elevation behind everything.
      if (state.light.horizon && (showUI || !transparent)) {
        gl.disable(gl.DEPTH_TEST);
        const hCol = dark ? [0.40, 0.56, 0.78, 0.45] : [0.22, 0.44, 0.75, 0.40];
        drawLines(staticBuffers.horizon, staticBuffers.horizonCount, cam.vp, m4Translate(cam.eye[0], cam.eye[1], cam.eye[2]), hCol);
      }

      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);

      // Floor grid on y = 0.
      if (state.light.grid && (showUI || !transparent)) {
        const idM = m4Identity();
        const minorCol = dark ? [1, 1, 1, 0.08] : [0, 0, 0, 0.08];
        const majorCol = dark ? [1, 1, 1, 0.18] : [0, 0, 0, 0.18];
        drawLines(staticBuffers.gridMinor, staticBuffers.gridMinorCount, cam.vp, idM, minorCol);
        drawLines(staticBuffers.gridMajor, staticBuffers.gridMajorCount, cam.vp, idM, majorCol);
        drawLines(staticBuffers.axisX, 2, cam.vp, idM, [0.85, 0.30, 0.30, 0.55]);
        drawLines(staticBuffers.axisZ, 2, cam.vp, idM, [0.28, 0.50, 0.90, 0.55]);
      }

      const drawables = buildRenderList();

      // Floor contact shadow (soft radial AO + directional projected silhouette).
      if (state.light.shadow && (shade || !transparent)) {
        gl.depthMask(false);
        const cp = progs.contact;
        gl.useProgram(cp);
        gl.uniformMatrix4fv(cp.loc.uVP, false, cam.vp);
        gl.bindBuffer(gl.ARRAY_BUFFER, staticBuffers.contactQuad);
        gl.enableVertexAttribArray(cp.loc.aPos);
        gl.vertexAttribPointer(cp.loc.aPos, 3, gl.FLOAT, false, 0, 0);
        for (const it of state.items) {
          const b = state.getItemBoundsWorld(it);
          const heightAbove = Math.max(0, it.position[1]);
          const fade = Math.max(0, 1 - heightAbove * 0.65);
          if (fade <= 0.01) continue;
          const r = b.radius * (1.25 + heightAbove * 0.25);
          const qm = m4TRS([b.center[0], 0.001, b.center[2]], [0, 0, 0], [r * 2, 1, r * 2]);
          gl.uniformMatrix4fv(cp.loc.uModel, false, qm);
          gl.uniform4f(cp.loc.uColor, 0, 0, 0, (dark ? 0.34 : 0.22) * fade);
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        }

        if (state.light.dir[1] > 0.12 && hasStencil) {
          const shMat = makeShadowMatrix(state.light.dir);
          gl.enable(gl.STENCIL_TEST);
          gl.stencilFunc(gl.EQUAL, 0, 0xff);
          gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
          gl.disable(gl.CULL_FACE);
          for (const d of drawables) {
            const sm = m4Mul(shMat, d.model);
            drawMeshShaded(d.gpu, sm, cam.vp, cam.eye, [0, 0, 0, dark ? 0.26 : 0.16], true, false);
          }
          gl.disable(gl.STENCIL_TEST);
        }
        gl.depthMask(true);
      }

      // Solid geometry pass (or depth-only occluder when exporting transparent line-art).
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      if (shade) {
        for (const d of drawables) {
          drawMeshShaded(d.gpu, d.model, cam.vp, cam.eye, d.color, false, showUI && d.selected);
        }
      } else if (lines) {
        if (transparent) gl.colorMask(false, false, false, false);
        for (const d of drawables) {
          drawMeshShaded(d.gpu, d.model, cam.vp, cam.eye, bg, true, false);
        }
        if (transparent) gl.colorMask(true, true, true, true);
      }

      // Inverted-hull outline pass.
      if (lines) {
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.FRONT);
        for (const d of drawables) {
          drawMeshOutline(d.gpu, d.model, cam.vp, cam.eye, outlineCol, 1.0);
        }
        gl.cullFace(gl.BACK);
      }

      if (!showUI) return;

      // UI handles: figure joint spheres, 3-arc rotation ring, and light direction ball.
      gl.disable(gl.DEPTH_TEST);
      const sel = state.getItem(state.selectedId);
      if (sel && sel.kind === "figure") {
        const model = m4TRS(sel.position, sel.rotation, sel.scale);
        const skel = computeSkeleton(sel.body, sel.joints, model, sel.hipOffset);
        for (const jName of JOINT_ORDER) {
          const wp = skel.worldPos[jName];
          const isIK = !!JOINT_DEFS[jName].ikLimb;
          const isSelJ = state.selectedJoint === jName;
          const r = clamp(dist3(cam.eye, wp) * (isIK ? 0.015 : 0.010), 0.018, 0.09);
          const col = isSelJ ? [1.0, 0.85, 0.2, 0.95]
            : isIK ? [0.22, 0.72, 1.0, 0.90]
            : [0.95, 0.95, 0.98, 0.72];
          drawMeshShaded(staticBuffers.unitSphere, m4TRS(wp, [0, 0, 0], [r, r, r]), cam.vp, cam.eye, col, true, false);
        }
      }

      const gizmo = gizmoCenterAndRadius(cam);
      if (gizmo) {
        const { center, radius } = gizmo;
        const arcs = [
          { axis: "x", rot: [0, PI * 0.5, 0], col: [0.92, 0.28, 0.28, 0.9] },
          { axis: "y", rot: [PI * 0.5, 0, 0], col: [0.25, 0.82, 0.38, 0.9] },
          { axis: "z", rot: [0, 0, 0],        col: [0.28, 0.56, 0.98, 0.9] },
        ];
        for (const a of arcs) {
          const highlight = dragState && dragState.mode === "gizmo" && dragState.axis === a.axis;
          const c = highlight ? [1, 0.92, 0.3, 1] : a.col;
          const m = m4TRS(center, a.rot, [radius, radius, radius]);
          drawLines(staticBuffers.ring, staticBuffers.ringCount, cam.vp, m, c);
        }
      }

      // Light direction ball in bottom-right corner.
      const rect = lightBallRect(vpW, vpH, dpr);
      gl.viewport(rect.x, rect.y, rect.size, rect.size);
      gl.enable(gl.DEPTH_TEST);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      const ballProj = m4Perspective(0.65, 1, 0.1, 20);
      const ballView = m4LookAt([0, 0, 3.8], [0, 0, 0], [0, 1, 0]);
      const ballVP = m4Mul(ballProj, ballView);
      const ballCol = dark ? [0.76, 0.78, 0.82, 0.92] : [0.88, 0.89, 0.92, 0.92];
      drawMeshShaded(staticBuffers.unitSphere, m4Identity(), ballVP, [0, 0, 3.8], ballCol, false, false);
      const dotPos = scale3(state.light.dir, 1.04);
      drawMeshShaded(staticBuffers.unitSphere, m4TRS(dotPos, [0, 0, 0], [0.16, 0.16, 0.16]), ballVP, [0, 0, 3.8], [1.0, 0.90, 0.35, 1], true, false);
      gl.viewport(0, 0, vpW, vpH);
    }

    function syncCanvasSize() {
      const dpr = (typeof window !== "undefined" && window.devicePixelRatio) ? window.devicePixelRatio : 1;
      const cw = canvas.clientWidth || canvas.width || 300;
      const ch = canvas.clientHeight || canvas.height || 150;
      const w = Math.max(1, Math.round(cw * dpr));
      const h = Math.max(1, Math.round(ch * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      return { w, h, dpr };
    }

    function render() {
      if (closed || contextLost) return;
      dirty = false;
      const { w, h } = syncCanvasSize();
      drawScene(w, h, {
        showUI: true,
        lines: state.light.outline,
        shade: true,
        transparent: false,
        hasStencil: gl.getContextAttributes() ? !!gl.getContextAttributes().stencil : false,
      });
    }

    function picture(w, h, picOpts = {}) {
      const pw = Math.max(1, Math.round(w));
      const ph = Math.max(1, Math.round(h));
      const lines = picOpts.lines !== undefined ? !!picOpts.lines : state.light.outline;
      const shade = picOpts.shade !== undefined ? !!picOpts.shade : true;
      const transparent = !!picOpts.transparent;

      const outCanvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
      if (!outCanvas) throw new Error("document.createElement('canvas') unavailable");
      outCanvas.width = pw;
      outCanvas.height = ph;
      const ctx2d = outCanvas.getContext("2d");

      const fbo = gl.createFramebuffer();
      const tex = gl.createTexture();
      const rb = gl.createRenderbuffer();

      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, pw, ph, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

      let hasStencil = true;
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_STENCIL, pw, ph);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, rb);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        hasStencil = false;
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, pw, ph);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, null);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
      }

      drawScene(pw, ph, { showUI: false, lines, shade, transparent, hasStencil });

      const raw = new Uint8Array(pw * ph * 4);
      gl.readPixels(0, 0, pw, ph, gl.RGBA, gl.UNSIGNED_BYTE, raw);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteRenderbuffer(rb);
      gl.deleteTexture(tex);
      gl.deleteFramebuffer(fbo);

      // Flip Y from WebGL bottom-up and convert straight RGBA for Canvas 2D ImageData.
      const img = ctx2d.createImageData(pw, ph);
      const dst = img.data;
      const rowBytes = pw * 4;
      for (let y = 0; y < ph; y++) {
        const srcRow = (ph - 1 - y) * rowBytes;
        const dstRow = y * rowBytes;
        for (let x = 0; x < rowBytes; x += 4) {
          const a = raw[srcRow + x + 3];
          if (transparent && a > 0 && a < 255) {
            const inv = 255 / a;
            dst[dstRow + x] = Math.min(255, Math.round(raw[srcRow + x] * inv));
            dst[dstRow + x + 1] = Math.min(255, Math.round(raw[srcRow + x + 1] * inv));
            dst[dstRow + x + 2] = Math.min(255, Math.round(raw[srcRow + x + 2] * inv));
            dst[dstRow + x + 3] = a;
          } else {
            dst[dstRow + x] = raw[srcRow + x];
            dst[dstRow + x + 1] = raw[srcRow + x + 1];
            dst[dstRow + x + 2] = raw[srcRow + x + 2];
            dst[dstRow + x + 3] = a;
          }
        }
      }
      ctx2d.putImageData(img, 0, 0);
      gl.viewport(0, 0, canvas.width, canvas.height);
      return outCanvas;
    }

    // --- Pointer interaction (picking, floor drag, gizmo rings, IK, joint turn, camera) ---

    const activePointers = new Map();
    let dragState = null;
    let lastTap = { time: 0, x: 0, y: 0 };

    function pointerInfo(e) {
      const rect = canvas.getBoundingClientRect();
      const dpr = canvas.width / Math.max(rect.width, 1);
      const cssX = e.clientX - rect.left;
      const cssY = e.clientY - rect.top;
      const ndcX = (cssX / Math.max(rect.width, 1)) * 2 - 1;
      const ndcY = 1 - (cssY / Math.max(rect.height, 1)) * 2;
      const aspect = rect.width / Math.max(rect.height, 1);
      const cam = state.camera.matrices(aspect);
      const ray = screenRay(ndcX, ndcY, cam.invVP);
      return { cssX, cssY, pxX: cssX * dpr, pxY: (rect.height - cssY) * dpr, ndcX, ndcY, dpr, rect, cam, ray };
    }

    function hitTestLightBall(info) {
      const r = lightBallRect(canvas.width, canvas.height, info.dpr);
      const cx = r.x + r.size * 0.5;
      const cy = r.y + r.size * 0.5;
      const rad = r.size * 0.48;
      const dx = (info.pxX - cx) / rad;
      const dy = (info.pxY - cy) / rad;
      if (dx * dx + dy * dy <= 1.25) return { cx, cy, rad };
      return null;
    }

    function updateLightFromBall(info, ball) {
      let nx = (info.pxX - ball.cx) / ball.rad;
      let ny = (info.pxY - ball.cy) / ball.rad;
      const r2 = nx * nx + ny * ny;
      let nz;
      if (r2 <= 1) {
        nz = Math.sqrt(1 - r2);
      } else {
        const inv = 1 / Math.sqrt(r2);
        nx *= inv; ny *= inv; nz = 0;
      }
      state.light.setDirection(nx, ny, nz);
    }

    function hitTestGizmo(info) {
      const g = gizmoCenterAndRadius(info.cam);
      if (!g) return null;
      const axes = [
        { axis: "x", normal: [1, 0, 0] },
        { axis: "y", normal: [0, 1, 0] },
        { axis: "z", normal: [0, 0, 1] },
      ];
      let best = null;
      const tol = g.radius * 0.18;
      for (const a of axes) {
        const hit = rayPlane(info.ray, g.center, a.normal);
        if (!hit) continue;
        const d = Math.abs(dist3(hit.point, g.center) - g.radius);
        if (d < tol && (!best || hit.t < best.t)) {
          best = { axis: a.axis, normal: a.normal, center: g.center, hitPoint: hit.point, t: hit.t, item: g.item };
        }
      }
      return best;
    }

    function hitTestFigureJoints(info) {
      const sel = state.getItem(state.selectedId);
      if (!sel || sel.kind !== "figure") return null;
      const model = m4TRS(sel.position, sel.rotation, sel.scale);
      const skel = computeSkeleton(sel.body, sel.joints, model, sel.hipOffset);
      let best = null;
      for (const jName of JOINT_ORDER) {
        const wp = skel.worldPos[jName];
        const isIK = !!JOINT_DEFS[jName].ikLimb;
        const r = clamp(dist3(info.cam.eye, wp) * (isIK ? 0.032 : 0.022), 0.04, 0.16);
        const hit = raySphere(info.ray, wp, r);
        if (hit && (!best || hit.t < best.t)) {
          best = { item: sel, joint: jName, ikLimb: JOINT_DEFS[jName].ikLimb, worldPos: wp, t: hit.t };
        }
      }
      return best;
    }

    function hitTestItems(info) {
      let best = null;
      for (const it of state.items) {
        const model = m4TRS(it.position, it.rotation, it.scale);
        if (it.kind === "figure") {
          const fig = getFigureGpu(it);
          const skel = computeSkeleton(it.body, it.joints, model, it.hipOffset);
          for (const part of fig.gpuParts) {
            const pm = part.joint ? m4Mul(skel.worldMat[part.joint], part.localMat) : model;
            const hit = rayMesh(info.ray, part.gpu.mesh, pm);
            if (hit && (!best || hit.t < best.t)) best = { item: it, t: hit.t, point: hit.point };
          }
        } else if (it.kind === "model") {
          for (const part of getModelGpu(it).gpuParts) { const hit = rayMesh(info.ray, part.gpu.mesh, model); if (hit && (!best || hit.t < best.t)) best = { item: it, t: hit.t, point: hit.point }; }
        } else {
          const gpu = getPrimitiveGpu(it.kind, it.round);
          const hit = rayMesh(info.ray, gpu.mesh, model);
          if (hit && (!best || hit.t < best.t)) best = { item: it, t: hit.t, point: hit.point };
        }
      }
      return best;
    }

    function onPointerDown(e) {
      if (closed) return;
      try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* synthetic events may reject capture */ }
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        dragState = {
          mode: "pinch",
          prevDist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y),
          prevMidX: (pts[0].x + pts[1].x) * 0.5,
          prevMidY: (pts[0].y + pts[1].y) * 0.5,
        };
        return;
      }
      if (activePointers.size > 2) return;

      const info = pointerInfo(e);

      // Double tap frames the current selection.
      const now = Date.now();
      if (now - lastTap.time < 320 && Math.hypot(info.cssX - lastTap.x, info.cssY - lastTap.y) < 22) {
        lastTap.time = 0;
        state.camera.frame();
        return;
      }
      lastTap = { time: now, x: info.cssX, y: info.cssY };

      const ball = hitTestLightBall(info);
      if (ball) {
        dragState = { mode: "light", ball, before: state.save(), changed: false };
        updateLightFromBall(info, ball);
        dragState.changed = true;
        return;
      }

      const gizmoHit = hitTestGizmo(info);
      if (gizmoHit) {
        const startVec = norm3(sub3(gizmoHit.hitPoint, gizmoHit.center));
        const isJoint = gizmoHit.item.kind === "figure" && !!state.selectedJoint;
        const startRot = isJoint
          ? [...gizmoHit.item.joints[state.selectedJoint]]
          : [...gizmoHit.item.rotation];
        dragState = {
          mode: "gizmo",
          axis: gizmoHit.axis,
          normal: gizmoHit.normal,
          center: gizmoHit.center,
          startVec,
          item: gizmoHit.item,
          joint: isJoint ? state.selectedJoint : null,
          startRot,
          before: state.save(),
          changed: false,
        };
        return;
      }

      const jHit = hitTestFigureJoints(info);
      if (jHit) {
        if (jHit.ikLimb) {
          const camDir = norm3(sub3(info.cam.eye, jHit.worldPos));
          dragState = {
            mode: "ik",
            item: jHit.item,
            limb: jHit.ikLimb,
            planeNormal: camDir,
            planePoint: jHit.worldPos,
            before: state.save(),
            changed: false,
          };
          state.select(jHit.item.id, jHit.joint);
          return;
        }
        state.select(jHit.item.id, jHit.joint);
        dragState = {
          mode: "joint",
          item: jHit.item,
          joint: jHit.joint,
          startX: info.cssX,
          startY: info.cssY,
          startRot: [...jHit.item.joints[jHit.joint]],
          before: state.save(),
          changed: false,
        };
        return;
      }

      const itemHit = hitTestItems(info);
      if (itemHit) {
        state.select(itemHit.item.id, null);
        const floorHit = rayPlane(info.ray, [0, itemHit.item.position[1], 0], [0, 1, 0]);
        dragState = {
          mode: "floor",
          item: itemHit.item,
          startPos: [...itemHit.item.position],
          grabOffset: floorHit ? sub3(itemHit.item.position, floorHit.point) : [0, 0, 0],
          before: state.save(),
          changed: false,
        };
        return;
      }

      // Empty space turns the camera.
      dragState = {
        mode: "orbit",
        startX: info.cssX,
        startY: info.cssY,
        startYaw: state.camera.yaw,
        startPitch: state.camera.pitch,
      };
    }

    function onPointerMove(e) {
      if (closed || !activePointers.has(e.pointerId)) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!dragState) return;

      if (dragState.mode === "pinch" && activePointers.size >= 2) {
        const pts = Array.from(activePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) * 0.5;
        const midY = (pts[0].y + pts[1].y) * 0.5;
        if (dragState.prevDist > 1) {
          state.camera.distance = state.camera.distance * (dragState.prevDist / Math.max(dist, 1));
        }
        const dx = midX - dragState.prevMidX;
        const dy = midY - dragState.prevMidY;
        const cam = state.camera.matrices(canvas.width / Math.max(canvas.height, 1));
        const panScale = state.camera.distance * 0.0022;
        const right = [cam.view[0], cam.view[4], cam.view[8]];
        const up = [cam.view[1], cam.view[5], cam.view[9]];
        state.camera.target = add3(
          state.camera.target,
          add3(scale3(right, -dx * panScale), scale3(up, dy * panScale))
        );
        dragState.prevDist = dist;
        dragState.prevMidX = midX;
        dragState.prevMidY = midY;
        return;
      }

      const info = pointerInfo(e);
      if (dragState.mode === "light") {
        updateLightFromBall(info, dragState.ball);
        dragState.changed = true;
      } else if (dragState.mode === "orbit") {
        const dx = info.cssX - dragState.startX;
        const dy = info.cssY - dragState.startY;
        state.camera.yaw = dragState.startYaw - dx * 0.007;
        state.camera.pitch = dragState.startPitch + dy * 0.007;
      } else if (dragState.mode === "floor") {
        const hit = rayPlane(info.ray, [0, dragState.startPos[1], 0], [0, 1, 0]);
        if (hit) {
          dragState.item.position[0] = hit.point[0] + dragState.grabOffset[0];
          dragState.item.position[2] = hit.point[2] + dragState.grabOffset[2];
          dragState.changed = true;
          scheduleRender();
        }
      } else if (dragState.mode === "gizmo") {
        const hit = rayPlane(info.ray, dragState.center, dragState.normal);
        if (hit) {
          const curVec = norm3(sub3(hit.point, dragState.center));
          const c = cross3(dragState.startVec, curVec);
          const angle = Math.atan2(dot3(c, dragState.normal), clamp(dot3(dragState.startVec, curVec), -1, 1));
          const deltaM = m4AxisAngle(dragState.normal, angle);
          const baseM = m4FromEulerYXZ(dragState.startRot[0], dragState.startRot[1], dragState.startRot[2]);
          const nextM = m4Mul(deltaM, baseM);
          if (dragState.joint) {
            dragState.item.joints[dragState.joint] = chooseBestEuler(nextM, dragState.joint, dragState.startRot);
            dragState.item.pose = "custom";
          } else {
            dragState.item.rotation = m4ToEulerYXZ(nextM);
          }
          dragState.changed = true;
          scheduleRender();
        }
      } else if (dragState.mode === "ik") {
        const hit = rayPlane(info.ray, dragState.planePoint, dragState.planeNormal);
        if (hit) {
          const target = [hit.point[0], Math.max(0.02, hit.point[1]), hit.point[2]];
          const model = m4TRS(dragState.item.position, dragState.item.rotation, dragState.item.scale);
          dragState.item.joints = solveFigureIK(
            dragState.item.body,
            dragState.item.joints,
            model,
            dragState.limb,
            target,
            dragState.item.hipOffset,
            true
          );
          dragState.item.pose = "custom";
          dragState.changed = true;
          scheduleRender();
        }
      } else if (dragState.mode === "joint") {
        const dx = (info.cssX - dragState.startX) * 0.01;
        const dy = (info.cssY - dragState.startY) * 0.01;
        dragState.item.joints[dragState.joint] = clampJointAngles(dragState.joint, [
          dragState.startRot[0] + dy,
          dragState.startRot[1] + dx,
          dragState.startRot[2],
        ]);
        dragState.item.pose = "custom";
        dragState.changed = true;
        scheduleRender();
      }
    }

    function onPointerUp(e) {
      activePointers.delete(e.pointerId);
      if (dragState && dragState.changed && dragState.before) {
        state.pushUndo(dragState.before);
      }
      if (activePointers.size === 0) dragState = null;
    }

    function onWheel(e) {
      if (closed) return;
      e.preventDefault();
      state.camera.distance = state.camera.distance * Math.exp(e.deltaY * 0.0012);
    }

    function onContextLost(e) {
      e.preventDefault();
      contextLost = true;
      if (rafId && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    function onContextRestored() {
      contextLost = false;
      meshCache.clear();
      figureCache.clear();
      staticBuffers = null;
      initGL();
      scheduleRender();
    }

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("webglcontextlost", onContextLost);
    canvas.addEventListener("webglcontextrestored", onContextRestored);

    function close() {
      if (closed) return;
      closed = true;
      if (rafId && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      if (canvas.style) canvas.style.touchAction = prevTouchAction;
      clearGpuCaches();
      if (progs) {
        for (const p of Object.values(progs)) gl.deleteProgram(p);
        progs = null;
      }
      activePointers.clear();
      dragState = null;
    }

    render();

    return {
      add: state.add,
      remove: state.remove,
      select: state.select,
      items: state.items,
      camera: state.camera,
      light: state.light,
      render,
      picture,
      save: state.save,
      load: state.load,
      undo: state.undo,
      redo: state.redo,
      close,
      setPose: state.setPose,
      setBody: state.setBody,
      setJoint: state.setJoint,
      update: state.update,
      setDark(d) { dark = !!d; scheduleRender(); },
      get selectedId() { return state.selectedId; },
      get selectedJoint() { return state.selectedJoint; },
    };
  }

  return {
    open,
    useDoll,
    get hasDoll() { return !!doll; },
    KINDS,
    POSES: POSE_NAMES,
    JOINTS: JOINT_ORDER,
    getKindName(kind, T = defaultT) {
      const l = KIND_LABELS[kind];
      return l ? T(l[0], l[1]) : kind;
    },
    getPoseName(pose, T = defaultT) {
      const d = POSE_DEFS[pose];
      return d ? T(d.label[0], d.label[1]) : pose;
    },
    getJointName(joint, T = defaultT) {
      const d = JOINT_DEFS[joint];
      return d ? T(d.label[0], d.label[1]) : joint;
    },
    _math: {
      v3, add3, sub3, scale3, dot3, cross3, len3, norm3, dist3, lerp3, clamp, wrapPi,
      m4Identity, m4Mul, m4Invert, m4Translate, m4Scale, m4RotateX, m4RotateY, m4RotateZ,
      m4FromEulerYXZ, m4ToEulerYXZ, m4TRS, m4Perspective, m4LookAt, m4TransformPoint,
      m4TransformDir, m4NormalMat3, m4AxisAngle, lensToFov,
      screenRay, rayPlane, raySphere, rayBox, rayTriangle, rayMesh,
      computeSmoothNormals, computeBounds, buildMesh, buildFigureParts,
      makeBox, makeSphere, makeCylinder, makeCone, makePyramid, makeTorus,
      makePlane, makeStairs, makeRoom, makeHead, makeCapsule, makeEllipsoid,
      DEFAULT_BODY, JOINT_DEFS, JOINT_ORDER, POSE_DEFS, POSE_NAMES, IK_CHAINS,
      clampJointAngles, computeFigureLayout, computeSkeleton, computePoseGroundOffset,
      applyPose, solveTwoBoneIK, solveFigureIK, createSceneState,
    },
  };
})();

if (typeof module !== "undefined") module.exports = Pose;
