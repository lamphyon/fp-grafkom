import * as THREE from 'three';
import { BOUNDS } from './objects.js';

//  Setting - Default
const DEFAULTS = {
  fit: 'stretch',   // stretch| cover | contain 
  wrap: 'repeat',   // repeat | mirror | clamp
  repX: 1, repY: 1, // pengulangan
  link: true,       // X == Y 
  offX: 0, offY: 0, // geser gambar (offset) 
  rot: 0,           // derajat (rotasi)
  flipX: false, flipY: false,   // balik horizontal/vertikal
};

// Wraps setting untuk THREE.Texture
const WRAPS = {
  repeat: THREE.RepeatWrapping,
  mirror: THREE.MirroredRepeatWrapping,
  clamp: THREE.ClampToEdgeWrapping,
};

// Default
const settings = (item) => (item.texSettings ??= { ...DEFAULTS });

// Perbandingan lebar:tinggi "bidang" yang ditutupi, supaya mode rasio bisa dihitung.
// (Kubus/balok: 6 sisi, rasio berbeda, anggap persegi.)
function faceAspect(item) {
  const p = item.params;
  switch (item.type) {
    case 'surface': return (BOUNDS.x[1] - BOUNDS.x[0]) / (BOUNDS.y[1] - BOUNDS.y[0]);
    case 'sphere': return 2;                                                          // keliling : setengah keliling
    case 'cylinder': case 'cone': case 'prism': return (2 * Math.PI * p.r) / p.h;     // selimut
    default: return 1;
  }
}

// Terapkan pengaturan ke objek THREE.Texture (dipakai bersama semua mesh milik item ini)
function updateTextureTransform(item) {
  const t = item.texture;
  if (!t) return;
  const s = settings(item);
  const img = t.image;
  const ratio = (img.width / img.height) / faceAspect(item); // >1: gambar lebih lebar dari bidang
  let fx = 1, fy = 1;
  if (s.fit === 'cover') { if (ratio > 1) fx = 1 / ratio; else fy = ratio; }
  if (s.fit === 'contain') { if (ratio > 1) fy = ratio; else fx = 1 / ratio; }

  const wrap = WRAPS[s.wrap];
  const wrapChanged = t.wrapS !== wrap;
  t.wrapS = t.wrapT = wrap;
  t.center.set(0.5, 0.5); // putar & ulang dari tengah gambar
  t.repeat.set(fx * s.repX * (s.flipX ? -1 : 1), fy * s.repY * (s.flipY ? -1 : 1));
  t.offset.set(s.offX, s.offY);
  t.rotation = (s.rot * Math.PI) / 180;
  if (wrapChanged) t.needsUpdate = true;
}

// dipanggil setiap mesh dibuat ulang
export function applyTexture(item) {
  if (!item.texture) return;
  updateTextureTransform(item);
  item.group.traverse((o) => {
    if (!o.isMesh) return;
    o.material.map = item.texture;
    o.material.color.set('#ffffff'); // supaya warna asli gambar tidak tercampur
  });
}

// ==================== MENU KLIK KANAN ====================
const menu = document.getElementById('texture-menu');
const fileInput = document.getElementById('tex-file');
const adjustBtn = document.getElementById('tex-adjust');
const removeBtn = document.getElementById('tex-remove');
let target = null; // { item, onChange, onError } : rumus yang sedang diatur

export function closeTextureMenu() { menu.style.display = 'none'; }
window.addEventListener('pointerdown', (e) => { if (!menu.contains(e.target)) closeTextureMenu(); });
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeTextureMenu(); closeTexturePanel(); }
});

export function openTextureMenu(item, x, y, onChange, onError) {
  target = { item, onChange, onError };
  adjustBtn.style.display = item.texture ? 'block' : 'none';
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
    item.texture?.dispose();
    item.texture = texture;
    item.dot.style.backgroundImage = `url(${thumbnail(texture.image)})`;
    onChange(); // rebuild -> applyTexture memakai pengaturan yang tersimpan
    if (panelItem === item) openPanel(item, panel.offsetLeft, panel.offsetTop); // segarkan jendela
  }, undefined, () => { URL.revokeObjectURL(url); onError('Gambar tidak bisa dibaca'); });
};

adjustBtn.onclick = () => {
  const { item } = target;
  const x = parseFloat(menu.style.left), y = parseFloat(menu.style.top);
  closeTextureMenu();
  openPanel(item, x, y);
};

removeBtn.onclick = () => {
  const { item, onChange } = target;
  closeTextureMenu();
  closeTexturePanel(item);
  item.texture.dispose();
  item.texture = null;
  item.texSettings = null; // kembali ke pengaturan awal
  item.dot.style.backgroundImage = '';
  onChange();
};

// ==================== JENDELA "ATUR TEKSTUR" ====================
// Tidak tertutup saat klik di luar, supaya kamera bisa diputar sambil melihat hasilnya.
let panel = null, panelItem = null;

export function closeTexturePanel(item) {
  if (item && item !== panelItem) return; // hanya tutup kalau memang milik item itu
  panel?.remove();
  panel = null;
  panelItem = null;
}

