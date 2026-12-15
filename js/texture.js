// texture.js
// Klik kanan bulatan warna di panel kiri -> upload / hapus tekstur untuk rumus itu.
// Markup menu ada di index.html (#texture-menu, #tex-file).

import * as THREE from 'three';

const menu = document.getElementById('texture-menu');
const fileInput = document.getElementById('tex-file');
const removeBtn = document.getElementById('tex-remove');
let target = null; // { item, onChange, onError } : rumus yang sedang diatur

export function closeTextureMenu() { menu.style.display = 'none'; }
window.addEventListener('pointerdown', (e) => { if (!menu.contains(e.target)) closeTextureMenu(); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeTextureMenu(); });

export function openTextureMenu(item, x, y, onChange, onError) {
  target = { item, onChange, onError };
  removeBtn.style.display = item.texture ? 'block' : 'none';
  menu.style.left = x + 'px';
  menu.style.top = y + 'px';
  menu.style.display = 'flex';
}

document.getElementById('tex-upload').onclick = () => {
  closeTextureMenu();
  fileInput.value = '';
  fileInput.click();
};

fileInput.onchange = () => {
  const { item, onChange, onError } = target;
  if (!fileInput.files[0]) return;
  const url = URL.createObjectURL(fileInput.files[0]);
  new THREE.TextureLoader().load(url, (texture) => {
    URL.revokeObjectURL(url);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    item.texture?.dispose();
    item.texture = texture;
    item.dot.style.backgroundImage = `url(${thumbnail(texture.image)})`;
    onChange();
  }, undefined, () => { URL.revokeObjectURL(url); onError('Gambar tidak bisa dibaca'); });
};

removeBtn.onclick = () => {
  const { item, onChange } = target;
  closeTextureMenu();
  item.texture.dispose();
  item.texture = null;
  item.dot.style.backgroundImage = '';
  onChange();
};

// gambar kecil untuk bulatan di panel kiri
function thumbnail(image) {
  const c = document.createElement('canvas');
  c.width = c.height = 48;
  c.getContext('2d').drawImage(image, 0, 0, 48, 48);
  return c.toDataURL();
}

// dipanggil setiap mesh dibuat ulang
export function applyTexture(item) {
  if (!item.texture) return;
  item.group.traverse((o) => {
    if (!o.isMesh) return;
    o.material.map = item.texture;
    o.material.color.set('#ffffff'); // supaya warna asli gambar tidak tercampur
  });
}
