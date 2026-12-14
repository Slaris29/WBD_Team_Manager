// 배치판: 그라운드 위에서 주전·백업(뎁스)과 타순을 한 번에 짠다.
// 드래그 없이 "자리 누르기 → 선수 누르기"라 폰에서도 된다. 경기 화면과 우리 팀 화면이 같이 쓴다.
import { html, useState } from '../../vendor/htm-preact.mjs';
import { getState, rosterOf, expandPos, POSITIONS, POS_KR } from '../store.js';
import { battingOrder, posOfPlayer, autoFillLineup, suggestOrder, lineupText } from '../logic.js';
import { statsOf } from '../data.js';
import { Photo, Pos, POS_COLOR, fmt3 } from '../ui.js';

const XY = { P: [50, 61], C: [50, 90], '1B': [75, 57], '2B': [63, 38], '3B': [25, 57], SS: [37, 38], LF: [15, 21], CF: [50, 9], RF: [85, 21], DH: [88, 88] };

// onChange(fn): fn(lineup) 으로 라인업을 고친다
export function LineupBoard({ team, lu, onChange, readOnly }) {
  const s = getState();
  const [sel, setSel] = useState(null);
  const [mode, setMode] = useState('main'); // main=주전, sub=백업
  const roster = rosterOf(s, team.id);
  const L = (fn) => onChange(l => { l.field ||= {}; l.subs ||= {}; fn(l); l.order = battingOrder(l); });
  const order = battingOrder(lu);
  const used = new Set(Object.values(lu.field || {}));
  const subs = lu.subs || {};

  const assign = (pos, pid) => L(l => {
    if (mode === 'sub') { const a = (l.subs[pos] ||= []); if (!a.includes(pid) && l.field[pos] !== pid) a.push(pid); return; }
    const prev = l.field[pos];
    const from = POSITIONS.find(p => l.field[p] === pid);
    if (from === pos) return;
    if (from) { if (prev) l.field[from] = prev; else delete l.field[from]; }      // 다른 자리에 있던 선수면 서로 맞바꿈
    else if (prev) { const i = (l.order || []).indexOf(prev); if (i >= 0) l.order[i] = pid; }
    l.field[pos] = pid;
    if (l.subs[pos]) l.subs[pos] = l.subs[pos].filter(x => x !== pid);
  });
  const move = (i, d) => L(l => { const o = battingOrder(l); const j = i + d; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; l.order = o; });
  const recommend = () => { const o = suggestOrder(s, lu); if (!o) { alert('타격 기록이 연결된 선수가 3명 이상 있어야 추천할 수 있어요'); return; } L(l => { l.order = o; }); };

  return html`<div>
    ${!readOnly && html`<div class="row gap6 wrap" style="margin-bottom:8px">
      <button class="btn sm" onClick=${() => L(l => autoFillLineup(s, team.id, l))}>🪄 빈 자리 채우기</button>
      <button class="btn sm" onClick=${recommend}>📈 기록 기준 타순 추천</button>
      <button class="btn sm" onClick=${() => navigator.clipboard?.writeText(lineupText(s, team, lu)).then(() => alert('라인업을 글자로 복사했어요'))}>📋 글자로 복사</button>
    </div>
    <div class="hint">${sel
      ? html`<b class="warn">${sel} ${POS_KR[sel]}</b> 자리에
          <span class="seg"><button class=${mode === 'main' ? 'on' : ''} onClick=${() => setMode('main')}>주전</button><button class=${mode === 'sub' ? 'on' : ''} onClick=${() => setMode('sub')}>백업</button></span>
          으로 넣을 선수를 아래 목록에서 눌러 주세요
          ${lu.field?.[sel] && html`<button class="btn sm ghost" onClick=${() => L(l => { delete l.field[sel]; })}>주전 빼기</button>`}`
      : '① 그라운드에서 자리를 누르고 ② 목록에서 선수를 누르면 배치돼요'}</div>`}
    <div class="cols2">
      <div>
        <div class="diamond"><div class="infield"></div>
          ${POSITIONS.map(pos => { const p = s.players[lu.field?.[pos]]; const c = POS_COLOR[pos]; const n = order.indexOf(lu.field?.[pos]); const sb = (subs[pos] || []).filter(id => s.players[id]); return html`
            <div class=${'slot' + (sel === pos ? ' sel' : '')} style=${`left:${XY[pos][0]}%;top:${XY[pos][1]}%;border-color:${c}88`} onClick=${() => !readOnly && setSel(sel === pos ? null : pos)}>
              <div class="pp" style=${`color:${c}`}>${pos}${n >= 0 ? ` · ${n + 1}번` : ''}</div>
              <div class="pl">${p ? p.name : html`<span class="muted">비어 있음</span>`}</div>
              ${sb.length > 0 && html`<div class="sb">${sb.map(id => s.players[id].name).join(', ')}</div>`}
            </div>`; })}
        </div>
        ${sel && (subs[sel] || []).length > 0 && html`<div class="row wrap gap4 mt6 small">백업: ${(subs[sel] || []).filter(id => s.players[id]).map(id => html`<span class="pill">${s.players[id].name} <a onClick=${() => L(l => { l.subs[sel] = l.subs[sel].filter(x => x !== id); })} style="cursor:pointer">✕</a></span>`)}</div>`}
      </div>
      <div>
        <div class="card-t" style="margin-bottom:6px">타순</div>
        <ol class="order">${order.map((id, i) => { const p = s.players[id]; const b = statsOf(p).bat; return html`<li>
          <span class="num-badge">${i + 1}</span><${Photo} p=${p} size=${24} /><div class="grow"><b>${p?.name}</b> <${Pos} p=${posOfPlayer(lu, id)} /> ${b && html`<span class="muted small">OPS ${fmt3(b.line?.OPS)}</span>`}</div>
          ${!readOnly && html`<button class="btn sm ghost" disabled=${i === 0} onClick=${() => move(i, -1)}>▲</button><button class="btn sm ghost" disabled=${i === order.length - 1} onClick=${() => move(i, 1)}>▼</button>`}</li>`; })}</ol>
        ${order.length === 0 && html`<div class="small muted">자리에 선수를 넣으면 타순에 올라가요. 지명타자(DH)를 넣으면 투수는 타순에서 빠져요.</div>`}
        ${!readOnly && html`<div class="card-t" style="margin:10px 0 6px">${sel ? `${sel}에 넣을 선수` : '선수'}</div>
        <div class="plist">${[...roster].sort((a, b) => (sel ? (expandPos(b.pos).includes(sel) ? 1 : 0) - (expandPos(a.pos).includes(sel) ? 1 : 0) : 0) || (used.has(a.id) ? 1 : 0) - (used.has(b.id) ? 1 : 0)).map(p => { const at = posOfPlayer(lu, p.id); const fit = sel && (sel === 'DH' || expandPos(p.pos).includes(sel)); return html`
          <div class="pi" style=${'cursor:pointer;padding:5px 8px;' + (sel && !fit ? 'opacity:.5' : '')} onClick=${() => { if (sel) { assign(sel, p.id); if (mode === 'main') setSel(null); } }}>
            <${Photo} p=${p} size=${24} /><div class="grow"><b>${p.name}</b> ${(p.pos || []).slice(0, 4).map((x, j) => html`<${Pos} p=${x} dim=${j > 0} />`)}</div>
            <span class="pill">${at || '벤치'}</span></div>`; })}</div>`}
      </div>
    </div>
  </div>`;
}
