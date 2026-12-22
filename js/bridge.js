// 다리: 같은 주소에 있는 다른 웹앱(공룡 AR)이 다모아에 바로 답을 내게 해 줘요
//  · 다모아에서 이름을 고르고 들어온 태블릿에서만 돼요 (입장 정보를 그대로 이어받아요)
//  · 쓰는 곳: jihye84/dino 의 index.html — 여기 함수 이름을 바꾸면 그쪽도 함께 고쳐요
import { makeClient, errMsg } from './common.js?v=202612221850';
import { setupPhotos, shrink, uploadPhoto, removePhotos } from './photos.js?v=202612221850';

export { errMsg };
const HOME = new URL('../join.html', import.meta.url).href;

export function homeUrl() {
  let c = null;
  try { c = JSON.parse(localStorage.getItem('damoa-claim') || 'null'); } catch (_) {}
  return HOME + (c && c.code ? '?c=' + encodeURIComponent(c.code) : '');
}

export async function connect(aid) {
  let claim = null;
  try { claim = JSON.parse(localStorage.getItem('damoa-claim') || 'null'); } catch (_) {}
  if (!claim) throw new Error('not_joined');
  const sb = makeClient('student');
  const { data } = await sb.auth.getSession();
  if (!data.session) throw new Error('not_joined');
  setupPhotos(sb, () => claim);

  // 지금 어떤 상태인지: normal · look_front · locked · closed(마감) · ended(수업 끝) · kicked(이름 다시 고르기)
  async function check() {
    const [s, p, a] = await Promise.all([
      sb.from('sessions').select('status, screen_mode').eq('id', claim.sessionId).maybeSingle(),
      sb.from('session_participants').select('student_id').eq('session_id', claim.sessionId).maybeSingle(),
      sb.from('assignments').select('id, accepting').eq('id', aid).eq('session_id', claim.sessionId).maybeSingle(),
    ]);
    const err = s.error || p.error || a.error;
    if (err) throw err;
    if (!s.data || s.data.status === 'ended') return 'ended';
    if (!p.data) return 'kicked';
    if (!a.data || !a.data.accepting) return 'closed';
    return s.data.screen_mode;
  }

  const saved = new WeakMap();   // 사진은 올라갔는데 답 저장만 실패했을 때, 다시 누르면 이어서 해요
  return {
    label: claim.number > 0 ? `${claim.number}번 ${claim.name}` : claim.name,
    async send(blob) {
      let path = saved.get(blob);
      if (!path) { path = await uploadPhoto(await shrink(blob)); saved.set(blob, path); }
      const old = await sb.from('submissions').select('answer').eq('assignment_id', aid).eq('student_id', claim.studentId).maybeSingle();
      const { error } = await sb.from('submissions').upsert({
        assignment_id: aid, session_id: claim.sessionId, student_id: claim.studentId,
        answer: { photos: [path], mine: 1 },
      }, { onConflict: 'assignment_id,student_id' }).select('id').single();
      if (error) throw error;
      try { localStorage.removeItem('damoa-draft-' + aid); } catch (_) {}
      // 다시 찍어 냈으면 예전 사진은 지워요
      const gone = ((old.data && old.data.answer && old.data.answer.photos) || []).filter((x) => x !== path);
      if (gone.length) await removePhotos(gone).catch(() => {});
    },
    // 선생님이 화면을 잠그거나 마감하면 바로 알려 줘요. 여기 있는 동안에도 "수업 중"으로 보여요
    async watch(cb) {
      let last = null;
      const look = async () => {
        let now;
        try { now = await check(); } catch (_) { return; }   // 잠깐 끊긴 것이면 다음에 다시
        if (now !== last) { last = now; cb(now); }
      };
      const beat = () => { sb.rpc('heartbeat', { p_session: claim.sessionId, p_in_app: !document.hidden }).then(() => {}, () => {}); look(); };
      sb.channel('dino-' + claim.sessionId)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'sessions', filter: 'id=eq.' + claim.sessionId }, look)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'assignments', filter: 'session_id=eq.' + claim.sessionId }, look)
        .subscribe();
      setInterval(beat, 8000);
      document.addEventListener('visibilitychange', beat);
      beat();
    },
  };
}
