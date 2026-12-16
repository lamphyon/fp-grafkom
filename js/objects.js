// 1) buildObject : model -> mesh Three.js
// 2) getPivot    : titik pusat (tempat gizmo muncul)
// 3) applyGizmo  : hasil drag gizmo -> parameter model yang baru

import * as THREE from 'three';
import { compileSurface, transformSurface, fmt } from './parser.js';

// batas area gambar per sumbu: [min, max], tiap arah bisa diubah sendiri
export const BOUNDS = { x: [-10, 10], y: [-10, 10], z: [-10, 10] };
export let S = 1; // faktor tebal titik / garis mengikuti sisi terpanjang
const DEG = Math.PI / 180;
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const arr = (v) => [v.x, v.y, v.z].map((n) => Number(fmt(n)));
const UP_Y = new THREE.Vector3(0, 1, 0);
const UP_Z = new THREE.Vector3(0, 0, 1);

// 6 bidang pemotong: permukaan & bidang dipotong rapi di kotak BOUNDS
const AXES = ['x', 'y', 'z'];
const CLIP = AXES.flatMap((a, i) => [1, -1].map((sign) =>
  new THREE.Plane(new THREE.Vector3().setComponent(i, sign), 10)));

export function setBounds(axis, side, value) { // side: 0 = min, 1 = max
  BOUNDS[axis][side] = side ? value : -value;
  CLIP[AXES.indexOf(axis) * 2 + side].constant = value;
  S = Math.max(...AXES.flatMap((a) => BOUNDS[a].map(Math.abs))) / 10;
}

export function inBounds(p) {
  return AXES.every((a) => p[a] >= BOUNDS[a][0] - 1e-6 && p[a] <= BOUNDS[a][1] + 1e-6);
}

// Mode gizmo yang boleh dipakai tiap jenis objek
const ALL = ['translate', 'rotate', 'scale'];
export const MODES = {
  point: ['translate'],
  vector: ALL,
  segment: ALL,
  plane: ['translate', 'rotate'],
  surface: ALL, 
  sphere: ['translate', 'scale'],
  box: ALL, cube: ALL, cylinder: ALL, cone: ALL, pyramid: ALL, prism: ALL,
};

function mat(color, opacity = 1) { 
  return new THREE.MeshPhongMaterial({
    color, side: THREE.DoubleSide, shininess: 40,
    transparent: opacity < 1, opacity,
  });
}

// MODEL -> MESH 
export function buildObject(item) {
  const g = new THREE.Group();
  const p = item.params;
  const c = item.color;

  switch (item.type) {
    case 'point': {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.15 * S, 16, 12), mat(c));
      m.position.copy(V(p.p));
      g.add(m);
      break;
    }
    case 'vector':
      g.add(makeArrow(V(p.tail), V(p.v), c));
      break;
    case 'segment': {
      const a = V(p.a), b = V(p.b);
      g.add(makeRod(a, b, 0.05 * S, c));
      for (const q of [a, b]) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.1 * S, 12, 8), mat(c));
        s.position.copy(q);
        g.add(s);
      }
      break;
    }
    case 'plane': {
      const n = V(p.n);
      // dibuat cukup besar lalu dipotong oleh CLIP
      const material = mat(c, 0.55);
      material.clippingPlanes = CLIP;
      const geo = new THREE.PlaneGeometry(800, 800);
      // satu gambar tekstur selebar area grafik, diulang di luarnya
      const uv = geo.attributes.uv, repeat = 800 / (20 * S);
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - 0.5) * repeat + 0.5, (uv.getY(i) - 0.5) * repeat + 0.5);
      const m = new THREE.Mesh(geo, material);
      m.quaternion.setFromUnitVectors(UP_Z, n.clone().normalize());
      m.position.copy(n.clone().multiplyScalar(p.d / n.lengthSq()));
      g.add(m);
      break;
    }
    case 'surface': {
      const m = mat(c, 0.9);
      m.clippingPlanes = CLIP;
      g.add(new THREE.Mesh(surfaceGeometry(compileSurface(p.expr)), m));
      break;
    }
    default:
      g.add(buildSolid(item.type, p, c));
  }
  return g;
}

