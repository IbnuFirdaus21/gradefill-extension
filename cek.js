// Pemeriksa kedua. Tujuannya menangkap kesalahan di lib.js, scrape.js, dan background.js,
// jadi caranya sengaja berbeda dan TIDAK BOLEH memakai fungsi dari GF. Jangan "dirapikan" dengan menyatukan keduanya.
var CEK = (() => {
  const HURUF = ["D", "E", "F", "G", "H"];
  const angka2 = t => {
    const p = String(t ?? "").trim().split(/[.,]/);
    if (p.length > 2 || p.some(x => x === "" || [...x].some(c => c < "0" || c > "9"))) return null;
    return Number(p[0]) + (p[1] ? Number(p[1]) / 10 ** p[1].length : 0);
  };
  const dekat = (a, b) => a !== null && b !== null && Math.abs(a - b) < 1e-9;
  const kosong = v => v === null || v === undefined || String(v).trim() === "";
  const npmDari = v => { const t = String(v ?? "").trim(); return t.length === 8 && angka2(t) !== null ? t : null; };

  // --- 1. Membaca sumber -------------------------------------------------
  const TIDAK = new Set(["no", "not", "never", "tidak", "belum"]);
  const KIRIM = /^(submi|kirim|dikirim|mengirim|pengirim|aju|diaju|mengaju|pengaju|kumpul|dikumpul|mengumpul|pengumpul)/;
  const JALAN = new Set(["progress", "berlangsung", "dikerjakan"]);
  // Dibaca per kata: terbukti tidak mengumpulkan = ada kata kirim yang disangkal, dan tidak ada kata kirim yang tidak disangkal
  function tidakKirim(teks) {
    const kata = String(teks).toLowerCase().match(/[a-z]+/g) || [];
    let disangkal = 0, dikirim = 0;
    kata.forEach((k, i) => {
      if (!KIRIM.test(k)) return;
      // "no submission" atau "tidak ada pengajuan"; satu sangkalan hanya berlaku untuk satu kata kirim
      if (TIDAK.has(kata[i - 1]) || (TIDAK.has(kata[i - 2]) && !KIRIM.test(kata[i - 1]))) disangkal++; else dikirim++;
    });
    return disangkal > 0 && !dikirim && !kata.some(k => JALAN.has(k));
  }
  const hampa = t => !/[\p{L}\d]/u.test(t);

  // Hasilnya angka, "nol", atau "kosong" (tidak boleh diisi)
  function tafsir({ nilai, status, quiz, adaStatus }) {
    const kiri = quiz ? nilai : nilai.split("/")[0];
    const semua = kiri.match(/\d+(?:[.,]\d+)?/g) || [];
    if (semua.length === 1) return angka2(semua[0]);
    if (semua.length > 1) return "kosong";
    if (quiz && adaStatus && hampa(status) && hampa(nilai)) return "nol";
    return tidakKirim(status + " " + nilai) ? "nol" : "kosong";
  }
  // Semua attempt dikumpulkan dulu, baru disimpulkan
  function simpulkan(catatan) {
    const hasil = new Map();
    for (const [npm, xs] of catatan) {
      const n = xs.filter(x => typeof x === "number");
      hasil.set(npm, xs.includes("tanpa-kolom") ? "tanpa-kolom" : n.length ? Math.max(...n) : xs.every(x => x === "nol") ? "nol" : "kosong");
    }
    return hasil;
  }
  const catat = (m, npm, x) => m.set(npm, [...(m.get(npm) || []), x]);
  const kataAwal = t => (String(t).toLowerCase().match(/[a-z]+/) || [""])[0];
  const berskala = t => /\/\s*\d/.test(t);

  // Halaman Moodle: mulai dari teks email, lalu cari sel berlabel kolom yang sama dengan judulnya.
  // Moodle memberi kelas c0, c1, ... pada judul dan sel. Kalau labelnya tidak ada, pakai posisi di layar.
  const label = el => [...el.classList].find(k => k[0] === "c" && k.length > 1 && angka2(k.slice(1)) !== null);
  const MENU = "del, script, style, label, select, [role=menu], .moodle-actionmenu, .action-menu, .dropdown-menu, .accesshide, .sr-only, .visually-hidden";
  // Hanya tulisan milik sel itu sendiri; menu seperti "Edit submission" bukan status
  function tulisan(el) {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), out = [];
    while (w.nextNode()) { const m = w.currentNode.parentElement.closest(MENU); if (!m || !el.contains(m)) out.push(w.currentNode.data); }
    return out.join(" ").trim();
  }
  // Judul kolom = tulisan pertama saja. Sesudahnya Moodle menempelkan "Sort by ..." tanpa spasi.
  const judulKolom = h => {
    const w = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) if (w.currentNode.data.trim()) return w.currentNode.data;
    return "";
  };
  function bacaHalaman() {
    const catatan = new Map(), sudah = new Set();
    const jalan = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (jalan.nextNode()) {
      const [kiri, sisa] = jalan.currentNode.data.split("@");
      const npm = sisa === undefined ? null : npmDari(kiri.trim().split(/[^0-9]+/).pop());
      const tr = npm && jalan.currentNode.parentElement.closest("tbody tr");
      if (!tr || sudah.has(tr)) continue;
      sudah.add(tr);
      const judul = [...tr.closest("table").querySelectorAll("thead th, thead td")];
      const kepala = kata => judul.find(h => kata.includes(kataAwal(judulKolom(h))));
      const di = h => {
        if (!h) return null;
        const k = label(h), a = h.getBoundingClientRect(), x = a.left + a.width / 2;
        const kena = [...tr.children].filter(c => {
          if (k) return c.classList.contains(k);
          const b = c.getBoundingClientRect(); return b.width > 0 && b.left <= x && x < b.right;
        });
        return kena.length === 1 ? kena[0] : null;
      };
      const hG = kepala(["grade", "nilai"]), hS = kepala(["status", "state", "keadaan"]), sel = di(hG), selS = hS ? di(hS) : tr;
      if (!sel || !selS) { catat(catatan, npm, "tanpa-kolom"); continue; }
      // Kotak isian (quick grading) menang atas tulisan di sekitarnya
      const kotak = sel.querySelector("input[type=text], input[type=number]");
      catat(catatan, npm, tafsir({ nilai: kotak ? kotak.value : tulisan(sel), status: tulisan(selS), quiz: berskala(hG.textContent), adaStatus: !!hS }));
    }
    return simpulkan(catatan);
  }

  // File: kolom email dikenali dari isinya, bukan dari judulnya
  function bacaTabel(rows) {
    const [judul = [], ...isi] = rows, catatan = new Map();
    const email = v => { const p = String(v ?? "").split("@"); return p.length === 2 ? npmDari(p[0]) : null; };
    const hit = judul.map((_, k) => isi.filter(r => email(r[k])).length), kE = hit.indexOf(Math.max(...hit));
    const kolom = kata => judul.findIndex(h => kata.includes(kataAwal(h)));
    const kG = kolom(["grade", "nilai"]), kS = kolom(["status", "state", "keadaan"]);
    for (const r of isi) {
      const npm = email(r[kE]);
      if (npm) catat(catatan, npm, tafsir({ nilai: String(r[kG] ?? ""), status: kS < 0 ? "" : String(r[kS] ?? ""), quiz: berskala(judul[kG]), adaStatus: kS >= 0 }));
    }
    return simpulkan(catatan);
  }

  const SEBUT = { nol: "tidak mengerjakan", kosong: "belum ada nilai", belum: "belum dinilai", ragu: "status tidak jelas", "tanpa-kolom": "kolom tidak ketemu", absen: "mahasiswa tidak ketemu" };
  // Yang tidak disepakati kedua pembaca ditandai "selisih", sehingga selnya tidak pernah diisi
  function cocokkan(data, kedua) {
    const beda = [];
    for (const npm of new Set([...Object.keys(data), ...kedua.keys()])) {
      const a = data[npm], b = kedua.get(npm);
      const sama = a && b !== undefined && (a.s === "nilai" ? typeof b === "number" && dekat(a.v, b) : b === (a.s === "nol" ? "nol" : "kosong"));
      if (!sama) { beda.push(npm); data[npm] = { s: "selisih", dibaca: [a ? SEBUT[a.s] || a.v : SEBUT.absen, typeof b === "number" ? b : SEBUT[b] || SEBUT.absen] }; }
    }
    return beda;
  }

  // --- 2. Memeriksa rencana ----------------------------------------------
  // Dari hasil ke sumber: tiap sel yang akan diisi harus bisa dibuktikan, dan tidak boleh ada yang terlewat
  function periksaRencana(rows, sumber, plans, { timpa = false, absenNol = false } = {}) {
    const salah = [], akanDiisi = new Set();
    const baris = new Map(rows.map((r, i) => [npmDari(r[0]), i]).filter(([n]) => n));
    if (plans.length !== sumber.length) salah.push("jumlah kolom");
    for (const p of plans) {
      const data = sumber.find(s => s.col === p.col)?.data || {};
      for (const x of p.sel) {
        if (x.baru === null) continue;
        const r = rows[Number(x.sel.slice(1)) - 6], v = angka2(x.baru), d = data[x.npm], isi = r?.[p.col + 2];
        const terbukti = d?.s === "nilai" ? dekat(v, d.v) && (kosong(isi) || timpa)
          : v === 0 && kosong(isi) && (d ? d.s === "nol" : absenNol);
        if (x.sel[0] !== HURUF[p.col] || npmDari(r?.[0]) !== x.npm || v === null || v > 100 || !terbukti || akanDiisi.has(x.sel)) salah.push(x.sel);
        akanDiisi.add(x.sel);
      }
    }
    for (const s of sumber) for (const [npm, d] of Object.entries(s.data)) {
      const i = baris.get(npm);
      if (i === undefined || (d.s !== "nilai" && d.s !== "nol") || !kosong(rows[i][s.col + 2])) continue;
      if (!akanDiisi.has(HURUF[s.col] + (i + 6))) salah.push(HURUF[s.col] + (i + 6));
    }
    return [...new Set(salah)];
  }

  // Asisten: dihitung ulang per nomor dari pembagiannya, lalu dicocokkan dengan sel yang akan diisi
  function periksaAsisten(rows, nomor, kepala, { kelas, pj, baris = [] }, plans, { timpa = false } = {}) {
    const harus = new Map(), bersih = t => String(t ?? "").split(/\s+/).filter(Boolean).join(" ");
    for (const b of baris) for (let n = Number(b.dari); b.nama && n <= Number(b.sampai); n++) {
      const i = nomor.findIndex(x => angka2(x) === n);
      if (i < 0 || !npmDari(rows[i]?.[0])) continue;
      const lama = bersih(rows[i][6]), nama = bersih(b.nama);
      if (lama !== nama && (!lama || timpa)) harus.set("H" + (i + 6), nama);
    }
    if (kepala) for (const [sel, isi] of [["D2", bersih(kelas)], ["D3", bersih(pj)]]) {
      const [label, ...sisa] = String(kepala[sel] ?? "").split(":"), lama = bersih(sisa.join(":"));
      if (isi && lama !== isi && (!lama || timpa)) harus.set(sel, `${label.trim()}${label.endsWith(" ") ? " " : ""}: ${isi}`);
    }
    const akan = new Map(plans.flatMap(p => p.sel).filter(x => x.baru !== null).map(x => [x.sel, x.baru]));
    return [...new Set([...harus.keys(), ...akan.keys()])].filter(s => harus.get(s) !== akan.get(s));
  }

  // --- 3. Memeriksa spreadsheet lewat server Google ------------------------
  // Jawaban gviz untuk kolom B:H -> Map NPM -> [D, E, F, G, H] berisi { v: nilai asli, f: yang tampil }. null kalau tidak bisa dibaca.
  function uraiServer(teks) {
    try {
      const j = JSON.parse(teks.slice(teks.indexOf("{"), teks.lastIndexOf("}") + 1));
      if (j.status !== "ok") return null;
      const m = new Map();
      for (const { c } of j.table.rows) { const npm = npmDari(c[0]?.v); if (npm) m.set(npm, [2, 3, 4, 5, 6].map(k => ({ v: c[k]?.v ?? null, f: c[k]?.f ?? null }))); }
      return m;
    } catch { return null; }
  }
  // Jawaban gviz untuk satu sel -> isinya, atau null kalau tidak bisa dibaca
  function selServer(teks) {
    try { const j = JSON.parse(teks.slice(teks.indexOf("{"), teks.lastIndexOf("}") + 1)); return j.status === "ok" ? String(j.table.rows[0]?.c[0]?.v ?? "") : null; } catch { return null; }
  }
  const tiapSel = (rows, uji) => {
    const beda = [];
    rows.forEach((r, i) => { const npm = npmDari(r[0]); if (npm) HURUF.forEach((h, k) => { if (!uji(npm, k, r[k + 2], h + (i + 6))) beda.push({ sel: h + (i + 6), i, npm }); }); });
    return beda;
  };
  // Salinan layar dibanding data server. Layar boleh membulatkan. Isi selain angka cukup sama-sama terisi.
  const bandingLayar = (rows, server) => tiapSel(rows, (npm, k, layar) => {
    const s = server.get(npm)?.[k];
    if (!s || kosong(layar) !== kosong(s.v)) return false;
    const a = angka2(layar), b = typeof s.v === "number" ? s.v : angka2(s.v);
    if (a === null || b === null) return true;
    const des = String(layar).trim().split(/[.,]/)[1]?.length || 0;
    return Math.abs(a - b) <= 0.5 * 10 ** -des + 1e-9;
  });
  // Setelah mengisi: yang ditulis harus persis (tanpa toleransi pembulatan), yang lain tidak boleh berubah sedikit pun
  function bandingHasil(rows, daftar, sebelum, sesudah) {
    const tulis = new Map(daftar.map(x => [x.sel, x.baru]));
    return tiapSel(rows, (npm, k, _, sel) => {
      const s = sesudah.get(npm)?.[k];
      if (!s) return false;
      if (!tulis.has(sel)) return s.v === (sebelum.get(npm)?.[k].v ?? null);
      const baru = tulis.get(sel), a = angka2(baru);
      if (kosong(baru)) return kosong(s.v);
      if (a === null) return [s.v, s.f].some(v => String(v ?? "").trim() === String(baru).trim());
      return dekat(a, typeof s.v === "number" ? s.v : angka2(s.v));
    });
  }

  return { bacaHalaman, bacaTabel, cocokkan, tidakKirim, periksaRencana, periksaAsisten, uraiServer, selServer, bandingLayar, bandingHasil };
})();
if (typeof module !== "undefined") module.exports = CEK;
