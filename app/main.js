import { html, render, useState, useEffect } from '../vendor/htm-preact.mjs';
import { useStore, update, teamById, readShareHash, replaceState, getState, readFileJSON } from './store.js';
import { useAnalytics } from './data.js';
import { runSync } from './sync.js';
import { FileButton, go } from './ui.js';
import { Match } from './views/match.js';
import { Team } from './views/team.js';
import { League } from './views/league.js';
import { Draft } from './views/draft.js';
import { Report } from './views/report.js';
import { Settings, startTestSeason } from './views/settings.js';

// 감독이 하는 일 기준 4개 화면 (+ 설정)
const NAV = [
  ['match', '⚾', '경기', Match],
  ['team', '👥', '우리 팀', Team],
  ['league', '🏆', '리그', League],
  ['draft', '📋', '드래프트', Draft],
  ['report', '📖', '해체분석', Report],
  ['settings', '⚙️', '설정', Settings],
];

function parseRoute() {
  const h = location.hash.replace(/^#\/?/, '');
  if (h.startsWith('share=')) return { page: 'match', arg: '' };
  const [page, ...rest] = h.split('/');
  return { page: NAV.some(n => n[0] === page) ? page : 'match', arg: decodeURIComponent(rest.join('/')) };
}

function DebugBar({ s }) {
  const dates = [...new Set(s.games.map(g => g.date).filter(Boolean))].sort();
  const cur = s.meta.debugDate;
  const set = (d) => update(x => { x.meta.debugDate = d; });
  const prev = [...dates].reverse().find(d => d < cur), next = dates.find(d => d > cur);
  return html`<div class="debugbar">
    <b>🧪 테스트 모드</b><span class="small">오늘을</span>
    <button class="btn sm" disabled=${!prev} onClick=${() => set(prev)}>◀ 이전 경기일</button>
    <input type="date" class="input sm" value=${cur} onInput=${e => e.target.value && set(e.target.value)} />
    <button class="btn sm" disabled=${!next} onClick=${() => set(next)}>다음 경기일 ▶</button>
    <span class="small">로 가정 · 이 날짜 뒤 경기는 아직 안 한 것으로 보여요</span>
    <div class="grow"></div>
    <button class="btn sm" onClick=${() => update(x => { delete x.meta.debugDate; })}>끄기</button>
  </div>`;
}

function Welcome() {
  const [busy, setBusy] = useState('');
  return html`<div class="welcome">
    <h2>WBD 팀 운영 센터</h2>
    <p class="muted">드래프트부터 시즌 끝까지, 경기마다 상대 공략 · 투수 운용 · 라인업을 한 화면에서 짜는 도구예요.</p>
    <div class="grid3">
      <button class="wcard" onClick=${() => go('draft')}><div class="i">📋</div><b>새 시즌 시작</b><span>선수 명단을 넣고 드래프트 결과로 팀을 만들어요</span></button>
      <button class="wcard" disabled=${!!busy} onClick=${async () => { setBusy('지난 시즌 기록을 읽는 중이에요. 처음엔 1분쯤 걸려요.'); await startTestSeason(); setBusy(''); go('match'); }}><div class="i">🧪</div><b>지난 시즌으로 시험해 보기</b><span>26 Summer 로스터·일정·실제 경기 기록으로 기능을 미리 써 봐요</span></button>
      <${FileButton} cls="wcard" label=${html`<div class="i">📂</div><b>백업 파일 불러오기</b><span>저장해 둔 파일이나 팀원이 보내 준 파일로 이어서 써요</span>`} onFile=${async f => { try { const o = await readFileJSON(f); if (!o.teams || !o.players) throw new Error('팀 운영 센터 백업 파일이 아니에요'); replaceState(o); } catch (e) { alert('불러오기 실패: ' + e.message); } }} />
    </div>
    ${busy && html`<div class="banner mt12">${busy}</div>`}
  </div>`;
}

function App() {
  const s = useStore();
  const an = useAnalytics();
  const [route, setRoute] = useState(parseRoute());
  const [shared, setShared] = useState(null);
  const [sync, setSync] = useState('');
  useEffect(() => {
    const f = () => setRoute(parseRoute());
    const g = (e) => setSync(e.detail);
    window.addEventListener('hashchange', f); window.addEventListener('tm-sync', g);
    readShareHash().then(x => { if (x) setShared(x); });
    return () => { window.removeEventListener('hashchange', f); window.removeEventListener('tm-sync', g); };
  }, []);
  const cur = NAV.find(n => n[0] === route.page) || NAV[0];
  const View = cur[3];
  const empty = s.teams.length === 0 && Object.keys(s.players).length === 0;
  const showWelcome = empty && ['match', 'team', 'league'].includes(cur[0]);
  const canSync = s.teams.length >= 2 && (s.season.analyzerGroups || []).length > 0;
  return html`
  <header class="top">
    <a class="brand" href="#/match"><div class="logo">⚾</div><div class="bt"><div class="b">WBD 팀 운영 센터</div><div class="muted small">${s.season.name}</div></div></a>
    <nav class="tabs">
      ${NAV.map(([k, ic, label]) => html`<a href=${'#/' + k} class=${'tab' + (k === cur[0] ? ' on' : '')}><span class="ic">${ic}</span><span class="lb">${label}</span></a>`)}
    </nav>
    <div class="grow"></div>
    ${an.career && html`<div class="seg scope" title=${'선수 기록 기준: ' + an.label}>
      <button class=${an.scope === 'season' ? 'on' : ''} onClick=${() => update(x => { x.meta.statScope = 'season'; })}>이번 시즌</button>
      <button class=${an.scope === 'career' ? 'on' : ''} onClick=${() => update(x => { x.meta.statScope = 'career'; })}>통산</button></div>`}
    ${s.teams.length >= 2 && html`<button class="btn sm sync" disabled=${!!sync} title=${canSync ? '분석기 경기 기록에서 결과와 투구수를 불러와요' : '설정에서 이번 시즌의 분석기 기간을 먼저 골라 주세요'} onClick=${() => (canSync ? runSync() : go('settings'))}>🔄 <span class="lb">${sync ? '읽는 중 ' + sync : '기록 동기화'}</span></button>`}
    ${s.teams.length > 0 && html`<select class="input sm myteam" value=${s.myTeam} onChange=${e => update(x => { x.myTeam = e.target.value; })} title="내 팀">
      <option value="">⭐ 내 팀 고르기</option>${s.teams.map(t => html`<option value=${t.id}>⭐ ${t.name}</option>`)}</select>`}
  </header>
  ${s.meta?.debugDate && html`<${DebugBar} s=${s} />`}
  <main class="main">
    ${shared && html`<div class="banner">
      팀원이 공유한 데이터가 링크에 들어 있어요 (${shared.season?.name || ''}, 팀 ${shared.teams?.length || 0}개).
      <button class="btn sm pri" onClick=${() => { if (empty || confirm('지금 데이터를 공유받은 데이터로 바꿀까요? (지금 데이터는 먼저 백업해 두세요)')) { replaceState(shared); setShared(null); history.replaceState(null, '', location.pathname + '#/match'); } }}>이 데이터로 열기</button>
      <button class="btn sm" onClick=${() => { setShared(null); history.replaceState(null, '', location.pathname + '#/match'); }}>무시</button>
    </div>`}
    ${showWelcome ? html`<${Welcome} />` : html`<${View} arg=${route.arg} key=${cur[0]} />`}
  </main>`;
}

const root = document.getElementById('root');
root.textContent = '';
render(html`<${App} />`, root);
window.__tm = { getState };
