const $ = id => document.getElementById(id);
const { COLS } = GF;
let sumber = {}, status = null, cadangan = [];

const buat = (tag, props = {}, ...anak) => { const e = Object.assign(document.createElement(tag), props); e.append(...anak); return e; };
const info = teks => { $("info").textContent = teks; };
const tabAktif = async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0];

// Pratinjau tidak berlaku lagi begitu data atau opsi berubah
const batalkanPratinjau = async () => { if (status?.fase === "pratinjau") await chrome.storage.local.set({ status: null }); };
async function simpan() { await chrome.storage.local.set({ sumber }); await batalkanPratinjau(); gambar(); }

const ringkas = data => {
  const n = GF.jumlah(data);
  return [`${n.nilai} nilai`, n.nol && `${n.nol} tidak mengerjakan`, n.belum && `${n.belum} belum dinilai`, n.ragu && `${n.ragu} status tidak jelas`, n.selisih && `${n.selisih} beda hasil baca`].filter(Boolean).join(", ");
};

function gambar() {
  const sibuk = status?.fase === "jalan";
  $("sumber").replaceChildren(...COLS.map((c, col) => {
    const s = sumber[col];
    const isi = buat("div", {}, buat("small", { textContent: s ? ringkas(s.data) : "Belum diambil", title: s?.nama || "" }));
    let pilih = "";
    if (s) {
      const hapus = buat("button", { type: "button", className: "teks", textContent: "Hapus", disabled: sibuk, onclick: async () => { delete sumber[col]; await simpan(); info(`Nilai ${c.nama} dihapus dari GradeFill. Spreadsheet tidak berubah.`); } });
      hapus.setAttribute("aria-label", `Hapus nilai ${c.nama}`);
      isi.append(hapus);
      pilih = buat("select", { className: s.pertemuan ? "" : "kurang", disabled: sibuk, onchange: e => { s.pertemuan = +e.target.value || null; info(""); simpan(); } });
      pilih.setAttribute("aria-label", `Pertemuan untuk ${c.nama}`);
      pilih.add(new Option("Pilih M", ""));
      for (let i = 1; i <= Math.max(16, s.pertemuan || 0); i++) pilih.add(new Option("M" + i, i));
      pilih.value = s.pertemuan || "";
    }
    const ambil = buat("button", { textContent: s ? "Ambil ulang" : "Ambil", disabled: sibuk, onclick: () => ambilWeb(col) });
    ambil.setAttribute("aria-label", `${ambil.textContent} nilai ${c.nama} dari halaman ini`);
    return buat("div", { className: "s" }, buat("b", { textContent: c.nama }), isi, pilih || buat("span"), ambil);
  }));
  for (const id of ["cek", "timpa", "absen", "hapus", "berkas", "asisten"]) $(id).disabled = sibuk;
  $("hapusNilai").disabled = sibuk || !Object.keys(sumber).length;
  gambarStatus();
  const u = cadangan[cadangan.length - 1];
  $("kembali").hidden = !u || sibuk;
  if (u) $("kembali").textContent = `Kembalikan pengisian terakhir (${u.tab}, ${u.sel.length} sel)`;
}

const KET = {
  "isi": "nilai dari web", "timpa": "menimpa nilai lama", "sudah-sama": "sudah sesuai", "nol": "tidak mengerjakan",
  "absen-nol": "tidak ada di data, diisi 0", "absen": "tidak ada di data", "belum": "belum dinilai", "ragu": "status tidak jelas",
  "asisten": "asisten yang menilai", "kelas": "diisi", "tanpa-asisten": "tidak masuk nomor mana pun", "terisi": "sudah terisi, centang Timpa untuk mengganti",
  "selisih": "dua cara baca berbeda, tidak diisi",
  "beda": "sudah terisi, beda dengan web", "nol-ditahan": "tidak mengerjakan, tapi nilainya sudah ada"
};
// yang perlu dilihat manusia ditaruh paling atas
const PERHATIAN = ["selisih", "timpa", "beda", "nol-ditahan", "ragu", "absen", "absen-nol", "terisi", "tanpa-asisten", "belum", "nol"];
const urutan = x => { const i = PERHATIAN.indexOf(x.ket); return i < 0 ? 99 : i; };

