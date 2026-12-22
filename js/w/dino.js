// 공룡과 사진 찍기: 공룡 AR 웹앱(jihye84/dino)으로 갔다가, 찍은 사진을 바로 내고 돌아와요
//  · 같은 주소(jihye84.github.io)라서 공룡 앱이 이 학생의 입장 정보를 그대로 이어받아요 (js/bridge.js)
//  · 여러 장이면 공룡 앱에서 보낼 때마다 한 장씩 쌓여요. 여기서 ×로 뺀 사진은 다음에 낼 때 빠져요
// content: { max: 1|2|4|6 }      answer: { photos: ['수업/학생/파일.jpg', …], mine }   ← 사진 올리기와 같은 모양
import { h } from '../common.js?v=202612221932';
import { wrap } from './base.js?v=202612221932';
import { photoUrl, dinoMax, droppedOf, dropPhoto } from '../photos.js?v=202612221932';

const DINO = '../dino/';

export const dino = {
  name: '공룡과 사진 찍기',
  desc: 'AR 공룡과 셀카 찍어 보내기',
  help: (c) => (dinoMax(c) > 1 ? `공룡과 사진을 ${dinoMax(c)}장까지 찍어 보낼 수 있어요` : '공룡과 사진을 찍고 보내면 이 화면으로 돌아와요'),
  mode: '공룡 사진 찍는 중',
  defaults: { max: 4 },
  fields: [
    { k: 'max', label: '한 학생이 보낼 수 있는 사진', type: 'select', options: [[1, '1장'], [2, '2장까지'], [4, '4장까지'], [6, '6장까지 (공룡마다 한 장)']] },
  ],
  validate() { return null; },
  tokens() { return []; },
  defaultQuestion() { return '공룡과 함께 사진을 찍어 보세요.'; },
  grade() { return null; },
  render(sheet, c, opt) {
    const live = !!opt.interactive;
    const max = dinoMax(c);
    const gone = live && opt.aid ? droppedOf(opt.aid) : [];
    let photos = ((opt.answer && opt.answer.photos) || []).filter((p) => !gone.includes(p));
    let zoom = null;
    const box = wrap(sheet, 'wg-photo wg-dino');

    function cell(path) {
      const img = h('img', { class: 'ph-img', alt: '공룡과 찍은 사진', draggable: 'false' });
      const el = h('div', { class: 'ph-item loading' }, img);
      const bad = () => { el.classList.remove('loading'); img.remove(); el.appendChild(h('div', { class: 'ph-msg' }, '사진을 불러오지 못했어요')); };
      img.onload = () => el.classList.remove('loading');
      img.onerror = bad;
      photoUrl(path).then((u) => { img.src = u; }, bad);
      if (live && max > 1) el.appendChild(h('button', { type: 'button', class: 'ph-x', 'aria-label': '이 사진 빼기', onclick: () => {
        photos = photos.filter((p) => p !== path);
        if (opt.aid) dropPhoto(opt.aid, path);
        draw();
        if (opt.onChange) opt.onChange();
      } }, '×'));
      // 선생님 화면: 여러 장일 때 누르면 그 사진만 크게
      if (!live && !opt.compact && photos.length > 1) {
        el.classList.add('can-zoom');
        el.addEventListener('click', () => { zoom = zoom ? null : path; draw(); });
      }
      return el;
    }
    function draw() {
      box.innerHTML = '';
      const show = zoom ? [zoom] : photos;
      const room = live && (max === 1 || photos.length < max);
      box.dataset.n = show.length + (room ? 1 : 0);
      box.classList.toggle('has-add', room);
      show.forEach((p) => box.appendChild(cell(p)));
      if (room) {
        const pic = h('img', { class: 'dn-pic', src: DINO + 'thumbs/TRex.webp', alt: '', draggable: 'false' });
        pic.onerror = () => pic.remove();
        box.appendChild(h('button', { type: 'button', class: 'ph-add', onclick: () => {
          // 학생은 이 화면에서 바로 갔다 오고, 선생님 미리 보기에서는 새 탭으로 구경만 해요
          if (opt.aid) location.assign(DINO + '?damoa=' + encodeURIComponent(opt.aid));
          else window.open(DINO, '_blank', 'noopener');
        } }, pic, h('b', null, !photos.length ? '공룡 만나러 가기' : max > 1 ? '한 장 더 찍기' : '다시 찍으러 가기'),
        max > 1 ? h('span', { class: 'ph-n' }, `${photos.length} / ${max}장`) : null));
      } else if (!show.length) box.appendChild(h('div', { class: 'ph-none' }, '사진이 없어요'));
    }
    draw();
    return {
      getAnswer: () => ({ photos, mine: photos.length }),
      hasWork: () => photos.length > 0,
      undo: () => {},
    };
  },
};
