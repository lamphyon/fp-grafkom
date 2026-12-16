// main.js
// Scene Three.js + panel kiri + gizmo (geser / putar / skala).
// Alur data:  ketik teks -> parseLine -> model -> buildObject (mesh)
//             drag gizmo -> applyGizmo -> model -> toText (teks) + buildObject

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { parseLine, toText } from './parser.js';
import { openTextureMenu, applyTexture, closeTexturePanel } from './texture.js';
import { buildObject, getPivot, applyGizmo, MODES, BOUNDS, S, setBounds, inBounds } from './objects.js';
import { initAnimation, tickAnimation, stopAnimation } from './animation.js';
import { lights, createLight, removeLight, openLightMenu, closeLightMenu } from './lights.js';

const COLORS = ['#c74440', '#2d70b3', '#388c46', '#6042a6', '#000000', '#fa7e19']; // warna Desmos
const EXAMPLES = [
  'A = (4, -3, 5)',
  'vector((3, 4, 2))',
  'z = 0.05(x^2 - y^2)',
  '(x + 5)^2 + (y - 5)^2 + (z - 2)^2 = 4',
  'box((5, 5, 1), size=(2, 3, 2))',
];

// ==================== SCENE ====================
const view = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.localClippingEnabled = true;
view.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#ffffff');

const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
camera.up.set(0, 0, 1); // sumbu z ke atas (seperti di matematika)
camera.position.set(24, -30, 20);

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.minDistance = 1;
orbit.maxDistance = 150;

// Cahaya
const ambient = new THREE.AmbientLight(0xffffff, 0.6);
scene.add(ambient);
const sun = new THREE.DirectionalLight(0xffffff, 1.8);
sun.position.set(10, -15, 25);
scene.add(sun);
const back = new THREE.DirectionalLight(0xffffff, 0.6);
back.position.set(-10, 15, -10);
scene.add(back);

// Grid + sumbu dibuat ulang setiap kali ukuran grafik berubah
const helpers = new THREE.Group();
scene.add(helpers);

// jarak "rapi" (1, 2, 5, 10, ...) terdekat ke atas
function niceStep(raw) {
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].find((n) => n * p >= raw - 1e-9) * p;
}

function addLines(pts, color, z = 0) {
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color }));
  lines.position.z = z;
  helpers.add(lines);
}

// Grid di bidang XY: garis tebal tiap 5 garis tipis, selalu pas di titik asal
function addGrid(step, color, z) {
  const pts = [], [x0, x1] = BOUNDS.x, [y0, y1] = BOUNDS.y;
  for (let i = Math.ceil(x0 / step); i * step <= x1; i++) {
    pts.push(new THREE.Vector3(i * step, y0, 0), new THREE.Vector3(i * step, y1, 0));
  }
  for (let i = Math.ceil(y0 / step); i * step <= y1; i++) {
    pts.push(new THREE.Vector3(x0, i * step, 0), new THREE.Vector3(x1, i * step, 0));
  }
  addLines(pts, color, z);
}

// Sumbu dengan ujung panah + label miring (italic) seperti Desmos
function addAxis(dir, name) {
  const k = S, [min, max] = BOUNDS[name];
  const at = (t) => dir.clone().multiplyScalar(t);
  addLines([at(min), at(max)], '#444');
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2 * k, 0.7 * k, 16), new THREE.MeshBasicMaterial({ color: '#444' }));
  tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  tip.position.copy(at(max));
  helpers.add(tip);
  helpers.add(makeLabel(name, at(max + 1.3 * k), '#222', 1.4 * k, true));
  const step = niceStep((max - min) / 10);
  for (let i = Math.ceil(min / step); i * step <= max; i++) {
    if (i === 0) continue;
    const t = Number((i * step).toFixed(2));
    helpers.add(makeLabel(String(t), at(t).addScalar(0.35 * k), '#888', 0.7 * k));
  }
}
function makeLabel(text, pos, color, size, italic = false) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.font = italic ? 'italic 84px "Times New Roman", serif' : '48px system-ui, sans-serif';
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 64, 64);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
  sprite.position.copy(pos);
  sprite.scale.set(size, size, 1);
  return sprite;
}
function buildHelpers() {
  helpers.traverse((o) => {
    if (!o.isSprite) o.geometry?.dispose(); // geometri sprite dipakai bersama
    o.material?.map?.dispose();
    o.material?.dispose();
  });
  helpers.clear();
  const major = niceStep(S * 5);
  addGrid(major / 5, '#e4e4e4', 0);
  addGrid(major, '#c4c4c4', 0.002);
  addAxis(new THREE.Vector3(1, 0, 0), 'x');
  addAxis(new THREE.Vector3(0, 1, 0), 'y');
  addAxis(new THREE.Vector3(0, 0, 1), 'z');
}
buildHelpers();

