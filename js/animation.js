// animation.js
// Animasi = "gizmo virtual yang digerakkan waktu".
// Tiap frame kita hitung pose handle virtual dari waktu t, lalu pakai applyGizmo()
// yang SAMA dengan drag biasa -> params berubah -> teks di kiri ikut berubah.
//
// Bagian yang sudah jadi : loop, play/stop, tombol di menu klik-kanan, panel kecil.
// Bagian untuk kamu isi  : semua yang bertanda TODO.

import * as THREE from 'three';
import { applyGizmo } from './objects.js';
 
// ---------- Jenis animasi ----------
// TODO (opsional): tambah jenis lain, mis. 'pulse' (skala naik-turun).
const KINDS = {
  spin:  'Putar di tempat (pivot = pusat objek)',
  orbit: 'Orbit titik asal (pivot = (0,0,0))',
};

// Keadaan animasi yang sedang berjalan (satu objek saja, biar sederhana)
let anim = null;
// anim = { item, kind, axis, speed, start: { params, pos, quat }, time }

let hooks = null;       // fungsi dari main.js: { getSelected, refresh, getPivot }
const virtual = new THREE.Object3D(); // "handle" bayangan, tidak ditambahkan ke scene

// ==================== SETUP (dipanggil sekali dari main.js) ====================
export function initAnimation(h) {
  hooks = h;

  // Tombol "Animasi" ditambahkan ke menu melayang #ctx
  const btn = document.createElement('button');
  btn.textContent = '▶ Animasi';
  btn.title = 'Animasikan objek ini';
  btn.onclick = () => openPanel();
  document.getElementById('ctx').append(btn);

  // Panel pengaturan
  panel = document.createElement('div');
  panel.id = 'anim-panel';
  panel.style.cssText = 'position:absolute;left:12px;top:60px;display:none;background:#fff;'
    + 'padding:10px 12px;border-radius:8px;box-shadow:0 1px 6px rgba(0,0,0,.28);font-size:13px;z-index:10;width:260px';
  panel.innerHTML = `
    <b>Animasi</b>
    <label style="display:block;margin-top:8px">Jenis
      <select id="anim-kind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
    </label>
    <label style="display:block;margin-top:6px">Sumbu
      <select id="anim-axis"><option>x</option><option>y</option><option selected>z</option></select>
    </label>
    <label style="display:block;margin-top:6px">Kecepatan (°/detik)
      <input id="anim-speed" type="number" value="45" style="width:70px">
    </label>
    <pre id="anim-matrix" style="font-size:11px;background:#f6f6f8;padding:6px;margin:8px 0"></pre>
    <button id="anim-play">▶ Mainkan</button>
    <button id="anim-stop">■ Stop (kembali ke awal)</button>
    <button id="anim-apply">✓ Stop (simpan posisi)</button>`;
  document.getElementById('view').append(panel);

  panel.querySelector('#anim-play').onclick = () => play();
  panel.querySelector('#anim-stop').onclick = () => stop(true);
  panel.querySelector('#anim-apply').onclick = () => stop(false);
}

let panel = null;
function openPanel() {
  panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
}

// ==================== PLAY / STOP ====================
function play() {
  const item = hooks.getSelected();
  if (!item) return;
  stop(true); // hentikan animasi lama kalau ada

  const { pos, quat } = hooks.getPivot(item);
  anim = {
    item,
    kind: panel.querySelector('#anim-kind').value,
    axis: panel.querySelector('#anim-axis').value,
    speed: Number(panel.querySelector('#anim-speed').value),
    start: { params: structuredClone(item.params), pos, quat }, // sama seperti dragStart di main.js
    time: 0,
  };
}

function stop(revert) {
  if (!anim) return;
  if (revert) {
    anim.item.params = anim.start.params; // kembalikan ke keadaan awal
    hooks.refresh(anim.item);
  }
  anim = null;
}

// Dipanggil oleh main.js kalau user mengetik / drag gizmo -> animasi berhenti
export function isAnimating(item) { return anim && anim.item === item; }
export function stopAnimation() { stop(false); }

// ==================== TIAP FRAME (dipanggil dari render loop) ====================
export function tickAnimation(dt) {
  if (!anim) return;
  anim.time += dt;

  const angle = THREE.MathUtils.degToRad(anim.speed * anim.time);
  const item = anim.item;
  const start = anim.start;

  // Reset handle virtual ke keadaan awal
  virtual.position.copy(start.pos);
  virtual.quaternion.copy(start.quat);
  virtual.scale.set(1, 1, 1);

  // TODO 1: buat quaternion rotasi sebesar `angle` terhadap sumbu anim.axis.
  //   Petunjuk: const axis = new THREE.Vector3(...);  q.setFromAxisAngle(axis, angle)
  const q = new THREE.Quaternion();

  if (anim.kind === 'spin') {
    // TODO 2: PUTAR DI TEMPAT.
    //   Pivot = pusat objek, jadi posisi TIDAK berubah, hanya orientasinya.
    //   Petunjuk: virtual.quaternion = q * start.quat  (premultiply)
    //   lalu: item.params = applyGizmo(item, start, virtual, 'rotate');
  }

  if (anim.kind === 'orbit') {
    // TODO 3: ORBIT TITIK ASAL.
    //   Posisi baru = q diterapkan ke start.pos  (vektor dari (0,0,0) ikut diputar)
    //   Orientasi juga ikut berputar (seperti bulan yang selalu menghadap bumi).
    //   Karena applyGizmo hanya memproses SATU mode, panggil dua kali:
    //     langkah a: virtual.position = start.pos diputar q
    //                p1 = applyGizmo(item, start, virtual, 'translate')
    //     langkah b: virtual.quaternion = q * start.quat
    //                item.params = applyGizmo(item, { ...start, params: p1 }, virtual, 'rotate')
    //   Catatan: objek tanpa mode 'rotate' (titik, bola) cukup langkah a saja -> cek MODES[item.type].
  }

  // TODO 4: tampilkan matriks transformasi di panel.
  //   spin  : M = T(c) · R(θ) · T(-c)   (geser ke asal, putar, geser balik)
  //   orbit : M = R(θ)
  //   Petunjuk: const m = new THREE.Matrix4().makeRotationFromQuaternion(q);
  //             lalu tulis m.elements (urutan kolom!) ke #anim-matrix dengan 2 desimal.
  showMatrix(null);

  hooks.refresh(item); // tulis ulang teks + rebuild mesh
}

function showMatrix(m) {
  const el = panel.querySelector('#anim-matrix');
  if (!m) { el.textContent = '(matriks belum diisi — TODO 4)'; return; }
  // TODO 4 (lanjutan): format 4x4. Ingat m.elements disimpan column-major:
  //   baris i, kolom j  ->  m.elements[j * 4 + i]
  el.textContent = '';
}

