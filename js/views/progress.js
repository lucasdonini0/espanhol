import { statsByDay, dayKey, FEATURES, COUNTERS, onChange } from '../store.js';
import { esc, fmtDur } from '../ui.js';
import { icon } from '../icons.js';

let range = 7;

const totalTime = (m = {}) => Object.keys(FEATURES).reduce((s, f) => s + (m['t_' + f] || 0), 0);
const daysBack = (n) => Array.from({ length: n }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (n - 1 - i)); return dayKey(d); });

export function mount(root) {
  const draw = () => {
    const by = statsByDay();
    const today = dayKey();
    const week = daysBack(7);
    const allDays = Object.keys(by);
    const sumDays = (days, key) => days.reduce((s, d) => s + (key ? (by[d]?.[key] || 0) : totalTime(by[d])), 0);

    // streak: consecutive days (ending today or yesterday) with at least 1 minute
    let streak = 0;
    for (let i = 0; i < 3650; i++) {
      const d = new Date(); d.setDate(d.getDate() - i);
      if (totalTime(by[dayKey(d)]) >= 60) streak++;
      else if (i === 0) continue; // today not done yet: count from yesterday
      else break;
    }

    const chartDays = daysBack(14);
    const max = Math.max(60, ...chartDays.map((d) => totalTime(by[d])));
    const rangeDays = range === 0 ? allDays : daysBack(range);
    const featTotals = Object.keys(FEATURES).map((f) => [f, sumDays(rangeDays, 't_' + f)]);
    const featMax = Math.max(1, ...featTotals.map(([, v]) => v));

    root.innerHTML = `
      <div class="hero"><h1>Your <span class="g">progress</span></h1><p>Time you spent learning, on every device.</p></div>
      <div class="kpis stagger">
        <div class="kpi"><div class="ki" style="--c:linear-gradient(135deg,#4f7cff,#9b6bff)">${icon('clock')}</div><div class="v">${fmtDur(totalTime(by[today]))}</div><div class="l">Today</div></div>
        <div class="kpi"><div class="ki" style="--c:linear-gradient(135deg,#06b6d4,#3b82f6)">${icon('calendar')}</div><div class="v">${fmtDur(sumDays(week))}</div><div class="l">Last 7 days</div></div>
        <div class="kpi"><div class="ki" style="--c:linear-gradient(135deg,#10b981,#06b6d4)">${icon('chart')}</div><div class="v">${fmtDur(sumDays(allDays))}</div><div class="l">All time</div></div>
        <div class="kpi"><div class="ki" style="--c:linear-gradient(135deg,#f97316,#ef4444)">${icon('flame')}</div><div class="v">${streak}</div><div class="l">Day streak</div></div>
        <div class="kpi"><div class="ki" style="--c:linear-gradient(135deg,#ef4444,#ec4899)">${icon('film')}</div><div class="v">${fmtDur(sumDays(allDays, 't_video'))}</div><div class="l">Watching videos</div></div>
      </div>

      <div class="card" style="margin-top:14px">
        <h2>${icon('chart')} Last 14 days</h2>
        <div class="bars">${chartDays.map((d) => {
          const m = by[d] || {};
          const tot = totalTime(m);
          return `<div class="bar${d === today ? ' today' : ''}" title="${d}: ${fmtDur(tot)}">
            <div class="stackbar" style="height:${(tot / max) * 100}%">${Object.entries(FEATURES).map(([f, x]) =>
              m['t_' + f] ? `<div style="height:${(m['t_' + f] / tot) * 100}%;background:${x.color}"></div>` : '').join('')}</div>
            <div class="d">${new Date(d + 'T12:00').toLocaleDateString(undefined, { weekday: 'narrow' })}<br>${+d.slice(8)}</div>
          </div>`;
        }).join('')}</div>
        <div class="legend">${Object.values(FEATURES).map((x) => `<span><i style="background:${x.color}"></i>${x.label}</span>`).join('')}</div>
      </div>

      <div class="card">
        <div class="row" style="margin-bottom:6px"><h2 class="grow" style="margin:0">${icon('clock')} Time per feature</h2>
          <div class="seg" id="rg">${[[7, '7 days'], [30, '30 days'], [0, 'All']].map(([v, l]) =>
            `<button data-r="${v}" class="${range === v ? 'active' : ''}">${l}</button>`).join('')}</div></div>
        ${featTotals.map(([f, v]) => `
          <div class="feat-row"><div class="name">${FEATURES[f].label}</div>
            <div class="track"><div style="width:${(v / featMax) * 100}%;background:${FEATURES[f].color}"></div></div>
            <div class="val">${fmtDur(v)}</div></div>`).join('')}
      </div>

      <div class="card">
        <h2>${icon('sparkles')} Activity</h2>
        <div class="kpis">${Object.entries(COUNTERS).map(([k, l]) => `
          <div class="kpi"><div class="v">${sumDays(rangeDays, 'c_' + k)}</div><div class="l">${esc(l)}</div></div>`).join('')}
        </div>
        <div class="muted small" style="margin-top:10px">Counts for the selected range. Time counts only while you're active in the app (videos count while playing). Synced across your devices.</div>
      </div>`;
    root.querySelector('#rg').onclick = (e) => { const b = e.target.closest('button'); if (b) { range = +b.dataset.r; draw(); } };
  };
  root.classList.add('first');
  draw();
  setTimeout(() => root.classList.remove('first'), 1500);
  let pending = false;
  const off = onChange(() => { if (!pending) { pending = true; setTimeout(() => { pending = false; draw(); }, 15000); } });
  return off;
}
