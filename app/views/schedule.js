import { html, useState } from '../../vendor/htm-preact.mjs';
import { useStore, update, uid, teamById, standings, roundOfDate, rosterOf, expandPos } from '../store.js';
import { analyzerPitchCount, statsOf } from '../data.js';
import { Card, Empty, Modal, Tabs, go } from '../ui.js';

export const hasScore = (g) => g.hs !== '' && g.as !== '' && g.hs != null && g.as != null;
export const roundName = (s, g) => s.season.rounds.find(r => r.id === (g.round || roundOfDate(s, g.date)?.id))?.name || '';
export function resultFor(g, tid) {
  if (!hasScore(g)) return '';
  const mine = g.home === tid ? Number(g.hs) : Number(g.as), opp = g.home === tid ? Number(g.as) : Number(g.hs);
  return mine > opp ? 'W' : mine < opp ? 'L' : 'T';
}

export function Schedule() {
  const s = useStore();
  const [tab, setTab] = useState('games');
  const [filter, setFilter] = useState('all');
  const [pitchEdit, setPitchEdit] = useState(null);
  const add = (stage) => update(x => {
    const last = x.games[x.games.length - 1];
    x.games.push({ id: uid('g'), date: last?.date || '', round: '', stage, home: x.myTeam || x.teams[0]?.id || '', away: x.teams.find(t => t.id !== (x.myTeam || x.teams[0]?.id))?.id || '', hs: '', as: '', note: '', pitch: {}, plan: {} });
  });
  const G = (id, fn) => update(x => { fn(x.games.find(g => g.id === id)); });
  const games = [...s.games].filter(g => filter === 'all' || g.home === s.myTeam || g.away === s.myTeam)
    .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));

  return html`<div>
    <h2>일정 · 순위</h2>
    <${Tabs} value=${tab} onChange=${setTab} tabs=${[['games', '경기 일정'], ['table', '순위표'], ['playoff', '플레이오프']]} />
    ${s.teams.length < 2 && html`<${Empty}>팀이 2개 이상 있어야 일정을 넣을 수 있어요<//>`}
    ${tab === 'games' && s.teams.length >= 2 && html`<div>
      <div class="row gap6 wrap" style="margin-bottom:10px">
        <button class="btn pri" onClick=${() => add('regular')}>+ 경기 추가</button>
        <select class="input" value=${filter} onChange=${e => setFilter(e.target.value)}><option value="all">전체 경기</option><option value="mine">내 팀 경기만</option></select>
        <span class="muted small">날짜가 설정의 라운드 기간 안에 있으면 라운드가 자동으로 잡혀요</span>
      </div>
      ${games.filter(g => (g.stage || 'regular') === 'regular').map(g => html`<${GameRow} g=${g} s=${s} G=${G} onPitch=${() => setPitchEdit(g.id)} />`)}
      ${games.length === 0 && html`<${Empty}>경기가 없어요<//>`}
    </div>`}
    ${tab === 'table' && html`<${Table} s=${s} />`}
    ${tab === 'playoff' && s.teams.length >= 2 && html`<div>
      <div class="row gap6" style="margin-bottom:10px"><button class="btn pri" onClick=${() => add('playoff')}>+ 플레이오프 경기 추가</button><span class="muted small">3판 2선승: 같은 두 팀 경기를 묶어서 시리즈 전적으로 보여줘요</span></div>
      <${Series} s=${s} />
      ${games.filter(g => g.stage === 'playoff').map(g => html`<${GameRow} g=${g} s=${s} G=${G} onPitch=${() => setPitchEdit(g.id)} />`)}
    </div>`}
    ${pitchEdit && html`<${PitchModal} gid=${pitchEdit} onClose=${() => setPitchEdit(null)} />`}
  </div>`;
}