function gambarStatus() {
  const h = $("hasil");
  h.hidden = !status;
  if (!status) return h.replaceChildren();
  const pesan = (teks, kelas = "") => buat("p", { className: "pesan " + kelas, textContent: teks });
  if (status.fase === "jalan") {
    const isi = [pesan(status.teks)];
    if (status.n) isi.push(buat("progress", { max: status.n, value: status.i }));
    if (status.bisaStop) isi.push(buat("button", { textContent: "Hentikan", onclick: () => chrome.runtime.sendMessage({ aksi: "berhenti" }) }));
    return h.replaceChildren(...isi);
  }
  if (status.fase !== "pratinjau") return h.replaceChildren(pesan(status.teks, status.fase));

  const isi = [buat("h2", { textContent: `Pratinjau ${status.tab}` })];
  if (status.teks) isi.push(pesan(status.teks, "awas"));
  for (const p of status.plans) {
    const hit = {};
    p.sel.forEach(x => { hit[x.ket] = (hit[x.ket] || 0) + 1; });
    const n = p.sel.filter(x => x.baru !== null).length;
    if (p.judul === undefined && p.cocok < p.total / 2) isi.push(pesan(`${COLS[p.col].nama}: hanya ${p.cocok} dari ${p.total} mahasiswa ada di data. Pastikan kelasnya benar dan tidak ada filter.`, "awas"));
    const baris = [...p.sel].sort((a, b) => urutan(a) - urutan(b)).map(x => buat("tr", { className: ["selisih", "timpa", "beda", "nol-ditahan", "ragu", "absen", "absen-nol", "terisi", "tanpa-asisten"].includes(x.ket) ? "awas" : "" },
      buat("td", { className: "n", textContent: x.sel }),
      buat("td", {}, x.mhs || x.npm, ...(x.mhs ? [buat("small", { textContent: x.npm })] : [])),
      buat("td", { className: "n", textContent: x.baru === null ? x.lama || "kosong" : `${x.lama || "kosong"} → ${x.baru}` }),
      buat("td", { textContent: KET[x.ket] + (x.sumber ? ` (${x.sumber})` : "") })));
    isi.push(buat("details", {},
      buat("summary", {}, buat("b", { textContent: `${p.judul || COLS[p.col].nama}: ${n} sel akan diisi` }),
        buat("small", { textContent: Object.keys(hit).sort((a, b) => urutan({ ket: a }) - urutan({ ket: b })).map(k => `${hit[k]} ${KET[k]}`).join("; ") })),
      buat("div", { className: "tabel" }, buat("table", {},
        buat("thead", {}, buat("tr", {}, ...["Sel", "Mahasiswa", "Nilai", "Alasan"].map(t => buat("th", { textContent: t })))), buat("tbody", {}, ...baris)))));
  }
  isi.push(buat("button", { id: "isi", className: "utama", textContent: status.n ? `Isi ${status.n} sel di ${status.tab}` : "Tidak ada yang perlu diisi", disabled: !status.n, onclick: () => mulai("isi") }));
  h.replaceChildren(...isi);
}

// Apa yang dibaca tiap cara ikut ditulis, supaya penyebabnya kelihatan
const pesanSelisih = (npm, data) => npm.length ? `${npm.length} mahasiswa dibaca berbeda oleh dua cara baca, jadi tidak akan diisi. Cek manual:\n` +
  npm.slice(0, 5).map(n => `${n}: ${data[n].dibaca.join(" / ")}`).join("\n") + (npm.length > 5 ? `\ndan ${npm.length - 5} lainnya` : "") : "";

