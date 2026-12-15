// parser.js
// Mengubah teks (input di panel kiri) menjadi "model" objek, dan sebaliknya.
// Model = { label, type, params }. Semua perubahan (ketik / drag) lewat model ini.

const math = window.math; // math.js di-load lewat <script> di index.html

// ---------- Format angka ----------
export function fmt(n, dec = 2) {
  const p = Math.pow(10, dec);
  let v = Math.round(n * p) / p;
  if (Object.is(v, -0)) v = 0;
  return String(v);
}
const fmtVec = (v) => `(${v.map((n) => fmt(n)).join(', ')})`;

// ---------- Preprocessing teks ----------
// "π" -> "pi", "xy" -> "x*y" (math.js menganggap "xy" sebagai satu variabel)
function prep(s) {
  return s
    .replace(/π/g, 'pi')
    .replace(/·/g, '*')
    .replace(/\b[xyz]{2,}\b/g, (m) => m.split('').join('*'));
}

// Memecah "a, (1,2), b" berdasarkan koma di level paling luar
function splitTop(s) {
  const out = [];
  let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  if (cur.trim() !== '') out.push(cur.trim());
  return out;
}

// "(1, 2, 3)" -> [1, 2, 3] ;  "2*pi" -> 6.28
function evalValue(s) {
  s = s.trim();
  if (s.startsWith('(') && s.endsWith(')')) {
    const parts = splitTop(s.slice(1, -1));
    if (parts.length === 3) return parts.map((p) => Number(math.evaluate(prep(p))));
  }
  const v = math.evaluate(prep(s));
  if (typeof v !== 'number' || !isFinite(v)) throw new Error(`Nilai tidak valid: ${s}`);
  return v;
}

// ---------- Daftar bangun ruang & argumennya ----------
// urutan argumen posisional; nilai default kalau tidak diisi
export const SOLIDS = {
  sphere:   { args: ['center', 'r'],              def: { r: 1 } },
  box:      { args: ['center', 'size'],           def: { size: [2, 2, 2] } },
  cube:     { args: ['center', 'size'],           def: { size: 2 } },
  cylinder: { args: ['center', 'r', 'h'],         def: { r: 1, h: 2 } },
  cone:     { args: ['center', 'r', 'h'],         def: { r: 1, h: 2 } },
  pyramid:  { args: ['center', 'base', 'h'],      def: { base: 2, h: 2 } },
  prism:    { args: ['center', 'sides', 'r', 'h'], def: { sides: 6, r: 1, h: 2 } },
};

