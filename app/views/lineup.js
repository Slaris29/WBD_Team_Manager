// 라인업(프리셋 여러 개) + 뎁스차트. 드래그 대신 "자리 누르고 → 선수 누르기"라 폰에서도 된다.
import { html, useState } from '../../vendor/htm-preact.mjs';
import { useStore, update, uid, teamById, rosterOf, expandPos, POSITIONS, FIELD_POS, POS_KR } from '../store.js';
import { Card, Empty, Photo, Pos, Tabs, POS_COLOR } from '../ui.js';
import { IntelMini } from '../intel.js';

const XY = { P: [50, 60], C: [50, 90], '1B': [74, 56], '2B': [62, 38], '3B': [26, 56], SS: [38, 38], LF: [16, 22], CF: [50, 10], RF: [84, 22], DH: [88, 86] };
export const newLineup = (name = '기본 라인업') => ({ id: uid('l'), name, field: {}, order: [], memo: '' });

// 타순: DH가 있으면 투수는 타순에서 빠진다
export function battingOrder(lu) {
  const f = lu.field || {};
  const batters = POSITIONS.filter(pos => f[pos] && !(pos === 'P' && f.DH)).map(pos => f[pos]);
  const uniq = [...new Set(batters)];
  const kept = (lu.order || []).filter(id => uniq.includes(id));
  return [...kept, ...uniq.filter(id => !kept.includes(id))];
}
export const posOfPlayer = (lu, pid) => POSITIONS.find(pos => lu.field?.[pos] === pid) || '';

export function lineupText(s, team, lu) {
  const ord = battingOrder(lu);
  const lines = [`[${team.name}] ${lu.name}`];
  ord.forEach((id, i) => lines.push(`${i + 1}. ${posOfPlayer(lu, id)} ${s.players[id]?.name || ''}`));
  if (lu.field?.P && lu.field?.DH) lines.push(`P ${s.players[lu.field.P]?.name || ''}`);
  const used = new Set(Object.values(lu.field || {}));
  const bench = team.roster.filter(id => !used.has(id)).map(id => s.players[id]?.name);
  if (bench.length) lines.push('벤치: ' + bench.join(', '));
  if (lu.memo) lines.push('메모: ' + lu.memo);
  return lines.join('\n');
}

export function Lineup({ arg }) {
  const s = useStore();
  const [tid, setTid] = useState(arg && teamById(s, arg) ? arg : s.myTeam || s.teams[0]?.id || '');
  const [tab, setTab] = useState('lineup');
  const team = teamById(s, tid);
  if (!team) return html`<div><h2>라인업 · 뎁스</h2><${Empty}>팀·로스터를 먼저 만들어 주세요<//></div>`;
  return html`<div>
    <h2>라인업 · 뎁스</h2>
    <div class="row wrap gap6" style="margin-bottom:10px">
      ${s.teams.map(t => html`<button class=${'btn sm' + (tid === t.id ? ' pri' : '')} onClick=${() => setTid(t.id)}>${s.myTeam === t.id ? '⭐ ' : ''}${t.name}</button>`)}
    </div>
    <${Tabs} value=${tab} onChange=${setTab} tabs=${[['lineup', '라인업'], ['depth', '뎁스차트']]} />
    ${tab === 'lineup' ? html`<${LineupEditor} team=${team} key=${team.id} />` : html`<${Depth} team=${team} key=${team.id} />`}
  </div>`;
}

