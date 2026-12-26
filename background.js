importScripts("lib.js", "cek.js");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const RANGE = "B6:H100";
// Sel gabungan: kotak nama bisa menampilkan "D2:Z2"
const GABUNGAN = ["D2", "D3", "H4"];
const diSel = (kini, mau) => kini === mau || (GABUNGAN.includes(mau) && String(kini).startsWith(mau + ":"));
const TANPA_SERVER = "\nServer Google tidak bisa ditanya, jadi pemeriksaan ini hanya memakai isi layar.";
let jalan = false, stop = false;

// status = { fase: "jalan" | "pratinjau" | "selesai" | "gagal", teks, i, n, tab, plans, sidik }
const say = status => chrome.storage.local.set({ status });

// Kalau service worker mati di tengah jalan, jangan biarkan popup menampilkan "sedang berjalan" selamanya
chrome.storage.local.get("status").then(({ status }) => {
  if (!jalan && status?.fase === "jalan") say({ fase: "gagal", teks: "Proses terhenti di tengah jalan. Periksa spreadsheet, lalu pakai Kembalikan bila perlu." });
});

chrome.runtime.onMessage.addListener(msg => {
  if (msg.aksi === "berhenti") { stop = true; return; }
  if (!jalan) run(msg);
});

const idSheet = url => /^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([^/]+)/.exec(url || "")?.[1];

