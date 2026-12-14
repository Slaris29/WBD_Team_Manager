// 선수 카드 묶음 (우리 팀 화면과 리그의 팀 화면이 같이 쓴다)
import { html, useState } from '../../vendor/htm-preact.mjs';
import { useStore, update, teamOfPlayer, roundOfDate, today, expandPos } from '../store.js';
import { statsOf } from '../data.js';
import { roundBudget, baseLineup, battingOrder, posOfPlayer } from '../logic.js';
import { Photo, Pos, Modal, Empty, fmt3, fmt1 } from '../ui.js';
import { PlayerIntel, IntelMini } from '../intel.js';
import { PlayerEdit, deletePlayer } from './playerEdit.js';

export function PlayerSheet({ pid, team, onClose }) {
  const s = useStore();
  const [edit, setEdit] = useState(false);
  const p = s.players[pid];
  if (!p) return null;
  if (edit) return html`<${PlayerEdit} player=${p} onClose=${() => setEdit(false)} onDelete=${(id) => { deletePlayer(id); onClose(); }} />`;
  return html`<${Modal} wide title=${p.name} onClose=${onClose}>
    <${PlayerIntel} player=${p} detail />
    <div class="row gap6 mt12 wrap">
      <button class="btn" onClick=${() => setEdit(true)}>✎ 정보 편집 (포지션, 분석기 이름, 리포트 링크)</button>
      ${team && html`<button class="btn" onClick=${() => update(x => { const t = x.teams.find(t => t.id === team.id); t.managerId = t.managerId === pid ? '' : pid; })}>${team.managerId === pid ? '감독 해제' : '감독으로 지정'}</button>
      <button class="btn danger" onClick=${() => { if (confirm(`${p.name} 선수를 ${team.name} 로스터에서 뺄까요? (선수 풀에는 남아요)`)) { update(x => { const t = x.teams.find(t => t.id === team.id); t.roster = t.roster.filter(id => id !== pid); }); onClose(); } }}>로스터에서 빼기</button>`}
    </div>
  <//>`;
}

export function PlayerCards({ team }) {
  const s = useStore();
  const [open, setOpen] = useState(null);
  const [adding, setAdding] = useState(false);
  const [creating, setCreating] = useState(false);
  const rid = roundOfDate(s, today(s))?.id || s.season.rounds[0]?.id || '';
  const budget = roundBudget(s, team.id, rid);
  const lim = Number(s.season.pitchLimit) || 0;
  const lu = baseLineup(s, team.id);
  const order = lu ? battingOrder(lu) : [];
  return html`<div>
    <div class="pcards">
      ${team.roster.map(id => { const p = s.players[id]; if (!p) return null; const st = statsOf(p); const b = budget[id]; const isP = expandPos(p.pos).includes('P') || st.pit || b;
        const at = lu ? posOfPlayer(lu, id) : ''; const n = order.indexOf(id);
        return html`<button class="pcard" onClick=${() => setOpen(id)}>
          <div class="row gap8"><${Photo} p=${p} size=${44} />
            <div class="grow" style="text-align:left"><div class="b">${p.name} ${team.managerId === id && html`<span class="pill acc">감독</span>`}</div>
              <div class="row gap4 wrap">${(p.pos || []).slice(0, 4).map((x, j) => html`<${Pos} p=${x} dim=${j > 0} />`)}${!p.pos?.length && html`<span class="small warn">포지션 미입력</span>`}</div></div>
            ${lu && html`<span class=${'pill' + (at ? ' acc' : '')}>${at ? `${n >= 0 ? n + 1 + '번 ' : ''}${at}` : '벤치'}</span>`}
          </div>
          <div class="pstats">
            <div><span class="k">타격</span>${st.bat ? html`<b>${fmt3(st.bat.line?.OPS)}</b> <span class="muted">OPS · ${st.bat.line?.HR ?? 0}홈런</span>` : html`<span class="muted">기록 없음</span>`}</div>
            <div><span class="k">투구</span>${st.pit ? html`<b>${fmt1(st.pit.line?.ERA)}</b> <span class="muted">ERA · ${st.pit.line?.IPdisp ?? '-'}이닝</span>` : html`<span class="muted">-</span>`}</div>
          </div>
          ${isP && lim > 0 && html`<div class="row gap6 small"><div class="grow bar"><div style=${`width:${Math.min(100, ((b?.used || 0) + (b?.planned || 0)) / lim * 100)}%;background:${(b?.leftAfterPlan ?? lim) < 0 ? 'var(--bad)' : '#3b82f6'}`}></div></div><span class="muted">남은 투구수</span><b class=${(b?.leftAfterPlan ?? lim) < lim * 0.25 ? 'warn' : 'good'}>${b?.leftAfterPlan ?? lim}</b></div>`}
        </button>`; })}
      <div class="pcard add">
        <button class="btn" onClick=${() => setAdding(true)}>+ 선수 풀에서 추가</button>
        <button class="btn" onClick=${() => setCreating(true)}>+ 새 선수 만들기</button>
      </div>
    </div>
    ${open && html`<${PlayerSheet} pid=${open} team=${team} onClose=${() => setOpen(null)} />`}
    ${adding && html`<${AddFromPool} team=${team} onClose=${() => setAdding(false)} />`}
    ${creating && html`<${PlayerEdit} player=${null} onClose=${() => setCreating(false)} onSaved=${(id) => update(x => { const t = x.teams.find(t => t.id === team.id); if (!t.roster.includes(id)) t.roster.push(id); })} />`}
  </div>`;
}

function AddFromPool({ team, onClose }) {
  const s = useStore();
  const [q, setQ] = useState('');
  const list = Object.values(s.players).filter(p => !team.roster.includes(p.id) && p.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (teamOfPlayer(s, a.id) ? 1 : 0) - (teamOfPlayer(s, b.id) ? 1 : 0) || a.name.localeCompare(b.name));
  return html`<${Modal} title=${team.name + '에 선수 추가'} onClose=${onClose}>
    <input class="input w100" placeholder="이름 검색" value=${q} onInput=${e => setQ(e.target.value)} autoFocus />
    <div class="plist mt6" style="max-height:60vh;overflow:auto">
      ${list.length === 0 && html`<${Empty}>선수 풀에 남은 선수가 없어요. 드래프트 화면에서 명단을 먼저 가져와 주세요.<//>`}
      ${list.slice(0, 200).map(p => { const other = teamOfPlayer(s, p.id); return html`<div class="pi">
        <${Photo} p=${p} size=${28} /><div class="grow"><b>${p.name}</b> ${other && html`<span class="muted small">(${other.name} 소속)</span>`}<div><${IntelMini} player=${p} /></div></div>
        <button class="btn sm pri" onClick=${() => update(x => { x.teams.forEach(t => { t.roster = t.roster.filter(id => id !== p.id); }); x.teams.find(t => t.id === team.id).roster.push(p.id); })}>추가</button></div>`; })}
    </div>
  <//>`;
}
