const { test } = require("node:test");
const eq = require("node:assert").strict;
const GF = require("../lib.js"), CEK = require("../cek.js");
const rows = [["12345601", "A", "", "", "", ""], ["12345602", "B", "", "", "", ""], ["12345603", "C", "", "", "70", ""]];
const data = { 12345601: { s: "nilai", v: 82.5 }, 12345602: { s: "nol" }, 12345603: { s: "nilai", v: 90 } };
const sumber = [{ col: 2, nama: "LA", data }];
const ubah = f => { const p = structuredClone(GF.rencana(rows, sumber)); f(p[0].sel); return CEK.periksaRencana(rows, sumber, p); };

test("dua pembaca status sepakat pada semua status yang dikenal", () => {
  for (const t of ["No submission", "No submission Assignment is overdue by: 2 days", "Draft (not submitted)", "Never submitted", "Belum mengumpulkan", "Tidak ada pengajuan", "Belum ada kiriman",
    "Submitted for grading 1 day late", "In progress", "Overdue", "Dikirim untuk dinilai", "Belum dinilai", "Reopened", "", "Status asing", "No submission Submitted for grading"])
    eq.equal(CEK.tidakKirim(t), GF.bacaStatus(t) === "nol", t);
});
test("file dibaca sama oleh dua cara, termasuk attempt ganda", () => {
  const tabel = [["Name", "Email address", "State", "Grade/100.00"], ["A", "12345601@x", "Finished", "60"], ["A", "12345601@x", "Finished", "90,5"], ["B", "12345602@x", "-", "-"], ["C", "12345603@x", "Finished", "Not yet graded"]];
  const r = GF.dariFile(tabel).data;
  eq.deepEqual(CEK.cocokkan(r, CEK.bacaTabel(tabel)), []);
  eq.equal(r[12345601].v, 90.5);
});
test("yang tidak disepakati tidak pernah diisi", () => {
  const d = { 12345601: { s: "nilai", v: 80 }, 12345602: { s: "nol" }, 12345603: { s: "belum" } };
  eq.deepEqual(CEK.cocokkan(d, new Map([["12345601", 85], ["12345602", "kosong"], ["12345603", "kosong"], ["12345604", 70]])), ["12345601", "12345602", "12345604"]);
  const p = GF.rencana(rows, [{ col: 0, nama: "x", data: d }], { timpa: true, absenNol: true });
  eq.ok(p[0].sel.every(x => x.baru === null));
});
test("rencana yang benar lolos, yang dirusak ketahuan", () => {
  eq.deepEqual(ubah(() => {}), []);
  eq.deepEqual(ubah(s => { s[0].baru = "28,5"; }), ["F6"]);
  eq.deepEqual(ubah(s => { s[0].sel = "F7"; }), ["F7", "F6"]);
  eq.deepEqual(ubah(s => { s[0].baru = null; }), ["F6"]);
  eq.deepEqual(ubah(s => { s[2].baru = "90"; }), ["F8"]); // menimpa tanpa izin
});

