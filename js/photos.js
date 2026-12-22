// 학생 사진 보관함: 태블릿에서 줄여서 올리고, 볼 때는 잠깐만 쓸 수 있는 주소를 받아요
//  · 보관함은 비공개라서 그 학생과 담임 선생님만 볼 수 있어요 (supabase/08_photos.sql)
//  · 다시 그려서 올리기 때문에 사진 속 위치 정보(GPS)는 함께 지워져요
const BUCKET = 'student-photos';
const MAX_SIDE = 1600;

let sb = null;
let whoAmI = null;   // 학생만: () => ({ sessionId, studentId })
export function setupPhotos(client, who = null) { sb = client; whoAmI = who; }
export const canUpload = () => !!(sb && whoAmI && whoAmI());

// 사진 파일 → 긴 쪽 1600px JPEG
export async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    try { await img.decode(); } catch (_) { throw new Error('이 파일은 열 수 없어요. 다른 사진을 골라요'); }
    const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82));
    if (!blob) throw new Error('사진을 줄이지 못했어요. 다른 사진을 골라요');
    return blob;
  } finally { URL.revokeObjectURL(url); }
}

export async function uploadPhoto(blob) {
  const w = whoAmI();
  const path = `${w.sessionId}/${w.studentId}/${crypto.randomUUID()}.jpg`;
  const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw error;
  return path;
}

export async function removePhotos(paths) {
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await sb.storage.from(BUCKET).remove(paths.slice(i, i + 100));
    if (error) throw error;
  }
}

// 공룡 사진: 몇 장까지 (장수를 정하기 전에 만든 템플릿은 4장)
export const dinoMax = (c) => Math.max(1, Math.min(6, Number(c && c.max) || 4));
// 학생이 ×로 뺀 사진 (공룡 앱에 다녀와도 기억해요)
const dropKey = (aid) => 'damoa-drop-' + aid;
export function droppedOf(aid) { try { return JSON.parse(localStorage.getItem(dropKey(aid)) || '[]'); } catch (_) { return []; } }
export function dropPhoto(aid, path) { try { localStorage.setItem(dropKey(aid), JSON.stringify([...droppedOf(aid), path])); } catch (_) {} }

// 사진 주소: 한꺼번에 물어보고 50분 동안 다시 써요 (분할 보기에 24장이 떠도 한 번만)
const cache = new Map();   // path → { t, p }
let waiting = null;
export function photoUrl(path) {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.t < 50 * 60000) return hit.p;
  if (!waiting) {
    const q = waiting = { paths: [], p: null };
    q.p = new Promise((r) => setTimeout(r, 0)).then(async () => {
      waiting = null;
      if (!sb) throw new Error('사진 보관함에 연결되지 않았어요');
      const { data, error } = await sb.storage.from(BUCKET).createSignedUrls(q.paths, 3600);
      if (error) throw error;
      return new Map(data.map((d) => [d.path, d.signedUrl]));
    });
  }
  waiting.paths.push(path);
  const p = waiting.p.then((m) => { const u = m.get(path); if (!u) throw new Error('사진이 없어요'); return u; });
  p.catch(() => cache.delete(path));
  cache.set(path, { t: Date.now(), p });
  return p;
}

// 인쇄 전에: 사진이 다 뜰 때까지 (길어도 20초)
export async function photosReady(root) {
  const end = Date.now() + 20000;
  while (root.querySelector('.ph-item.loading') && Date.now() < end) await new Promise((r) => setTimeout(r, 100));
}
