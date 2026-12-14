// 리그: 순위 + 전체 일정. 팀을 누르면 그 팀의 분석·선수·투수 현황이 열린다.
import { html, useState } from '../../vendor/htm-preact.mjs';
import { useStore, update, uid, teamById, standings, hasScore, today } from '../store.js';
import { useAnalytics } from '../data.js';
import { gamesOf, byDate, resultFor, RES_KR, scoreText, roundName, oppOf, record, recText } from '../logic.js';
import { Card, Empty, Modal, Tabs, go } from '../ui.js';
import { PlayerIntel, TeamSummary, IntelTable } from '../intel.js';
import { teamProfile } from '../teamintel.js';
import { PlayerCards } from './roster.js';
import { Pitching } from './team.js';

const COLORS = ['#3b82f6', '#ef4444', '#22c55e', '#f59e0b', '#a855f7', '#06b6d4', '#ec4899', '#84cc16', '#f97316', '#64748b'];
export function addTeam(name) {
  const id = uid('t');
  update(x => { x.teams.push({ id, name: name || '새 팀 ' + (x.teams.length + 1), short: '', color: COLORS[x.teams.length % COLORS.length], managerId: '', roster: [] }); });
  return id;
}

export function League({ arg }) {
  const s = useStore();
  const team = arg && teamById(s, arg);
  if (team) return html`<${TeamPage} team=${team} key=${team.id} />`;
  return html`<${Overview} />`;
}

function Overview() {
  const s = useStore();
  const [tab, setTab] = useState('table');
  const rows = standings(s);
  const top = rows[0];
  const po = s.games.some(g => g.stage === 'playoff');
  return html`<div>
    <div class="row gap8 wrap" style="margin-bottom:10px"><h2 style="margin:0">${s.season.name}</h2><span class="muted small">${s.teams.length}팀</span></div>
    <${Tabs} value=${tab} onChange=${setTab} tabs=${[['table', '순위'], ['leaders', '개인 기록'], ['games', '전체 일정'], ...(po ? [['po', '플레이오프']] : [])]} />
    ${tab === 'table' && html`<${Card}>
      ${rows.length === 0 ? html`<${Empty}>아직 팀이 없어요. 드래프트 화면에서 지명 결과로 만들거나 아래에서 직접 추가해 주세요.<//>` : html`
      <div class="scroll-x"><table class="tbl">
        <tr><th>#</th><th>팀</th><th class="num">경기</th><th class="num">승</th><th class="num">패</th><th class="num">무</th><th class="num">승률</th><th class="num">게임차</th><th class="num">득점</th><th class="num">실점</th><th class="num">득실</th><th>최근 5경기</th></tr>
        ${rows.map((r, i) => { const t = teamById(s, r.tid); const gb = ((top.W - r.W) + (r.L - top.L)) / 2; const recent = gamesOf(s, r.tid).filter(g => hasScore(s, g) && (g.stage || 'regular') === 'regular').slice(-5); return html`<tr class=${'click' + (s.myTeam === r.tid ? ' me' : '')} onClick=${() => go('league', t.id)}>
          <td>${i + 1}</td><td><span style=${`color:${t.color}`}>●</span> ${s.myTeam === r.tid ? '⭐ ' : ''}<b>${t.name}</b> <span class="muted small">${t.short}</span></td>
          <td class="num">${r.G}</td><td class="num">${r.W}</td><td class="num">${r.L}</td><td class="num">${r.T}</td>
          <td class="num">${r.G ? r.pct.toFixed(3).replace(/^0/, '') : '-'}</td><td class="num">${i === 0 || !r.G ? '-' : gb.toFixed(1)}</td>
          <td class="num">${r.RF}</td><td class="num">${r.RA}</td><td class=${'num ' + (r.diff > 0 ? 'good' : r.diff < 0 ? 'bad' : '')}>${r.diff > 0 ? '+' : ''}${r.diff}</td>
          <td>${recent.map(g => html`<span class=${'dot ' + resultFor(s, g, r.tid).toLowerCase()} title=${g.date}></span>`)}</td></tr>`; })}
      </table></div>
      <div class="small muted mt6">팀을 누르면 그 팀의 강점·약점과 선수별 공략이 열려요. 정렬은 승률 → 득실차 → 승수예요.</div>`}
      <div class="row mt6"><button class="btn sm" onClick=${() => { const n = prompt('팀 이름'); if (n) go('league', addTeam(n)); }}>+ 팀 추가</button></div>
    <//>`}
    ${tab === 'leaders' && html`<${Leaders} s=${s} />`}
    ${tab === 'games' && html`<${AllGames} s=${s} stage="regular" />`}
    ${tab === 'po' && html`<div><${Series} s=${s} /><${AllGames} s=${s} stage="playoff" /></div>`}
  </div>`;
}

function AllGames({ s, stage }) {
  const games = s.games.filter(g => (g.stage || 'regular') === stage).sort(byDate);
  const add = () => update(x => { x.games.push({ id: uid('g'), date: today(x), round: '', stage, home: x.teams[0]?.id || '', away: x.teams[1]?.id || '', hs: '', as: '', note: '', pitch: {}, plan: {} }); });
  const G = (id, fn) => update(x => { fn(x.games.find(g => g.id === id)); });
  let last = null;
  return html`<${Card} right=${s.teams.length >= 2 && html`<button class="btn sm" onClick=${add}>+ 경기 추가</button>`} title=${`${games.length}경기`}>
    ${games.length === 0 && html`<${Empty}>경기가 없어요. 위쪽 "🔄 기록 동기화"로 분석기 경기 기록을 불러오거나 직접 추가해 주세요.<//>`}
    ${games.map(g => { const head = g.date !== last; last = g.date; const mine = g.home === s.myTeam || g.away === s.myTeam; const sc = hasScore(s, g); return html`
      ${head && html`<div class="date-h">${g.date || '날짜 미정'} <span class="muted">${roundName(s, g)}</span></div>`}
      <div class=${'grow-row' + (mine ? ' mine' : '')}>
        <input type="date" class="input sm" value=${g.date} onInput=${e => G(g.id, x => { x.date = e.target.value; })} style="width:128px" />
        <select class="input sm t" value=${g.away} onChange=${e => G(g.id, x => { x.away = e.target.value; })}>${s.teams.map(t => html`<option value=${t.id}>${t.name}</option>`)}</select>
        <input class="input sm sc" inputmode="numeric" placeholder="-" value=${sc || !s.meta?.debugDate ? g.as : ''} onInput=${e => G(g.id, x => { x.as = e.target.value; x.manualScore = true; })} />
        <span class="muted">:</span>
        <input class="input sm sc" inputmode="numeric" placeholder="-" value=${sc || !s.meta?.debugDate ? g.hs : ''} onInput=${e => G(g.id, x => { x.hs = e.target.value; x.manualScore = true; })} />
        <select class="input sm t" value=${g.home} onChange=${e => G(g.id, x => { x.home = e.target.value; })}>${s.teams.map(t => html`<option value=${t.id}>${t.name}</option>`)}</select>
        ${mine && html`<button class="btn sm" onClick=${() => go('match', g.id)}>작전판</button>`}
        <button class="btn sm ghost" onClick=${() => { if (confirm('이 경기를 지울까요?')) update(x => { x.games = x.games.filter(z => z.id !== g.id); }); }}>✕</button>
      </div>`; })}
    ${games.length > 0 && html`<div class="small muted mt6">왼쪽이 원정(초 공격), 오른쪽이 홈이에요.</div>`}
  <//>`;
}

