// Disuntikkan ke halaman Moodle setelah lib.js. Hanya membaca, tidak mengubah apa pun.
var bacaMoodle = () => {
  const rapi = el => (el?.textContent || "").replace(/\s+/g, " ").trim();
  const table = [...document.querySelectorAll("table")].find(t => t.tHead && /\d{8}@/.test(t.textContent));
  if (!table) return { error: "Tabel dengan email NPM tidak ditemukan. Buka View all submissions (LA/ACT) atau Results > Grades (quiz)." };
  if ([...document.querySelectorAll(".pagination .page-item")].some(li => /^\s*([2-9]|\d{2,})\s*$|next|»/i.test(li.textContent)))
    return { error: "Daftarnya lebih dari 1 halaman. Ubah jumlah per halaman jadi All dulu." };
  const huruf = [...document.querySelectorAll(".initialbar .page-item.active")].map(li => rapi(li).replace(/\(.*\)/, "").trim()).find(t => /^[A-Z]$/.test(t));
  if (huruf) return { error: `Daftar sedang disaring huruf "${huruf}". Klik All pada First name dan Last name dulu.` };

  // Moodle menempelkan teks tersembunyi ke judul tanpa spasi: "Grade" + "Sort by Grade Ascending"
  const kepala = [...table.tHead.rows[0].cells].map(c => {
    const salinan = c.cloneNode(true);
    salinan.querySelectorAll(".accesshide, .sr-only, .visually-hidden, .commands").forEach(e => e.remove());
    return rapi(salinan);
  });
  const kol = kepala.findIndex(h => /^(grade|nilai)/i.test(h));
  if (kol < 0) return { error: "Kolom Grade tidak ditemukan." };
  // judul kolom bisa berisi ikon urut/sembunyikan, jadi cukup cocok di awal
  const kolStatus = kepala.findIndex(h => /^(status|state|keadaan)\b/i.test(h));
  const skala = GF.skalaKepala(kepala[kol]), quiz = !isNaN(skala);

  const data = {}, salah = [];
  for (const tr of table.querySelectorAll("tbody tr")) {
    // per sel, supaya angka di sel sebelahnya tidak menempel ke NPM
    const npm = [...tr.cells].map(c => /(?:^|\D)(\d{8})@/.exec(c.textContent)?.[1]).find(Boolean);
    if (!npm) continue;
    const cell = tr.cells[kol], teks = rapi(cell);
    const nilai = GF.angka(cell?.querySelector('input[type="text"]')?.value || /(\d+(?:[.,]\d+)?)\s*\/\s*\d/.exec(teks)?.[1] || teks);
    const maks = quiz ? skala : GF.skalaKepala(teks);
    const status = kolStatus < 0 ? rapi(tr) : rapi(tr.cells[kolStatus]);
    const h = GF.bacaBaris({ nilai, maks, status: kolStatus < 0 ? status : status + " " + teks, quizKosong: quiz && kolStatus >= 0 && /^-?$/.test(status) && /^-?$/.test(teks) });
    if (h.salah) salah.push(`${npm}: ${h.salah}`); else GF.gabung(data, npm, h);
  }
  const pilihan = s => { const el = document.querySelector(s); return el && el.value && el.value !== "0" ? rapi(el.selectedOptions[0]) : ""; };
  return {
    data, salah, quiz, title: document.title,
    konteks: [document.title, ...[...document.querySelectorAll(".page-header-headings, .breadcrumb, #page-navbar")].map(rapi)].join(" | "),
    grup: pilihan('select[name="group"]'), saring: pilihan('select[name="filter"]')
  };
};