// Satu sumber per kolom. Jenis dan pertemuan ditebak dari judul; kalau ragu, pengguna yang memilih.
async function ambilWeb(col) {
  try {
    info("Membaca halaman...");
    const tab = await tabAktif(), target = { tabId: tab.id };
    await chrome.scripting.executeScript({ target, files: ["lib.js", "cek.js", "scrape.js"] });
    const baca = async () => (await chrome.scripting.executeScript({ target, func: () => { const r = bacaMoodle(); return r.error ? r : { ...r, selisih: CEK.cocokkan(r.data, CEK.bacaHalaman()) }; } }))[0].result;
    const r = await baca();
    if (r.error) throw new Error(r.error);
    await new Promise(ok => setTimeout(ok, 1000));
    if (JSON.stringify(r) !== JSON.stringify(await baca())) throw new Error("Halaman masih berubah. Tunggu selesai dimuat, lalu ambil lagi.");
    if (r.salah.length) throw new Error("Tidak disimpan. " + r.salah.slice(0, 5).join("; "));
    const jenis = GF.COLS.map((c, i) => c.pola.test(r.title) ? i : -1).filter(i => i >= 0);
    if (jenis.length && !jenis.includes(col)) throw new Error(`Halaman ini sepertinya bukan ${COLS[col].nama}: ${r.title}`);
    if (!Object.keys(r.data).length) throw new Error("Tidak ada mahasiswa yang terbaca di halaman ini.");
    const pertemuan = GF.pertemuan(r.title) ?? GF.pertemuan(r.konteks);
    sumber[col] = { nama: r.title, data: r.data, pertemuan };
    await simpan();
    info([`${COLS[col].nama}: ${Object.keys(r.data).length} mahasiswa terbaca.`, pesanSelisih(r.selisih, r.data),
      !jenis.length && `Jenisnya tidak tertulis di judul halaman, pastikan ini memang ${COLS[col].nama}.`,
      !pertemuan && "Pertemuannya tidak terdeteksi, pilih dulu di sebelah kanan.",
      r.grup && `Grup yang tampil: ${r.grup}.`, r.saring && `Filter aktif: ${r.saring}. Mahasiswa di luar filter tidak terbaca.`].filter(Boolean).join("\n"));
  } catch (err) { info(err.message); }
}

$("berkas").onchange = async e => {
  const pesan = [];
  for (const f of [...e.target.files]) {
    try {
      const col = GF.jenis(f.name);
      if (col < 0) throw new Error("jenis nilainya tidak jelas. Tambahkan Posttest, Pretest, LA, atau ACT di nama file.");
      const buku = /\.csv$/i.test(f.name) ? XLSX.read(await f.text(), { type: "string", raw: true }) : XLSX.read(await f.arrayBuffer());
      const rows = XLSX.utils.sheet_to_json(buku.Sheets[buku.SheetNames[0]], { header: 1, raw: false, defval: "" });
      const r = GF.dariFile(rows), selisih = CEK.cocokkan(r.data, CEK.bacaTabel(rows));
      if (!Object.keys(r.data).length) throw new Error("tidak ada NPM yang terbaca.");
      sumber[col] = { nama: f.name, data: r.data, pertemuan: GF.pertemuan(f.name) };
      pesan.push(`${f.name}: masuk ke ${COLS[col].nama}.` + (r.skalaDiketahui ? "" : " Skala nilainya tidak tertulis, pastikan 0-100.") + (selisih.length ? " " + pesanSelisih(selisih, r.data) : ""));
    } catch (err) { pesan.push(`${f.name}: ${err.message}`); }
  }
  e.target.value = "";
  await simpan();
  info(pesan.join("\n"));
};

// Hanya nilai; pembagian asisten, kelas, PJ, centang, dan riwayat Kembalikan tetap ada
$("hapusNilai").onclick = async () => { sumber = {}; await simpan(); info("Semua nilai dihapus dari GradeFill. Asisten, kelas, dan PJ tetap ada, dan spreadsheet tidak berubah."); };
$("hapus").onclick = async () => {
  sumber = {};
  await chrome.storage.local.set({ sumber, status: null });
  await chrome.storage.session.remove("opsi");
  $("timpa").checked = $("absen").checked = false;
  await chrome.storage.local.remove("asisten");
  asisten = { baris: [] }; gambarAsisten();
  gambar(); info("Semua data dihapus.");
};
// Popup tertutup tiap pindah tab, jadi centang disimpan sampai Chrome ditutup
$("timpa").onchange = $("absen").onchange = async () => {
  await chrome.storage.session.set({ opsi: { timpa: $("timpa").checked, absenNol: $("absen").checked } });
  await batalkanPratinjau();
};

