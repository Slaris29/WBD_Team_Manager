import { html, useState } from '../../vendor/htm-preact.mjs';
import { useStore, update, uid, teamOfPlayer } from '../store.js';
import { Card, Empty, Photo, Pos, Modal, go } from '../ui.js';
import { IntelMini } from '../intel.js';
import { PlayerEdit, deletePlayer } from './playerEdit.js';

const COLORS = ['#3b82f6', '#ef4444', '#22c55e', '#f59e0b', '#a855f7', '#06b6d4', '#ec4899', '#84cc16', '#f97316', '#64748b'];

export function Teams({ arg }) {
  const s = useStore();
  const [sel, setSel] = useState(arg || s.myTeam || s.teams[0]?.id || '');
  const [edit, setEdit] = useState(null);
  const [adding, setAdding] = useState(false);
  const team = s.teams.find(t => t.id === sel) || s.teams[0];

  const addTeam = () => {
    const id = uid('t');
    update(x => { x.teams.push({ id, name: '새 팀 ' + (x.teams.length + 1), short: '', color: COLORS[x.teams.length % COLORS.length], managerId: '', roster: [] }); });
    setSel(id);
  };
  const T = (fn) => update(x => { fn(x.teams.find(t => t.id === team.id)); });

  return html`<div>
    <h2>팀 · 로스터</h2>
    <div class="row wrap gap6" style="margin-bottom:12px">
      ${s.teams.map(t => html`<button class=${'btn' + (team?.id === t.id ? ' pri' : '')} onClick=${() => setSel(t.id)} style=${team?.id === t.id ? '' : `border-left:3px solid ${t.color}`}>${s.myTeam === t.id ? '⭐ ' : ''}${t.name} <span class="muted small">${t.roster.length}</span></button>`)}
      <button class="btn" onClick=${addTeam}>+ 팀 추가</button>
    </div>
    ${!team ? html`<${Empty}>아직 팀이 없어요. 드래프트 탭에서 지명 결과로 팀을 만들거나, 위의 "+ 팀 추가"로 직접 만들어 주세요.<//>` : html`
    <${Card} title=${html`<div class="row gap6 wrap">
        <input class="input" value=${team.name} onInput=${e => T(t => { t.name = e.target.value; })} style="font-weight:700;width:200px" />
        <input class="input" value=${team.short} placeholder="약칭" onInput=${e => T(t => { t.short = e.target.value; })} style="width:70px" />
        <input type="color" value=${team.color} onInput=${e => T(t => { t.color = e.target.value; })} style="width:34px;height:30px;border:0;background:none" />
        <label class="small muted">감독 <select class="input sm" value=${team.managerId} onChange=${e => T(t => { t.managerId = e.target.value; })}><option value="">—</option>${team.roster.map(id => html`<option value=${id}>${s.players[id]?.name}</option>`)}</select></label>
      </div>`} right=${html`<div class="row gap6">
        ${s.myTeam !== team.id && html`<button class="btn sm" onClick=${() => update(x => { x.myTeam = team.id; })}>⭐ 내 팀으로</button>`}
        <button class="btn sm" onClick=${() => go('scout', team.id)}>🔍 분석</button>
        <button class="btn sm danger" onClick=${() => { if (confirm(team.name + ' 팀을 지울까요? (선수는 선수 풀에 남아요)')) { update(x => { x.teams = x.teams.filter(t => t.id !== team.id); if (x.myTeam === team.id) x.myTeam = ''; }); setSel(''); } }}>팀 삭제</button></div>`}>
      <div class="plist">
        ${team.roster.length === 0 && html`<${Empty}>로스터가 비어 있어요<//>`}
        ${team.roster.map((id, i) => { const p = s.players[id]; if (!p) return null; return html`<div class="pi">
          <span class="muted small" style="width:16px">${i + 1}</span>
          <${Photo} p=${p} size=${34} />
          <div class="grow"><div class="row gap6 wrap"><b>${p.name}</b>${team.managerId === id && html`<span class="chip" style="color:#a5b4fc;border-color:#6366f1">감독</span>`}${(p.pos || []).map((x, j) => html`<${Pos} p=${x} dim=${j > 0} />`)}<span class="muted small">${p.throwBat}</span></div><${IntelMini} player=${p} /></div>
          <button class="btn sm ghost" disabled=${i === 0} onClick=${() => T(t => { [t.roster[i - 1], t.roster[i]] = [t.roster[i], t.roster[i - 1]]; })}>▲</button>
          <button class="btn sm" onClick=${() => setEdit(p)}>편집</button>
          <button class="btn sm ghost" title="로스터에서 빼기" onClick=${() => T(t => { t.roster = t.roster.filter(x => x !== id); })}>✕</button>
        </div>`; })}
      </div>
      <div class="row gap6 mt6"><button class="btn" onClick=${() => setAdding(true)}>+ 선수 풀에서 추가</button><button class="btn" onClick=${() => setEdit('new')}>+ 새 선수 만들기</button></div>
    <//>`}
    ${edit && html`<${PlayerEdit} player=${edit === 'new' ? null : edit} onClose=${() => setEdit(null)} onDelete=${deletePlayer}
      onSaved=${(id) => { if (edit === 'new' && team) update(x => { const t = x.teams.find(t => t.id === team.id); if (!t.roster.includes(id)) t.roster.push(id); }); }} />`}
    ${adding && team && html`<${AddFromPool} team=${team} onClose=${() => setAdding(false)} />`}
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
      ${list.length === 0 && html`<div class="muted small">선수 풀이 비어 있으면 드래프트 탭에서 명단을 먼저 가져와 주세요.</div>`}
      ${list.slice(0, 200).map(p => { const other = teamOfPlayer(s, p.id); return html`<div class="pi">
        <${Photo} p=${p} size=${28} /><div class="grow"><b>${p.name}</b> ${other && html`<span class="muted small">(${other.name} 소속)</span>`}<div><${IntelMini} player=${p} /></div></div>
        <button class="btn sm pri" onClick=${() => update(x => { x.teams.forEach(t => { t.roster = t.roster.filter(id => id !== p.id); }); x.teams.find(t => t.id === team.id).roster.push(p.id); })}>추가</button></div>`; })}
    </div>
  <//>`;
}
