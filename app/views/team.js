// 우리 팀: 선수 카드 / 배치판(라인업 + 뎁스) / 투수 운용(투구수)
import { html, useState } from '../../vendor/htm-preact.mjs';
import { useStore, update, uid, teamById, rosterOf, roundOfDate, today, isDone } from '../store.js';
import { statsOf } from '../data.js';
import { gamesOf, roundIdOf, isRegular, oppOf, pitcherCandidates, roundBudget, newLineup } from '../logic.js';
import { Card, Empty, Photo, Tabs, Modal, go, fmt1 } from '../ui.js';
import { IntelTable, PlayerIntel } from '../intel.js';
import { PlayerCards } from './roster.js';
import { LineupBoard } from './board.js';

export function Team({ arg }) {
  const s = useStore();
  const my = teamById(s, s.myTeam);
  if (!my) return html`<${Empty}>화면 위에서 <b>⭐ 내 팀</b>을 골라 주세요.<//>`;
  const tab = ['board', 'pitch', 'stats'].includes(arg) ? arg : 'cards';
  const [detail, setDetail] = useState(null);
  const ros = my.roster.map(id => s.players[id]).filter(Boolean);
  return html`<div>
    <div class="row gap8 wrap" style="margin-bottom:10px"><h2 style="margin:0;color:${my.color}">${my.name}</h2><span class="muted small">${my.roster.length}명</span></div>
    <${Tabs} value=${tab} onChange=${t => go('team', t === 'cards' ? '' : t)} tabs=${[['cards', '선수'], ['stats', '기록'], ['board', '배치판'], ['pitch', '투수 운용']]} />
    ${tab === 'stats' && html`<div><${Card} title="타격" right=${html`<span class="small muted">줄을 누르면 달라진 점·보완할 점이 펼쳐져요</span>`}><${IntelTable} players=${ros} side="bat" mine onDetail=${setDetail} /><//>
      <${Card} title="투구"><${IntelTable} players=${ros} side="pit" mine onDetail=${setDetail} /><//></div>`}
    ${detail && html`<${Modal} wide title=${detail.name} onClose=${() => setDetail(null)}><${PlayerIntel} player=${s.players[detail.id]} detail /><//>`}
    ${tab === 'cards' && html`<${PlayerCards} team=${my} />`}
    ${tab === 'board' && html`<${Presets} team=${my} />`}
    ${tab === 'pitch' && html`<${Pitching} team=${my} />`}
  </div>`;
}

function Presets({ team }) {
  const s = useStore();
  const list = s.lineups[team.id] || [];
  const [lid, setLid] = useState(list[0]?.id || '');
  const lu = list.find(l => l.id === lid) || list[0];
  const create = (base) => {
    const l = base ? { ...structuredClone(base), id: uid('l'), name: base.name + ' 복사' } : newLineup(list.length ? '라인업 ' + (list.length + 1) : '기본 라인업');
    update(x => { (x.lineups[team.id] ||= []).push(l); }); setLid(l.id);
  };
  if (!lu) return html`<${Empty}>아직 라인업이 없어요. <button class="btn pri sm" onClick=${() => create()}>+ 기본 라인업 만들기</button><//>`;
  const L = (fn) => update(x => { fn(x.lineups[team.id].find(l => l.id === lu.id)); });
  return html`<div>
    <div class="row wrap gap6" style="margin-bottom:10px">
      ${list.map((l, i) => html`<button class=${'btn sm' + (l.id === lu.id ? ' pri' : '')} onClick=${() => setLid(l.id)}>${l.name}${i === 0 ? ' (기본)' : ''}</button>`)}
      <button class="btn sm" onClick=${() => create()}>+ 새 라인업</button>
      <button class="btn sm" onClick=${() => create(lu)}>복사</button>
    </div>
    <div class="row gap6 wrap" style="margin-bottom:8px">
      <input class="input" value=${lu.name} onInput=${e => L(l => { l.name = e.target.value; })} style="font-weight:700" placeholder="이름 (예: 우투 상대)" />
      ${list[0]?.id !== lu.id && html`<button class="btn sm" onClick=${() => update(x => { const a = x.lineups[team.id]; const i = a.findIndex(l => l.id === lu.id); a.unshift(a.splice(i, 1)[0]); })}>기본으로 지정</button>`}
      <button class="btn sm danger" onClick=${() => { if (confirm(lu.name + ' 라인업을 지울까요?')) { update(x => { x.lineups[team.id] = x.lineups[team.id].filter(l => l.id !== lu.id); }); setLid(''); } }}>삭제</button>
    </div>
    <${LineupBoard} team=${team} lu=${lu} onChange=${L} key=${lu.id} />
    <textarea class="input w100 mt6" rows="2" placeholder="라인업 메모 (교체 계획, 대타 등)" value=${lu.memo || ''} onInput=${e => L(l => { l.memo = e.target.value; })} />
    <div class="small muted mt6">"기본" 라인업이 모든 경기의 출발점이에요. 특정 경기만 다르게 가려면 경기 화면에서 "이 경기만 바꾸기"를 누르면 돼요.</div>
  </div>`;
}