// ---------- TEKS -> MODEL ----------
export function parseLine(raw) {
  let text = raw.trim();
  if (text === '') throw new Error('Kosong');

  // Label opsional: "A = (1,2,3)" atau "s = sphere(...)" (x, y, z tidak boleh jadi label)
  let label = null;
  const lm = text.match(/^([A-Za-z]\w*)\s*=\s*(.+)$/);
  if (lm && !['x', 'y', 'z'].includes(lm[1]) && (!lm[2].includes('=') || /^[a-z]+\s*\(/i.test(lm[2]))) {
    label = lm[1];
    text = lm[2].trim();
  }

  // 1) Titik: (1, 2, 3)
  if (/^\(.*\)$/.test(text) && splitTop(text.slice(1, -1)).length === 3) {
    return { label, type: 'point', params: { p: evalValue(text) } };
  }

  // 2) Fungsi: vector(...), segment(...), sphere(...), box(...), dst.
  const fm = text.match(/^([a-z]+)\s*\((.*)\)$/i);
  if (fm) {
    const name = fm[1].toLowerCase();
    if (name in SOLIDS || name === 'vector' || name === 'segment') return parseFunction(label, name, fm[2]);
    if (!text.includes('=')) throw new Error(`Fungsi "${fm[1]}" tidak dikenal`);
  }

  // 3) Persamaan dengan "="
  const sides = text.split('=');
  if (sides.length !== 2) throw new Error('Format tidak dikenali');
  const lhs = prep(sides[0].trim());
  const rhs = prep(sides[1].trim());

  // 3a) z = f(x, y)  -> permukaan
  if (lhs === 'z' && !/\bz\b/.test(rhs)) {
    const node = math.parse(rhs);
    checkSymbols(node, ['x', 'y']);
    return { label, type: 'surface', params: { expr: node.toString({ implicit: 'show' }), anchor: [0, 0] } };
  }

  // 3b) F(x,y,z) = lhs - rhs = 0  -> cek apakah bidang atau bola
  const node = math.parse(`(${lhs}) - (${rhs})`);
  checkSymbols(node, ['x', 'y', 'z']);
  const F = node.compile();
  const f = (x, y, z) => F.evaluate({ x, y, z });

  const plane = detectPlane(f);
  if (plane) return { label, type: 'plane', params: plane };

  const sphere = detectSphere(f);
  if (sphere) return { label, type: 'sphere', params: { ...sphere, form: 'eq' } };

  throw new Error('Persamaan ini belum didukung (hanya z = f(x,y), bidang, dan bola)');
}

function parseFunction(label, name, argStr) {
  const args = splitTop(argStr);
  const pos = [], kw = {};
  for (const a of args) {
    const m = a.match(/^([a-z]+)\s*=\s*(.+)$/i);
    if (m) kw[m[1].toLowerCase()] = evalValue(m[2]);
    else pos.push(evalValue(a));
  }

  if (name === 'vector') {
    // vector((vx,vy,vz))  atau  vector((pangkal), (komponen))
    if (pos.length === 1) return { label, type: 'vector', params: { tail: [0, 0, 0], v: pos[0] } };
    if (pos.length === 2) return { label, type: 'vector', params: { tail: pos[0], v: pos[1] } };
    throw new Error('vector butuh 1 atau 2 titik');
  }
  if (name === 'segment') {
    if (pos.length !== 2) throw new Error('segment butuh 2 titik');
    return { label, type: 'segment', params: { a: pos[0], b: pos[1] } };
  }

  const spec = SOLIDS[name];
  if (!spec) throw new Error(`Fungsi "${name}" tidak dikenal`);
  const params = { ...spec.def, rotate: [0, 0, 0] };
  spec.args.forEach((key, i) => { if (pos[i] !== undefined) params[key] = pos[i]; });
  Object.assign(params, kw);
  if (!Array.isArray(params.center)) throw new Error('Argumen pertama harus titik pusat, mis. (0,0,0)');
  if (name === 'box' && !Array.isArray(params.size)) params.size = [params.size, params.size, params.size];
  if (name === 'sphere') params.form = 'func';
  return { label, type: name, params };
}

// Pastikan hanya variabel yang diizinkan yang dipakai
function checkSymbols(node, allowed) {
  const consts = ['pi', 'e'];
  node.traverse((n, path, parent) => {
    if (n.isSymbolNode && !(parent && parent.isFunctionNode && path === 'fn')) {
      if (!allowed.includes(n.name) && !consts.includes(n.name)) {
        throw new Error(`Variabel "${n.name}" tidak dikenal`);
      }
    }
  });
}

// Bidang: F linear -> a x + b y + c z + k = 0
function detectPlane(f) {
  const k = f(0, 0, 0);
  const a = f(1, 0, 0) - k, b = f(0, 1, 0) - k, c = f(0, 0, 1) - k;
  if (!samePoints(f, (x, y, z) => a * x + b * y + c * z + k)) return null;
  if (a === 0 && b === 0 && c === 0) return null;
  return { n: [a, b, c], d: -k };
}

// Bola: F = A(x²+y²+z²) + Dx + Ey + Gz + H
function detectSphere(f) {
  const H = f(0, 0, 0);
  const coef = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(([i, j, l]) => {
    const p = f(i, j, l), m = f(-i, -j, -l);
    return { A: (p + m) / 2 - H, D: (p - m) / 2 };
  });
  const A = coef[0].A;
  if (Math.abs(A) < 1e-9 || coef.some((c) => Math.abs(c.A - A) > 1e-9)) return null;
  const [D, E, G] = coef.map((c) => c.D);
  if (!samePoints(f, (x, y, z) => A * (x * x + y * y + z * z) + D * x + E * y + G * z + H)) return null;
  const center = [-D / (2 * A), -E / (2 * A), -G / (2 * A)];
  const r2 = center.reduce((s, v) => s + v * v, 0) - H / A;
  if (r2 <= 0) return null;
  return { center, r: Math.sqrt(r2) };
}

// Bandingkan dua fungsi di beberapa titik acak
function samePoints(f, g) {
  const pts = [[0.3, -1.7, 2.2], [-2.1, 0.8, -0.6], [1.9, 2.4, -3.1], [-0.7, -2.6, 1.3]];
  return pts.every(([x, y, z]) => {
    const a = f(x, y, z), b = g(x, y, z);
    return isFinite(a) && Math.abs(a - b) < 1e-6 * (1 + Math.abs(a));
  });
}

// ---------- MODEL -> TEKS ----------
export function toText(item) {
  const p = item.params;
  let body;
  switch (item.type) {
    case 'point':
      body = fmtVec(p.p); break;
    case 'vector':
      body = p.tail.every((v) => v === 0) ? `vector(${fmtVec(p.v)})` : `vector(${fmtVec(p.tail)}, ${fmtVec(p.v)})`;
      break;
    case 'segment':
      body = `segment(${fmtVec(p.a)}, ${fmtVec(p.b)})`; break;
    case 'plane':
      body = planeText(p); break;
    case 'surface':
      body = `z = ${prettyExpr(p.expr)}`; break;
    case 'sphere':
      body = p.form === 'eq' ? sphereEqText(p) : `sphere(${fmtVec(p.center)}, r=${fmt(p.r)})`;
      break;
    default: { // bangun ruang lain
      const spec = SOLIDS[item.type];
      const parts = [fmtVec(p.center)];
      for (const key of spec.args.slice(1)) {
        const v = p[key];
        parts.push(`${key}=${Array.isArray(v) ? fmtVec(v) : fmt(v)}`);
      }
      if (p.rotate.some((v) => Math.abs(v) > 0.001)) parts.push(`rotate=${fmtVec(p.rotate)}`);
      body = `${item.type}(${parts.join(', ')})`;
    }
  }
  return item.label ? `${item.label} = ${body}` : body;
}

// "2x + y - z = 4"
function planeText({ n, d }) {
  const names = ['x', 'y', 'z'];
  let s = '';
  n.forEach((c, i) => {
    c = Number(fmt(c));
    if (c === 0) return;
    const abs = Math.abs(c);
    const term = (abs === 1 ? '' : fmt(abs)) + names[i];
    if (s === '') s = (c < 0 ? '-' : '') + term;
    else s += (c < 0 ? ' - ' : ' + ') + term;
  });
  return `${s || '0'} = ${fmt(d)}`;
}

// "(x - 1)^2 + (y + 2)^2 + z^2 = 4"
function sphereEqText({ center, r }) {
  const names = ['x', 'y', 'z'];
  const terms = center.map((c, i) => {
    const v = Number(fmt(c));
    if (v === 0) return `${names[i]}^2`;
    return `(${names[i]} ${v > 0 ? '-' : '+'} ${fmt(Math.abs(v))})^2`;
  });
  return `${terms.join(' + ')} = ${fmt(r * r)}`;
}

// Rapikan tampilan ekspresi math.js: "2 * x ^ 2" -> "2x^2"
function prettyExpr(expr) {
  return expr
    .replace(/ \^ /g, '^')
    .replace(/(\d) \* ([a-z(])/g, '$1$2');
}

// ---------- Transformasi permukaan z = f(x,y) ----------
// Ganti x, y di ekspresi dengan ekspresi lain, lalu sederhanakan.
// t = { dx, dy, dz, sx, sy, sz, angle } ; anchor = titik pusat transformasi
export function transformSurface(expr, anchor, az, t) {
  const [ax, ay] = anchor;
  let X = 'x', Y = 'y';
  let zWrap = (f) => f;

  if (t.dx || t.dy || t.dz) {
    X = `(x - ${t.dx})`;
    Y = `(y - ${t.dy})`;
    zWrap = (f) => `(${f}) + ${t.dz}`;
  } else if (t.angle) {
    const c = Math.cos(t.angle).toFixed(3), s = Math.sin(t.angle).toFixed(3);
    X = `(${ax} + ${c} * (x - ${ax}) + ${s} * (y - ${ay}))`;
    Y = `(${ay} - ${s} * (x - ${ax}) + ${c} * (y - ${ay}))`;
  } else if (t.sx !== 1 || t.sy !== 1 || t.sz !== 1) {
    X = `(${ax} + (x - ${ax}) / ${t.sx})`;
    Y = `(${ay} + (y - ${ay}) / ${t.sy})`;
    zWrap = (f) => `${az} + ${t.sz} * ((${f}) - ${az})`;
  } else {
    return expr;
  }

  const xNode = math.parse(X), yNode = math.parse(Y);
  const replaced = math.parse(expr).transform((n) => {
    if (n.isSymbolNode && n.name === 'x') return xNode.cloneDeep();
    if (n.isSymbolNode && n.name === 'y') return yNode.cloneDeep();
    return n;
  });
  const full = zWrap(replaced.toString());
  let simple = math.simplify(full, {}, { exactFractions: false });
  // bulatkan konstanta supaya tidak muncul 0.30000000004
  simple = simple.transform((n) => (n.isConstantNode && typeof n.value === 'number')
    ? new math.ConstantNode(Number(fmt(n.value, 3))) : n);
  return simple.toString({ implicit: 'show' });
}

// Fungsi f(x,y) yang bisa dievaluasi cepat
export function compileSurface(expr) {
  const c = math.compile(expr);
  return (x, y) => {
    try { return Number(c.evaluate({ x, y })); } catch { return NaN; }
  };
}
