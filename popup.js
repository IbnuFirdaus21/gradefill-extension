const $ = id => document.getElementById(id);
const COLS = ["Posttest (D)", "Pretest (E)", "LA (F)", "K / ACT (G)"];
let files = [];
const save = () => chrome.storage.local.set({ files });

const guess = n =>
  /pre.?test/i.test(n) ? 0 + 1 : /post.?test/i.test(n) ? 0 :
  /(^|[_\- ])LA([_\- .]|$)/i.test(n) ? 2 :
  /(^|[_\- ])ACT([_\- .]|$)|activity|aktivitas/i.test(n) ? 3 : /laporan.?akhir/i.test(n) ? 2 : -1;

async function readGrades(file) {
  const data = /\.csv$/i.test(file.name)
    ? XLSX.read(await file.text(), { type: "string", raw: true })
    : XLSX.read(await file.arrayBuffer());
  const rows = XLSX.utils.sheet_to_json(data.Sheets[data.SheetNames[0]], { header: 1, raw: false, defval: "" });
  const head = rows[0].map(h => String(h).trim());
  const iE = head.indexOf("Email address"), iG = head.findIndex(h => h.startsWith("Grade"));
  if (iE < 0 || iG < 0) throw new Error(`${file.name}: kolom Email address / Grade tidak ada`);
  const map = {};
  for (const r of rows.slice(1)) {
    const npm = String(r[iE]).split("@")[0].trim();
    const n = parseFloat(String(r[iG]).replace(",", "."));
    if (/^\d{8}$/.test(npm) && !isNaN(n)) map[npm] = Math.max(n, map[npm] ?? 0);
  }
  return map;
}

function render() {
  $("list").textContent = "";
  files.forEach(item => {
    const row = document.createElement("div"), label = document.createElement("span"), sel = document.createElement("select");
    row.className = "f";
    label.textContent = label.title = item.name;
    sel.add(new Option("Pilih kolom", -1));
    COLS.forEach((c, i) => sel.add(new Option(c, i)));
    sel.value = item.col;
    sel.onchange = () => { item.col = +sel.value; save(); };
    row.append(label, sel); $("list").append(row);
  });
}

$("files").onchange = async e => {
  try {
    for (const f of [...e.target.files]) {
      const item = { name: f.name, map: await readGrades(f), col: guess(f.name) };
      files = files.filter(x => x.name !== item.name && (item.col < 0 || x.col !== item.col));
      files.push(item);
    }
    await save(); render();
    $("info").textContent = "File tersimpan. Cek pilihan kolomnya.";
  } catch (err) { $("info").textContent = err.message; }
  e.target.value = "";
};

$("clear").onclick = () => { files = []; save(); render(); };

async function start(write) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  chrome.runtime.sendMessage({ write, tabId: tab.id, url: tab.url, overwrite: $("overwrite").checked });
}
$("check").onclick = () => start(false);
$("fill").onclick = () => start(true);

chrome.storage.onChanged.addListener(c => { if (c.report) $("info").textContent = c.report.newValue; });
chrome.storage.local.get(["files", "report"]).then(s => {
  files = s.files || []; render();
  if (s.report) $("info").textContent = s.report;
});

// dijalankan di halaman daftar pengumpulan Moodle
function scrape() {
  const num = /(\d+(?:[.,]\d+)?)\s*\/\s*\d+(?:[.,]\d+)?/;
  const table = [...document.querySelectorAll("table")].find(t => /\d{8}@/.test(t.textContent));
  if (!table) return { error: "Tabel dengan email NPM tidak ditemukan. Buka halaman View all submissions (LA/ACT) atau Results > Grades (quiz)." };
  if ([...document.querySelectorAll(".pagination .page-item")].some(li => /^\s*([2-9]|\d{2,})\s*$|next|»/i.test(li.textContent))) return { error: "Daftarnya lebih dari 1 halaman. Ubah jumlah per halaman jadi All dulu." };
  const col = [...table.querySelectorAll("thead th")].findIndex(th => /^\s*(grade|nilai)/i.test(th.textContent));
  if (col < 0) return { error: "Kolom Grade tidak ditemukan." };
  const map = {}, belum = new Set(), aneh = [];
  const seen = {};
  let total = 0;
  for (const tr of table.querySelectorAll("tbody tr")) {
    const npm = /(\d{8})@/.exec(tr.textContent)?.[1];
    if (!npm) continue;
    if (!(npm in seen)) { seen[npm] = 1; total++; }
    const cell = tr.cells[col];
    const raw = cell?.querySelector('input[type="text"]')?.value || num.exec(cell?.textContent || "")?.[1]
      || /^\s*(\d+(?:[.,]\d+)?)\s*$/.exec(cell?.textContent || "")?.[1]; // tabel quiz: angka saja
    const n = parseFloat((raw || "").replace(",", "."));
    const max = /\/\s*(\d+(?:[.,]\d+)?)/.exec((cell?.textContent || "") + " " + table.tHead.rows[0].cells[col].textContent)?.[1];
    if (!isNaN(n) && (n < 0 || n > 100 || (max && parseFloat(max) !== 100))) aneh.push(npm);
    if (!isNaN(n)) map[npm] = Math.max(n, map[npm] ?? 0);
    // "No submission" dan "Draft (not submitted)" = tidak mengumpulkan (diisi 0), walau ada tulisan "overdue"
    else if (!/no submission|draft \(not submitted\)/i.test(tr.textContent)
      && /submitted for grading|in progress|overdue|not yet graded|requires grading/i.test(tr.textContent)) belum.add(npm);
  }
  return { map, total, aneh, belum: [...belum].filter(x => !(x in map)), title: document.title };
}

async function grab(col) {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    // baca halaman 3 kali, hasilnya harus sama persis
    const reads = [];
    for (let i = 1; i <= 3; i++) {
      $("info").textContent = `Membaca halaman, cek ${i} dari 3...`;
      const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: scrape });
      if (result.error) throw new Error(result.error);
      reads.push(result);
      if (i < 3) await new Promise(r => setTimeout(r, 1200));
    }
    if (new Set(reads.map(r => JSON.stringify(r))).size > 1) throw new Error("Hasil 3 kali baca berbeda. Tunggu halaman selesai dimuat, lalu ambil lagi.");
    const result = reads[0];
    const jenis = [/post.?test/i, /pre.?test/i, /laporan.?akhir|\bLA\b/i, /activity|\bACT\b/i];
    if (!jenis[col].test(result.title) && jenis.some(r => r.test(result.title))) throw new Error(`Halaman ini sepertinya bukan ${COLS[col]}: ${result.title}`);
    if (result.aneh.length) throw new Error(`Nilai di luar skala 0-100 pada NPM ${result.aneh.join(", ")}. Tidak disimpan.`);
    const n = Object.keys(result.map).length;
    if (!n) throw new Error("Belum ada nilai yang terbaca di halaman ini.");
    files = files.filter(f => f.col !== col);
    files.push({ name: `Web: ${result.title}`, map: result.map, belum: result.belum, col });
    await save(); render();
    $("info").textContent = `Lolos cek 3 kali. ${n} dari ${result.total} mahasiswa punya nilai.` +
      (result.belum.length ? `\nBelum dinilai (dibiarkan kosong): ${result.belum.join(", ")}` : "");
  } catch (err) { $("info").textContent = err.message; }
}
$("la").onclick = () => grab(2);
$("act").onclick = () => grab(3);
$("post").onclick = () => grab(0);
$("pre").onclick = () => grab(1);