// lights.js
// Bola cahaya = bola kecil (visual) + THREE.PointLight (yang benar-benar menyinari objek).
// Klik: pilih & geser. Klik kanan: menu pengaturan / hapus.

import * as THREE from 'three';
import { S } from './objects.js';

export const lights = [];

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

// ---------- Menu klik kanan (markup ada di index.html: #light-menu) ----------
const menu = document.getElementById('light-menu');
const inputs = menu.querySelectorAll('[data-key]');
let current = null;   // bola cahaya yang sedang diatur
let onRemoveFn = null;

// setiap input mengubah satu properti bola: size / brightness / reach / color
inputs.forEach((input) => {
  input.addEventListener('input', () => {
    if (!current) return;
    const key = input.dataset.key;
    current[key] = input.type === 'color' ? input.value : Number(input.value);
    if (input.type !== 'color') input.nextElementSibling.value = input.value;
    updateLight(current);
  });
});
document.getElementById('light-del').onclick = () => onRemoveFn?.();

export function closeLightMenu() { menu.style.display = 'none'; }

export function openLightMenu(l, x, y, onRemove) {
  current = l;
  onRemoveFn = onRemove;
  inputs.forEach((input) => {
    input.value = l[input.dataset.key];
    if (input.type !== 'color') input.nextElementSibling.value = input.value;
  });

  menu.style.display = 'block';
  const parent = menu.parentElement;
  menu.style.left = Math.max(8, Math.min(x, parent.clientWidth - menu.offsetWidth - 8)) + 'px';
  menu.style.top = Math.max(8, Math.min(y, parent.clientHeight - menu.offsetHeight - 8)) + 'px';
}