export function LineupEditor({ team }) {
  const s = useStore();
  const list = s.lineups[team.id] || [];
  const [lid, setLid] = useState(list[0]?.id || '');
  const [sel, setSel] = useState(null); // 고른 자리(포지션)
  const lu = list.find(l => l.id === lid) || list[0];
  const roster = rosterOf(s, team.id);
  const L = (fn) => update(x => { const l = (x.lineups[team.id] || []).find(l => l.id === lu.id); fn(l); l.order = battingOrder(l); });
  const create = (base) => {
    const l = base ? { ...structuredClone(base), id: uid('l'), name: base.name + ' 복사' } : newLineup(list.length ? '라인업 ' + (list.length + 1) : '기본 라인업');
    update(x => { (x.lineups[team.id] ||= []).push(l); }); setLid(l.id);
  };
  if (!lu) return html`<${Empty}>아직 라인업이 없어요. <button class="btn pri sm" onClick=${() => create()}>+ 라인업 만들기</button><//>`;

  const assign = (pos, pid) => L(l => {
    const prev = l.field[pos];
    const from = POSITIONS.find(p => l.field[p] === pid);
    if (from) { if (prev) l.field[from] = prev; else delete l.field[from]; }   // 이미 다른 자리에 있으면 서로 맞바꿈
    else if (prev && l.order) { const i = l.order.indexOf(prev); if (i >= 0) l.order[i] = pid; }
    l.field[pos] = pid;
  });
  const clear = (pos) => L(l => { delete l.field[pos]; });
  const order = battingOrder(lu);
  const move = (i, d) => L(l => { const o = battingOrder(l); const j = i + d; if (j < 0 || j >= o.length) return;[o[i], o[j]] = [o[j], o[i]]; l.order = o; });
  const used = new Set(Object.values(lu.field || {}));
  const autoFill = () => L(l => {
    const taken = new Set(Object.values(l.field));
    FIELD_POS.forEach(pos => {
      if (l.field[pos]) return;
      const c = roster.find(p => !taken.has(p.id) && p.pos?.[0] === pos) || roster.find(p => !taken.has(p.id) && expandPos(p.pos).includes(pos));
      if (c) { l.field[pos] = c.id; taken.add(c.id); }
    });
  });

  return html`<div>
    <div class="row wrap gap6" style="margin-bottom:10px">
      ${list.map(l => html`<button class=${'btn sm' + (l.id === lu.id ? ' pri' : '')} onClick=${() => { setLid(l.id); setSel(null); }}>${l.name}</button>`)}
      <button class="btn sm" onClick=${() => create()}>+ 새 라인업</button>
      <button class="btn sm" onClick=${() => create(lu)}>복사</button>
    </div>
    <div class="row gap6 wrap" style="margin-bottom:10px">
      <input class="input" value=${lu.name} onInput=${e => L(l => { l.name = e.target.value; })} style="font-weight:700" placeholder="라인업 이름 (예: 우투 상대)" />
      <button class="btn sm" onClick=${autoFill}>🪄 빈 자리 자동 채우기</button>
      <button class="btn sm" onClick=${() => { navigator.clipboard?.writeText(lineupText(s, team, lu)).then(() => alert('라인업을 글자로 복사했어요 (디스코드에 붙여넣기)')); }}>📋 글자로 복사</button>
      <button class="btn sm danger" onClick=${() => { if (confirm(lu.name + ' 라인업을 지울까요?')) { update(x => { x.lineups[team.id] = x.lineups[team.id].filter(l => l.id !== lu.id); }); setLid(''); } }}>삭제</button>
    </div>
    <div class="small muted" style="margin-bottom:8px">${sel ? html`<b class="warn">${sel} ${POS_KR[sel]}</b> 자리에 넣을 선수를 오른쪽 목록에서 눌러 주세요` : '① 그라운드에서 자리를 누르고 ② 오른쪽 목록에서 선수를 누르면 배치돼요'}</div>
    <div class="cols2">
      <div>
        <div class="diamond"><div class="infield"></div>
          ${POSITIONS.map(pos => { const p = s.players[lu.field[pos]]; const c = POS_COLOR[pos]; const n = order.indexOf(lu.field[pos]); return html`
            <div class=${'slot' + (sel === pos ? ' sel' : '')} style=${`left:${XY[pos][0]}%;top:${XY[pos][1]}%;border-color:${c}88`} onClick=${() => setSel(sel === pos ? null : pos)}>
              <div class="pp" style=${`color:${c}`}>${pos}${n >= 0 ? ` · ${n + 1}번` : ''}</div>
              <div class="pl">${p ? p.name : html`<span class="muted">비어 있음</span>`}</div>
              ${p && sel === pos && html`<button class="btn sm ghost" onClick=${(e) => { e.stopPropagation(); clear(pos); }}>빼기</button>`}
            </div>`; })}
        </div>
        <textarea class="input w100 mt6" rows="2" placeholder="라인업 메모 (교체 계획, 대타, 수비 위치 조정 등)" value=${lu.memo} onInput=${e => L(l => { l.memo = e.target.value; })} />
      </div>
      <div>
        <${Card} title="타순">
          <ol class="order">${order.map((id, i) => { const p = s.players[id]; return html`<li>
            <span class="num-badge">${i + 1}</span><${Photo} p=${p} size=${24} /><div class="grow"><b>${p?.name}</b> <${Pos} p=${posOfPlayer(lu, id)} /></div>
            <button class="btn sm ghost" disabled=${i === 0} onClick=${() => move(i, -1)}>▲</button><button class="btn sm ghost" disabled=${i === order.length - 1} onClick=${() => move(i, 1)}>▼</button></li>`; })}</ol>
          ${order.length === 0 && html`<div class="small muted">자리에 선수를 넣으면 타순에 올라가요. 지명타자(DH)를 넣으면 투수는 타순에서 빠져요.</div>`}
        <//>
        <${Card} title=${sel ? `${sel} 자리에 넣기` : '선수 목록'}>
          <div class="plist">${[...roster].sort((a, b) => (sel ? (expandPos(b.pos).includes(sel) ? 1 : 0) - (expandPos(a.pos).includes(sel) ? 1 : 0) : 0) || (used.has(a.id) ? 1 : 0) - (used.has(b.id) ? 1 : 0)).map(p => { const at = posOfPlayer(lu, p.id); const fit = sel && (sel === 'DH' || expandPos(p.pos).includes(sel)); return html`
            <div class="pi" style=${'cursor:pointer;' + (sel && !fit ? 'opacity:.55' : '')} onClick=${() => { if (sel) { assign(sel, p.id); setSel(null); } }}>
              <${Photo} p=${p} size=${26} /><div class="grow"><b>${p.name}</b> ${(p.pos || []).slice(0, 4).map((x, j) => html`<${Pos} p=${x} dim=${j > 0} />`)}<div><${IntelMini} player=${p} /></div></div>
              ${at ? html`<span class="pill">${at}</span>` : html`<span class="pill">벤치</span>`}</div>`; })}</div>
        <//>
      </div>
    </div>
  </div>`;
}