export function Pitching({ team }) {
  const s = useStore();
  const tid = team.id;
  const [rid, setRid] = useState(roundOfDate(s, today(s))?.id || s.season.rounds[0]?.id || '');
  const [all, setAll] = useState(false);
  const lim = Number(s.season.pitchLimit) || 0;
  const mine = tid === s.myTeam;
  const games = gamesOf(s, tid).filter(g => isRegular(g) && roundIdOf(s, g) === rid);
  const unassigned = gamesOf(s, tid).filter(g => isRegular(g) && !roundIdOf(s, g)).length;
  const pitchers = all ? rosterOf(s, tid) : pitcherCandidates(s, tid);
  const budget = roundBudget(s, tid, rid);
  const setCell = (g, pid, v) => update(x => {
    const gg = x.games.find(z => z.id === g.id); const n = parseInt(v, 10);
    if (isDone(s, g)) { gg.pitch ||= {}; if (n > 0) gg.pitch[pid] = n; else delete gg.pitch[pid]; }
    else { gg.plan ||= {}; gg.plan.est ||= {}; if (n > 0) gg.plan.est[pid] = n; else delete gg.plan.est[pid]; }
  });
  return html`<div>
    <div class="row wrap gap6" style="margin-bottom:10px">
      ${s.season.rounds.map(r => html`<button class=${'btn sm' + (rid === r.id ? ' pri' : '')} onClick=${() => setRid(r.id)}>${r.name}</button>`)}
      <span class="small muted">한도: 라운드당 1명 <b>${lim}구</b>${s.season.heavy?.on ? ` · 한 경기 ${s.season.heavy.threshold}구 초과분 ${s.season.heavy.pct}% 추가 차감` : ''} <a class="link" href="#/settings">바꾸기</a></span>
    </div>
    ${unassigned > 0 && html`<div class="banner">라운드를 알 수 없는 경기가 ${unassigned}개 있어요. 설정에서 라운드 기간을 정하면 자동으로 나뉘어요.</div>`}
    <${Card} title="남은 투구수" right=${html`<label class="small muted row gap4"><input type="checkbox" checked=${all} onChange=${e => setAll(e.target.checked)} /> 로스터 전원</label>`}>
      ${pitchers.length === 0 && html`<div class="small muted">투수 자원이 없어요. 선수 카드에서 포지션에 P를 넣어 주세요.</div>`}
      ${pitchers.map(p => { const b = budget[p.id] || { used: 0, planned: 0, left: lim, leftAfterPlan: lim, outings: [] }; const pu = lim ? Math.min(100, b.used / lim * 100) : 0; const pp = lim ? Math.min(100 - pu, b.planned / lim * 100) : 0; const st = statsOf(p).pit;
        return html`<div class="row gap8" style="margin-bottom:8px">
          <${Photo} p=${p} size=${30} />
          <div style="width:130px;min-width:90px"><b>${p.name}</b><div class="small muted">${st ? `ERA ${fmt1(st.line?.ERA)}` : '기록 없음'}</div></div>
          <div class="grow"><div class="bar"><div style=${`width:${pu}%;background:${b.left < 0 ? 'var(--bad)' : '#3b82f6'}`}></div><div style=${`width:${pp}%;background:#3b82f655`}></div></div>
            <div class="small muted">사용 ${b.used}${b.planned ? ` · 계획 ${b.planned}` : ''}${b.outings.length ? ` · ${b.outings.length}경기` : ''}</div></div>
          <div style="width:70px;text-align:right"><div class=${'big ' + (b.leftAfterPlan < 0 ? 'bad' : b.leftAfterPlan < lim * 0.25 ? 'warn' : 'good')}>${b.leftAfterPlan}</div><div class="small muted">남음</div></div>
        </div>`; })}
    <//>
    <${Card} title=${mine ? '경기별 투구수 (끝난 경기 = 실제, 남은 경기 = 계획)' : '경기별 투구수'}>
      ${games.length === 0 ? html`<div class="small muted">이 라운드에 잡힌 경기가 없어요.</div>` : html`
      <div class="scroll-x"><table class="tbl small">
        <tr><th>투수</th>${games.map(g => { const opp = teamById(s, oppOf(g, tid)); const done = isDone(s, g); return html`<th style="min-width:74px">
          <a href=${mine ? '#/match/' + g.id : null}><div>${(g.date || '').slice(5).replace('-', '/') || '미정'}</div><div style=${`color:${opp?.color}`}>${opp?.short || opp?.name}</div></a>
          <div class=${done ? 'good' : 'muted'}>${done ? '실제' : '계획'}</div></th>`; })}<th class="num">합계</th></tr>
        ${pitchers.map(p => html`<tr><td><b>${p.name}</b></td>${games.map(g => { const done = isDone(s, g); const v = (done ? g.pitch?.[p.id] : g.plan?.est?.[p.id]) ?? ''; const starter = !done && g.plan?.starter === p.id; return html`<td>
          ${done || mine ? html`<input class=${'input sm num-in' + (done ? '' : ' plan')} inputmode="numeric" value=${v} placeholder="·" onChange=${e => setCell(g, p.id, e.target.value)} />${starter ? html`<span class="acc">★</span>` : ''}` : ''}</td>`; })}
          <td class="num">${(budget[p.id]?.used || 0) + (budget[p.id]?.planned || 0) || ''}</td></tr>`)}
      </table></div>
      <div class="small muted mt6">실제 투구수는 "기록 동기화"로 자동으로 채워져요. 손으로 고쳐도 돼요.${mine ? ' 파란 점선 칸은 계획이고, 선발 지정은 경기 화면에서 해요.' : ''}</div>`}
    <//>
  </div>`;
}