function GameRow({ g, s, G, onPitch }) {
  const mine = s.myTeam && (g.home === s.myTeam || g.away === s.myTeam);
  const res = mine ? resultFor(g, s.myTeam) : '';
  const nPitch = Object.values(g.pitch || {}).filter(Boolean).length;
  return html`<div class="card" style=${'padding:8px 10px;margin-bottom:6px;' + (mine ? 'border-color:#f59e0b55' : '')}>
    <div class="row gap6 wrap">
      <input type="date" class="input sm" value=${g.date} onInput=${e => G(g.id, x => { x.date = e.target.value; })} />
      <select class="input sm" value=${g.round || ''} onChange=${e => G(g.id, x => { x.round = e.target.value; })} title="라운드">
        <option value="">${roundOfDate(s, g.date)?.name ? '자동: ' + roundOfDate(s, g.date).name : '라운드 자동'}</option>${s.season.rounds.map(r => html`<option value=${r.id}>${r.name}</option>`)}</select>
      <select class="input sm grow" style="min-width:90px" value=${g.home} onChange=${e => G(g.id, x => { x.home = e.target.value; })}>${s.teams.map(t => html`<option value=${t.id}>${t.name}</option>`)}</select>
      <input class="input sm" style="width:42px;text-align:center" value=${g.hs} placeholder="-" inputmode="numeric" onInput=${e => G(g.id, x => { x.hs = e.target.value; })} />
      <span class="muted">:</span>
      <input class="input sm" style="width:42px;text-align:center" value=${g.as} placeholder="-" inputmode="numeric" onInput=${e => G(g.id, x => { x.as = e.target.value; })} />
      <select class="input sm grow" style="min-width:90px" value=${g.away} onChange=${e => G(g.id, x => { x.away = e.target.value; })}>${s.teams.map(t => html`<option value=${t.id}>${t.name}</option>`)}</select>
      ${res && html`<span class=${'pill ' + res.toLowerCase()}>${res === 'W' ? '승' : res === 'L' ? '패' : '무'}</span>`}
      ${mine && html`<button class="btn sm" onClick=${() => go('plan', g.id)}>🧠 작전</button>`}
      ${mine && html`<button class="btn sm" onClick=${onPitch}>투구수${nPitch ? ' ✓' : ''}</button>`}
      <button class="btn sm ghost" onClick=${() => { if (confirm('이 경기를 지울까요?')) update(x => { x.games = x.games.filter(z => z.id !== g.id); }); }}>✕</button>
    </div>
    <input class="input sm w100 mt4" placeholder="메모" value=${g.note} onInput=${e => G(g.id, x => { x.note = e.target.value; })} />
  </div>`;
}

function Table({ s }) {
  const rows = standings(s);
  if (!rows.length) return html`<${Empty}>팀이 없어요<//>`;
  const top = rows[0];
  return html`<${Card}>
    <div class="scroll-x"><table class="tbl">
      <tr><th>#</th><th>팀</th><th class="num">경기</th><th class="num">승</th><th class="num">패</th><th class="num">무</th><th class="num">승률</th><th class="num">게임차</th><th class="num">득점</th><th class="num">실점</th><th class="num">득실</th></tr>
      ${rows.map((r, i) => { const t = teamById(s, r.tid); const gb = ((top.W - r.W) + (r.L - top.L)) / 2; return html`<tr class=${s.myTeam === r.tid ? 'me' : ''}>
        <td>${i + 1}</td><td><span style=${`color:${t.color}`}>●</span> ${s.myTeam === r.tid ? '⭐ ' : ''}<a class="link" href=${'#/scout/' + t.id}>${t.name}</a></td>
        <td class="num">${r.G}</td><td class="num">${r.W}</td><td class="num">${r.L}</td><td class="num">${r.T}</td>
        <td class="num">${r.G ? r.pct.toFixed(3).replace(/^0/, '') : '-'}</td><td class="num">${i === 0 || !r.G ? '-' : gb.toFixed(1)}</td>
        <td class="num">${r.RF}</td><td class="num">${r.RA}</td><td class="num" style=${r.diff > 0 ? 'color:var(--good)' : r.diff < 0 ? 'color:var(--bad)' : ''}>${r.diff > 0 ? '+' : ''}${r.diff}</td></tr>`; })}
    </table></div>
    <div class="small muted mt6">정렬: 승률 → 득실차 → 승수. 공식 타이브레이크 규칙이 나오면 맞춰서 바꿀 수 있어요.</div>
  <//>`;
}