// --- background.js asli dijalankan di atas Google Sheets tiruan ---
const fs = require("node:fs"), vm = require("node:vm"), path = require("node:path");
async function jalankan({ aksi = "isi", server = "ada", simpan = v => v, tampil = v => v, sebelumIsi = () => {}, asisten, tab = "M5", awal = {}, timpa = false } = {}) {
  const bagian = asisten ? "asisten" : "nilai";
  // sel: yang disimpan di server; layar(): yang ikut tersalin ke clipboard
  const sel = { D2: "Kelas : ", D3: "PJ:", H4: "Nama Asisten Baris", A6: 1, A7: 2, A8: 3, A9: 4 }, H = "ABCDEFGH", GABUNG = { D2: "D2:Z2", D3: "D3:Z3", H4: "H4:H5" };
  rows.forEach((r, i) => r.forEach((v, c) => { if (v !== "") sel["BCDEFG"[c] + (i + 6)] = c === 1 ? v : +v; }));
  Object.assign(sel, awal);
  let usul = "";
  let aktif = "A1", ketik = null, kotak = null, salin = null, pendengar;
  const layar = a => { const v = sel[a]; return v === undefined ? "" : typeof v === "string" ? tampil(v, a) : tampil(String(v).replace(".", ","), a); };
  const urai = r => { const [, a, x, b, y] = /^([A-Z])(\d+)(?::([A-Z])(\d+))?$/.exec(r); return [a, +x, b || a, Math.min(+(y || x), 10)]; };
  const petak = (r, f) => { const [a, x, b, y] = urai(r), out = []; for (let n = x; n <= y; n++) out.push([...H].filter(h => h >= a && h <= b).map(h => f(h + n))); return out; };
  const terapkan = () => { if (ketik !== null) { const t = ketik + usul, v = simpan(/^[\d.,]+$/.test(t) ? +t.replace(",", ".") : t, aktif); if (v !== undefined) sel[aktif] = v; ketik = null; usul = ""; } };
  const evaluasi = e => {
    if (e.includes("/gviz/tq")) {
      if (server !== "ada") return "";
      const r = /&range=([A-Z0-9:]+)/.exec(e)[1];
      return "x(" + JSON.stringify({ status: "ok", table: { rows: petak(r, a => sel[a] === undefined ? null : { v: sel[a] }).map(c => ({ c })) } }) + ");";
    }
    if (e.startsWith("({sel:")) return { sel: GABUNG[aktif] || aktif, tab };
    if (e.includes("getBoundingClientRect")) return { x: 1, y: 1 };
    if (e.startsWith("window.__salin=null")) { salin = null; return; }
    if (e === "window.__salin") return salin;
  };
  const kirim = (_, m, p) => {
    if (m === "Runtime.evaluate") return { result: { value: evaluasi(p.expression) } };
    if (m === "Input.dispatchMouseEvent") kotak = "";
    if (m === "Input.insertText") kotak = p.text;
    if (m === "Input.dispatchKeyEvent") {
      if (p.type === "keyDown" && p.text) {
        ketik = (ketik || "") + p.text;
        // seperti Sheets: usulkan isi sel lain di kolom yang sama
        usul = Object.entries(sel).filter(([a, v]) => a[0] === aktif[0] && typeof v === "string" && v.startsWith(ketik)).map(([, v]) => v.slice(ketik.length))[0] || "";
      }
      if (p.type === "rawKeyDown") {
        if (p.key === "Enter") { if (kotak !== null) { aktif = kotak; kotak = null; } else { terapkan(); aktif = aktif[0] + (+aktif.slice(1) + 1); } }
        if (p.key === "Escape") ketik = null;
        if (p.key === "Delete") { if (ketik !== null) usul = ""; else delete sel[aktif]; }
        if (p.key === "ArrowDown") { terapkan(); aktif = aktif[0] + (+aktif.slice(1) + 1); }
        if (p.key === "c") salin = petak(aktif, layar).map(r => r.join("\t")).join("\n");
      }
    }
    return {};
  };
  const simpanan = { sumber: { 2: { ...sumber[0], pertemuan: 5 } }, asisten }, ctx = {
    console, structuredClone, setTimeout: f => setImmediate(f), chrome: {
      storage: { local: { get: async () => structuredClone(simpanan), set: async o => { Object.assign(simpanan, structuredClone(o)); } } },
      runtime: { onMessage: { addListener: f => { pendengar = f; } } },
      scripting: { executeScript: async () => [{ result: tab }] },
      debugger: { attach: async () => {}, detach: async () => {}, sendCommand: async (...a) => kirim(...a) }
    }
  };
  vm.createContext(ctx);
  ctx.importScripts = (...f) => f.forEach(x => vm.runInContext(fs.readFileSync(path.join(__dirname, "..", x), "utf8"), ctx));
  ctx.importScripts("background.js");
  const pesan = async m => {
    pendengar({ tabId: 1, url: "https://docs.google.com/spreadsheets/d/abc/edit", bagian, timpa, ...m });
    do await new Promise(r => setTimeout(r, 5)); while (simpanan.status?.fase === "jalan");
    return simpanan.status;
  };
  let st = await pesan({ aksi: "cek" });
  if (aksi === "cek" || st.fase !== "pratinjau") return { st, sel };
  sebelumIsi(ctx);
  st = await pesan({ aksi: "isi", sidik: st.sidik });
  return { st, sel, pesan };
}