// Bangun ruang. Geometri Three.js tegak di sumbu Y,  putar supaya tegak di sumbu Z.
function buildSolid(type, p, color) {
  let geo;
  switch (type) {
    case 'sphere':   geo = new THREE.SphereGeometry(p.r, 48, 24); break;
    case 'box':      geo = new THREE.BoxGeometry(...p.size); break;
    case 'cube':     geo = new THREE.BoxGeometry(p.size, p.size, p.size); break;
    case 'cylinder': geo = new THREE.CylinderGeometry(p.r, p.r, p.h, 48).rotateX(Math.PI / 2); break;
    case 'cone':     geo = new THREE.ConeGeometry(p.r, p.h, 48).rotateX(Math.PI / 2); break;
    case 'pyramid':  geo = new THREE.ConeGeometry(p.base / Math.SQRT2, p.h, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2); break;
    case 'prism':    geo = new THREE.CylinderGeometry(p.r, p.r, p.h, Math.max(3, Math.round(p.sides))).rotateX(Math.PI / 2); break;
  }
  const group = new THREE.Group();
  group.add(new THREE.Mesh(geo, mat(color, 0.85)));
  if (type !== 'sphere') {
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo, 20),
      new THREE.LineBasicMaterial({ color: new THREE.Color(color).multiplyScalar(0.5) }),
    );
    group.add(edges);
  }
  group.position.copy(V(p.center));
  if (p.rotate) group.rotation.set(p.rotate[0] * DEG, p.rotate[1] * DEG, p.rotate[2] * DEG);
  return group;
}

// Grid di area x,y sesuai BOUNDS, makin luas makin rapat (80..240).
// Titik yang NaN/Infinity/terlalu jauh tidak digambar.
function surfaceGeometry(f) {
  const [x0, x1] = BOUNDS.x, [y0, y1] = BOUNDS.y;
  const N = Math.min(240, Math.max(80, Math.round(4 * Math.max(x1 - x0, y1 - y0))));
  const pos = new Float32Array((N + 1) * (N + 1) * 3);
  const ok = [];
  const uv = new Float32Array((N + 1) * (N + 1) * 2); // koordinat tekstur
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      const x = x0 + (i * (x1 - x0)) / N, y = y0 + (j * (y1 - y0)) / N;
      const z = f(x, y);
      // nilai z di luar batas tetap digambar lalu dipotong rapi oleh CLIP
      const valid = isFinite(z) && Math.abs(z) < 1e4;
      const k = (j * (N + 1) + i) * 3;
      pos[k] = x; pos[k + 1] = y; pos[k + 2] = valid ? z : 0;
      ok.push(valid);
      uv.set([i / N, j / N], (k / 3) * 2);
    }
  }
  const index = [];
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
      if (ok[a] && ok[b] && ok[c] && ok[d]) index.push(a, b, d, a, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

// Silinder tipis dari a ke b
function makeRod(a, b, radius, color) {
  const dir = b.clone().sub(a);
  const len = Math.max(dir.length(), 1e-6);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 12), mat(color));
  m.quaternion.setFromUnitVectors(UP_Y, dir.normalize());
  m.position.copy(a.clone().add(b).multiplyScalar(0.5));
  return m;
}

// Panah = batang + kepala kerucut
function makeArrow(from, vec, color) {
  const g = new THREE.Group();
  const len = vec.length();
  if (len < 1e-6) {
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.1 * S, 12, 8), mat(color)));
    g.position.copy(from);
    return g;
  }
  const head = Math.min(0.4 * S, len * 0.35);
  const dir = vec.clone().normalize();
  const neck = from.clone().add(dir.clone().multiplyScalar(len - head));
  g.add(makeRod(from, neck, 0.05 * S, color));
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.14 * S, head, 16), mat(color));
  cone.quaternion.setFromUnitVectors(UP_Y, dir);
  cone.position.copy(neck.clone().add(dir.clone().multiplyScalar(head / 2)));
  g.add(cone);
  return g;
}

// ---------- TITIK PUSAT (tempat gizmo) ----------
export function getPivot(item) {
  const p = item.params;
  const quat = new THREE.Quaternion();
  let pos;
  switch (item.type) {
    case 'point':   pos = V(p.p); break;
    case 'vector':  pos = V(p.tail); break;
    case 'segment': pos = V(p.a).add(V(p.b)).multiplyScalar(0.5); break;
    case 'plane': {
      const n = V(p.n);
      pos = n.multiplyScalar(p.d / n.lengthSq());
      break;
    }
    case 'surface': {
      const [ax, ay] = p.anchor;
      const z = compileSurface(p.expr)(ax, ay);
      pos = new THREE.Vector3(ax, ay, isFinite(z) ? z : 0);
      break;
    }
    default:
      pos = V(p.center);
      if (p.rotate) quat.setFromEuler(new THREE.Euler(p.rotate[0] * DEG, p.rotate[1] * DEG, p.rotate[2] * DEG));
  }
  return { pos, quat };
}

