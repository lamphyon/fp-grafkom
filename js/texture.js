// texture.js
// Klik kanan bulatan warna di panel kiri -> upload / hapus tekstur untuk rumus itu.

import * as THREE from 'three';

let menu = null;
export function closeTextureMenu() { menu?.remove(); menu = null; }
window.addEventListener('pointerdown', (e) => { if (menu && !menu.contains(e.target)) closeTextureMenu(); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeTextureMenu(); });

export function openTextureMenu(item, x, y, onChange, onError) {
  closeTextureMenu();
  menu = document.createElement('div');
  menu.id = 'texture-menu';
  menu.style.left = x + 'px';
  menu.style.top = y + 'px';

  const button = (text, action) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.onclick = action;
    menu.append(b);
  };
  button('Upload tekstur…', () => {
    closeTextureMenu();
    const file = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
    file.onchange = () => {
      if (!file.files[0]) return;
      const url = URL.createObjectURL(file.files[0]);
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
    file.click();
  });
  if (item.texture) {
    button('Hapus tekstur', () => {
      closeTextureMenu();
      item.texture.dispose();
      item.texture = null;
      item.dot.style.backgroundImage = '';
      onChange();
    });
  }
  document.body.append(menu);
}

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