test("alur penuh: isi, diperiksa dua cara, lalu dikembalikan", async () => {
  const { st, sel, pesan } = await jalankan();
  eq.equal(st.fase, "selesai", st.teks);
  eq.deepEqual([sel.F6, sel.F7, sel.F8], [82.5, 0, 70]);
  eq.ok(!/tidak bisa ditanya/.test(st.teks));
  const k = await pesan({ aksi: "kembalikan" });
  eq.equal(k.fase, "selesai", k.teks);
  eq.deepEqual([sel.F6, sel.F7, sel.F8], [undefined, undefined, 70]);
});
test("nilai yang tersimpan salah tapi tampil benar ketahuan lewat server", async () => {
  const { st } = await jalankan({ simpan: (v, a) => a === "F6" ? 82.46 : v, tampil: (v, a) => a === "F6" ? "82,5" : v });
  eq.equal(st.fase, "gagal"); eq.match(st.teks, /F6/);
});
test("angka yang berubah jadi tanggal ketahuan", async () => {
  const { st } = await jalankan({ simpan: (v, a) => a === "F6" ? "Date(2026,4,8)" : v, tampil: (v, a) => a === "F6" ? "82,5" : v });
  eq.equal(st.fase, "gagal"); eq.match(st.teks, /F6/);
});
test("layar beda dengan server: tidak ada yang diisi", async () => {
  const { st, sel } = await jalankan({ tampil: (v, a) => a === "F8" ? "07" : v });
  eq.equal(st.fase, "gagal"); eq.match(st.teks, /F8.*Belum ada yang diisi/); eq.equal(sel.F6, undefined);
});
test("server tidak bisa ditanya: tetap jalan, tapi dilaporkan", async () => {
  const { st } = await jalankan({ server: "mati" });
  eq.equal(st.fase, "selesai"); eq.match(st.teks, /tidak bisa ditanya/);
});
test("selisih menyebutkan apa yang dibaca tiap cara", () => {
  const d = { 12345601: { s: "nilai", v: 80 }, 12345602: { s: "nol" } };
  CEK.cocokkan(d, new Map([["12345601", "tanpa-kolom"]]));
  eq.deepEqual([d[12345601].dibaca, d[12345602].dibaca], [[80, "kolom tidak ketemu"], ["tidak mengerjakan", "mahasiswa tidak ketemu"]]);
});

