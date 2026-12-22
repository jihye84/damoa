// 공룡과 사진 찍기: 공룡 AR 웹앱(jihye84/dino)으로 갔다가, 찍은 사진을 바로 내고 돌아와요
//  · 같은 주소(jihye84.github.io)라서 공룡 앱이 이 학생의 입장 정보를 그대로 이어받아요 (js/bridge.js)
// content: {}      answer: { photos: ['수업/학생/파일.jpg'], mine: 1 }   ← 사진 올리기와 같은 모양
import { h } from '../common.js?v=202612221850';
import { wrap } from './base.js?v=202612221850';
import { photoUrl } from '../photos.js?v=202612221850';

const DINO = '../dino/';

export const dino = {
  name: '공룡과 사진 찍기',
  desc: 'AR 공룡과 셀카 찍어 보내기',
  help: () => '공룡과 사진을 찍고 보내면 이 화면으로 돌아와요',
  mode: '공룡 사진 찍는 중',
  defaults: {},
  fields: [],
  validate() { return null; },
  tokens() { return []; },
  defaultQuestion() { return '공룡과 함께 사진을 찍어 보세요.'; },
  grade() { return null; },
  render(sheet, c, opt) {
    const photos = ((opt.answer && opt.answer.photos) || []).slice(0, 1);
    const box = wrap(sheet, 'wg-photo wg-dino');
    const live = !!opt.interactive;
    box.dataset.n = photos.length + (live ? 1 : 0);
    for (const path of photos) {
      const img = h('img', { class: 'ph-img', alt: '공룡과 찍은 사진', draggable: 'false' });
      const el = h('div', { class: 'ph-item loading' }, img);
      const bad = () => { el.classList.remove('loading'); img.remove(); el.appendChild(h('div', { class: 'ph-msg' }, '사진을 불러오지 못했어요')); };
      img.onload = () => el.classList.remove('loading');
      img.onerror = bad;
      photoUrl(path).then((u) => { img.src = u; }, bad);
      box.appendChild(el);
    }
    if (live) {
      const pic = h('img', { class: 'dn-pic', src: DINO + 'thumbs/TRex.webp', alt: '', draggable: 'false' });
      pic.onerror = () => pic.remove();
      box.appendChild(h('button', { type: 'button', class: 'ph-add', onclick: () => {
        // 학생은 이 화면에서 바로 갔다 오고, 선생님 미리 보기에서는 새 탭으로 구경만 해요
        if (opt.aid) location.assign(DINO + '?damoa=' + encodeURIComponent(opt.aid));
        else window.open(DINO, '_blank', 'noopener');
      } }, pic, h('b', null, photos.length ? '다시 찍으러 가기' : '공룡 만나러 가기')));
    } else if (!photos.length) box.appendChild(h('div', { class: 'ph-none' }, '사진이 없어요'));
    return {
      getAnswer: () => ({ photos, mine: photos.length }),
      hasWork: () => photos.length > 0,
      undo: () => {},
    };
  },
};