function openPanel(item, x, y) {
  closeTexturePanel();
  panelItem = item;
  const s = settings(item);
  const refresh = () => updateTextureTransform(item);

  panel = document.createElement('div');
  panel.id = 'texture-panel';

  // judul (bisa di-drag) + tombol tutup
  const head = document.createElement('div');
  head.className = 'tp-head';
  const thumb = document.createElement('span');
  thumb.className = 'tp-thumb';
  thumb.style.backgroundImage = item.dot.style.backgroundImage;
  const title = document.createElement('b');
  title.textContent = 'Atur tekstur';
  const close = Object.assign(document.createElement('button'), { textContent: '×', title: 'Tutup' });
  close.onclick = () => closeTexturePanel();
  head.append(thumb, title, close);
  makeDraggable(panel, head);
  panel.append(head);

  const row = (label, ...controls) => {
    const r = document.createElement('label');
    r.className = 'tp-row';
    r.append(label, ...controls);
    panel.append(r);
    return r;
  };
  const select = (label, key, options) => {
    const el = document.createElement('select');
    for (const [value, text] of options) el.append(new Option(text, value, false, s[key] === value));
    el.onchange = () => { s[key] = el.value; refresh(); };
    row(label, el).classList.add('wide');
  };
  const slider = (label, key, min, max, step, show = (v) => v) => {
    const input = Object.assign(document.createElement('input'), { type: 'range', min, max, step });
    const out = document.createElement('output');
    const set = (v) => { input.value = v; out.value = show(Number(v)); };
    set(s[key]);
    input.oninput = () => { s[key] = Number(input.value); set(input.value); refresh(); };
    row(label, input, out);
    return { input, set };
  };
  const check = (label, key, onToggle) => {
    const input = Object.assign(document.createElement('input'), { type: 'checkbox', checked: s[key] });
    input.onchange = () => { s[key] = input.checked; onToggle?.(); refresh(); };
    const r = document.createElement('label');
    r.className = 'tp-check';
    r.append(input, label);
    return r;
  };

  select('Ukuran', 'fit', [
    ['stretch', 'Isi objek (gambar diregangkan)'],
    ['cover', 'Rasio asli – penuhi (dipotong)'],
    ['contain', 'Rasio asli – muat semua'],
  ]);
  select('Pengulangan', 'wrap', [
    ['repeat', 'Ulang (tile)'],
    ['mirror', 'Ulang bolak-balik (cermin)'],
    ['clamp', 'Tidak diulang (tepi diperpanjang)'],
  ]);

  const fx = (v) => v.toFixed(2).replace(/\.?0+$/, '') || '0';
  const X = slider('Ulang X', 'repX', 0.1, 10, 0.1, fx);
  const Y = slider('Ulang Y', 'repY', 0.1, 10, 0.1, fx);
  X.input.addEventListener('input', () => { if (s.link) { s.repY = s.repX; Y.set(s.repY); refresh(); } });
  Y.input.addEventListener('input', () => { if (s.link) { s.repX = s.repY; X.set(s.repX); refresh(); } });

  const checks = document.createElement('div');
  checks.className = 'tp-checks';
  checks.append(check('Kunci X = Y', 'link', () => { if (s.link) { s.repY = s.repX; Y.set(s.repY); } }));
  panel.append(checks);

  slider('Geser X', 'offX', -1, 1, 0.01, fx);
  slider('Geser Y', 'offY', -1, 1, 0.01, fx);
  slider('Putar', 'rot', -180, 180, 1, (v) => v + '°');

  const flips = document.createElement('div');
  flips.className = 'tp-checks';
  flips.append(check('Balik horizontal', 'flipX'), check('Balik vertikal', 'flipY'));
  panel.append(flips);

  const reset = Object.assign(document.createElement('button'), { className: 'tp-reset', textContent: 'Reset pengaturan' });
  reset.onclick = () => { Object.assign(s, DEFAULTS); refresh(); openPanel(item, panel.offsetLeft, panel.offsetTop); };
  panel.append(reset);

  panel.style.left = x + 'px';
  panel.style.top = y + 'px';
  document.body.append(panel);
  // jaga supaya tidak keluar layar
  panel.style.left = Math.max(8, Math.min(x, innerWidth - panel.offsetWidth - 8)) + 'px';
  panel.style.top = Math.max(8, Math.min(y, innerHeight - panel.offsetHeight - 8)) + 'px';
}

function makeDraggable(box, handle) {
  handle.onpointerdown = (e) => {
    if (e.target.tagName === 'BUTTON') return;
    const dx = e.clientX - box.offsetLeft, dy = e.clientY - box.offsetTop;
    handle.setPointerCapture(e.pointerId);
    handle.onpointermove = (m) => {
      box.style.left = Math.max(0, Math.min(m.clientX - dx, innerWidth - 60)) + 'px';
      box.style.top = Math.max(0, Math.min(m.clientY - dy, innerHeight - 40)) + 'px';
    };
    handle.onpointerup = () => { handle.onpointermove = handle.onpointerup = null; };
  };
}

// gambar kecil untuk bulatan di panel kiri
function thumbnail(image) {
  const c = document.createElement('canvas');
  c.width = c.height = 48;
  c.getContext('2d').drawImage(image, 0, 0, 48, 48);
  return c.toDataURL();
}