// --- asisten, kelas, dan PJ ---
const bagi = [{ dari: "1", sampai: "2", nama: "Jamal" }, { dari: "3", sampai: "3", nama: "Anthony" }];
test("pembagian asisten yang tidak masuk akal ditolak", () => {
  const tolak = (b, pola) => eq.throws(() => GF.bagiAsisten(b), pola);
  tolak([...bagi, { dari: "2", sampai: "4", nama: "Sari" }], /sekaligus/);
  tolak([{ dari: "5", sampai: "1", nama: "Jamal" }], /terbalik/);
  tolak([{ dari: "1", sampai: "", nama: "Jamal" }], /Lengkapi/);
  tolak([{ dari: "1", sampai: "2", nama: "=A1" }], /diawali huruf/);
  eq.deepEqual(GF.bagiAsisten([{ dari: "", sampai: "", nama: " " }]), []);
});
test("rencana asisten yang dirusak ketahuan pemeriksa kedua", () => {
  const no = ["1", "2", "3"], cfg = { baris: bagi, kelas: "3IA01" }, kep = { D2: "Kelas : ", D3: "PJ:" };
  const cek = f => { const p = GF.rencanaAsisten(rows, no, kep, cfg); f(p); return CEK.periksaAsisten(rows, no, kep, cfg, p); };
  eq.deepEqual(cek(() => {}), []);
  eq.deepEqual(cek(p => { p[0].sel[1].baru = "Anthony"; }), ["H7"]);
  eq.deepEqual(cek(p => { p[0].sel[2].baru = null; }), ["H8"]);
  eq.deepEqual(cek(p => { p[1].sel[0].baru = "Kelas : 3IA02"; }), ["D2"]);
  eq.throws(() => GF.rencanaAsisten(rows, no, kep, { baris: [{ dari: "30", sampai: "35", nama: "Sari" }] }), /Tidak ada mahasiswa/);
});
test("asisten diisi penuh di M5; kelas dan PJ tidak disentuh, lalu dikembalikan", async () => {
  const { st, sel, pesan } = await jalankan({ asisten: { kelas: "3IA01", pj: "Sari", baris: bagi } });
  eq.equal(st.fase, "selesai", st.teks);
  eq.deepEqual([sel.H6, sel.H7, sel.H8, sel.H9, sel.D2, sel.D3, sel.F6], ["Jamal", "Jamal", "Anthony", undefined, "Kelas : ", "PJ:", undefined]);
  const k = await pesan({ aksi: "kembalikan" });
  eq.equal(k.fase, "selesai", k.teks);
  eq.deepEqual([sel.H6, sel.H7, sel.H8], [undefined, undefined, undefined]);
});
test("kelas dan PJ diisi di M1 dengan labelnya, lalu dikembalikan", async () => {
  const { st, sel, pesan } = await jalankan({ tab: "M1", asisten: { kelas: "3IA01", pj: "Sari", baris: bagi } });
  eq.equal(st.fase, "selesai", st.teks);
  eq.deepEqual([sel.D2, sel.D3, sel.H6], ["Kelas : 3IA01", "PJ: Sari", "Jamal"]);
  eq.equal((await pesan({ aksi: "kembalikan" })).fase, "selesai");
  eq.deepEqual([sel.D2, sel.D3, sel.H6], ["Kelas : ", "PJ:", undefined]);
});
test("usulan otomatis Sheets tidak mengubah nama", async () => {
  const { st, sel } = await jalankan({ awal: { H8: "Jamaludin" }, asisten: { baris: bagi } });
  eq.equal(st.fase, "selesai", st.teks);
  eq.deepEqual([sel.H6, sel.H7, sel.H8], ["Jamal", "Jamal", "Jamaludin"]); // H8 sudah terisi, tidak ditimpa
});
test("asisten lama hanya diganti kalau Timpa dicentang", async () => {
  const { st, sel, pesan } = await jalankan({ awal: { H8: "Sari" }, timpa: true, asisten: { baris: bagi } });
  eq.equal(st.fase, "selesai", st.teks); eq.equal(sel.H8, "Anthony");
  await pesan({ aksi: "kembalikan" }); eq.equal(sel.H8, "Sari");
});
test("kelas saja di luar M1, atau susunan kolom berbeda: ditolak", async () => {
  eq.match((await jalankan({ asisten: { kelas: "3IA01", baris: [] } })).st.teks, /Buka tab M1/);
  const { st, sel } = await jalankan({ awal: { H4: "Catatan" }, asisten: { baris: bagi } });
  eq.match(st.teks, /susunan spreadsheet ini berbeda/); eq.equal(sel.H6, undefined);
});
test("nama yang tersimpan salah ketahuan", async () => {
  const { st } = await jalankan({ simpan: (v, a) => a === "H7" ? "Jamak" : v, asisten: { baris: bagi } });
  eq.equal(st.fase, "gagal"); eq.match(st.teks, /H7/);
});
