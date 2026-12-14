// 로테이션 · 투구수: 라운드별 한도 대비 사용/계획/잔여
import { html, useState } from '../../vendor/htm-preact.mjs';
import { useStore, update, teamById, rosterOf, expandPos, roundOfDate, chargedPitches } from '../store.js';
import { statsOf } from '../data.js';
import { Card, Empty, Photo, go } from '../ui.js';
import { hasScore, PitchModal } from './schedule.js';

export const isDone = (g) => hasScore(g) || Object.values(g.pitch || {}).some(Boolean);
export const roundIdOf = (s, g) => g.round || roundOfDate(s, g.date)?.id || '';

export function pitcherCandidates(s, tid) {
  const used = new Set();
  s.games.forEach(g => { if (g.home === tid || g.away === tid) { Object.keys(g.pitch || {}).forEach(id => used.add(id)); Object.keys(g.plan?.est || {}).forEach(id => used.add(id)); if (g.plan?.starter) used.add(g.plan.starter); } });
  return rosterOf(s, tid).filter(p => expandPos(p.pos).includes('P') || statsOf(p).pit || used.has(p.id));
}

// 한 라운드에서 투수별 {used, planned, left}
export function roundBudget(s, tid, rid) {
  const out = {};
  s.games.forEach(g => {
    if (g.home !== tid && g.away !== tid) return;
    if ((g.stage || 'regular') !== 'regular') return;
    if (roundIdOf(s, g) !== rid) return;
    const done = isDone(g);
    Object.entries((done ? g.pitch : g.plan?.est) || {}).forEach(([pid, n]) => {
      if (!n) return;
      const o = (out[pid] ||= { used: 0, planned: 0 });
      if (done) o.used += chargedPitches(s, n); else o.planned += chargedPitches(s, n);
    });
  });
  const lim = Number(s.season.pitchLimit) || 0;
  Object.values(out).forEach(o => { o.left = lim - o.used; o.leftAfterPlan = lim - o.used - o.planned; });
  return out;
}
export function leftOf(s, tid, rid, pid) {
  const b = roundBudget(s, tid, rid)[pid];
  const lim = Number(s.season.pitchLimit) || 0;
  return b || { used: 0, planned: 0, left: lim, leftAfterPlan: lim };
}

// 특정 경기 직전 기준 남은 투구수 (그 전 경기의 실제 + 계획만 뺀다)
export function leftBeforeGame(s, tid, g, pid) {
  const rid = roundIdOf(s, g); const lim = Number(s.season.pitchLimit) || 0;
  if (!rid || (g.stage || 'regular') !== 'regular') return null;
  let spent = 0;
  s.games.forEach(x => {
    if (x.id === g.id || (x.home !== tid && x.away !== tid) || (x.stage || 'regular') !== 'regular' || roundIdOf(s, x) !== rid) return;
    if ((x.date || '9999') >= (g.date || '9999')) return;
    const n = (isDone(x) ? x.pitch : x.plan?.est)?.[pid];
    if (n) spent += chargedPitches(s, n);
  });
  return lim - spent;
}

