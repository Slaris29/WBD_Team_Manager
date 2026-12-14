import { html, render, useState, useEffect } from '../vendor/htm-preact.mjs';
import { useStore, update, teamById, readShareHash, replaceState, getState } from './store.js';
import { useAnalytics } from './data.js';
import { Home } from './views/home.js';
import { Draft } from './views/draft.js';
import { Teams } from './views/teams.js';
import { Schedule } from './views/schedule.js';
import { Scout } from './views/scout.js';
import { Plan } from './views/plan.js';
import { Lineup } from './views/lineup.js';
import { Rotation } from './views/rotation.js';
import { Settings } from './views/settings.js';

// 메뉴: 드래프트 전 → 시즌 운영 → 설정
const NAV = [
  ['home', '🏠', '홈', Home],
  ['draft', '📋', '드래프트', Draft, 'pre'],
  ['teams', '👥', '팀·로스터', Teams],
  ['schedule', '📅', '일정·순위', Schedule],
  ['scout', '🔍', '상대 분석', Scout],
  ['plan', '🧠', '작전실', Plan],
  ['lineup', '⚾', '라인업·뎁스', Lineup],
  ['rotation', '🔄', '로테이션·투구수', Rotation],
  ['settings', '⚙️', '설정·데이터', Settings],
];

function parseRoute() {
  const h = location.hash.replace(/^#\/?/, '');
  if (h.startsWith('share=')) return { page: 'settings', arg: '' };
  const [page, ...rest] = h.split('/');
  return { page: NAV.some(n => n[0] === page) ? page : 'home', arg: decodeURIComponent(rest.join('/')) };
}

function App() {
  const s = useStore();
  useAnalytics();
  const [route, setRoute] = useState(parseRoute());
  const [shared, setShared] = useState(null);
  useEffect(() => {
    const f = () => setRoute(parseRoute());
    window.addEventListener('hashchange', f);
    readShareHash().then(x => { if (x) setShared(x); });
    return () => window.removeEventListener('hashchange', f);
  }, []);
  const cur = NAV.find(n => n[0] === route.page) || NAV[0];
  const View = cur[3];
  const my = teamById(s, s.myTeam);
  return html`
  <header class="top">
    <div class="brand"><div class="logo">⚾</div><div><div class="b">WBD 팀 운영 센터</div><div class="muted small">${s.season.name}${my ? ' · ⭐ ' + my.name : ''}</div></div></div>
    <div class="grow"></div>
    <label class="small muted row gap4">⭐ 내 팀
      <select class="input sm" value=${s.myTeam} onChange=${e => update(x => { x.myTeam = e.target.value; })}>
        <option value="">— 미지정 —</option>${s.teams.map(t => html`<option value=${t.id}>${t.name}</option>`)}
      </select></label>
  </header>
  <div class="layout">
    <nav class="side">
      ${NAV.map(([k, ic, label, , tag]) => html`<a href=${'#/' + k} class=${'nav' + (k === cur[0] ? ' on' : '')}><span class="ic">${ic}</span><span class="lb">${label}</span>${tag === 'pre' ? html`<span class="tag">시즌 전</span>` : ''}</a>`)}
    </nav>
    <main class="main">
      ${shared && html`<div class="banner">
        팀원이 공유한 작전 데이터가 링크에 들어 있어요 (${shared.season?.name || ''}, 팀 ${shared.teams?.length || 0}개).
        <button class="btn sm pri" onClick=${() => { if (confirm('지금 데이터를 공유받은 데이터로 바꿀까요? (지금 데이터는 먼저 백업해 두세요)')) { replaceState(shared); setShared(null); history.replaceState(null, '', location.pathname + '#/home'); } }}>이 데이터로 열기</button>
        <button class="btn sm" onClick=${() => { setShared(null); history.replaceState(null, '', location.pathname + '#/home'); }}>무시</button>
      </div>`}
      <${View} arg=${route.arg} key=${cur[0]} />
    </main>
  </div>`;
}

render(html`<${App} />`, document.getElementById('root'));
window.__tm = { getState };