// Ukuran canvas mengikuti ukuran panel
new ResizeObserver(() => {
  const w = view.clientWidth, h = view.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}).observe(view);

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  tickAnimation(clock.getDelta()); // animation.js
  orbit.update();
  updateCtx();
  renderer.render(scene, camera);
});

// ==================== DATA OBJEK ====================
const items = [];
let nextId = 1;
let selected = null;
let selectedLight = null;

function addItem(text = '') {
  const item = {
    id: nextId++,
    color: COLORS[(nextId - 2) % COLORS.length],
    visible: true,
    label: null, type: null, params: null, // diisi oleh parseLine
    group: null,                          // mesh Three.js
  };
  items.push(item);
  createRow(item, text);
  setFromText(item, text);
  return item;
}

// Teks diketik user -> model -> mesh
function setFromText(item, text) {
  if (text.trim() === '') {
    item.type = null;
    showError(item, null);
    rebuild(item);
    if (selected === item) select(item);
    return;
  }
  try {
    const m = parseLine(text);
    // permukaan: pertahankan titik pusat gizmo kalau user hanya mengedit rumusnya
    if (item.type === 'surface' && m.type === 'surface') m.params.anchor = item.params.anchor;
    item.label = m.label; item.type = m.type; item.params = m.params;
    showError(item, null);
    rebuild(item);
    if (selected === item) select(item); // jenis bisa berubah -> refresh gizmo
  } catch (e) {
    showError(item, e.message); // mesh lama tetap ditampilkan
  }
}

// Model -> mesh (hapus yang lama, buat yang baru)
function rebuild(item) {
  if (item.group) {
    scene.remove(item.group);
    item.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    item.group = null;
  }
  if (!item.type) return;
  item.group = buildObject(item);
  item.group.userData.item = item;
  item.group.visible = item.visible;
  applyTexture(item);
  scene.add(item.group);
}

function removeItem(item) {
  if (selected === item) select(null);
  item.type = null;
  rebuild(item);
  closeTexturePanel(item);
  item.texture?.dispose();
  item.row.remove();
  item.errEl.remove();
  items.splice(items.indexOf(item), 1);
}

// ==================== PANEL KIRI ====================
const list = document.getElementById('list');

// Baris disalin dari <template id="row-template"> di index.html
const rowTemplate = document.getElementById('row-template');

function createRow(item, text) {
  const frag = rowTemplate.content.cloneNode(true);
  const row = frag.querySelector('.row');
  const dot = frag.querySelector('.dot');
  const input = frag.querySelector('input');
  const errEl = frag.querySelector('.err-msg');

  dot.style.background = item.color;
  dot.style.borderColor = item.color;
  dot.oncontextmenu = (e) => {
    e.preventDefault();
    openTextureMenu(item, e.clientX, e.clientY, () => rebuild(item), (msg) => showError(item, msg));
  };
  dot.onclick = () => {
    item.visible = !item.visible;
    dot.classList.toggle('hidden', !item.visible);
    if (item.group) item.group.visible = item.visible;
    if (!item.visible && selected === item) select(null);
  };

  input.value = text;
  input.addEventListener('input', () => { stopAnimation(); setFromText(item, input.value); });
  input.addEventListener('focus', () => select(item));

  frag.querySelector('.del').onclick = () => removeItem(item);

  list.append(frag);
  item.row = row; item.input = input; item.errEl = errEl; item.dot = dot;
}

function showError(item, msg) {
  item.row.classList.toggle('error', !!msg);
  item.errEl.textContent = msg || '';
  item.errEl.style.display = msg ? 'block' : 'none';
}

document.getElementById('add').onclick = () => addItem('').input.focus();

// ==================== GIZMO ====================
// Gizmo menempel ke "handle" (Object3D kosong) yang diletakkan di titik pusat objek terpilih.
const handle = new THREE.Object3D();
scene.add(handle);

const gizmo = new TransformControls(camera, renderer.domElement);
gizmo.setSpace('local');
gizmo.setTranslationSnap(0.1);
gizmo.setRotationSnap(THREE.MathUtils.degToRad(5));
gizmo.setScaleSnap(0.05);
scene.add(gizmo.getHelper());

// Matikan orbit kamera selama gizmo sedang di-drag
gizmo.addEventListener('dragging-changed', (e) => { orbit.enabled = !e.value; dragging = e.value; });

