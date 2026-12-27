# Penjadwal Proyek Pengadaan Sistem Informasi

Aplikasi web untuk menyusun dan memantau jadwal proyek pengadaan sistem informasi. Konsepnya terinspirasi dari GanttProject: aktivitas, Gantt Chart, diagram jaringan, dan jalur kritis (Critical Path Method).

- **Tanpa server dan tanpa akun.** Semua data tersimpan di `localStorage` browser Anda.
- **Tema biru dan putih**, rapi di HP maupun laptop.
- **Tidak butuh build tool.** Cukup HTML, CSS, dan JavaScript biasa.

## Cara Menjalankan

Pilih salah satu:

1. **Langsung buka berkas** `index.html` di browser (Chrome, Edge, Firefox, atau Safari). Aplikasi berjalan penuh tanpa server.
2. **Lewat server statis lokal** (opsional):

   ```bash
   npm start
   # lalu buka http://localhost:8080
   ```

   Port dapat diubah lewat variabel lingkungan `PORT`.

Data tersimpan di browser yang sama. Jika Anda membuka lewat `http://localhost:8080` dan lewat `file://`, keduanya memiliki penyimpanan terpisah.

## Tampilan Aplikasi

Tangkapan layar berikut diambil dari aplikasi ini dengan data contoh (**Muat Data Contoh**) pada proyek *Pengadaan Sistem Informasi Akademik*.

### Beranda

Daftar proyek berupa kartu dengan progres, status, dan ringkasan tanggal.

![Beranda: dua kartu proyek contoh dengan progres dan status](docs/screenshots/beranda.png)

### Ringkasan

Kartu statistik proyek, rangkaian aktivitas kritis, dan info proyek.

![Ringkasan: kartu statistik, jalur kritis, dan info proyek](docs/screenshots/ringkasan.png)

### Aktivitas

Tabel aktivitas berisi durasi, tanggal mulai dan selesai, pendahulu, penanggung jawab, dan progres.

![Aktivitas: tabel 12 aktivitas dengan tanggal, pendahulu, penanggung jawab, dan progres](docs/screenshots/aktivitas.png)

### Gantt Chart

Batang aktivitas dan milestone, arsiran akhir pekan, garis hari ini, dan garis deadline. Geser ke samping untuk melihat seluruh jadwal.

![Gantt Chart: batang aktivitas, milestone, garis hari ini, dan deadline](docs/screenshots/gantt-chart.png)

### Diagram Jaringan

Kotak aktivitas kritis dan panah ketergantungan antaraktivitas per lapisan. Geser ke samping bila diagram lebar.

![Diagram Jaringan: kotak aktivitas kritis dan panah ketergantungan](docs/screenshots/diagram-jaringan.png)

### Jalur Kritis

Ringkasan durasi proyek dan tabel ES, EF, LS, LF, slack, serta status Kritis/Longgar.

![Jalur Kritis: ringkasan durasi dan tabel ES, EF, LS, LF, slack, status](docs/screenshots/jalur-kritis.png)

## Fitur

### 1. Beranda
- Daftar proyek berupa kartu: nama, deskripsi, progres, status **Tepat waktu** atau **Terlambat**, jumlah aktivitas, milestone, anggota, tanggal mulai, deadline, dan perkiraan selesai.
- Tombol **+ Buat Proyek** dan **Muat Data Contoh**.
- **Hapus** proyek langsung dari kartu (dengan konfirmasi).
- **Muat Data Contoh** mengisi dua proyek contoh (satu tepat waktu, satu terlambat). Jika sudah ada proyek, data contoh ditambahkan setelah konfirmasi.

### 2. Detail Proyek
Berisi enam tab:

| Tab | Isi |
| --- | --- |
| **Ringkasan** | Kartu statistik (progres, jumlah aktivitas/milestone, anggota, durasi hari kerja, tanggal mulai, deadline, perkiraan selesai, status), rangkaian aktivitas kritis, deskripsi proyek, tombol ubah info dan hapus proyek. |
| **Aktivitas** | Tambah, ubah, hapus aktivitas. Isian: nama, durasi (hari kerja), milestone, progres 0–100%, penanggung jawab, dan aktivitas pendahulu. Tabel menampilkan tanggal mulai/selesai hasil hitungan otomatis. |
| **Anggota** | Tambah, ubah, hapus anggota (sumber daya: nama dan peran/jabatan). Setiap anggota menampilkan daftar aktivitas yang menjadi tanggung jawabnya. |
| **Gantt Chart** | Batang aktivitas dan progres, milestone berbentuk belah ketupat, warna khusus untuk aktivitas kritis, arsiran akhir pekan (Sabtu–Minggu = libur), panah ketergantungan, garis **hari ini**, dan garis **deadline**. Dapat digeser ke samping. |
| **Diagram Jaringan** | Diagram ketergantungan antaraktivitas per lapisan. Kotak biru tua = aktivitas kritis, panah = hubungan pendahulu → penerus. |
| **Jalur Kritis** | Tabel ES, EF, LS, LF, slack, dan status Kritis/Longgar untuk semua aktivitas, lengkap dengan rangkaian aktivitas kritis dan ringkasan durasi proyek. |