// Pembagian asisten. Disimpan tiap ketikan karena popup bisa tertutup kapan saja.
let asisten = { baris: [] };
async function simpanAsisten() {
  $("infoAsisten").textContent = "";
  gambarRolling();
  await chrome.storage.local.set({ asisten });
  await batalkanPratinjau();
}
// Muncul begitu ada minimal dua asisten yang lengkap
function gambarRolling() {
  let posisi = [];
  try { posisi = GF.posisiRolling(asisten.baris); } catch { /* masih diketik */ }
  $("rolling").hidden = posisi.length < 2;
  if (posisi.length < 2) return;
  const { dari, sampai } = posisi[0].baris[0];
  $("tanyaRolling").textContent = `Rolling: siapa yang pegang No. ${dari} sampai ${sampai}?`;
  // asisten yang pegang dua kelompok muncul dua kali, jadi tulis urutan lengkapnya
  const kembar = new Set(posisi.map(p => p.baris[0].nama)).size < posisi.length;
  $("pilihRolling").replaceChildren(...posisi.map((p, i) => {
    const t = buat("button", { type: "button", textContent: kembar ? p.baris.map(b => b.nama).join(", ") : p.baris[0].nama, onclick: () => {
      asisten.baris = p.baris; gambarAsisten(); simpanAsisten();
      $("pilihRolling").children[i].focus();
    } });
    t.setAttribute("aria-pressed", p.aktif);
    return t;
  }));
}
function gambarAsisten() {
  if (!asisten.baris.length) asisten.baris.push({ dari: "", sampai: "", nama: "" });
  for (const k of ["kelas", "pj"]) { $(k).value = asisten[k] || ""; $(k).oninput = e => { asisten[k] = e.target.value; simpanAsisten(); }; }
  $("bagi").replaceChildren(...asisten.baris.map((b, i) => {
    const kotak = (k, label, props) => { const e = buat("input", { value: b[k], oninput: () => { b[k] = e.value; simpanAsisten(); }, ...props }); e.setAttribute("aria-label", `${label}, asisten ${i + 1}`); return e; };
    const hapus = buat("button", { type: "button", className: "teks", textContent: "Hapus", onclick: () => { asisten.baris.splice(i, 1); gambarAsisten(); simpanAsisten(); } });
    hapus.setAttribute("aria-label", `Hapus asisten ${i + 1}`);
    return buat("div", { className: "b" }, "No.", kotak("dari", "Dari nomor", { inputMode: "numeric", maxLength: 2 }), "sampai", kotak("sampai", "Sampai nomor", { inputMode: "numeric", maxLength: 2 }), kotak("nama", "Nama", { placeholder: "Nama asisten", maxLength: 60 }), hapus);
  }));
  gambarRolling();
}
$("tambah").onclick = () => {
  const akhir = asisten.baris[asisten.baris.length - 1];
  asisten.baris.push({ dari: +akhir?.sampai ? String(+akhir.sampai + 1) : "", sampai: "", nama: "" });
  gambarAsisten(); simpanAsisten();
  $("bagi").lastElementChild.querySelectorAll("input")[asisten.baris.at(-1).dari ? 1 : 0].focus();
};
$("cek").onclick = () => {
  $("infoAsisten").textContent = "";
  try { GF.bagiAsisten(asisten.baris); } catch (err) { $("infoAsisten").textContent = err.message; return; }
  mulai("cek");
};

async function mulai(aksi) {
  const tab = await tabAktif();
  chrome.runtime.sendMessage({ aksi, tabId: tab.id, url: tab.url, timpa: $("timpa").checked, absenNol: $("absen").checked, sidik: status?.sidik });
}
$("kembali").onclick = () => mulai("kembalikan");

chrome.storage.onChanged.addListener(c => {
  if (c.status) status = c.status.newValue || null;
  if (c.cadangan) cadangan = c.cadangan.newValue || [];
  if (c.status || c.cadangan) gambar();
});
Promise.all([chrome.storage.local.get(["sumber", "status", "cadangan", "asisten"]), chrome.storage.session.get("opsi")]).then(([s, { opsi }]) => {
  sumber = s.sumber || {}; status = s.status || null; cadangan = s.cadangan || [];
  asisten = { ...s.asisten, baris: s.asisten?.baris || [] }; gambarAsisten();
  // pratinjau harus tampil dengan opsi yang dipakai saat membuatnya
  const o = status?.fase === "pratinjau" ? status.opsi : opsi;
  if (o) { $("timpa").checked = o.timpa; $("absen").checked = o.absenNol; }
  chrome.storage.local.remove(["files", "report"]); // data versi 1.x
  gambar();
});