let dragStart = null;
gizmo.addEventListener('mouseDown', () => {
  if (!selected) return; // yang digeser bola cahaya
  stopAnimation(); // drag gizmo menghentikan animasi
  dragStart = {
    params: structuredClone(selected.params),
    pos: handle.position.clone(),
    quat: handle.quaternion.clone(),
  };
});
gizmo.addEventListener('objectChange', () => {
  if (!dragStart || !selected) return;
  selected.params = applyGizmo(selected, dragStart, handle, gizmo.mode);
  selected.input.value = toText(selected); // teks di kiri ikut berubah
  showError(selected, null);
  rebuild(selected);
});
gizmo.addEventListener('mouseUp', () => {
  dragStart = null;
  if (selected) placeHandle(selected);
});

function placeHandle(item) {
  const { pos, quat } = getPivot(item);
  handle.position.copy(pos);
  handle.quaternion.copy(quat);
  handle.scale.set(1, 1, 1);
}

function select(item) {
  selectedLight = null;
  closeLightMenu();
  if (selected) selected.row.classList.remove('selected');
  selected = item && item.type && item.visible ? item : null;
  if (selected) selected.row.classList.add('selected');

  if (selected) {
    placeHandle(selected);
    gizmo.attach(handle);
    applyMode();
  } else {
    gizmo.detach();
  }
  updateToolbar();
}

// ==================== MODE (GESER / PUTAR / SKALA) ====================
// Tombol selalu bisa diklik. Pilihan diingat (preferred) dan dipakai saat objek dipilih.
let preferred = 'translate';
let dragging = false;
const buttons = [...document.querySelectorAll('[data-mode]')];
buttons.forEach((b) => (b.onclick = () => setMode(b.dataset.mode)));

function setMode(mode) { preferred = mode; applyMode(); }

function applyMode() {
  if (selectedLight) { updateToolbar(); return; } // bola cahaya hanya bisa digeser
  let mode = preferred;
  if (selected) {
    const allowed = MODES[selected.type];
    if (!allowed.includes(mode)) mode = allowed[0];
    // permukaan z = f(x,y) hanya boleh diputar terhadap sumbu z
    const onlyZ = selected.type === 'surface' && mode === 'rotate';
    gizmo.showX = !onlyZ;
    gizmo.showY = !onlyZ;
  }
  gizmo.setMode(mode);
  updateToolbar();
}

function updateToolbar() {
  const allowed = selectedLight ? ['translate'] : selected ? MODES[selected.type] : ALL_MODES;
  const current = selected || selectedLight ? gizmo.mode : preferred;
  for (const b of buttons) {
    b.disabled = !allowed.includes(b.dataset.mode);
    b.classList.toggle('active', current === b.dataset.mode);
  }
}
const ALL_MODES = ['translate', 'rotate', 'scale'];

// Menu kecil melayang di dekat objek yang dipilih
const ctx = document.getElementById('ctx');
const tmp = new THREE.Vector3();
function updateCtx() {
  if (!selected || dragging) { ctx.style.display = 'none'; return; }
  tmp.copy(handle.position).project(camera);
  if (tmp.z > 1) { ctx.style.display = 'none'; return; }
  const w = view.clientWidth, h = view.clientHeight;
  const x = (tmp.x * 0.5 + 0.5) * w, y = (-tmp.y * 0.5 + 0.5) * h;
  ctx.style.display = 'flex';
  ctx.style.left = Math.min(Math.max(x, 160), w - 160) + 'px';
  ctx.style.top = Math.min(Math.max(y - 64, 56), h - 50) + 'px';
}

// Zoom & kembali ke tampilan awal
function zoom(f) {
  const v = camera.position.clone().sub(orbit.target).multiplyScalar(f);
  camera.position.copy(orbit.target).add(v);
}
document.getElementById('zin').onclick = () => zoom(0.8);
document.getElementById('zout').onclick = () => zoom(1.25);
document.getElementById('home').onclick = () => {
  camera.position.set(24, -30, 20).multiplyScalar(S);
  orbit.target.set(0, 0, 0);
};

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return; // sedang mengetik
  if (e.key === 'w') setMode('translate');
  if (e.key === 'e') setMode('rotate');
  if (e.key === 'r') setMode('scale');
  if (e.key === 'Escape') select(null);
  if (e.key === 'Delete' && selectedLight) deleteLight(selectedLight);
});

// ==================== KLIK UNTUK MEMILIH ====================
const raycaster = new THREE.Raycaster();
let downPos = null, downOnGizmo = false;

renderer.domElement.addEventListener('pointerdown', (e) => {
  closeLightMenu();
  downPos = [e.clientX, e.clientY];
  downOnGizmo = gizmo.axis !== null; // klik di gizmo, bukan memilih objek
});

