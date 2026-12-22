// 사진 올리기: 태블릿이나 휴대폰에 있는 사진을 골라 선생님께 보내요
// content: { max: 1|2|4 }      answer: { photos: ['수업/학생/파일.jpg', …] }
import { h, toast } from '../common.js?v=202612221932';
import { wrap, num } from './base.js?v=202612221932';
import { canUpload, shrink, uploadPhoto, removePhotos, photoUrl } from '../photos.js?v=202612221932';

const ICON = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.7"/><path d="M3.5 18l5.5-5.5 3.5 3.5 3-3 5 5"/></svg>';

export const photo = {
  name: '사진 올리기',
  desc: '태블릿 · 휴대폰 사진 보내기',
  help: () => '사진을 고르고, 다 올라가면 전송을 눌러요',
  mode: '사진 고르는 중',
  defaults: { max: 4 },
  fields: [
    { k: 'max', label: '한 학생이 올릴 수 있는 사진', type: 'select', options: [[1, '1장'], [2, '2장까지'], [4, '4장까지']] },
  ],
  validate() { return null; },
  tokens() { return []; },
  defaultQuestion() { return '사진을 골라 올려 보세요.'; },
  grade() { return null; },
  render(sheet, c, opt) {
    const max = Math.max(1, Math.min(4, num(c.max, 1)));
    const live = !!opt.interactive;
    const first = ((opt.answer && opt.answer.photos) || []).slice(0, max);
    // state: ok(올라감) · up(올리는 중) · fail(못 올림) · local(선생님 미리 보기)
    let items = first.map((path) => ({ path, state: 'ok' }));
    let dead = false;
    let trash = [];   // 뺀 사진: 새 답이 저장된 뒤에 지워요 (맡겨 둔 답에 빈 사진이 남지 않게)
    let zoom = null;
    const box = wrap(sheet, 'wg-photo');
    const input = h('input', { type: 'file', accept: 'image/*', multiple: max > 1, hidden: true, onchange: () => {
      const files = [...input.files];
      input.value = '';
      const room = max - items.length;
      if (files.length > room) toast(`사진은 ${max}장까지 올릴 수 있어요`);
      files.slice(0, room).forEach(add);
    } });

    const changed = () => { if (!dead && opt.onChange) opt.onChange(); };

    async function add(file) {
      const it = { state: 'up' };
      items.push(it);
      draw();
      try { it.blob = await shrink(file); } catch (e) {
        items = items.filter((x) => x !== it);
        if (!dead) { toast(e.message, 4000); draw(); }
        return;
      }
      if (dead) return;
      it.src = URL.createObjectURL(it.blob);
      await send(it);
    }
    async function send(it) {
      if (!canUpload()) { it.state = 'local'; draw(); return; }
      it.state = 'up';
      draw();
      try { it.path = await uploadPhoto(it.blob); it.state = 'ok'; it.fresh = true; } catch (_) { it.state = 'fail'; }
      if (dead) return;
      draw();
      changed();
      sweep();
    }
    function sweep() {
      if (!trash.length || !items.some((x) => x.state === 'ok')) return;
      const old = trash;
      trash = [];
      setTimeout(() => removePhotos(old).catch(() => {}), 6000);
    }
    function drop(it) {
      items = items.filter((x) => x !== it);
      if (it.src) URL.revokeObjectURL(it.src);
      // 이번에 새로 올린 것만 보관함에서도 지워요 (이미 낸 답에 든 사진은 그대로)
      if (it.fresh) trash.push(it.path);
      draw();
      changed();
      sweep();
    }

    function cell(it) {
      const img = h('img', { class: 'ph-img', alt: '올린 사진', draggable: 'false' });
      const el = h('div', { class: 'ph-item loading' }, img);
      const bad = () => { el.classList.remove('loading'); img.remove(); el.appendChild(h('div', { class: 'ph-msg' }, '사진을 불러오지 못했어요')); };
      img.onload = () => el.classList.remove('loading');
      img.onerror = bad;
      if (it.src) img.src = it.src;
      else if (it.path) photoUrl(it.path).then((u) => { img.src = u; }, bad);
      if (it.state === 'up') el.appendChild(h('div', { class: 'ph-msg' }, '올리는 중…'));
      if (it.state === 'fail') el.appendChild(h('button', { type: 'button', class: 'ph-msg ph-retry', onclick: () => send(it) }, '못 올렸어요. 눌러서 다시 올려요'));
      if (live && it.state !== 'up') el.appendChild(h('button', { type: 'button', class: 'ph-x', 'aria-label': '이 사진 빼기', onclick: () => drop(it) }, '×'));
      // 선생님 화면: 여러 장일 때 누르면 그 사진만 크게
      if (!live && !opt.compact && items.length > 1) {
        el.classList.add('can-zoom');
        el.addEventListener('click', () => { zoom = zoom ? null : it; draw(); });
      }
      return el;
    }
    function draw() {
      if (dead) return;
      box.innerHTML = '';
      const show = zoom ? [zoom] : items;
      const room = live && items.length < max;
      const n = show.length + (room ? 1 : 0);
      box.dataset.n = n;
      show.forEach((it) => box.appendChild(cell(it)));
      if (room) {
        box.append(h('button', { type: 'button', class: 'ph-add', onclick: () => input.click() },
          h('span', { class: 'ph-icon', html: ICON }),
          h('b', null, items.length ? '사진 더 고르기' : '사진 고르기'),
          max > 1 ? h('span', { class: 'ph-n' }, `${items.length} / ${max}장`) : null), input);
      } else if (!n) box.appendChild(h('div', { class: 'ph-none' }, '사진이 없어요'));
    }
    draw();
    const paths = () => items.filter((x) => x.state === 'ok').map((x) => x.path);
    return {
      getAnswer: () => ({ photos: paths(), mine: paths().length }),
      hasWork: () => paths().length > 0,
      // 전송을 막아야 하면 그 까닭을 돌려줘요
      busy: () => items.some((x) => x.state === 'up') ? '사진을 올리는 중이에요. 잠깐만 기다려요'
        : items.some((x) => x.state === 'fail') ? '못 올린 사진이 있어요. 다시 올리거나 ×로 빼요' : null,
      undo: () => {},
      destroy: () => { dead = true; items.forEach((x) => { if (x.src) URL.revokeObjectURL(x.src); }); },
    };
  },
};
