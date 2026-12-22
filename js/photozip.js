// 학생들이 낸 사진을 한꺼번에 내려받기 (zip 한 개)
//  · 파일 이름은 "03번_다겸.jpg", 여러 장이면 "03번_다겸_1.jpg"처럼 번호순으로 늘어서요
//  · 사진은 이미 줄여진 JPEG라서 더 누르지 않고 그대로 담아요 (바깥 라이브러리 없이)
import { toast } from './common.js?v=202612222003';
import { photoUrl } from './photos.js?v=202612222003';

export const photosOf = (sub) => (sub && sub.answer && Array.isArray(sub.answer.photos) ? sub.answer.photos : []);
// 윈도우에서 파일 이름에 못 쓰는 글자는 빼요
export const clean = (t) => String(t || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 70).trim();
export const ymd = (d = new Date()) => { d = new Date(d); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

// list: [{ student, sub, folder? }] → [{ name, path }]
export function fileList(list) {
  const used = new Set();
  const out = [];
  for (const { student, sub, folder } of list) {
    const base = (folder ? clean(folder) + '/' : '') + (student.number > 0 ? String(student.number).padStart(2, '0') + '번_' : '') + (clean(student.name) || '학생');
    const ps = photosOf(sub);
    ps.forEach((path, i) => {
      const nm = ps.length > 1 ? `${base}_${i + 1}` : base;
      let name = nm;
      for (let k = 2; used.has(name.toLowerCase()); k++) name = `${nm}-${k}`;
      used.add(name.toLowerCase());
      out.push({ name: name + '.jpg', path });
    });
  }
  return out;
}

const CRC = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

// files: [{ name, data: Uint8Array }] → zip Blob (한글 이름이 깨지지 않게 UTF-8 표시)
export function makeZip(files, now = new Date()) {
  const enc = new TextEncoder();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts = [], dir = [];
  let at = 0, dirLen = 0;
  for (const f of files) {
    const nm = enc.encode(f.name), crc = crc32(f.data), n = f.data.length;
    const common = (v, o) => {   // 두 머리표에 똑같이 들어가는 부분
      v.setUint16(o, 20, true); v.setUint16(o + 2, 0x0800, true); v.setUint16(o + 4, 0, true);
      v.setUint16(o + 6, time, true); v.setUint16(o + 8, date, true); v.setUint32(o + 10, crc, true);
      v.setUint32(o + 14, n, true); v.setUint32(o + 18, n, true); v.setUint16(o + 22, nm.length, true);
    };
    const a = new DataView(new ArrayBuffer(30)); a.setUint32(0, 0x04034b50, true); common(a, 4);
    const b = new DataView(new ArrayBuffer(46)); b.setUint32(0, 0x02014b50, true); b.setUint16(4, 20, true); common(b, 6); b.setUint32(42, at, true);
    parts.push(a.buffer, nm, f.data);
    dir.push(b.buffer, nm);
    at += 30 + nm.length + n;
    dirLen += 46 + nm.length;
  }
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
  e.setUint32(12, dirLen, true); e.setUint32(16, at, true);
  return new Blob([...parts, ...dir, e.buffer], { type: 'application/zip' });
}

async function grab(path) {
  for (let t = 0; ; t++) {
    try {
      const r = await fetch(await photoUrl(path));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return new Uint8Array(await r.arrayBuffer());
    } catch (e) { if (t >= 2) throw e; await new Promise((ok) => setTimeout(ok, 600 * (t + 1))); }
  }
}

// 단추를 누르면: 여섯 장씩 받아서 zip 하나로. 받는 동안 단추에 몇 장째인지 보여 줘요
export async function downloadPhotos(btn, files, zipName) {
  if (btn._busy) return;
  if (!files.length) { toast('내려받을 사진이 없어요'); return; }
  btn._busy = true;
  btn.disabled = true;
  const label = btn.textContent;
  const got = new Array(files.length);
  let next = 0, done = 0, bad = 0;
  const paint = () => { btn.textContent = `받는 중 ${done}/${files.length}`; };
  paint();
  const work = async () => {
    while (next < files.length) {
      const i = next++;
      try { got[i] = { name: files[i].name, data: await grab(files[i].path) }; } catch (_) { bad++; }
      done++;
      paint();
    }
  };
  try {
    await Promise.all(Array.from({ length: 6 }, work));
    const ok = got.filter(Boolean);
    if (!ok.length) { toast('사진을 받지 못했어요. 인터넷 연결을 확인해 주세요.', 5000); return; }
    const url = URL.createObjectURL(makeZip(ok));
    const a = document.createElement('a');
    a.href = url;
    a.download = clean(zipName) + '.zip';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast(bad ? `${bad}장은 받지 못했어요. 나머지 ${ok.length}장만 담았어요. 다시 눌러 주세요.` : `사진 ${ok.length}장을 내려받았어요`, bad ? 7000 : 3000);
  } finally {
    btn._busy = false;
    btn.disabled = false;
    btn.textContent = label;
    if (btn._after) btn._after();
  }
}