renderer.domElement.addEventListener('pointerup', (e) => {
  if (!downPos || (downOnGizmo && e.button !== 2)) return;
  const moved = Math.hypot(e.clientX - downPos[0], e.clientY - downPos[1]);
  if (moved > 4) return; // itu tadi memutar kamera, bukan klik

  const rect = renderer.domElement.getBoundingClientRect();
  const mouse = new THREE.Vector2(
    ((e.clientX - rect.left) / rect.width) * 2 - 1,
    -((e.clientY - rect.top) / rect.height) * 2 + 1,
  );
  raycaster.setFromCamera(mouse, camera);

  // bola cahaya diprioritaskan karena kecil
  const lightHit = raycaster.intersectObjects(lights.map((l) => l.ball), false)[0];
  if (lightHit) {
    const light = lights.find((l) => l.ball === lightHit.object);
    if (document.activeElement) document.activeElement.blur();
    selectLight(light);
    if (e.button === 2) {
      openLightMenu(light, e.clientX - rect.left + 12, e.clientY - rect.top, () => deleteLight(light));
    }
    return;
  }
  const groups = items.filter((it) => it.group && it.visible).map((it) => it.group);
  // bagian yang terpotong (di luar batas) tidak bisa diklik
  const hit = raycaster.intersectObjects(groups, true)
    .find((h) => !h.object.material.clippingPlanes || inBounds(h.point));

  let obj = hit?.object;
  while (obj && !obj.userData.item) obj = obj.parent;
  const item = obj?.userData.item || null;

  if (document.activeElement) document.activeElement.blur();
  select(item);
  item?.row.scrollIntoView({ block: 'nearest' });
});

// ==================== BOLA CAHAYA ====================
function selectLight(light) {
  select(null);
  selectedLight = light;
  gizmo.setMode('translate');
  gizmo.showX = gizmo.showY = true;
  gizmo.attach(light.group);
  updateToolbar();
}

// Cahaya ruangan = ambient + dua directional light bawaan
const room = document.getElementById('room');
let roomTouched = false;
function setRoom(percent) {
  const f = percent / 100;
  ambient.intensity = 0.6 * f;
  sun.intensity = 1.8 * f;
  back.intensity = 0.6 * f;
  room.value = percent;
  document.getElementById('room-out').value = percent + '%';
}
room.oninput = () => { roomTouched = true; setRoom(Number(room.value)); };

document.getElementById('add-light').onclick = () => {
  // redupkan ruangan supaya efek bola langsung terlihat
  if (!lights.length && !roomTouched) setRoom(30);
  selectLight(createLight(scene));
};

function deleteLight(light) {
  select(null);
  removeLight(scene, light);
  if (!lights.length && !roomTouched) setRoom(100);
}

// ==================== UKURAN GRAFIK ====================
const rangeInput = document.getElementById('range');

function refreshGraph(oldS) {
  zoom(S / oldS); // kamera ikut menyesuaikan
  orbit.maxDistance = Math.max(150, 150 * S);
  camera.far = Math.max(500, 400 * S);
  camera.updateProjectionMatrix();
  buildHelpers();
  items.forEach(rebuild);
}
// satu slider untuk semua sisi
rangeInput.oninput = () => {
  const oldS = S, value = Number(rangeInput.value);
  for (const axis of ['x', 'y', 'z']) {
    setBounds(axis, 0, value);
    setBounds(axis, 1, value);
  }
  document.getElementById('range-out').value = value;
  refreshGraph(oldS);
};

// ==================== MULAI ====================
EXAMPLES.forEach((t) => addItem(t));
updateToolbar();

// ==================== ANIMASI (animation.js) ====================
initAnimation({
  getSelected: () => selected,
  getPivot,
  refresh: (item) => {
    item.input.value = toText(item);
    showError(item, null);
    rebuild(item);
    if (item === selected && !dragging) placeHandle(item);
  },
});

// ==================== SIDEBAR ====================
{
  const app = document.getElementById('app');
  const panel = document.getElementById('panel');
  const resizer = document.getElementById('resizer');
  const MIN = 200;
  const DEFAULT = 380;

  const setWidth = (w) => {
    const max = Math.max(MIN, innerWidth * 0.7);
    panel.style.width = Math.min(max, Math.max(MIN, w)) + 'px';
  };

  resizer.onpointerdown = (e) => {
    resizer.setPointerCapture(e.pointerId);
    resizer.classList.add('dragging');
    document.body.style.userSelect = 'none';
    resizer.onpointermove = (m) => setWidth(m.clientX - panel.getBoundingClientRect().left);
    resizer.onpointerup = () => {
      resizer.onpointermove = resizer.onpointerup = null;
      resizer.classList.remove('dragging');
      document.body.style.userSelect = '';
    };
  };
  resizer.ondblclick = () => setWidth(DEFAULT);

  document.getElementById('toggle-panel').onclick = () => app.classList.toggle('collapsed');
}
