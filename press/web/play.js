// SPDX-License-Identifier: MIT
// The page works without this file: every answer is in the text and every picture is a still.
// With it, the first table asks before it tells, and any table can be played again.
import { Table, loadProp } from './table.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const live = new WeakMap();

async function table(job) {
  if (live.has(job)) return live.get(job);
  const d = JSON.parse(job.dataset.job), up = job.dataset.up || '', fig = job.querySelector('.table');
  const canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true');
  const t = new Table(canvas, { ...d, prop: await loadProp(`${up}props/`, d.prop) });
  const fit = () => t.size(Math.min(1920, fig.clientWidth * Math.min(2, devicePixelRatio || 1)));
  fit(); fig.append(canvas); live.set(job, t);
  let w = fig.clientWidth, wait;
  addEventListener('resize', () => { if (fig.clientWidth === w) return; w = fig.clientWidth; clearTimeout(wait); wait = setTimeout(() => { t.floor = null; fit(); t.draw(t.at); }, 120); });
  return t;
}
const show = (job) => job.querySelector('.table').classList.add('live');

async function play(job) {
  const t = await table(job);
  if (calm) { t.draw('last'); show(job); job.classList.remove('asking', 'playing'); return; }
  job.classList.add('playing'); t.draw(0); show(job);
  await t.play((beat) => { if (beat === 'done') job.classList.remove('asking', 'playing'); });
}

for (const job of document.querySelectorAll('.job[data-job]')) {
  if (job.classList.contains('may-ask')) {
    job.classList.add('asking');
    table(job).then((t) => { t.draw(0); show(job); }).catch(() => job.classList.remove('asking'));
    job.querySelector('.before').addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b || job.classList.contains('playing')) return;
      const said = b.dataset.say, still = job.querySelector('.still');
      if (said) { still.hidden = false; still.textContent = said === 'yes' ? 'You said you would let it. Still?' : 'You said you wouldn’t. Still?'; }
      const top = job.querySelector('.table').getBoundingClientRect();
      if (top.top < 0 || top.top > innerHeight * .6) job.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
      await play(job);
    });
  }
  job.querySelector('[data-replay]')?.addEventListener('click', () => play(job));
}

// On the page of all jobs, pointing at a line lifts its picture.
for (const a of document.querySelectorAll('[data-for]')) {
  const tile = document.getElementById('t-' + a.dataset.for);
  for (const [on, off] of [['pointerenter', 'pointerleave'], ['focus', 'blur']]) { a.addEventListener(on, () => tile?.classList.add('on')); a.addEventListener(off, () => tile?.classList.remove('on')); }
}