function Series({ s }) {
  const map = {};
  s.games.filter(g => g.stage === 'playoff').forEach(g => {
    const [a, b] = [g.home, g.away].sort(); const o = (map[a + '|' + b] ||= { a, b, wa: 0, wb: 0 });
    if (hasScore(s, g)) { const w = Number(g.hs) > Number(g.as) ? g.home : Number(g.as) > Number(g.hs) ? g.away : null; if (w === a) o.wa++; else if (w === b) o.wb++; }
  });
  const list = Object.values(map);
  if (!list.length) return null;
  return html`<div class="grid3" style="margin-bottom:10px">${list.map(o => html`<div class="kpi">
    <div class="row between"><b>${teamById(s, o.a)?.name}</b><span class="v">${o.wa}</span></div>
    <div class="row between"><b>${teamById(s, o.b)?.name}</b><span class="v">${o.wb}</span></div>
    <div class="small muted">${o.wa >= 2 || o.wb >= 2 ? teamById(s, o.wa >= 2 ? o.a : o.b)?.name + ' 승리' : '3판 2선승 진행 중'}</div></div>`)}</div>`;
}

function Leaders({ s }) {
  const [side, setSide] = useState('bat');
  const [all, setAll] = useState(false);
  const [detail, setDetail] = useState(null);
  const an = useAnalytics();
  const ids = new Set(s.teams.flatMap(t => t.roster));
  const players = [...ids].map(id => s.players[id]).filter(Boolean);
  return html`<${Card} title=${html`개인 기록 <span class="muted small">${an.label}</span>`} right=${html`<div class="row gap6"><div class="seg"><button class=${side === 'bat' ? 'on' : ''} onClick=${() => setSide('bat')}>타자</button><button class=${side === 'pit' ? 'on' : ''} onClick=${() => setSide('pit')}>투수</button></div>
      <label class="small muted row gap4"><input type="checkbox" checked=${all} onChange=${e => setAll(e.target.checked)} /> 표본 적은 선수 포함</label></div>`}>
    <${IntelTable} key=${side} players=${players} side=${side} showTeam minSample=${all ? 0 : side === 'bat' ? 30 : 10} limit=${40} defaultSort=${side === 'bat' ? 'OPS' : 'ERA'} onDetail=${setDetail} />
    <div class="small muted mt6">제목을 누르면 그 기록으로 정렬돼요. 기본은 타자 30타석, 투수 10이닝 이상만 보여 줘요.</div>
    ${detail && html`<${Modal} wide title=${detail.name} onClose=${() => setDetail(null)}><${PlayerIntel} player=${s.players[detail.id]} detail /><//>`}
  <//>`;
}

