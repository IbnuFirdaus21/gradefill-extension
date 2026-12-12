const sleep = ms => new Promise(r => setTimeout(r, ms));
const COLS = ["Posttest (D)", "Pretest (E)", "LA (F)", "K / ACT (G)"];
const say = report => chrome.storage.local.set({ report });
let busy = false;

chrome.runtime.onMessage.addListener(msg => { if (!busy) run(msg); });

async function run({ write, tabId, url, overwrite }) {
  busy = true;
  const target = { tabId };
  let attached = false, step = "memulai";
  try {
    const { files = [] } = await chrome.storage.local.get("files");
    const use = files.filter(f => f.col >= 0);
    if (!use.length) throw new Error("Pilih file dan kolomnya dulu.");
    if (new Set(use.map(f => f.col)).size < use.length) throw new Error("Ada dua file ke kolom yang sama.");
    if (!url?.startsWith("https://docs.google.com/spreadsheets/")) throw new Error("Buka dulu spreadsheet nilainya.");
    const [{ result: sheetName }] = await chrome.scripting.executeScript({
      target, func: () => document.querySelector(".docs-sheet-active-tab .docs-sheet-tab-name")?.textContent
    });
    const m = /^M(\d+)$/.exec(sheetName || "");
    if (!m) throw new Error("Buka dulu tab M1 - M7.");
    for (const f of use) {
      const p = /Pertemuan[_ ]*(\d+)/i.exec(f.name);
      if (p && p[1] !== m[1]) throw new Error(`${f.name} untuk pertemuan ${p[1]}, tapi tab yang dibuka ${sheetName}.`);
    }

    await say("Sedang berjalan, jangan sentuh spreadsheet dulu...");
    await chrome.debugger.attach(target, "1.3");
    attached = true;
    const cdp = (method, params) => chrome.debugger.sendCommand(target, method, params);
    const js = async expression => (await cdp("Runtime.evaluate", { expression, returnByValue: true })).result.value;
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
        const comma = ch === ",";
        const base = { key: ch, code: comma ? "Comma" : "Digit" + ch, windowsVirtualKeyCode: comma ? 188 : ch.charCodeAt(0) };
        await cdp("Input.dispatchKeyEvent", { type: "keyDown", ...base, text: ch, unmodifiedText: ch });
        await cdp("Input.dispatchKeyEvent", { type: "keyUp", ...base });
        await sleep(30);
      }
    };
    const go = async range => {
      step = "memilih " + range;
      await key("Escape", 27);
      const pos = await js("(()=>{const r=document.querySelector('#t-name-box').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()");
      for (const type of ["mousePressed", "mouseReleased"])
        await cdp("Input.dispatchMouseEvent", { type, ...pos, button: "left", clickCount: 1 });
      await sleep(200);
      await key("a", 65, 2, ["selectAll"]);
      await cdp("Input.insertText", { text: range });
      await key("Enter", 13);
      await sleep(700);
      const now = await js("document.querySelector('#t-name-box').value");
      if (now !== range) throw new Error(`kotak nama berisi "${now}"`);
    };
    const copy = async range => {
      await go(range);
      step = "menyalin " + range;
      await js("window.__salin='';if(!window.__dengar){window.__dengar=1;addEventListener('copy',e=>{window.__salin=e.clipboardData.getData('text/plain')})}");
      await key("c", 67, 2, ["copy"]);
      await sleep(900);
      const text = await js("window.__salin");
      if (!text) throw new Error("isi tabel tidak terbaca");
      return text.replace(/\r/g, "").split("\n").map(l => l.split("\t"));
    };

    // baca dua kali, dan bandingkan seluruh tabel B..G
    const norm = v => { const t = (v || "").trim(); return /^\d+([.,]\d+)?$/.test(t) ? String(parseFloat(t.replace(",", "."))) : t; };
    const diff = (x, y) => {
      const out = [];
      for (let i = 0; i < Math.max(x.length, y.length); i++)
        for (let c = 0; c < 6; c++)
          if (norm(x[i]?.[c]) !== norm(y[i]?.[c])) out.push("BCDEFG"[c] + (i + 6));
      return out;
    };
    const rows = await copy("B6:G100");
    await sleep(1000);
    if (diff(rows, await copy("B6:G100")).length) throw new Error("tabel berubah saat dibaca (mungkin ada yang sedang mengedit)");
    const npms = rows.map(r => (r[0] || "").trim());
    let last = -1;
    npms.forEach((n, i) => { if (/^\d{8}$/.test(n)) last = i; });
    if (last < 0) throw new Error("NPM tidak ditemukan di kolom B");
    const dobel = npms.filter((n, i) => /^\d{8}$/.test(n) && npms.indexOf(n) !== i);
    if (dobel.length) throw new Error("NPM dobel di spreadsheet: " + dobel.join(", "));

    let report = `Tab ${sheetName}`;
    const plans = use.map(f => {
      if (!npms.some(n => n in f.map)) throw new Error(`tidak ada NPM yang cocok di ${f.name}, mungkin salah file`);
      let ada = 0;
      const hilang = [];
      const values = npms.slice(0, last + 1).map((npm, i) => {
        if (!/^\d{8}$/.test(npm)) return null;
        if ((rows[i][f.col + 2] || "") !== "" && !overwrite) { ada++; return null; }
        if (f.belum?.includes(npm)) return null; // belum dinilai
        if (!(npm in f.map)) { hilang.push(i + 6); return "0"; } // tidak mengerjakan
        return String(f.map[npm]).replace(".", ","); // format Indonesia
      });
      report += `\n${COLS[f.col]}: ${values.filter(v => v !== null).length} ${write ? "diisi" : "akan diisi"}, ${ada} sudah terisi, ${hilang.length} di antaranya 0 karena tidak ada di file` +
        (hilang.length ? ` (baris ${hilang.join(", ")})` : "");
      if (f.belum?.length) report += `\n  belum dinilai, tidak diisi: ${f.belum.join(", ")}`;
      return { col: f.col, values };
    });

    if (write) {
      for (const { col, values } of plans) {
        const end = values.findLastIndex(v => v !== null);
        if (end < 0) continue;
        await go("DEFG"[col] + "6");
        step = "mengetik kolom " + "DEFG"[col];
        for (let i = 0; i <= end; i++) {
          if (values[i] !== null) await type(values[i]);
          await key("ArrowDown", 40);
          await sleep(80);
        }
      }
      const expected = npms.map((_, i) => [...(rows[i] || [])]);
      rows.forEach((r, i) => { expected[i] = [...r]; });
      plans.forEach(p => p.values.forEach((v, i) => { if (v !== null) expected[i][p.col + 2] = v; }));
      const salah = new Set();
      for (let k = 0; k < 2; k++) {
        await sleep(2000);
        diff(expected, await copy("B6:G100")).forEach(s => salah.add(s));
      }
      report += salah.size ? `\nPERIKSA, sel tidak sesuai: ${[...salah].join(", ")}. Tekan Ctrl+Z.`
        : "\nLolos verifikasi 2 kali: semua sel sesuai, sel lain tidak berubah.";
    }
    await say(report);
  } catch (err) {
    await say(`Gagal saat ${step}: ${err.message}` + (step.startsWith("mengetik") ? "\nSebagian sel mungkin sudah terisi, periksa atau Ctrl+Z." : ""));
  } finally {
    if (attached) await chrome.debugger.detach(target).catch(() => {});
    busy = false;
  }
}