async function run({ aksi, tabId, url, timpa, absenNol, sidik }) {
  jalan = true; stop = false;
  const target = { tabId };
  let attached = false, step = "memulai", mulaiTulis = false;
  try {
    await say({ fase: "jalan", teks: "Menyiapkan..." });
    const id = idSheet(url);
    if (!id) throw new Error("Buka dulu spreadsheet nilainya.");
    const [{ result: tab }] = await chrome.scripting.executeScript({
      target, func: () => document.querySelector(".docs-sheet-active-tab .docs-sheet-tab-name")?.textContent?.trim()
    });
    const ke = /^M0*(\d+)$/.exec(tab || "")?.[1];
    if (!ke) throw new Error("Buka dulu tab pertemuan (M1, M2, ...) di spreadsheet.");

    const { sumber = {}, cadangan = [], asisten = {} } = await chrome.storage.local.get(["sumber", "cadangan", "asisten"]);
    const pakai = Object.entries(sumber).map(([col, s]) => ({ ...s, col: +col }));
    // Di tab selain M1, kelas dan PJ berisi rumus yang mengikuti M1, jadi tidak boleh diketik di sana
    const isiKepala = [asisten.kelas, asisten.pj].some(t => String(t || "").trim()), diM1 = +ke === 1;
    let nilai = pakai, bagi = asisten.baris || [];
    const catatan = [];
    const undo = cadangan[cadangan.length - 1];
    if (aksi === "kembalikan") {
      if (!undo) throw new Error("Belum ada pengisian yang bisa dikembalikan.");
      if (undo.id !== id || undo.tab !== tab) throw new Error(`Pengisian terakhir ada di tab ${undo.tab}. Buka spreadsheet dan tab itu dulu.`);
    } else {
      const adaAsisten = GF.bagiAsisten(asisten.baris).length > 0;
      const lain = pakai.filter(s => +s.pertemuan !== +ke);
      if (diM1 && isiKepala && pakai.length && lain.length === pakai.length && pakai.every(s => s.pertemuan)) {
        // Nilainya milik pertemuan lain, jadi pembagian asistennya juga. Di sini cukup kelas dan PJ.
        catatan.push(`Di sini hanya kelas dan PJ yang diisi. Nilai dan asisten yang tersimpan untuk M${pakai[0].pertemuan}, jadi isi di tab itu.`);
        nilai = []; bagi = [];
      } else {
        for (const s of pakai) {
          const nama = GF.COLS[s.col].nama;
          if (!s.pertemuan) throw new Error(`Pilih dulu pertemuan untuk ${nama}.`);
          if (+s.pertemuan !== +ke) throw new Error(`${nama} dari pertemuan ${s.pertemuan}, tapi tab yang dibuka ${tab}.`);
        }
        if (!pakai.length && !adaAsisten && !isiKepala) throw new Error("Belum ada yang bisa diisi. Ambil nilainya dulu, atau isi pembagian asisten.");
        if (!pakai.length && !adaAsisten && !diM1) throw new Error("Kelas dan PJ diisi dari tab M1, tab lain mengikuti otomatis. Buka tab M1 dulu.");
        if (isiKepala && !diM1) catatan.push("Kelas dan PJ tidak diisi di sini karena mengikuti tab M1. Buka tab M1 kalau mau mengisinya.");
      }
    }

    await say({ fase: "jalan", teks: "Membaca spreadsheet. Jangan sentuh dulu..." });
    await chrome.debugger.attach(target, "1.3");
    attached = true;
    const cdp = (method, params) => chrome.debugger.sendCommand(target, method, params);
    const js = async expression => (await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;
    await cdp("Emulation.setFocusEmulationEnabled", { enabled: true });
    await sleep(800); // bar "debugging" menggeser halaman

    const key = async (k, vk, modifiers = 0, commands) => {
      const base = { key: k, code: k.length === 1 ? "Key" + k.toUpperCase() : k, windowsVirtualKeyCode: vk, modifiers };
      await cdp("Input.dispatchKeyEvent", { type: "rawKeyDown", ...base, commands });
      if (k === "Enter") await cdp("Input.dispatchKeyEvent", { type: "char", text: "\r", ...base });
      await cdp("Input.dispatchKeyEvent", { type: "keyUp", ...base });
    };
    // ketik per tombol, supaya Sheets masuk mode edit seperti diketik manual
    const type = async value => {
      for (const ch of value) {
        const [code, vk] = ch === "," ? ["Comma", 188] : ch === "." ? ["Period", 190] : ["Digit" + ch, ch.charCodeAt(0)];
        const base = { key: ch, code, windowsVirtualKeyCode: vk };
        await cdp("Input.dispatchKeyEvent", { type: "keyDown", ...base, text: ch, unmodifiedText: ch });
        await cdp("Input.dispatchKeyEvent", { type: "keyUp", ...base });
        await sleep(30);
      }
    };
    const ketikTeks = async teks => {
      for (const ch of teks) {
        const base = { key: ch, code: /[a-z]/i.test(ch) ? "Key" + ch.toUpperCase() : "", windowsVirtualKeyCode: /[a-z0-9 ]/i.test(ch) ? ch.toUpperCase().charCodeAt(0) : 0 };
        await cdp("Input.dispatchKeyEvent", { type: "keyDown", ...base, text: ch, unmodifiedText: ch });
        await cdp("Input.dispatchKeyEvent", { type: "keyUp", ...base });
        await sleep(20);
      }
      // Sheets melengkapi teks dari isi kolom ("Jamal" jadi "Jamaludin"); Delete membuang usulan itu
      await key("Delete", 46);
    };
    const posisi = () => js("({sel:document.querySelector('#t-name-box')?.value,tab:document.querySelector('.docs-sheet-active-tab .docs-sheet-tab-name')?.textContent?.trim()})");
    const cekTab = p => { if (p.tab !== tab) throw new Error(`tab berpindah dari ${tab} ke ${p.tab}`); };
    const go = async range => {
      step = "memilih " + range;
      cekTab(await posisi());
      await key("Escape", 27);
      const pos = await js("(()=>{const r=document.querySelector('#t-name-box').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()");
      for (const type of ["mousePressed", "mouseReleased"])
        await cdp("Input.dispatchMouseEvent", { type, ...pos, button: "left", clickCount: 1 });
      await sleep(200);
      await key("a", 65, 2, ["selectAll"]);
      await cdp("Input.insertText", { text: range });
      await key("Enter", 13);
      await sleep(700);
      const now = await posisi();
      cekTab(now);
      if (!diSel(now.sel, range)) throw new Error(`kotak nama berisi "${now.sel}"`);
    };
    const copy = async range => {
      await go(range);
      step = "menyalin " + range;
      await js("window.__salin=null;if(!window.__dengar){window.__dengar=1;addEventListener('copy',e=>{window.__salin=e.clipboardData.getData('text/plain')})}");
      await key("c", 67, 2, ["copy"]);
      await sleep(900);
      const text = await js("window.__salin");
      if (!text) throw new Error("isi tabel tidak terbaca");
      return GF.tsv(text);
    };
    const beda = (x, y, cocok = GF.sama) => {
      const out = [];
      for (let i = 0; i < Math.max(x.length, y.length); i++)
        for (let c = 0; c < 7; c++) if (!cocok(x[i]?.[c], y[i]?.[c], i, c)) out.push("BCDEFGH"[c] + (i + GF.BARIS_AWAL));
      return out;
    };

    // Jalur kedua: tanya server Google langsung, tidak lewat clipboard. null kalau servernya tidak bisa ditanya.
    const tanya = async range => await js(`(async()=>{try{
      const alamat=location.pathname.match(/^\\/spreadsheets\\/(?:u\\/\\d+\\/)?d\\/[^/]+/)[0];
      const r=await fetch(alamat+"/gviz/tq?headers=0&tqx=out:json&sheet=${encodeURIComponent(tab)}&range=${range}",{cache:"no-store",signal:AbortSignal.timeout(10000)});
      return r.ok?await r.text():""}catch{return ""}})()`) || "";
    const server = async range => CEK.uraiServer(await tanya(range));
    // Server bisa tertinggal beberapa detik, jadi dicoba beberapa kali. Kolom yang isinya campuran angka dan teks
    // sebagian dikosongkan server, jadi baris yang masih beda ditanyakan sendiri-sendiri.
    const cocokServer = async (banding, coba) => {
      let isi, salah;
      for (let k = 0; k < coba; k++) {
        if (k) await sleep(1500);
        if (!(isi = await server(RANGE))) return null;
        if (!(salah = banding(isi)).length) return { isi, salah };
      }
      for (const i of new Set(salah.map(x => x.i))) {
        const satu = await server(`B${i + GF.BARIS_AWAL}:H${i + GF.BARIS_AWAL}`);
        if (!satu) return null;
        satu.forEach((v, npm) => isi.set(npm, v));
      }
      return { isi, salah: banding(isi) };
    };

    const rows = await copy(RANGE);
    await sleep(600);
    if (beda(rows, await copy(RANGE)).length) throw new Error("tabel berubah saat dibaca (mungkin ada yang sedang mengedit)");
    // Baris yang disaring tidak ikut tersalin, sehingga nomor baris bergeser. Cek langsung di baris NPM terakhir.
    const akhir = rows.findLastIndex(r => GF.NPM.test((r[0] || "").trim()));
    if (akhir < 0) throw new Error("NPM tidak ditemukan di kolom B");
    const jangkar = "B" + (akhir + GF.BARIS_AWAL);
    if ((await copy(jangkar))[0][0].trim() !== rows[akhir][0].trim())
      throw new Error("nomor baris tidak cocok. Matikan filter dan tampilkan baris yang tersembunyi, lalu coba lagi");

    step = "mencocokkan dengan server Google";
    await say({ fase: "jalan", teks: "Mencocokkan dengan data di server Google..." });
    const awal = await cocokServer(isi => CEK.bandingLayar(rows, isi), 3);
    if (awal?.salah.length && aksi !== "kembalikan")
      throw new Error(`isi layar dan data server berbeda di ${awal.salah.slice(0, 8).map(x => x.sel).join(", ")}. Belum ada yang diisi. Refresh spreadsheet, lalu coba lagi`);

    // Isi daftar sel [{ sel, i, c, baru }], urut per kolom. Tiap sel dipastikan posisinya sebelum diketik.
    const tulis = async (daftar, kata) => {
      let kini = null, k = 0;
      const satu = async x => {
        const jarak = kini && kini.c === x.c ? x.i - kini.i : 99;
        if (jarak >= 0 && jarak <= 3) {
          for (let j = 0; j < jarak; j++) { await key("ArrowDown", 40); await sleep(80); }
          for (let j = 0; j < 8 && !diSel((await posisi()).sel, x.sel); j++) await sleep(50);
        }
        if (!diSel((await posisi()).sel, x.sel)) await go(x.sel);
        step = "mengetik " + x.sel;
        cekTab(await posisi());
        mulaiTulis = true;
        if (x.baru === "") await key("Delete", 46);
        else if (/^[\d.,]+$/.test(x.baru)) await type(x.baru);
        else await ketikTeks(x.baru);
        // langsung simpan dan turun sebaris; go() menekan Escape, jadi tidak boleh ada ketikan yang menggantung
        if (x.baru === "" || /^[\d.,]+$/.test(x.baru)) await key("ArrowDown", 40); else await key("Enter", 13);
        await sleep(80);
        kini = { c: x.c, i: x.i + 1 };
      };
      // Sel berurutan dengan isi yang sama: ketik sekali lalu isi ke bawah (Ctrl+D), atau hapus sekaligus.
      // Nilai tetap diketik satu-satu. false kalau hasilnya tidak sesuai, supaya diulang satu-satu.
      const sekaligus = async deret => {
        const [x] = deret, range = `${x.sel}:${deret[deret.length - 1].sel}`;
        if (x.baru !== "") await satu(x);
        await go(range);
        step = "mengisi " + range;
        mulaiTulis = true;
        if (x.baru === "") await key("Delete", 46); else await key("d", 68, 2);
        kini = null;
        await sleep(400);
        if (x.baru === "") return true; // rentang kosong belum tentu bisa disalin; diperiksa di akhir
        const isi = await copy(range);
        return isi.length === deret.length && isi.every(r => GF.sama(r[0], x.baru));
      };
      while (k < daftar.length) {
        if (stop) throw new Error("dihentikan");
        const x = daftar[k], deret = [x];
        if (!x.kepala && (x.baru === "" || x.c === 6))
          for (let y; (y = daftar[k + deret.length]) && !y.kepala && y.c === x.c && y.baru === x.baru && y.i === x.i + deret.length;) deret.push(y);
        if (deret.length > 2 || k % 5 === 0 || k === daftar.length - 1) await say({ fase: "jalan", teks: `${kata} ${tab}. Jangan sentuh spreadsheet...`, i: k, n: daftar.length, bisaStop: true });
        if (deret.length > 2 && await sekaligus(deret)) { k += deret.length; continue; }
        for (const y of deret) { if (stop) throw new Error("dihentikan"); await satu(y); k++; }
      }
    };
    // Dua cara: salinan layar, lalu data di server. Sel yang ditulis harus sesuai, sel lain tidak boleh berubah.
    // Kalau server tidak bisa ditanya, layar dibaca dua kali dan hal itu dilaporkan.
    const periksa = async semua => {
      const daftar = semua.filter(x => !x.kepala), kepala = semua.filter(x => x.kepala);
      const harap = rows.map(r => [...r]), ditulis = new Set();
      daftar.forEach(x => { harap[x.i][x.c] = x.baru; ditulis.add(x.i + "," + x.c); });
      const salah = new Set();
      const layar = async () => {
        await sleep(1500);
        beda(harap, await copy(RANGE), (a, b, i, c) => ditulis.has(i + "," + c) ? GF.samaTampil(a, b) : GF.sama(a, b)).forEach(s => salah.add(s));
        for (const x of kepala) if ((await copy(x.sel))[0][0].trim() !== x.baru.trim()) salah.add(x.sel);
      };
      await say({ fase: "jalan", teks: "Memeriksa hasil (1/2): isi layar..." });
      await layar();
      await say({ fase: "jalan", teks: "Memeriksa hasil (2/2): data di server Google..." });
      const akhir = awal && await cocokServer(isi => CEK.bandingHasil(rows, daftar, awal.isi, isi), 6);
      if (akhir) akhir.salah.forEach(x => salah.add(x.sel)); else await layar();
      let lengkap = !!akhir;
      for (const x of kepala) {
        let v = null;
        for (let k = 0; k < 6; k++) { if (k) await sleep(1500); v = CEK.selServer(await tanya(x.sel)); if (v === null || v.trim() === x.baru.trim()) break; }
        if (v === null) lengkap = false; else if (v.trim() !== x.baru.trim()) salah.add(x.sel);
      }
      return { salah: [...salah], catatan: lengkap ? "" : TANPA_SERVER };
    };

    if (aksi === "kembalikan") {
      // Hanya sel yang isinya masih sama dengan yang diisi extension; yang sudah diubah orang dibiarkan
      const kini = {};
      for (const x of undo.sel) kini[x.sel] = x.kepala ? (await copy(x.sel))[0][0] : rows[x.i]?.[x.c];
      const bisa = undo.sel.filter(x => GF.samaTampil(x.baru, kini[x.sel]) && (x.kepala || (rows[x.i]?.[0] || "").trim() === x.npm));
      const daftar = bisa.map(x => ({ ...x, baru: x.lama }));
      await tulis(daftar, "Mengembalikan");
      const { salah, catatan } = await periksa(daftar);
      if (!salah.length) await chrome.storage.local.set({ cadangan: cadangan.slice(0, -1) });
      // sel yang masih berisi nilai lama memang belum sempat terisi, bukan diubah orang
      const lewat = undo.sel.filter(x => !bisa.includes(x) && !GF.sama(x.lama, kini[x.sel])).length;
      await say({ fase: salah.length ? "gagal" : "selesai", teks: `${daftar.length} sel di ${tab} dikembalikan.` +
        (lewat ? ` ${lewat} sel dilewati karena isinya sudah berbeda dari yang diisi.` : "") + (salah.length ? `\nPeriksa: ${salah.join(", ")}` : "") + catatan });
      return;
    }

    step = "menyusun rencana";
    // Nilai dan asisten disusun sekaligus, supaya cukup sekali cek dan sekali isi
    const plans = nilai.length ? GF.rencana(rows, nilai, { timpa, absenNol }) : [];
    const cacat = CEK.periksaRencana(rows, nilai, plans, { timpa, absenNol });
    const kepala = {}, tambahan = { ...asisten, baris: bagi };
    if (GF.bagiAsisten(bagi).length || (diM1 && isiKepala)) {
      if (GF.bagiAsisten(bagi).length && !/asisten/i.test((await copy("H4"))[0][0])) throw new Error('kolom H tidak berjudul "Nama Asisten", susunan spreadsheet ini berbeda');
      const nomor = (await copy("A6:A100")).map(r => r[0]);
      if (diM1 && isiKepala) for (const alamat of ["D2", "D3"]) kepala[alamat] = (await copy(alamat))[0][0];
      step = "menyusun rencana";
      const isiKe = kepala.D2 === undefined ? null : kepala, rencana = GF.rencanaAsisten(rows, nomor, isiKe, tambahan, { timpa });
      cacat.push(...CEK.periksaAsisten(rows, nomor, isiKe, tambahan, rencana, { timpa }));
      // Gampang lupa menggeser: ingatkan kalau pembagiannya sama dengan pertemuan yang terakhir diisi
      const baru = rencana.flatMap(p => p.sel).filter(x => x.c === 6 && x.baru), dulu = cadangan.findLast(c => c.id === id && c.tab !== tab && c.sel.some(x => x.c === 6 && x.baru));
      if (dulu && baru.length && baru.every(x => dulu.sel.some(y => y.c === 6 && y.i === x.i && y.baru === x.baru)))
        catatan.push(`Pembagian asistennya sama dengan ${dulu.tab}. Kalau harusnya rolling, klik nama lain di bagian Rolling, lalu cek lagi.`);
      plans.push(...rencana);
    }
    const sidikBaru = GF.sidik(plans);
    if (cacat.length) throw new Error(`pemeriksa kedua tidak setuju dengan rencana di ${cacat.slice(0, 8).join(", ")}. Belum ada yang diisi`);
    const daftar = plans.flatMap(p => p.sel.filter(x => x.baru !== null).map(x => ({ sel: x.sel, i: x.i, c: x.c ?? p.col + 2, kepala: x.kepala, npm: x.npm, lama: x.lama, baru: x.baru })));
    if (aksi === "cek" || sidik !== sidikBaru) {
      await say({ fase: "pratinjau", tab, tabId, id, plans, sidik: sidikBaru, n: daftar.length, opsi: { timpa, absenNol },
        teks: aksi === "cek" ? [...catatan, awal ? "" : TANPA_SERVER.trim()].filter(Boolean).join("\n") : "Isi spreadsheet atau data berubah sejak dicek. Belum ada yang diisi, periksa lagi pratinjaunya." });
      return;
    }
    if (!daftar.length) throw new Error("Tidak ada sel yang perlu diisi.");
    // Cadangan disimpan sebelum mengetik, supaya tetap ada kalau prosesnya putus di tengah
    await chrome.storage.local.set({ cadangan: [...cadangan, { id, tab, waktu: Date.now(), sel: daftar }].slice(-10) });
    await tulis(daftar, "Mengisi");
    const { salah, catatan: ket } = await periksa(daftar);
    await say(salah.length
      ? { fase: "gagal", teks: `Sel yang tidak sesuai: ${salah.join(", ")}.\nPeriksa sel itu, atau klik Kembalikan.${ket}` }
      : { fase: "selesai", teks: `${daftar.length} sel di ${tab} terisi sesuai pratinjau, dan sel lain tidak berubah.${nilai.length ? " Cocokkan 2-3 nilai dengan web." : ""}${ket}` });
  } catch (err) {
    await say({ fase: "gagal", teks: (step === "memulai" ? "" : `Gagal saat ${step}: `) + err.message + (mulaiTulis ? "\nSebagian sel sudah terisi. Klik Kembalikan untuk membatalkannya." : "") });
  } finally {
    if (attached) await chrome.debugger.detach(target).catch(() => {});
    jalan = false;
  }
}
