# Grafik 3D (mirip Desmos 3D sederhana)

Tulis rumus di panel kiri → grafik muncul di kanan.
Klik objek di grafik → geser / putar / skala dengan gizmo → rumus di kiri ikut berubah.

## Cara menjalankan

Karena memakai ES module, file **tidak bisa** dibuka langsung (`file://`). Jalankan server lokal dari folder ini:

```bash
python3 -m http.server 8000
```

Lalu buka http://localhost:8000. Bisa juga pakai ekstensi **Live Server** di VS Code.
Butuh internet (Three.js dan math.js di-load dari CDN).

## Struktur file

| File | Isi |
|---|---|
| `index.html` | semua markup HTML (panel, menu, panel animasi, template baris) + load library |
| `style.css` | tampilan |
| `js/parser.js` | **teks ↔ model**: `parseLine()` (teks → model), `toText()` (model → teks), `transformSurface()` |
| `js/objects.js` | **model → mesh** (`buildObject`), titik pusat gizmo (`getPivot`), **gizmo → model** (`applyGizmo`) |
| `js/animation.js` | animasi putar di tempat / orbit + tampilan matriks |
| `js/texture.js` | menu klik kanan tekstur + jendela "Atur tekstur" |
| `js/main.js` | scene, kamera, panel kiri, gizmo, klik untuk memilih, ubah lebar sidebar |

## Ide utama

Teks dan grafik sama-sama "tampilan" dari satu **model** (`{ type, params }`):

```
ketik teks ──parseLine──▶ MODEL ──buildObject──▶ mesh 3D
                            ▲
drag gizmo ──applyGizmo─────┘──toText──▶ teks di kiri
```

- Saat drag dimulai, parameter awal disimpan. Setiap gerakan dihitung **dari keadaan awal** (bukan dari frame sebelumnya) supaya pembulatan tidak menumpuk.
- Gizmo memakai `TransformControls` bawaan Three.js. Gizmo ditempel ke objek kosong (`handle`) di titik pusat objek, bukan ke mesh-nya langsung.
- Permukaan `z = f(x,y)`: digeser dengan mengganti `x → (x - h)`, `y → (y - k)` lalu `+ c`, kemudian disederhanakan dengan `math.simplify`.
- Bidang dan bola yang ditulis sebagai persamaan dikenali secara numerik: fungsinya dievaluasi di beberapa titik untuk mencari koefisiennya.

## Penulisan

| Objek | Contoh |
|---|---|
| Titik | `A = (1, 2, 3)` |
| Vektor | `vector((2, 1, 3))` atau `vector((pangkal), (komponen))` |
| Ruas garis | `segment((0,0,0), (3,2,1))` |
| Bidang | `2x + y - z = 4` |
| Permukaan | `z = x^2 + y^2`, `z = sin(x) * cos(y)` |
| Bola | `x^2 + y^2 + z^2 = 4` atau `sphere((0,0,0), r=2)` |
| Balok / kubus | `box((0,0,1), size=(2,3,1))`, `cube((0,0,0), size=2)` |
| Tabung / kerucut | `cylinder((0,0,0), r=1, h=3)`, `cone((0,0,0), r=1, h=2)` |
| Limas / prisma | `pyramid((0,0,0), base=2, h=3)`, `prism((0,0,0), sides=6, r=1, h=2)` |
| Rotasi bangun ruang | tambahkan `rotate=(0, 0, 45)` (derajat) |

Semua bangun ruang memakai **titik pusat** sebagai acuan.

## Kontrol

- **Klik** objek atau baris di kiri untuk memilih. **Esc** untuk batal pilih.
- **W / E / R** (atau tombol di kiri atas): Geser / Putar / Skala.
- Tarik panah (1 sumbu), kotak kecil (bidang 2 sumbu), atau cincin (rotasi).
- Mode yang tidak berlaku otomatis dinonaktifkan. Contoh: titik hanya bisa digeser, bola tidak bisa diputar, permukaan `z = f(x,y)` hanya bisa diputar terhadap sumbu z.
- Klik titik warna di kiri untuk menyembunyikan/menampilkan objek.

## Ukuran grafik dan bola cahaya

- **Ukuran grafik** (kanan bawah): satu slider untuk semua sisi, ±2 sampai ±100.
- **+ Bola cahaya**: menambah point light. Klik untuk memilih lalu geser, **klik kanan** untuk mengatur ukuran, kecerahan, jangkauan, warna, atau menghapus (bisa juga tombol Delete).
- Ukuran hanya mengubah besar bola; yang memengaruhi pencahayaan adalah kecerahan, jangkauan, warna, dan posisi. Belum ada bayangan.
- **Cahaya ruangan**: redupkan supaya efek bola lebih jelas.

- **Tekstur**: klik kanan bulatan warna di panel kiri untuk upload, mengatur, atau menghapus tekstur. Tekstur tidak tersimpan setelah halaman dimuat ulang.
- **Atur tekstur…** (muncul setelah ada tekstur): jendela kecil yang bisa digeser, tidak menutup saat kamera diputar. Pilihan: ukuran (isi objek / rasio asli dipotong / rasio asli muat semua), pengulangan (ulang / cermin / tidak diulang), ulang X & Y (bisa dikunci), geser, putar, balik horizontal/vertikal, dan reset. Pengaturan tetap berlaku saat objek diubah.

## Sidebar

- Tarik garis pembatas antara panel kiri dan grafik untuk mengubah lebar panel (200 px sampai 70% layar). **Klik dua kali** garis itu untuk kembali ke 380 px.
- Tombol ☰ di kiri atas menyembunyikan / menampilkan panel.

## Animasi

Pilih objek, lalu klik **▶ Animasi** di menu kecil di dekat objek.

| Jenis | Yang terjadi | Matriks yang ditampilkan |
|---|---|---|
| Putar di tempat | objek berputar terhadap titik pusatnya sendiri | `M = T(c) · R(θ) · T(−c)` |
| Orbit titik asal | objek mengelilingi (0,0,0) sambil ikut berputar | `M = R(θ)` |
| Geser | objek digeser ke arah tertentu | `M = T(Δ)` |

- Pilih sumbu (x/y/z) dan kecepatan (°/detik). Selama animasi, rumus di kiri ikut berubah.
- **Stop (kembali ke awal)** mengembalikan objek; **Stop (simpan posisi)** menyimpan posisi terakhir.
- Mengetik rumus atau menarik gizmo otomatis menghentikan animasi.
- Titik dan bola tidak bisa "putar di tempat" karena tidak ada yang berubah; gunakan orbit.
- Permukaan `z = f(x,y)` hanya ikut berputar terhadap sumbu z.
- Cara kerjanya (`js/animation.js`): setiap frame dibuat "gizmo virtual" yang diputar sebesar θ = kecepatan × waktu, lalu dipakai `applyGizmo()` yang sama dengan drag biasa.

## Batasan (sengaja dibuat sederhana)

- Persamaan implisit lain (mis. tabung `x^2 + y^2 = 4`) belum didukung, gunakan `cylinder(...)`.
- Belum ada slider/konstanta (`a = 2`) dan referensi antar-objek (`B - A`).
- Belum ada undo/redo.
