# GradeFill

## Tentang

Extension Chrome untuk mengisi nilai praktikum dari web lab ke Google Sheets secara otomatis. Tidak perlu ketik satu-satu.

## Video cara install

https://github.com/user-attachments/assets/46cf21b6-1e4f-4c1d-9d6a-b5df016d57ca

## Video cara pakai

https://github.com/user-attachments/assets/1aa0949e-4055-4605-ba33-264e94486faa

## A. Pasang (cukup sekali)

1. Di halaman GitHub ini, klik tombol hijau **Code**, lalu **Download ZIP**.
2. Cari file ZIP-nya di folder Downloads, klik kanan, pilih **Extract All**.
3. Buka Chrome, ketik `chrome://extensions` di kolom alamat, lalu Enter.
4. Nyalakan **Developer mode** (pojok kanan atas).
5. Klik **Load unpacked**, lalu pilih folder hasil extract (yang di dalamnya ada file `manifest.json`).
6. Klik ikon puzzle di kanan atas Chrome, lalu klik pin di sebelah nama extension supaya ikonnya selalu muncul.

Folder itu jangan dihapus atau dipindah, nanti extension-nya hilang.

**Update dari versi 1.x:** ganti isi folder lama dengan yang baru, lalu klik ikon muat ulang di kartu GradeFill di `chrome://extensions`. Nilai yang tersimpan di versi lama harus diambil ulang.

## B. Ambil nilai dari web lab

**Pretest dan Posttest**

1. Buka quiz-nya, masuk ke **Results**, lalu **Grades**.
2. Di **Attempts from**, pilih **enrolled users who have, or have not, attempted the quiz**. Dengan begitu mahasiswa yang tidak ikut juga muncul dan otomatis diisi 0.
3. Isi **Page size** dengan `200`, klik **Show report**.
4. Klik ikon extension, lalu **Ambil** di baris Pretest atau Posttest.

**LA (Laporan Akhir) dan ACT (Activity)**

1. Buka tugasnya, klik **View all submissions**.
2. Scroll ke bawah, ubah **Assignments per page** jadi **All**.
3. Klik ikon extension, lalu **Ambil** di baris LA atau ACT.

Kalau pertemuannya tidak terdeteksi, pilih sendiri (M1, M2, ...) di sebelah tombol Ambil. Semuanya tersimpan walau popup ditutup.

Bisa juga lewat **Impor file**. Nama file harus memuat Pretest, Posttest, LA, atau ACT.

## C. Isi ke Google Sheets

> [!IMPORTANT]
> **Baru pertama kali pakai versi 2.1? Coba dulu di salinan spreadsheet.** Versi ini sudah lulus tes otomatis, tapi belum dicoba di web lab dan spreadsheet nilai yang asli.
>
> Di Google Sheets, klik **File**, lalu **Make a copy** (Buat salinan). Jalankan langkah di bawah di salinan itu dan cocokkan hasilnya dengan web. Kalau sudah benar, baru pakai di spreadsheet yang asli.

1. Buka spreadsheet nilai, klik tab pertemuannya (misalnya **M5**).
2. Klik ikon extension, lalu **Cek dulu**. Belum ada yang diisi.
3. Buka tiap baris pratinjau. Yang perlu dilihat ada di paling atas.
4. Kalau sudah benar, klik **Isi ... sel**. Jangan sentuh spreadsheet atau klik **Cancel** di bar "debugging" sampai selesai.
5. Cocokkan 2-3 nilai dengan web. Kalau salah, klik **Kembalikan pengisian terakhir**.

## Aturan pengisian

| Kondisi mahasiswa | Yang dilakukan |
|---|---|
| Punya nilai | Diisi |
| Tercatat tidak mengumpulkan atau tidak ikut quiz | Diisi 0 |
| Sudah mengumpulkan, belum dinilai | Dibiarkan kosong |
| Statusnya tidak dikenali | Dibiarkan kosong, dilaporkan |
| Tidak ada di data | Dibiarkan kosong, dilaporkan. Diisi 0 hanya kalau **Isi 0 untuk mahasiswa yang tidak ada di data** dicentang |
| Selnya sudah terisi | Tidak diubah, kecuali **Timpa nilai yang sudah ada** dicentang |

- 0 karena tidak mengerjakan tidak pernah menimpa nilai yang sudah ada.
- Kolom yang diisi: D = Posttest, E = Pretest, F = LA, G = K (nilai ACT).
- **Kembalikan** hanya mengubah sel yang isinya masih sama dengan yang diisi extension. Nilai lama disimpan sesuai yang tampil di sel, jadi rumus dan desimal yang tidak ditampilkan tidak ikut kembali.
- Setelah selesai, klik **Hapus semua data** kalau komputernya dipakai bersama.

## Pemeriksaan dua cara

Tiap tahap diperiksa dengan dua cara yang kodenya terpisah, supaya kesalahan di satu cara ketahuan oleh cara lainnya.

| Tahap | Cara pertama | Cara kedua | Kalau berbeda |
|---|---|---|---|
| Membaca nilai | Urutan kolom di tabel | Posisi sel di layar (web) atau isi kolom (file) | Mahasiswa itu tidak diisi dan ditaruh paling atas di pratinjau |
| Menyusun isian | Dari data ke sel | Dari sel ditelusuri balik ke data | Tidak ada yang diisi |
| Sebelum dan sesudah mengisi | Isi layar | Data di server Google | Sebelum: tidak ada yang diisi. Sesudah: selnya dilaporkan |

- Kalau server Google tidak bisa ditanya, pengisian tetap jalan dengan isi layar saja, dan itu ditulis di hasilnya.
- Nilai yang memang salah di web tidak bisa terdeteksi.

## Kalau error

| Pesan | Yang harus dilakukan |
|---|---|
| Buka dulu tab pertemuan | Klik tab M1, M2, ... di spreadsheet |
| Daftarnya lebih dari 1 halaman | Ulangi langkah Page size atau per page di bagian B |
| Tabel dengan email NPM tidak ditemukan | Pastikan kamu di halaman daftar nilai |
| Tidak ada NPM yang cocok | Cek kelasnya, mungkin salah halaman |
| Skala maksimalnya bukan 100 | Ubah skala nilainya di Moodle, lalu ambil lagi |
| Nomor baris tidak cocok | Matikan filter dan tampilkan baris tersembunyi di spreadsheet |
| Dibaca berbeda oleh dua cara baca | Lihat nilai mahasiswa itu di web, lalu isi manual |
| Isi layar dan data server berbeda | Refresh spreadsheet, lalu coba lagi |
| Pemeriksa kedua tidak setuju dengan rencana | Jangan diisi. Ambil ulang nilainya, dan laporkan kalau masih muncul |
| Gagal saat memilih atau menyalin | Refresh spreadsheet, lalu coba lagi |

## Untuk pengembang

Aturan nilainya ada di `lib.js`, pemeriksa keduanya di `cek.js`. Kalau aturan berubah, ubah keduanya secara terpisah dan jangan saling memakai fungsi. Setelah itu jalankan `node --test`.
