// animation.js
// Animasi = "gizmo virtual yang digerakkan waktu".
// Tiap frame kita hitung pose handle virtual dari waktu t, lalu pakai applyGizmo()
// yang SAMA dengan drag biasa -> params berubah -> teks di kiri ikut berubah.
// Markup panel ada di index.html (#anim-panel, tombol #anim-open di menu #ctx).

import * as THREE from 'three';
import { applyGizmo, MODES } from './objects.js';

const AXES = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1),
};

// Keadaan animasi yang sedang berjalan (satu objek saja, biar sederhana)
let anim = null;
// anim = { item, kind, axis, speed, canRotate, start: { params, pos, quat }, time }

let hooks = null;                     // fungsi dari main.js: { getSelected, refresh, getPivot }
const virtual = new THREE.Object3D(); // "handle" bayangan, tidak ditambahkan ke scene

const $ = (id) => document.getElementById(id);
const panel = $('anim-panel');

// ==================== SETUP (dipanggil sekali dari main.js) ====================
export function initAnimation(h) {
  hooks = h;
  $('anim-open').onclick = () => {
    panel.style.display = panel.style.display === 'block' ? 'none' : 'block';
  };
  $('anim-close').onclick = () => { panel.style.display = 'none'; };
  $('anim-play').onclick = play;
  $('anim-stop').onclick = () => stop(true);
  $('anim-apply').onclick = () => stop(false);
}

// ==================== PLAY / STOP ====================
function play() {
  const item = hooks.getSelected();
  if (!item) { setInfo('Pilih objek dulu.'); return; }
  stop(true); // hentikan animasi lama kalau ada

  const kind = $('anim-kind').value;
  const canRotate = MODES[item.type].includes('rotate');
  if (kind === 'spin' && !canRotate) {
    setInfo(`Objek "${item.type}" tidak berubah kalau diputar di tempat. Coba "Orbit".`);
    return;
  }

  const { pos, quat } = hooks.getPivot(item);
  anim = {
    item,
    kind,
    axis: $('anim-axis').value,
    speed: Number($('anim-speed').value) || 0,
    bound: Number($('anim-bound').value) || 1,
    canRotate,
    start: { params: structuredClone(item.params), pos, quat }, // sama seperti dragStart di main.js
    time: 0,
  };
}

function stop(revert) {
  if (!anim) return;
  if (revert && anim.item.type) {
    anim.item.params = anim.start.params; // kembalikan ke keadaan awal
    hooks.refresh(anim.item);
  }
  anim = null;
  setInfo(revert ? 'Dihentikan, objek kembali ke posisi awal.' : 'Dihentikan, posisi terakhir disimpan.');
}

// Dipanggil oleh main.js kalau user mengetik / drag gizmo -> animasi berhenti
export function isAnimating(item) { return anim && anim.item === item; }
export function stopAnimation() { stop(false); }

// ==================== TIAP FRAME (dipanggil dari render loop) ====================
export function tickAnimation(dt) {
  if (!anim) return;
  const item = anim.item;
  if (!item.type) { anim = null; return; } // objeknya dihapus / dikosongkan
  anim.time += Math.min(dt, 0.1); // batasi supaya tidak melompat saat tab sempat tidak aktif

  const angle = THREE.MathUtils.degToRad(anim.speed * anim.time);
  const start = anim.start;

  // Reset handle virtual ke keadaan awal
  virtual.position.copy(start.pos);
  virtual.quaternion.copy(start.quat);
  virtual.scale.set(1, 1, 1);

  // Rotasi sebesar `angle` terhadap sumbu yang dipilih
  const q = new THREE.Quaternion().setFromAxisAngle(AXES[anim.axis], angle);
  virtual.quaternion.premultiply(q); // orientasi baru = q · orientasi awal

  const R = new THREE.Matrix4().makeRotationFromQuaternion(q);
  let M;

  if (anim.kind === 'spin') {
    // PUTAR DI TEMPAT: posisi tetap, hanya orientasi yang berubah
    item.params = applyGizmo(item, start, virtual, 'rotate');
    // M = T(c) · R(θ) · T(-c) : geser ke titik asal, putar, geser balik
    const c = start.pos;
    M = new THREE.Matrix4().makeTranslation(c.x, c.y, c.z)
      .multiply(R)
      .multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
  } else if (anim.kind === 'orbit') {
    // ORBIT TITIK ASAL: posisi ikut diputar terhadap (0,0,0)
    virtual.position.copy(start.pos).applyQuaternion(q);
    // langkah a: geser ke posisi baru
    let p = applyGizmo(item, start, virtual, 'translate');
    // langkah b: putar orientasinya (pivot sekarang = posisi baru), kalau objeknya bisa diputar
    if (anim.canRotate) {
      p = applyGizmo(item, { params: p, pos: virtual.position.clone(), quat: start.quat }, virtual, 'rotate');
    }
    item.params = p;
    M = R; // orbit terhadap titik asal = rotasi murni
  } else if (anim.kind === 'translate') {
    // GESER: posisi ikut digeser, orientasi tetap
    let distance = anim.speed * anim.time;
    if (anim.bound > 0) {
      const period = anim.bound * 2; // maju-mundur = satu periode
      distance = ((distance % period) + period) % period; // pastikan positif
      if (distance > anim.bound) distance = period - distance; // mundur
    }
    virtual.position.copy(start.pos).addScaledVector(AXES[anim.axis], distance);
    item.params = applyGizmo(item, start, virtual, 'translate');
    M = new THREE.Matrix4().makeTranslation(virtual.position.x, virtual.position.y, virtual.position.z);
  }

  const deg = ((anim.speed * anim.time) % 360 + 360) % 360;
  const formula = anim.kind === 'spin' ? `T(c)·R${anim.axis}(θ)·T(−c)` : `R${anim.axis}(θ)`;
  setInfo(`θ = ${deg.toFixed(0)}°   M = ${formula}`);
  showMatrix(M);

  hooks.refresh(item); // tulis ulang teks + rebuild mesh
}

function setInfo(text) { $('anim-info').textContent = text; }

// Tampilkan matriks 4x4. m.elements disimpan column-major:
//   baris i, kolom j  ->  m.elements[j * 4 + i]
function showMatrix(m) {
  const rows = [];
  for (let i = 0; i < 4; i++) {
    const cols = [];
    for (let j = 0; j < 4; j++) {
      let v = m.elements[j * 4 + i];
      if (Math.abs(v) < 0.005) v = 0; // hindari "-0.00"
      cols.push(v.toFixed(2).padStart(6));
    }
    rows.push(`[${cols.join(' ')} ]`);
  }
  $('anim-matrix').textContent = rows.join('\n');
}
