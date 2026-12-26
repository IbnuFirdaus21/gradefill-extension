// Logika inti. Dipakai popup, background, halaman Moodle (disuntikkan), dan tes. Tidak menyentuh DOM.
var GF = (() => {
  const COLS = [
    { nama: "Posttest", huruf: "D", pola: /post.?test/i },
    { nama: "Pretest", huruf: "E", pola: /pre.?test/i },
    { nama: "LA", huruf: "F", pola: /laporan.?akhir|(^|[^a-z])LA([^a-z]|$)/i },
    { nama: "ACT (K)", huruf: "G", pola: /activity|aktivitas|(^|[^a-z])ACT([^a-z]|$)/i }
  ];
  const BARIS_AWAL = 6;
  const NPM = /^\d{8}$/;

  const angka = v => {
    const t = String(v ?? "").trim();
    return /^\d+([.,]\d+)?$/.test(t) ? parseFloat(t.replace(",", ".")) : NaN;
  };

  // Status pengumpulan -> "nol" (terbukti tidak mengerjakan), "belum" (menunggu dinilai), atau "ragu".
  // Yang tidak dikenali harus jadi "ragu", jangan pernah "nol".
  function bacaStatus(teks) {
    const t = String(teks || "").replace(/\s+/g, " ").trim();
    const nol = /no submission|not submitted|never submitted|(tidak|belum) ada (pengajuan|pengiriman|kiriman|pengumpulan|submission)|(tidak|belum) (dikumpulkan|mengumpulkan|dikirim|dikirimkan|diajukan)\b/i.test(t);
    const belum = /submitted for grading|in progress|not yet graded|requires grading|(dikirim|dikirimkan|diajukan|dikumpulkan) untuk (dinilai|penilaian)|sedang (berlangsung|dikerjakan)|belum dinilai|perlu dinilai/i.test(t);
    if (nol && belum) return "ragu";
    if (nol) return "nol";
    if (belum || /overdue|terlambat/i.test(t)) return "belum";
    return "ragu";
  }

  // Satu mahasiswa bisa punya beberapa attempt: nilai tertinggi menang, lalu "belum", "ragu", "nol".
  const URUT = { nilai: 3, belum: 2, ragu: 1, nol: 0 };
  function gabung(data, npm, baru) {
    const lama = data[npm];
    if (!lama || URUT[baru.s] > URUT[lama.s] || (baru.s === "nilai" && lama.s === "nilai" && baru.v > lama.v)) data[npm] = baru;
  }

  // Satu baris sumber -> { s, v } atau { salah } kalau nilainya tidak masuk akal.
  function bacaBaris({ nilai, maks, status, quizKosong }) {
    if (!isNaN(nilai)) {
      if (nilai < 0 || nilai > 100) return { salah: `nilai ${nilai} di luar 0-100` };
      if (!isNaN(maks) && maks !== 100) return { salah: `skala maksimalnya ${maks}, bukan 100` };
      return { s: "nilai", v: nilai };
    }
    // laporan quiz: status "-" atau kosong berarti tidak pernah membuka quiz
    if (quizKosong) return { s: "nol" };
    return { s: bacaStatus(status) };
  }

  const KOL_EMAIL = /^(email address|email|alamat email|alamat surel|surel)$/i;
  const KOL_NILAI = /^(grade|nilai)(\s*\/|$)/i;
  const KOL_STATUS = /^(status|state|keadaan)$/i;
  const KOL_MAKS = /^(maximum grade|nilai maksimum|nilai maksimal)$/i;
  const skalaKepala = h => angka(/\/\s*(\d+(?:[.,]\d+)?)/.exec(h)?.[1]);

  // rows: tabel hasil baca CSV/XLSX, baris pertama = judul kolom
  function dariFile(rows) {
    const kepala = (rows[0] || []).map(h => String(h).replace(/^\uFEFF/, "").trim());
    const cari = p => kepala.findIndex(h => p.test(h));
    const iE = cari(KOL_EMAIL), iG = cari(KOL_NILAI), iS = cari(KOL_STATUS), iM = cari(KOL_MAKS);
    if (iE < 0 || iG < 0) throw new Error("Kolom Email / Grade tidak ada di file ini.");
    const quiz = !isNaN(skalaKepala(kepala[iG]));
    const data = {}, salah = [];
    for (const r of rows.slice(1)) {
      const npm = String(r[iE] ?? "").split("@")[0].trim();
      if (!NPM.test(npm)) continue;
      const status = iS < 0 ? "" : String(r[iS] ?? "").trim();
      const hasil = bacaBaris({
        nilai: angka(r[iG]), maks: quiz ? skalaKepala(kepala[iG]) : iM < 0 ? NaN : angka(r[iM]),
        status: status + " " + String(r[iG] ?? ""), quizKosong: quiz && iS >= 0 && /^-?$/.test(status) && /^\s*-?\s*$/.test(String(r[iG] ?? ""))
      });
      if (hasil.salah) salah.push(`${npm}: ${hasil.salah}`); else gabung(data, npm, hasil);
    }
    if (salah.length) throw new Error("Tidak disimpan. " + salah.slice(0, 5).join("; ") + (salah.length > 5 ? `; dan ${salah.length - 5} lainnya` : ""));
    return { data, skalaDiketahui: quiz || iM >= 0 };
  }

  const jenis = teks => {
    const cocok = COLS.map((c, i) => c.pola.test(teks) ? i : -1).filter(i => i >= 0);
    return cocok.length === 1 ? cocok[0] : -1;
  };

  // Nomor pertemuan, atau null kalau tidak ada / lebih dari satu kemungkinan
  function pertemuan(teks) {
    const ada = new Set([...String(teks).matchAll(/(?:pertemuan|meeting)[\s_\-]*(?:ke)?[\s_\-]*0*(\d{1,2})(?!\d)|(?:^|[^a-z0-9])M0*(\d{1,2})(?![a-z0-9])/gi)].map(m => +(m[1] || m[2])));
    return ada.size === 1 ? [...ada][0] : null;
  }

  const jumlah = data => {
    const n = { nilai: 0, belum: 0, ragu: 0, nol: 0, selisih: 0 };
    for (const d of Object.values(data)) n[d.s]++;
    return n;
  };

  // Salinan Google Sheets (TSV). Sel yang berisi baris baru dibungkus tanda kutip.
  function tsv(teks) {
    const t = teks.replace(/\r/g, ""), rows = [[]];
    let i = 0;
    while (i <= t.length) {
      let sel = "";
      const m = t[i] === '"' && /^"((?:[^"]|"")*)"(?=[\t\n]|$)/.exec(t.slice(i));
      if (m) { sel = m[1].replace(/""/g, '"'); i += m[0].length; }
      else { while (i < t.length && t[i] !== "\t" && t[i] !== "\n") sel += t[i++]; }
      rows[rows.length - 1].push(sel);
      if (i >= t.length) break;
      if (t[i++] === "\n") rows.push([]);
    }
    return rows;
  }

  // "8,50" dan "8.5" dianggap sama
  const sama = (a, b) => {
    const x = angka(a), y = angka(b);
    return isNaN(x) || isNaN(y) ? String(a ?? "").trim() === String(b ?? "").trim() : x === y;
  };
  // Sheets bisa menampilkan nilai yang dibulatkan: 83,33 tampil 83,3
  const samaTampil = (ditulis, tampil) => {
    if (sama(ditulis, tampil)) return true;
    const x = angka(ditulis), y = angka(tampil);
    if (isNaN(x) || isNaN(y)) return false;
    const des = (/[.,](\d+)$/.exec(String(tampil).trim())?.[1] || "").length;
    return Math.abs(x - y) <= 0.5 * 10 ** -des + 1e-9;
  };

  // rows: isi B6:G100. sumber: [{ col, nama, data }]. Hasilnya daftar keputusan tiap sel.
  function rencana(rows, sumber, { timpa = false, absenNol = false } = {}) {
    const npms = rows.map(r => (r[0] || "").trim());
    const valid = npms.filter(n => NPM.test(n));
    if (!valid.length) throw new Error("NPM tidak ditemukan di kolom B.");
    const dobel = [...new Set(valid.filter((n, i) => valid.indexOf(n) !== i))];
    if (dobel.length) throw new Error("NPM dobel di spreadsheet: " + dobel.join(", "));
    // ikuti tanda desimal yang sudah dipakai di tabel; bawaan: koma (format Indonesia)
    const isi = rows.flatMap(r => r.slice(2, 6)).map(v => (v || "").trim());
    const titik = isi.some(v => /^\d{1,3}\.\d{1,2}$/.test(v)) && !isi.some(v => /^\d{1,3},\d+$/.test(v));
    const teks = v => titik ? String(v) : String(v).replace(".", ",");

    return sumber.map(({ col, nama, data }) => {
      const cocok = valid.filter(n => n in data).length;
      if (!cocok) throw new Error(`Tidak ada NPM yang cocok dengan ${COLS[col].nama} (${nama}). Mungkin salah kelas.`);
      const sel = [];
      npms.forEach((npm, i) => {
        if (!NPM.test(npm)) return;
        const lama = (rows[i][col + 2] || "").trim(), d = data[npm] || { s: "absen" };
        const x = { sel: COLS[col].huruf + (i + BARIS_AWAL), i, npm, mhs: (rows[i][1] || "").trim(), lama, baru: null };
        const nol = d.s === "nol" || (d.s === "absen" && absenNol);
        if (d.s === "nilai") {
          if (lama === "") { x.baru = teks(d.v); x.ket = "isi"; }
          else if (sama(lama, d.v)) x.ket = "sudah-sama";
          else if (timpa) { x.baru = teks(d.v); x.ket = "timpa"; }
          else { x.ket = "beda"; x.sumber = teks(d.v); }
        }
        // 0 karena tidak mengerjakan tidak pernah menimpa nilai yang sudah ada
        else if (nol) { if (lama === "") { x.baru = "0"; x.ket = d.s === "nol" ? "nol" : "absen-nol"; } else x.ket = sama(lama, 0) ? "sudah-sama" : "nol-ditahan"; }
        else { x.ket = d.s; if (d.dibaca) x.sumber = d.dibaca.join(" / "); }
        sel.push(x);
      });
      return { col, nama, cocok, total: valid.length, sel };
    });
  }

  // Pembagian asisten dari popup -> [{ dari, sampai, nama }] yang sudah pasti masuk akal. Baris yang kosong semua dilewati.
  function bagiAsisten(baris = []) {
    const isi = baris.map(b => ({ dari: String(b.dari ?? "").trim(), sampai: String(b.sampai ?? "").trim(), nama: rapikan(b.nama) })).filter(b => b.dari || b.sampai || b.nama);
    const hasil = isi.map(b => {
      const sebut = b.nama || `No. ${b.dari || "?"} sampai ${b.sampai || "?"}`;
      if (!/^\d{1,2}$/.test(b.dari) || !/^\d{1,2}$/.test(b.sampai) || !b.nama) throw new Error(`Lengkapi nomor dan nama asisten untuk ${sebut}.`);
      if (+b.dari < 1 || +b.dari > +b.sampai) throw new Error(`Nomor untuk ${sebut} terbalik atau mulai dari 0.`);
      cekNama(b.nama);
      return { dari: +b.dari, sampai: +b.sampai, nama: b.nama };
    });
    const urut = [...hasil].sort((a, b) => a.dari - b.dari);
    for (let i = 1; i < urut.length; i++) if (urut[i].dari <= urut[i - 1].sampai) throw new Error(`Nomor ${urut[i].dari} masuk ke ${urut[i - 1].nama} dan ${urut[i].nama} sekaligus.`);
    return hasil;
  }
  const rapikan = t => String(t ?? "").replace(/\s+/g, " ").trim();
  // Awalan seperti = atau + membuat Sheets menganggapnya rumus
  const cekNama = t => { if (!/^[\p{L}\d]/u.test(t) || /^[\d.,]+$/.test(t)) throw new Error(`"${t}" harus diawali huruf atau angka, dan tidak boleh angka saja.`); };

  // Rolling: kelompok nomornya tetap, nama asistennya yang bergeser. Hasilnya semua posisi yang mungkin.
  // Diurutkan menurut nama pertama, supaya letak tombolnya tidak pindah-pindah setelah diklik.
  function posisiRolling(baris) {
    const bagi = bagiAsisten(baris).sort((a, b) => a.dari - b.dari), n = bagi.length;
    const kunci = x => x.map(b => b.nama).join("\n"), semua = new Map();
    for (let k = 0; k < n; k++) { const x = bagi.map((b, i) => ({ ...b, nama: bagi[(i + k) % n].nama })); semua.set(kunci(x), x); }
    return [...semua].sort(([a], [b]) => a < b ? -1 : 1).map(([k, x]) => ({ baris: x, aktif: k === kunci(bagi) }));
  }

  // rows: isi B6:H100. nomor: isi kolom A baris yang sama. kepala: { D2, D3 }, hanya dikirim di tab M1.
  function rencanaAsisten(rows, nomor, kepala, { kelas, pj, baris } = {}, { timpa = false } = {}) {
    const bagi = bagiAsisten(baris), plans = [];
    const putuskan = (x, baru, ket) => {
      if (x.lama === "") { x.baru = baru; x.ket = ket; }
      else if (x.lama === baru) x.ket = "sudah-sama";
      else if (timpa) { x.baru = baru; x.ket = "timpa"; }
      else { x.ket = "terisi"; x.sumber = baru; }
      return x;
    };
    if (bagi.length) {
      const ada = nomor.map(n => rapikan(n)).filter(Boolean);
      if (new Set(ada).size !== ada.length) throw new Error("Ada nomor yang dobel di kolom No.");
      const sel = [];
      rows.forEach((r, i) => {
        const npm = (r[0] || "").trim(), no = +rapikan(nomor[i]);
        if (!NPM.test(npm)) return;
        const x = { sel: "H" + (i + BARIS_AWAL), i, c: 6, npm, mhs: `${no || "?"}. ${(r[1] || "").trim()}`, lama: rapikan(r[6]), baru: null };
        const a = bagi.find(b => no >= b.dari && no <= b.sampai);
        sel.push(a ? putuskan(x, a.nama, "asisten") : Object.assign(x, { ket: "tanpa-asisten" }));
      });
      for (const b of bagi) if (!sel.some(x => +x.mhs.split(".")[0] >= b.dari && +x.mhs.split(".")[0] <= b.sampai)) throw new Error(`Tidak ada mahasiswa di No. ${b.dari} sampai ${b.sampai} (${b.nama}).`);
      plans.push({ judul: "Asisten", sel });
    }
    if (kepala) {
      const sel = [["D2", "Kelas", kelas, /^\s*kelas\s*:/i], ["D3", "PJ", pj, /^\s*pj\s*:/i]].filter(k => rapikan(k[2])).map(([alamat, mhs, isi, pola]) => {
        const lama = String(kepala[alamat] ?? ""), label = pola.exec(lama)?.[0];
        if (!label) throw new Error(`Sel ${alamat} tidak berisi "${mhs}:", susunan spreadsheet ini berbeda.`);
        cekNama(rapikan(isi));
        const x = putuskan({ sel: alamat, i: +alamat.slice(1) - BARIS_AWAL, c: 2, kepala: true, npm: "", mhs, lama: rapikan(lama.slice(label.length)), baru: null }, rapikan(isi), "kelas");
        // yang ditulis tetap memakai labelnya: "Kelas : 3IA01"
        x.lama = lama; if (x.baru !== null) x.baru = `${label.trim()} ${x.baru}`;
        return x;
      });
      if (sel.length) plans.push({ judul: "Kelas dan PJ", sel });
    }
    return plans;
  }

  // Yang disetujui di pratinjau harus persis sama dengan yang diisi
  const sidik = plans => JSON.stringify(plans.map(p => [p.judul || p.col, p.sel.filter(x => x.baru !== null).map(x => [x.sel, x.npm, x.lama, x.baru])]));

  return { COLS, BARIS_AWAL, NPM, angka, bacaStatus, gabung, bacaBaris, skalaKepala, KOL_EMAIL, KOL_NILAI, KOL_STATUS, dariFile, jenis, pertemuan, jumlah, tsv, sama, samaTampil, rencana, bagiAsisten, posisiRolling, rencanaAsisten, sidik };
})();
if (typeof module !== "undefined") module.exports = GF;
