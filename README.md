# GradeFill

Extension Chrome untuk mengambil nilai Pretest, Posttest, LA (Laporan Akhir), dan ACT (Activity) dari web lab, lalu mengetikkannya ke Google Sheets.

## Syarat spreadsheet

- Nama tab pertemuan: `M1` sampai `M7`
- NPM (8 digit) di kolom B, mulai baris 6
- Kolom nilai: D = Posttest, E = Pretest, F = LA, G = K (diisi nilai ACT)

## Pasang (sekali saja)

1. Extract file zip ke satu folder. Jangan hapus folder ini setelah dipasang.
2. Buka `chrome://extensions`.
3. Nyalakan **Developer mode** di kanan atas.
4. Klik **Load unpacked**, lalu pilih folder tadi.

## 1. Ambil nilai

Klik **Hapus semua file** dulu setiap ganti pertemuan atau kelas.

**Pretest dan Posttest**

1. Buka quiz, masuk ke **Results → Grades**.
2. Set **Page size** ke angka besar (misalnya 200), lalu klik **Show report**.
3. Buka extension, klik **Ambil nilai Pretest** atau **Ambil nilai Posttest**.

**LA dan ACT**

1. Buka tugas, klik **View all submissions**.
2. Set **Assignments per page** ke **All**.
3. Buka extension, klik **Ambil nilai LA** atau **Ambil nilai ACT**.

**Alternatif:** file nilai `.xlsx` atau `.csv` juga bisa dipilih lewat **Choose files**. Pastikan kolom tujuannya benar.

Nilai yang sudah diambil tetap tersimpan walau popup ditutup.

## 2. Isi ke spreadsheet

1. Buka spreadsheet di tab pertemuan yang sesuai.
2. Klik **Cek dulu (tidak mengisi)** dan periksa laporannya.
3. Klik **Isi nilai di tab ini**.
4. Jangan sentuh spreadsheet sampai selesai.
5. Buka popup lagi. Hasil yang benar tertulis **Sudah dicek: isi tabel cocok**.

Bar "started debugging this browser" akan muncul selama proses. Itu normal, jangan klik **Cancel**.

## Aturan pengisian

- Mahasiswa tanpa nilai **diisi 0**, hanya pada kolom yang nilainya kamu ambil. Pastikan semua sudah dinilai, termasuk yang susulan.
- Sel yang sudah terisi tidak diubah, kecuali **Timpa nilai yang sudah ada** dicentang.
- Quiz yang dikerjakan lebih dari sekali diambil nilai tertinggi.
- Cocokkan 2-3 nilai dengan web setelah mengisi. Kalau salah, tekan **Ctrl+Z**.

## Kalau ada masalah

| Pesan atau gejala | Solusi |
|---|---|
| Buka dulu tab M1 - M7 | Pindah ke tab pertemuan |
| Daftarnya lebih dari 1 halaman | Perbesar jumlah per halaman |
| Tabel dengan email NPM tidak ditemukan | Buka halaman daftar nilai yang benar |
| Tidak ada NPM yang cocok | Nilai atau kelasnya salah |
| Nama file untuk pertemuan lain | Buka tab yang sesuai, atau ambil ulang nilainya |
| Gagal saat memilih / menyalin | Refresh spreadsheet, lalu coba lagi |

Setelah memperbarui extension, klik ikon reload di `chrome://extensions` dan refresh halaman yang terbuka.
