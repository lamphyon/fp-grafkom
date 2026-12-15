// lights.js
// Bola cahaya = bola kecil (visual) + THREE.PointLight (yang benar-benar menyinari objek).
// Klik: pilih & geser. Klik kanan: menu pengaturan / hapus.

import * as THREE from 'three';
import { S } from './objects.js';

export const lights = [];

// [kunci, label, min, max, langkah]
const SLIDERS = [
  ['size', 'Ukuran', 0.1, 5, 0.1],
  ['brightness', 'Kecerahan', 0, 300, 1],
  ['reach', 'Jangkauan', 1, 500, 1],
];

export function createLight(scene) {
  const k = S, n = lights.length;
  const light = {
    size: Math.min(5, Math.max(0.1, 0.4 * k)),
    brightness: Math.min(300, Math.max(5, Math.round(30 * k))),
    reach: Math.min(500, Math.max(1, Math.round(30 * k))),
    color: '#ffcc55',
    group: new THREE.Group(),
  };
  light.ball = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshBasicMaterial());
  light.halo = new THREE.Mesh(new THREE.SphereGeometry(1.6, 32, 16),
    new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
  light.point = new THREE.PointLight(0xffffff, 1, 1, 1); // decay 1: meredup sebanding jarak
  light.group.add(light.ball, light.halo, light.point);
  light.group.position.set((4 - 3 * (n % 4)) * k, -4 * k, 6 * k);
  updateLight(light);
  scene.add(light.group);
  lights.push(light);
  return light;
}

function updateLight(l) {
  l.ball.scale.setScalar(l.size);
  l.halo.scale.setScalar(l.size);
  l.ball.material.color.set(l.color);
  l.halo.material.color.set(l.color);
  l.halo.material.opacity = Math.min(0.5, l.brightness / 200);
  l.point.color.set(l.color);
  l.point.intensity = l.brightness;
  l.point.distance = l.reach;
}

export function removeLight(scene, l) {
  scene.remove(l.group);
  for (const m of [l.ball, l.halo]) { m.geometry.dispose(); m.material.dispose(); }
  l.point.dispose();
  lights.splice(lights.indexOf(l), 1);
}

// ---------- Menu klik kanan ----------
const menu = document.getElementById('light-menu');

export function closeLightMenu() { menu.style.display = 'none'; }

export function openLightMenu(l, x, y, onRemove) {
  menu.innerHTML = '<b>Bola cahaya</b>';
  const row = (text, input) => {
    const el = document.createElement('label');
    const out = document.createElement('output');
    el.append(text, input, out);
    menu.append(el);
    return out;
  };
  for (const [key, text, min, max, step] of SLIDERS) {
    const input = Object.assign(document.createElement('input'), { type: 'range', min, max, step });
    input.value = l[key];
    const out = row(text, input);
    out.value = input.value;
    input.oninput = () => { l[key] = Number(input.value); out.value = input.value; updateLight(l); };
  }
  const color = Object.assign(document.createElement('input'), { type: 'color', value: l.color });
  color.oninput = () => { l.color = color.value; updateLight(l); };
  row('Warna', color);
  const del = Object.assign(document.createElement('button'), { textContent: 'Hapus bola' });
  del.onclick = onRemove;
  menu.append(del);

  menu.style.display = 'block';
  const parent = menu.parentElement;
  menu.style.left = Math.max(8, Math.min(x, parent.clientWidth - menu.offsetWidth - 8)) + 'px';
  menu.style.top = Math.max(8, Math.min(y, parent.clientHeight - menu.offsetHeight - 8)) + 'px';
}