export function Rotation() {
  const s = useStore();
  const [tid, setTid] = useState(s.myTeam || s.teams[0]?.id || '');
  const team = teamById(s, tid);
  const today = new Date().toISOString().slice(0, 10);
  const curRound = roundOfDate(s, today)?.id || s.season.rounds[0]?.id || '';
  const [rid, setRid] = useState(curRound);
  const [all, setAll] = useState(false);
  const [pitchEdit, setPitchEdit] = useState(null);
  if (!team) return html`<div><h2>로테이션 · 투구수</h2><${Empty}>팀을 먼저 만들어 주세요<//></div>`;
  const lim = Number(s.season.pitchLimit) || 0;
  const games = s.games.filter(g => (g.home === tid || g.away === tid) && (g.stage || 'regular') === 'regular' && roundIdOf(s, g) === rid)
    .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
  const unassigned = s.games.filter(g => (g.home === tid || g.away === tid) && (g.stage || 'regular') === 'regular' && !roundIdOf(s, g)).length;
  const pitchers = all ? rosterOf(s, tid) : pitcherCandidates(s, tid);
  const budget = roundBudget(s, tid, rid);
  const setCell = (g, pid, v) => update(x => {
    const gg = x.games.find(z => z.id === g.id); const n = parseInt(v, 10);
    if (isDone(g)) { gg.pitch ||= {}; if (n > 0) gg.pitch[pid] = n; else delete gg.pitch[pid]; }
    else { gg.plan ||= {}; gg.plan.est ||= {}; if (n > 0) gg.plan.est[pid] = n; else delete gg.plan.est[pid]; }
  });

  return html`<div>
    <h2>로테이션 · 투구수</h2>
    <div class="row wrap gap6" style="margin-bottom:10px">
      <select class="input" value=${tid} onChange=${e => setTid(e.target.value)}>${s.teams.map(t => html`<option value=${t.id}>${s.myTeam === t.id ? '⭐ ' : ''}${t.name}</option>`)}</select>
      ${s.season.rounds.map(r => html`<button class=${'btn sm' + (rid === r.id ? ' pri' : '')} onClick=${() => setRid(r.id)}>${r.name}</button>`)}
      <span class="small muted">한도: 라운드당 1명 <b>${lim}구</b>${s.season.heavy?.on ? ` · 한 경기 ${s.season.heavy.threshold}구 초과분은 ${s.season.heavy.pct}% 추가 차감` : ''} <a class="link" href="#/settings">바꾸기</a></span>
    </div>
    ${unassigned > 0 && html`<div class="banner">라운드가 정해지지 않은 경기가 ${unassigned}개 있어요. 일정 탭에서 날짜나 라운드를 넣어 주세요.</div>`}
    <${Card} title="투수별 남은 투구수" right=${html`<label class="small muted row gap4"><input type="checkbox" checked=${all} onChange=${e => setAll(e.target.checked)} /> 로스터 전원</label>`}>
      ${pitchers.length === 0 && html`<div class="small muted">투수 자원이 없어요. 선수 편집에서 포지션에 P를 넣어 주세요.</div>`}
      ${pitchers.map(p => { const b = budget[p.id] || { used: 0, planned: 0, left: lim, leftAfterPlan: lim }; const pu = lim ? Math.min(100, b.used / lim * 100) : 0; const pp = lim ? Math.min(100 - pu, b.planned / lim * 100) : 0; const st = statsOf(p).pit;
        return html`<div class="row gap8" style="margin-bottom:8px">
          <${Photo} p=${p} size=${30} />
          <div style="width:130px;min-width:90px"><b>${p.name}</b><div class="small muted">${st ? `ERA ${st.line?.ERA ?? '-'} · OVR ${st.ovr ?? '-'}` : '기록 없음'}</div></div>
          <div class="grow"><div class="bar"><div style=${`width:${pu + pp}%;display:flex`}><div style=${`width:${pu + pp ? pu / (pu + pp) * 100 : 0}%;background:${b.left < 0 ? 'var(--bad)' : '#3b82f6'}`}></div><div style="flex:1;background:#3b82f655"></div></div></div>
            <div class="small muted">사용 ${b.used}${b.planned ? ` · 계획 ${b.planned}` : ''}</div></div>
          <div style="width:84px;text-align:right"><div class="b" style=${`font-size:17px;color:${b.leftAfterPlan < 0 ? 'var(--bad)' : b.leftAfterPlan < lim * 0.25 ? 'var(--warn)' : 'var(--good)'}`}>${b.leftAfterPlan}</div><div class="small muted">남음${b.planned ? ' (계획 후)' : ''}</div></div>
        </div>`; })}
    <//>
    <${Card} title="경기별 투구수 (끝난 경기 = 실제, 남은 경기 = 계획)">
      ${games.length === 0 ? html`<div class="small muted">이 라운드에 잡힌 경기가 없어요. 일정 탭에서 경기를 넣고, 설정에서 라운드 기간을 정해 주세요.</div>` : html`
      <div class="scroll-x"><table class="tbl small">
        <tr><th>투수</th>${games.map(g => { const opp = teamById(s, g.home === tid ? g.away : g.home); const done = isDone(g); return html`<th style="min-width:86px">
          <div>${(g.date || '').slice(5) || '날짜 없음'}</div><div style=${`color:${opp?.color}`}>vs ${opp?.short || opp?.name}</div>
          <div class=${done ? 'good' : 'muted'}>${done ? '실제' : '계획'}</div>
          <div class="row gap4"><button class="btn sm ghost" style="padding:0 3px" onClick=${() => go('plan', g.id)}>🧠</button>${html`<button class="btn sm ghost" style="padding:0 3px" title="경기 후 실제 투구수 입력" onClick=${() => setPitchEdit(g.id)}>✎</button>`}</div></th>`; })}<th class="num">합계</th></tr>
        ${pitchers.map(p => html`<tr><td><b>${p.name}</b></td>${games.map(g => { const done = isDone(g); const v = (done ? g.pitch?.[p.id] : g.plan?.est?.[p.id]) ?? ''; const starter = g.plan?.starter === p.id; return html`<td>
          <div class="row gap4"><input class="input sm" inputmode="numeric" style=${`width:52px;text-align:right;${done ? '' : 'color:#93c5fd;border-style:dashed'}`} value=${v} placeholder="·" onChange=${e => setCell(g, p.id, e.target.value)} />
          ${!done && html`<button class="btn sm ghost" style=${`padding:0 2px;${starter ? 'color:var(--acc)' : ''}`} title="선발로 지정" onClick=${() => update(x => { const gg = x.games.find(z => z.id === g.id); gg.plan ||= {}; gg.plan.starter = starter ? '' : p.id; })}>${starter ? '★' : '☆'}</button>`}</div></td>`; })}
          <td class="num">${(budget[p.id]?.used || 0) + (budget[p.id]?.planned || 0) || ''}</td></tr>`)}
      </table></div>
      <div class="small muted mt6">☆를 누르면 그 경기 선발로 표시돼요. 파란 점선 칸은 예상 투구수(계획)고, 경기 점수나 실제 투구수를 넣으면 실제 칸으로 바뀌어요.</div>`}
    <//>
    ${pitchEdit && html`<${PitchModal} gid=${pitchEdit} team=${tid} onClose=${() => setPitchEdit(null)} />`}
  </div>`;
}
