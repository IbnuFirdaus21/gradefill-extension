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
async function jalankan({ aksi = "isi", server = "ada", simpan = v => v, tampil = v => v, sebelumIsi = () => {} } = {}) {
  // sel: yang disimpan di server; layar(): yang ikut tersalin ke clipboard
  const sel = {}, H = "BCDEFG";
  rows.forEach((r, i) => r.forEach((v, c) => { if (v !== "") sel[H[c] + (i + 6)] = c === 1 ? v : +v; }));
  let aktif = "A1", ketik = null, kotak = null, salin = null, pendengar;
  const layar = a => { const v = sel[a]; return v === undefined ? "" : tampil(String(v).replace(".", ","), a); };
  const urai = r => { const [, a, x, b, y] = /^([A-Z])(\d+)(?::([A-Z])(\d+))?$/.exec(r); return [a, +x, b || a, Math.min(+(y || x), 10)]; };
  const petak = (r, f) => { const [a, x, b, y] = urai(r), out = []; for (let n = x; n <= y; n++) out.push([...H].filter(h => h >= a && h <= b).map(h => f(h + n))); return out; };
  const terapkan = () => { if (ketik !== null) { const v = simpan(+ketik.replace(",", "."), aktif); if (v !== undefined) sel[aktif] = v; ketik = null; } };
  const evaluasi = e => {
    if (e.includes("/gviz/tq")) {
      if (server !== "ada") return "";
      const r = /&range=([A-Z0-9:]+)/.exec(e)[1];
      return "x(" + JSON.stringify({ status: "ok", table: { rows: petak(r, a => sel[a] === undefined ? null : { v: sel[a] }).map(c => ({ c })) } }) + ");";
    }
    if (e.startsWith("({sel:")) return { sel: aktif, tab: "M5" };
    if (e.includes("getBoundingClientRect")) return { x: 1, y: 1 };
    if (e.startsWith("window.__salin=null")) { salin = null; return; }
    if (e === "window.__salin") return salin;
  };
  const kirim = (_, m, p) => {
    if (m === "Runtime.evaluate") return { result: { value: evaluasi(p.expression) } };
    if (m === "Input.dispatchMouseEvent") kotak = "";
    if (m === "Input.insertText") kotak = p.text;
    if (m === "Input.dispatchKeyEvent") {
      if (p.type === "keyDown" && p.text) ketik = (ketik || "") + p.text;
      if (p.type === "rawKeyDown") {
        if (p.key === "Enter" && kotak !== null) { aktif = kotak; kotak = null; }
        if (p.key === "Escape") ketik = null;
        if (p.key === "Delete") delete sel[aktif];
        if (p.key === "ArrowDown") { terapkan(); aktif = aktif[0] + (+aktif.slice(1) + 1); }
        if (p.key === "c") salin = petak(aktif, layar).map(r => r.join("\t")).join("\n");
      }
    }
    return {};
  };
  const simpanan = { sumber: { 2: { ...sumber[0], pertemuan: 5 } } }, ctx = {
    console, structuredClone, setTimeout: f => setImmediate(f), chrome: {
      storage: { local: { get: async () => structuredClone(simpanan), set: async o => { Object.assign(simpanan, structuredClone(o)); } } },
      runtime: { onMessage: { addListener: f => { pendengar = f; } } },
      scripting: { executeScript: async () => [{ result: "M5" }] },
      debugger: { attach: async () => {}, detach: async () => {}, sendCommand: async (...a) => kirim(...a) }
    }
  };
  vm.createContext(ctx);
  ctx.importScripts = (...f) => f.forEach(x => vm.runInContext(fs.readFileSync(path.join(__dirname, "..", x), "utf8"), ctx));
  ctx.importScripts("background.js");
  const pesan = async m => {
    pendengar({ tabId: 1, url: "https://docs.google.com/spreadsheets/d/abc/edit", ...m });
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
