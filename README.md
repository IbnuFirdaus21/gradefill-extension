# GradeFill

Extension Chrome untuk mengisi nilai praktikum dari web lab ke Google Sheets secara otomatis. Tidak perlu ketik satu-satu.

## A. Pasang (cukup sekali)

1. Di halaman GitHub ini, klik tombol hijau **Code**, lalu **Download ZIP**.
2. Cari file ZIP-nya di folder Downloads, klik kanan, pilih **Extract All**.
3. Buka Chrome, ketik `chrome://extensions` di kolom alamat, lalu Enter.
4. Nyalakan **Developer mode** (pojok kanan atas).
5. Klik **Load unpacked**, lalu pilih folder hasil extract (yang di dalamnya ada file `manifest.json`).
6. Klik ikon puzzle di kanan atas Chrome, lalu klik pin di sebelah nama extension supaya ikonnya selalu muncul.

Folder itu jangan dihapus atau dipindah, nanti extension-nya hilang.

## B. Ambil nilai dari web lab

Klik ikon extension. Kalau masih ada nilai pertemuan sebelumnya, klik **Hapus semua file**.

**Pretest dan Posttest**

1. Buka quiz-nya, masuk ke **Results**, lalu **Grades**.
2. Isi **Page size** dengan `200`, klik **Show report**.
3. Klik ikon extension, lalu **Ambil nilai Pretest** (atau **Posttest**, sesuai quiz yang dibuka).

**LA (Laporan Akhir) dan ACT (Activity)**

1. Buka tugasnya, klik **View all submissions**.
2. Scroll ke bawah, ubah **Assignments per page** jadi **All**.
3. Klik ikon extension, lalu **Ambil nilai LA** (atau **ACT**).

Ambil satu per satu. Semuanya tersimpan di extension walau popup ditutup.

## C. Isi ke Google Sheets

1. Buka spreadsheet nilai, klik tab pertemuannya (misalnya **M5**).
2. Klik ikon extension, lalu **Cek dulu**. Belum ada yang diisi, hanya laporan.
3. Kalau sudah benar, klik **Isi nilai di tab ini**.
4. Tunggu sampai selesai. Jangan klik atau mengetik di spreadsheet, dan jangan klik **Cancel** di bar "debugging".
5. Klik ikon extension lagi. Kalau berhasil, tertulis **Lolos verifikasi 2 kali**.
6. Cocokkan 2-3 nilai dengan web. Kalau salah, tekan **Ctrl+Z**.

## Perlu diingat

- Mahasiswa yang tidak mengerjakan **diisi 0**. Yang sudah mengumpulkan tapi belum dinilai dibiarkan kosong.
- Nilai dibaca 3 kali dari web dan isi spreadsheet diperiksa 2 kali. Tetap cocokkan beberapa nilai sendiri.
- Sel yang sudah terisi tidak ditimpa, kecuali **Timpa nilai yang sudah ada** dicentang.
- Kolom yang diisi: D = Posttest, E = Pretest, F = LA, G = K (nilai ACT).

## Kalau error

| Pesan | Yang harus dilakukan |
|---|---|
| Buka dulu tab M1 - M7 | Klik tab pertemuan di spreadsheet |
| Daftarnya lebih dari 1 halaman | Ulangi langkah Page size atau per page di bagian B |
| Tabel dengan email NPM tidak ditemukan | Pastikan kamu di halaman daftar nilai |
| Tidak ada NPM yang cocok | Cek kelasnya, mungkin salah halaman |
| Gagal saat memilih atau menyalin | Refresh spreadsheet, lalu coba lagi |