// GIZMO -> PARAMETER BARU
// start = { params, pos, quat } : state pas drag dimulai
export function applyGizmo(item, start, handle, mode) {
  const p = structuredClone(start.params);
  const d = handle.position.clone().sub(start.pos);  // translasi tambahan
  const q = handle.quaternion.clone().multiply(start.quat.clone().invert()); // rotasi tambahan
  const s = handle.scale;   // skala (lokal)
  const min = (v) => Math.max(0.1, Number(fmt(v)));
  const uni = () => [s.x, s.y, s.z].reduce((a, b) => (Math.abs(b - 1) > Math.abs(a - 1) ? b : a));
  const uniXY = () => (Math.abs(s.x - 1) > Math.abs(s.y - 1) ? s.x : s.y);

  switch (item.type) {
    case 'point':
      p.p = arr(V(p.p).add(d)); // P' = P + d
      break;

    case 'vector':
      if (mode === 'translate') p.tail = arr(V(p.tail).add(d));  // pangkal' = pangkal + d 
      if (mode === 'rotate') p.v = arr(V(p.v).applyQuaternion(q));  // v' = R·v 
      if (mode === 'scale') p.v = arr(V(p.v).multiply(s));  // v' = (vx·sx, vy·sy, vz·sz)
      break;

    case 'segment': {
      const mid = start.pos; // pivot = titik tengah ruas
      const move = (pt) => {
        const rel = V(pt).sub(mid); // geser ke titik asal: P - mid
        if (mode === 'rotate') rel.applyQuaternion(q); // putar: R·(P - mid)
        if (mode === 'scale') rel.multiply(s);   // skala: S·(P - mid)
        return arr(rel.add(mid).add(d));  // geser balik (+ mid) lalu translasi (+ d)
      };
      p.a = move(p.a); p.b = move(p.b); // kedua ujung ditransformasi dengan cara sama
      break;
    }

    case 'plane': { // persamaan bidang: n · X = d
      const n = V(p.n);
      if (mode === 'rotate') n.applyQuaternion(q);              // n' = R·n (normal ikut diputar)
      p.n = arr(n);
      p.d = Number(fmt(n.dot(start.pos.clone().add(d))));       // d' = n' · (P0 + d), P0 = titik pada bidang
      break;
    }

    case 'surface': { // z = f(x, y)
      const t = { dx: 0, dy: 0, dz: 0, sx: 1, sy: 1, sz: 1, angle: 0 };
      if (mode === 'translate') {
        t.dx = Number(fmt(d.x)); t.dy = Number(fmt(d.y)); t.dz = Number(fmt(d.z)); // z = f(x-dx, y-dy) + dz
        p.anchor = [start.params.anchor[0] + t.dx, start.params.anchor[1] + t.dy]; // titik acuan ikut bergeser
      }
      if (mode === 'rotate') t.angle = new THREE.Euler().setFromQuaternion(q).z;
      if (mode === 'scale') { t.sx = min(s.x); t.sy = min(s.y); t.sz = min(s.z); } // z = sz·f(x/sx, y/sy)
      p.expr = transformSurface(start.params.expr, start.params.anchor, Number(fmt(start.pos.z)), t); // substitusi ke rumus
      break;
    }

    default: // bangun ruang (termasuk sphere)
      if (mode === 'translate') p.center = arr(V(p.center).add(d)); // pusat' = pusat + d
      if (mode === 'rotate') {
        const e = new THREE.Euler().setFromQuaternion(handle.quaternion); // quaternion -> sudut (x, y, z) radian
        p.rotate = [e.x, e.y, e.z].map((r) => Number(fmt(r / DEG, 1)));  // radian -> derajat
      }
      if (mode === 'scale') {
        if (item.type === 'sphere') p.r = min(p.r * uni());  // r' = r·s (skala seragam)
        if (item.type === 'cube') p.size = min(p.size * uni()); // sisi' = sisi·s (skala seragam)
        if (item.type === 'box') p.size = [p.size[0] * s.x, p.size[1] * s.y, p.size[2] * s.z].map(min); // (p·sx, l·sy, t·sz)
        if (['cylinder', 'cone', 'prism'].includes(item.type)) { p.r = min(p.r * uniXY()); p.h = min(p.h * s.z); } // r' = r·s_xy, h' = h·sz
        if (item.type === 'pyramid') { p.base = min(p.base * uniXY()); p.h = min(p.h * s.z); }  // alas' = alas·s_xy, h' = h·sz
      }
  }
  return p;
}