### 3. Aturan penjadwalan (CPM)
- **Hari kerja:** Senin–Jumat. Sabtu dan Minggu dihitung libur. Jika tanggal mulai proyek jatuh di akhir pekan, jadwal dimulai pada hari kerja berikutnya.
- **Durasi** dinyatakan dalam hari kerja. Milestone berdurasi 0.
- **Ketergantungan:** finish-to-start tanpa lag. Aktivitas dimulai setelah semua pendahulunya selesai.
- **Perhitungan maju:** `ES = max(EF pendahulu)`, `EF = ES + durasi`.
- **Perhitungan mundur:** `LF = min(LS penerus)` (atau akhir proyek untuk aktivitas tanpa penerus), `LS = LF − durasi`.
- **Slack** = `LS − ES` (hari kerja). Aktivitas dengan slack 0 adalah **kritis**.
- **Durasi proyek** = nilai EF terbesar.
- **Progres proyek** = rata-rata progres aktivitas yang ditimbang durasi (milestone berbobot 1).
- **Status:** *Tepat waktu* jika tanggal selesai proyek ≤ deadline; *Terlambat* jika melewati deadline.
- Tanggal yang ditampilkan untuk milestone adalah tanggal kejadiannya (hari kerja saat ES tercapai).

### 4. Pencegahan ketergantungan melingkar
Siklus dicegah di dua lapis:

1. **Di formulir aktivitas.** Saat mengubah aktivitas, pilihan pendahulu yang akan membentuk siklus (langsung atau tidak langsung) dinonaktifkan dan diberi tanda *"(melingkar, tidak dapat dipilih)"*.
2. **Di penyimpanan (`js/store.js`).** Setiap simpan memeriksa ulang dengan penelusuran graf. Jika siklus terdeteksi, data ditolak dan pesan kesalahan ditampilkan. Aktivitas juga tidak boleh menjadi pendahulu dirinya sendiri.

Menghapus aktivitas otomatis melepasnya dari daftar pendahulu aktivitas lain. Menghapus anggota otomatis melepasnya dari aktivitas yang ditugaskan.

## Panduan Singkat

1. Klik **Muat Data Contoh** untuk melihat contoh lengkap, atau **+ Buat Proyek**.
2. Buka proyek, lalu isi tab **Anggota** (sumber daya).
3. Di tab **Aktivitas**, tambahkan aktivitas. Centang **Milestone** untuk kejadian tanpa durasi.
4. Pilih **Aktivitas Pendahulu** agar tanggal dihitung otomatis.
5. Lihat **Gantt Chart**, **Diagram Jaringan**, dan **Jalur Kritis**.
6. Ubah **deadline** lewat tombol **Ubah Info Proyek** di tab Ringkasan untuk melihat status berubah.

## Struktur Berkas

```
index.html            Halaman utama (satu halaman, navigasi lewat hash)
css/styles.css        Tema biru-putih dan tata letak responsif
js/utils.js           Tanggal (UTC), format tanggal Indonesia, helper
js/schedule.js        Kalender hari kerja, CPM (ES/EF/LS/LF/slack), deteksi siklus, lapisan diagram jaringan
js/store.js           localStorage, validasi, CRUD proyek/aktivitas/anggota, data contoh
js/gantt.js           Renderer Gantt Chart (HTML + SVG) dan Diagram Jaringan (SVG)
js/app.js             Router, tampilan Beranda/Detail, modal formulir, aksi
server.js             Server statis lokal opsional (npm start)
tests/unit.test.js    Uji unit logika
tests/e2e.test.js     Uji E2E di Chrome/Edge headless
tests/screenshots/    Tangkapan layar hasil uji E2E
docs/screenshots/     Tangkapan layar untuk README (data contoh)
```

Kunci penyimpanan: `penjadwal-proyek-pengadaan-v1` (JSON `{ version, projects }`).

## Pengujian

Uji unit memakai `node:test` (tanpa dependensi tambahan). Uji E2E memakai `puppeteer-core` dan Chrome/Edge yang sudah terpasang.

```bash
npm install          # sekali saja, untuk puppeteer-core
npm test             # uji unit: tanggal, kalender, CPM, siklus, store, renderer
npm run test:e2e     # uji E2E di browser headless + tangkapan layar
npm run test:all     # jalankan keduanya
```

Jika browser tidak ditemukan otomatis, setel `CHROME_PATH` ke lokasi Chrome/Edge.

Cakupan uji E2E:
- Beranda kosong, muat data contoh, kartu proyek, progres, status tepat waktu/terlambat.
- Buat proyek, validasi isian, ubah info proyek, hapus proyek (dari ringkasan dan dari kartu beranda).
- Anggota: tambah, ubah, hapus, dan pelepasan penanggung jawab.
- Aktivitas: validasi durasi, tambah, ubah, hapus, milestone, pendahulu, penanggung jawab, progres.
- Penolakan ketergantungan melingkar di formulir dan di store.
- Gantt Chart: batang, milestone, ketergantungan, akhir pekan, garis hari ini, garis deadline.
- Diagram Jaringan dan tab Jalur Kritis (nilai ES, EF, LS, LF, slack, status).
- Persistensi setelah halaman dimuat ulang.
- Tampilan HP 390×844: tidak ada gulir horizontal halaman, tabel/Gantt/diagram dapat digeser, modal muat di layar.
- Membuka `index.html` langsung lewat `file://`.
- Tidak ada error JavaScript di konsol.

## Batasan
- Hari libur nasional belum dihitung; hanya Sabtu dan Minggu.
- Belum ada impor/ekspor berkas atau sinkronisasi antarperangkat.
- Menghapus data browser akan menghapus data proyek (gunakan menu pengaturan browser dengan hati-hati).
