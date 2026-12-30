# GradeFill

## About

A Chrome extension that fills lab grades from the lab website (Moodle) into Google Sheets automatically. No more typing them in one by one.

The extension's buttons and messages are in Indonesian. This guide shows them as they appear, with the English meaning in brackets.

## Video: how to install

https://github.com/user-attachments/assets/fc45c9a0-e564-4042-b44b-ed7a2f10830d

## Video: how to use

https://github.com/user-attachments/assets/3ebcd8c9-799a-4f82-9054-51218b481649

Both videos have English captions and no sound. GradeFill's own buttons are shown in Indonesian, as they appear in the extension.

## A. Install (only once)

1. Download [gradefill-extension.zip](https://github.com/IbnuFirdaus21/gradefill-extension/releases/latest/download/gradefill-extension.zip). The video uses **Code** > **Download ZIP** instead, which works too.
2. Find the ZIP in your Downloads folder, right-click it, and choose **Extract All**.
3. Open Chrome, type `chrome://extensions` in the address bar, and press Enter.
4. Turn on **Developer mode** (top right corner).
5. Click **Load unpacked**, then choose the extracted folder (the one that contains `manifest.json`).
6. Click the puzzle icon at the top right of Chrome, then click the pin next to the extension's name so its icon is always visible.

Do not delete or move that folder, or the extension will disappear.

**Updating from version 1.x:** replace the contents of the old folder with the new files, then click the reload icon on the GradeFill card in `chrome://extensions`. Grades saved by the old version have to be collected again.

## B. Get the grades from the lab website

**Pretest and Posttest**

1. Open the quiz, go to **Results**, then **Grades**.
2. Under **Attempts from**, choose **enrolled users who have, or have not, attempted the quiz**. This way, students who did not take the quiz are listed too and get a 0 automatically.
3. Set **Page size** to `200` and click **Show report**.
4. Click the extension icon, then **Ambil** (Get) on the Pretest or Posttest row.

**LA (final report) and ACT (activity)**

1. Open the assignment and click **View all submissions**.
2. Scroll down and change **Assignments per page** to **All**.
3. Click the extension icon, then **Ambil** (Get) on the LA or ACT row.

If the meeting number is not detected, choose it yourself (M1, M2, ...) next to the Ambil button. Everything stays saved even if you close the popup.

To remove grades you have collected, click **Hapus** (Delete) under one of them, such as Posttest, or **Hapus semua nilai** (Delete all grades). This only clears them from GradeFill. The spreadsheet is not changed, and your assistant list is kept.

You can also use **Impor file** (Import file). The file name must contain Pretest, Posttest, LA, or ACT.

## C. Enter assistants, class, and PJ (optional)

You can skip this part. If you fill it in, it is checked and filled together with the grades.

1. Under **Asisten, kelas, dan PJ** (Assistants, class, and PJ), enter which students each assistant graded. For example, No. `1` to `5` is Jamal and No. `6` to `15` is Anthony. The numbers are the ones in the **No.** column, not the spreadsheet row numbers.
2. Click **Tambah asisten** (Add assistant) for another one.
3. If the assistants rotate, use **Rolling: siapa yang pegang No. 1 sampai 13?** (Who has No. 1 to 13?). Click the name of the assistant who has the first group this meeting, and the others move along. The numbers stay the same. This box appears once at least two assistants are filled in.
4. Enter **Kelas** (class) and **PJ** if they are not in the spreadsheet yet.

- Names go into column H (**Nama Asisten Baris**). Students outside every range are left as they are.
- **Kelas and PJ are only filled in on the M1 tab.** The other tabs copy them from M1 with a formula. Open the **M1** tab and run section D once there. If your saved grades belong to another meeting, only Kelas and PJ are filled in on M1.
- What you enter is remembered for the next meeting, so usually one click under Rolling is enough. The preview warns you if the assistants are the same as in the last meeting you filled in. Change the numbers before moving to another class.

## D. Fill in Google Sheets

1. Open the grade spreadsheet and click the tab for the meeting (for example **M5**).
2. Click the extension icon, then **Cek dulu** (Check first). Grades and assistants are checked together. Nothing is filled in yet.
3. Open each row of the preview. Anything that needs your attention is at the top.
4. If everything looks right, click **Isi ... sel** (Fill ... cells). Do not touch the spreadsheet or click **Cancel** on the "debugging" bar until it is done.
5. Compare 2-3 grades with the website. If something is wrong, click **Kembalikan pengisian terakhir** (Undo the last fill). This undoes grades and assistants together.

You can also fill in only the assistants, without getting any grades first.

## Filling rules

| Student's situation | What happens |
|---|---|
| Has a grade | Filled in |
| Recorded as not submitted or did not take the quiz | Filled with 0 |
| Submitted, not graded yet | Left empty |
| Status not recognized | Left empty and reported |
| Not in the data | Left empty and reported. Filled with 0 only if **Isi 0 untuk mahasiswa yang tidak ada di data** (Fill 0 for students not in the data) is ticked |
| Cell already has a value | Not changed, unless **Timpa isi yang sudah ada** (Overwrite existing content, both grades and assistants) is ticked |

- A 0 for missing work never overwrites an existing grade.
- Columns filled: D = Posttest, E = Pretest, F = LA, G = K (ACT grade).
- **Kembalikan** (Undo) only changes cells that still contain what the extension filled in. Old values are saved as they were displayed in the cell, so formulas and hidden decimals are not restored.
- When you are done, click **Hapus semua data** (Delete all data, including the assistant list) if you share the computer.

## Two independent checks

Every stage is checked in two ways that use separate code, so a mistake in one is caught by the other.

| Stage | First method | Second method | If they differ |
|---|---|---|---|
| Reading the grades | Column order in the table | Moodle's own column labels (website) or column contents (file) | That student is not filled in and is placed at the top of the preview |
| Planning what to fill | From the data to the cells | From the cells traced back to the data | Nothing is filled in |
| Before and after filling | What the screen shows | The data on Google's server | Before: nothing is filled in. After: the cells are reported |

- If Google's server cannot be reached, filling continues using only what the screen shows, and the result says so.
- A grade that is wrong on the website itself cannot be detected.

## Troubleshooting

| Message | Meaning | What to do |
|---|---|---|
| Buka dulu tab pertemuan | Open the meeting tab first | Click the M1, M2, ... tab in the spreadsheet |
| Daftarnya lebih dari 1 halaman | The list has more than one page | Repeat the Page size or per page step in section B |
| Tabel dengan email NPM tidak ditemukan | No table with student ID (NPM) emails was found | Make sure you are on the grade list page |
| Tidak ada NPM yang cocok | No matching student IDs | Check the class, you may be on the wrong page |
| Skala maksimalnya ..., bukan 100 | The maximum grade is not 100 | Change the grade scale in Moodle, then get the grades again |
| Dibaca berbeda oleh dua cara baca | The two reading methods disagree | Check that student's grade on the website and fill it in by hand |
| Isi layar dan data server berbeda | The screen and the server data differ | Refresh the spreadsheet and try again |
| Pemeriksa kedua tidak setuju dengan rencana | The second check rejected the plan | Do not fill. Get the grades again, and report it if it keeps happening |
| Nomor baris tidak cocok | Row numbers do not match | Turn off filters and show hidden rows in the spreadsheet |
| Gagal saat memilih atau menyalin | Selecting or copying failed | Refresh the spreadsheet and try again |

## For developers

The grading rules are in `lib.js`, and the second check is in `cek.js`. If a rule changes, update both separately and do not let them share functions. Then run `node --test`.