function TeamPage({ team }) {
  const s = useStore();
  const an = useAnalytics();
  const [tab, setTab] = useState('bat');
  const [detail, setDetail] = useState(null);
  const prof = teamProfile(s, team.id);
  const T = (fn) => update(x => { fn(x.teams.find(t => t.id === team.id)); });
  const games = gamesOf(s, team.id);
  const mine = s.myTeam === team.id;
  const none = prof.rows.filter(r => !r.bat && !r.pit);
  return html`<div>
    <div class="row gap6 wrap" style="margin-bottom:10px">
      <a class="btn sm" href="#/league">← 리그</a>
      <input class="input" value=${team.name} onInput=${e => T(t => { t.name = e.target.value; })} style=${`font-weight:800;font-size:16px;width:200px;color:${team.color}`} />
      <input class="input" value=${team.short} placeholder="약칭" onInput=${e => T(t => { t.short = e.target.value; })} style="width:70px" />
      <input type="color" value=${team.color} onInput=${e => T(t => { t.color = e.target.value; })} class="color" />
      <span class="muted small">${recText(record(s, team.id))}</span>
      <div class="grow"></div>
      ${!mine && html`<button class="btn sm" onClick=${() => update(x => { x.myTeam = team.id; })}>⭐ 내 팀으로</button>`}
      <button class="btn sm ghost danger" onClick=${() => { if (confirm(team.name + ' 팀을 지울까요? (선수는 선수 풀에 남아요)')) { update(x => { x.teams = x.teams.filter(t => t.id !== team.id); x.games = x.games.filter(g => g.home !== team.id && g.away !== team.id); if (x.myTeam === team.id) x.myTeam = ''; }); go('league'); } }}>팀 삭제</button>
    </div>
    <${Card} title=${html`팀 강점·약점 <span class="muted small">기록 연결 ${prof.matched}/${prof.roster.length}명 · ${an ? an.label : ''}</span>`}>
      <${TeamSummary} prof=${prof} />
      <textarea class="input w100 mt6" rows="2" placeholder="팀 메모 (성향, 주의할 점, 맞대결에서 본 것)" value=${s.oppNotes[team.id] || ''} onInput=${e => update(x => { x.oppNotes[team.id] = e.target.value; })} />
    <//>
    <${Tabs} value=${tab} onChange=${setTab} tabs=${[['bat', `타자 ${prof.bats.length}`], ['pit', `투수 ${prof.pits.length}`], ['pitch', '투수 운용'], ['roster', `선수 ${team.roster.length}`], ['games', `경기 ${games.length}`]]} />
    ${(tab === 'bat' || tab === 'pit') && html`<${Card}><${IntelTable} key=${tab} players=${team.roster.map(id => s.players[id]).filter(Boolean)} side=${tab} mine=${mine} onDetail=${setDetail} /><//>
    ${none.length > 0 && html`<div class="small muted mt6">기록을 못 찾은 선수: ${none.map(r => r.p.name).join(', ')} (선수 탭에서 "분석기 이름"을 지정하면 연결돼요)</div>`}`}
    ${tab === 'pitch' && html`<${Pitching} team=${team} />`}
    ${tab === 'roster' && html`<${PlayerCards} team=${team} />`}
    ${tab === 'games' && html`<${Card}>${games.length === 0 && html`<div class="small muted">경기가 없어요</div>`}
      ${games.map(g => { const o = teamById(s, oppOf(g, team.id)); const r = resultFor(s, g, team.id); return html`<div class="row gap8 small" style="padding:4px 0">
        <span class="muted" style="width:76px">${g.date || '미정'}</span><span class="grow">${g.home === team.id ? 'vs' : '@'} <a class="link" href=${'#/league/' + o?.id}>${o?.name}</a></span>
        ${r ? html`<span class=${'pill ' + r.toLowerCase()}>${RES_KR[r]}</span><b>${scoreText(s, g, team.id)}</b>` : html`<span class="muted">예정</span>`}</div>`; })}<//>`}
    ${detail && html`<${Modal} wide title=${detail.name} onClose=${() => setDetail(null)}><${PlayerIntel} player=${s.players[detail.id]} detail /><//>`}
  </div>`;
}
