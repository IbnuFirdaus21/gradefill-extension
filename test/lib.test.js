// Jalankan: node --test
const { test } = require("node:test");
const eq = require("node:assert").strict;
const GF = require("../lib.js");
const baris = (...a) => a.map((x, i) => [String(12345601 + i), "Mhs " + (i + 1), ...x]);
const ket = (rows, data, o) => GF.rencana(rows, [{ col: 2, nama: "x", data }], o)[0].sel.map(s => [s.ket, s.baru]);
const K = ["", "", "", ""];

test("status pengumpulan", () => {
  const kasus = { "No submission Assignment is overdue by: 2 days": "nol", "Draft (not submitted)": "nol", "Never submitted": "nol", "Belum mengumpulkan": "nol",
    "Submitted for grading 1 day late": "belum", "In progress": "belum", "Overdue": "belum", "Dikirim untuk dinilai": "belum",
    "Reopened": "ragu", "": "ragu", "Status asing": "ragu", "No submission Submitted for grading": "ragu" };
  for (const [t, h] of Object.entries(kasus)) eq.equal(GF.bacaStatus(t), h, t);
});
test("tidak ada di data dibiarkan kosong, 0 hanya dengan bukti atau persetujuan", () => {
  const d = { 12345601: { s: "nilai", v: 82.5 }, 12345602: { s: "nol" }, 12345603: { s: "belum" }, 12345604: { s: "ragu" } };
  const r = baris(K, K, K, K, K);
  eq.deepEqual(ket(r, d), [["isi", "82,5"], ["nol", "0"], ["belum", null], ["ragu", null], ["absen", null]]);
  eq.deepEqual(ket(r, d, { absenNol: true })[4], ["absen-nol", "0"]);
});
test("0 tidak pernah menimpa nilai yang sudah ada", () => {
  const isi = ["", "", "85", ""];
  eq.deepEqual(ket(baris(isi, isi, isi), { 12345601: { s: "nilai", v: 90 }, 12345602: { s: "nol" } }, { timpa: true, absenNol: true }),
    [["timpa", "90"], ["nol-ditahan", null], ["nol-ditahan", null]]);
});
test("tanpa timpa, nilai yang berbeda dilaporkan", () => {
  eq.deepEqual(ket(baris(["", "", "85", ""], ["", "", "90,00", ""]), { 12345601: { s: "nilai", v: 90 }, 12345602: { s: "nilai", v: 90 } }), [["beda", null], ["sudah-sama", null]]);
});
test("tanda desimal mengikuti tabel", () => {
  eq.equal(ket(baris(["77.5", "", "", ""]), { 12345601: { s: "nilai", v: 82.5 } })[0][1], "82.5");
});
test("salah kelas dan NPM dobel ditolak", () => {
  eq.throws(() => ket(baris(K), { 99999999: { s: "nilai", v: 1 } }), /salah kelas/);
  eq.throws(() => ket([...baris(K), ...baris(K)], {}), /dobel/);
});
test("file tugas: yang belum dinilai bukan 0", () => {
  const { data } = GF.dariFile([["Email address", "Status", "Grade", "Maximum Grade"], ["12345601@x", "Submitted for grading - Graded", "80,00", "100,00"], ["12345602@x", "Submitted for grading", "", "100,00"], ["12345603@x", "No submission", "", "100,00"]]);
  eq.deepEqual(Object.values(data), [{ s: "nilai", v: 80 }, { s: "belum" }, { s: "nol" }]);
});
test("file quiz: skala, tidak ikut, dan attempt terbaik", () => {
  eq.throws(() => GF.dariFile([["Email address", "State", "Grade/10.00"], ["12345601@x", "Finished", "8.50"]]), /bukan 100/);
  const { data } = GF.dariFile([["Email address", "State", "Grade/100.00"], ["12345601@x", "Finished", "60"], ["12345601@x", "Finished", "90"], ["12345602@x", "-", "-"]]);
  eq.deepEqual(data, { 12345601: { s: "nilai", v: 90 }, 12345602: { s: "nol" } });
});
test("jenis dan pertemuan", () => {
  eq.deepEqual(["Pretest_Pertemuan_05.csv", "LA M3", "ACT-2", "Plan", "Lab"].map(GF.jenis), [1, 2, 3, -1, -1]);
  eq.deepEqual(["Pertemuan 05", "Pretest_M5.csv", "M5 | M6", "LA", "Pertemuan ke-12"].map(GF.pertemuan), [5, 5, null, null, 12]);
});
test("TSV dan pembulatan tampilan", () => {
  eq.deepEqual(GF.tsv('1\t"a\nb ""c"""\t\n2\t"x\t3'), [["1", 'a\nb "c"', ""], ["2", '"x', "3"]]);
  eq.ok(GF.samaTampil("83,33", "83,3") && GF.samaTampil("85", "85,00") && !GF.samaTampil("85", "8") && !GF.samaTampil("85", ""));
});