function Depth({ team }) {
  const s = useStore();
  const dc = s.depth[team.id] || {};
  const roster = rosterOf(s, team.id);
  const setD = (pos, arr) => update(x => { (x.depth[team.id] ||= {})[pos] = arr; });
  const auto = () => { if (!confirm('가능 포지션 기준으로 다시 채울까요? 지금 뎁스차트를 덮어써요.')) return;
    update(x => { x.depth[team.id] = {}; POSITIONS.forEach(pos => { x.depth[team.id][pos] = roster.filter(p => expandPos(p.pos).includes(pos)).sort((a, b) => a.pos.indexOf(pos) - b.pos.indexOf(pos)).map(p => p.id); }); }); };
  return html`<div>
    <div class="row gap6" style="margin-bottom:10px"><button class="btn sm" onClick=${auto}>🪄 포지션 기준 자동 채우기</button><span class="small muted">위에 있을수록 주전</span></div>
    <div class="grid3">${POSITIONS.map(pos => { const list = (dc[pos] || []).filter(id => s.players[id]); return html`<div class="card" style=${`margin:0;border-color:${POS_COLOR[pos]}55`}>
      <div class="b" style=${`color:${POS_COLOR[pos]}`}>${pos} · ${POS_KR[pos]}</div>
      ${list.map((id, i) => html`<div class="row gap6 mt4"><span class="num-badge">${i + 1}</span><${Photo} p=${s.players[id]} size=${22} /><div class="grow">${s.players[id].name}</div>
        <button class="btn sm ghost" disabled=${i === 0} onClick=${() => { const a = [...list];[a[i - 1], a[i]] = [a[i], a[i - 1]]; setD(pos, a); }}>▲</button>
        <button class="btn sm ghost" onClick=${() => setD(pos, list.filter(x => x !== id))}>✕</button></div>`)}
      <select class="input sm w100 mt6" value="" onChange=${e => { if (e.target.value) setD(pos, [...list, e.target.value]); }}>
        <option value="">+ 추가</option>${roster.filter(p => !list.includes(p.id)).map(p => html`<option value=${p.id}>${p.name}${expandPos(p.pos).includes(pos) ? ' ✓' : ''}</option>`)}</select>
    </div>`; })}</div>
  </div>`;
}