function Series({ s }) {
  const map = {};
  s.games.filter(g => g.stage === 'playoff').forEach(g => {
    const key = [g.home, g.away].sort().join('|');
    const o = (map[key] ||= { a: [g.home, g.away].sort()[0], b: [g.home, g.away].sort()[1], wa: 0, wb: 0, n: 0 });
    o.n++;
    if (hasScore(g)) { const hw = Number(g.hs) > Number(g.as), aw = Number(g.as) > Number(g.hs); const w = hw ? g.home : aw ? g.away : null; if (w === o.a) o.wa++; else if (w === o.b) o.wb++; }
  });
  const list = Object.values(map);
  if (!list.length) return null;
  return html`<div class="grid3" style="margin-bottom:10px">${list.map(o => html`<div class="kpi">
    <div class="row between"><b>${teamById(s, o.a)?.name}</b><span class="v">${o.wa}</span></div>
    <div class="row between"><b>${teamById(s, o.b)?.name}</b><span class="v">${o.wb}</span></div>
    <div class="small muted">${o.wa >= 2 || o.wb >= 2 ? '시리즈 종료 · ' + teamById(s, o.wa >= 2 ? o.a : o.b)?.name + ' 승' : '3판 2선승 진행 중'}</div></div>`)}</div>`;
}

// 경기 후 투수별 투구수 기록 (로테이션·투구수 탭의 잔여 계산에 쓰임)
export function PitchModal({ gid, onClose, team }) {
  const s = useStore();
  const g = s.games.find(x => x.id === gid);
  if (!g) return null;
  const tid = team || ((g.home === s.myTeam || g.away === s.myTeam) ? s.myTeam : g.home);
  const roster = rosterOf(s, tid);
  const likely = roster.filter(p => expandPos(p.pos).includes('P') || statsOf(p).pit || g.pitch?.[p.id]);
  const [all, setAll] = useState(likely.length === 0);
  const list = all ? roster : likely;
  const fill = () => {
    let n = 0;
    update(x => { const gg = x.games.find(z => z.id === gid); gg.pitch ||= {}; roster.forEach(p => { const c = analyzerPitchCount(g.date, p); if (c != null) { gg.pitch[p.id] = c; n++; } }); });
    alert(n ? `분석기 기록에서 ${n}명 투구수를 채웠어요` : '이 날짜의 분석기 경기 기록을 못 찾았어요 (분석기 기록을 최신으로 가져왔는지 확인)');
  };
  return html`<${Modal} title=${`투구수 기록 · ${g.date || ''} ${teamById(s, tid)?.name || ''}`} onClose=${onClose}>
    <div class="row gap6" style="margin-bottom:8px"><button class="btn sm" onClick=${fill}>📊 분석기 기록에서 채우기</button>
      <label class="small muted row gap4"><input type="checkbox" checked=${all} onChange=${e => setAll(e.target.checked)} /> 로스터 전원 보기</label></div>
    ${list.map(p => html`<div class="row gap8" style="margin-bottom:5px"><div class="grow">${p.name}</div>
      <input class="input" style="width:80px;text-align:right" inputmode="numeric" placeholder="0" value=${g.pitch?.[p.id] ?? ''} onInput=${e => update(x => { const gg = x.games.find(z => z.id === gid); gg.pitch ||= {}; const v = parseInt(e.target.value, 10); if (v > 0) gg.pitch[p.id] = v; else delete gg.pitch[p.id]; })} /><span class="muted small">구</span></div>`)}
    <div class="row mt12"><div class="grow"></div><button class="btn pri" onClick=${onClose}>완료</button></div>
  <//>`;
}
