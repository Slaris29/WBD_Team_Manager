import { html, useState } from '../../vendor/htm-preact.mjs';
import { update, newPlayer, getState } from '../store.js';
import { allAnalyzerNames, statsOf } from '../data.js';
import { Modal, PosToggle, Stars } from '../ui.js';

// 선수 편집 창. player가 없으면 새 선수. onSaved(id)
export function PlayerEdit({ player, onClose, onSaved, onDelete }) {
  const [p, setP] = useState(() => structuredClone(player || newPlayer()));
  const names = allAnalyzerNames();
  const st = statsOf(p);
  const set = (k, v) => setP({ ...p, [k]: v });
  const save = () => {
    if (!p.name.trim()) { alert('이름을 넣어 주세요'); return; }
    update(s => { s.players[p.id] = { ...p, name: p.name.trim() }; });
    onSaved && onSaved(p.id); onClose();
  };
  return html`<${Modal} title=${player ? '선수 편집' : '새 선수'} onClose=${onClose}>
    <label class="field"><span>이름</span><input class="input w100" value=${p.name} onInput=${e => set('name', e.target.value)} autoFocus /></label>
    <div class="two">
      <label class="field"><span>인덱스 (프로필 사진 번호)</span><input class="input w100" value=${p.index} onInput=${e => set('index', e.target.value)} placeholder="예: 134" /></label>
      <label class="field"><span>투타</span><input class="input w100" value=${p.throwBat} onInput=${e => set('throwBat', e.target.value)} placeholder="예: 우투좌타" /></label>
      <label class="field"><span>지역</span><select class="input w100" value=${p.region} onChange=${e => set('region', e.target.value)}><option value="">—</option><option>KR</option><option>JP</option><option>EN</option></select></label>
      <label class="field"><span>내 평가</span><${Stars} value=${p.rating} onChange=${v => set('rating', v)} /></label>
    </div>
    <div class="field"><span>가능 포지션 (앞에 있는 게 주 포지션 · IF=내야 전체, OF=외야 전체)</span><${PosToggle} value=${p.pos} onChange=${v => set('pos', v)} /></div>
    <label class="field"><span>분석기 이름 (이름이 달라서 기록을 못 찾을 때만) ${st.bat || st.pit ? html`<b class="good">· 기록 연결됨</b>` : html`<b class="warn">· 기록 없음</b>`}</span>
      <input class="input w100" list="an-names" value=${p.aname} onInput=${e => set('aname', e.target.value)} placeholder=${p.name} />
      <datalist id="an-names">${names.map(n => html`<option value=${n} />`)}</datalist></label>
    <label class="field"><span>태그 (쉼표로 구분)</span><input class="input w100" value=${(p.tags || []).join(', ')} onInput=${e => set('tags', e.target.value.split(',').map(x => x.trim()).filter(Boolean))} placeholder="예: 에이스후보, 수비형" /></label>
    <label class="field"><span>메모 (공략법, 리포트 요점)</span><textarea class="input w100" rows="3" value=${p.memo} onInput=${e => set('memo', e.target.value)} /></label>
    <div class="field"><span>리포트·자료 링크 (스카우팅 리포트, 해체 분석 PDF 등)</span>
      ${(p.links || []).map((l, i) => html`<div class="row gap4 mt4">
        <input class="input" style="width:120px" value=${l.label} placeholder="이름" onInput=${e => { const a = [...p.links]; a[i] = { ...l, label: e.target.value }; set('links', a); }} />
        <input class="input grow" value=${l.url} placeholder="https://..." onInput=${e => { const a = [...p.links]; a[i] = { ...l, url: e.target.value }; set('links', a); }} />
        <button class="btn sm ghost" onClick=${() => set('links', p.links.filter((_, j) => j !== i))}>✕</button></div>`)}
      <button class="btn sm mt4" onClick=${() => set('links', [...(p.links || []), { label: '스카우팅 리포트', url: '' }])}>+ 링크</button>
    </div>
    ${p.intro && html`<div class="field"><span>자기소개</span><div class="small" style="white-space:pre-wrap">${p.intro}</div></div>`}
    <div class="row gap8 mt12">
      ${player && onDelete && html`<button class="btn danger" onClick=${() => { if (confirm(p.name + ' 선수를 지울까요?')) { onDelete(p.id); onClose(); } }}>삭제</button>`}
      <div class="grow"></div><button class="btn" onClick=${onClose}>취소</button><button class="btn pri" onClick=${save}>저장</button>
    </div>
  <//>`;
}

export function deletePlayer(id) {
  update(s => {
    delete s.players[id];
    s.teams.forEach(t => { t.roster = t.roster.filter(x => x !== id); if (t.managerId === id) t.managerId = ''; });
    s.draft.picks = s.draft.picks.filter(k => k.playerId !== id);
  });
}

// 분석기 기록에 있는 이름으로 선수 여러 명 한 번에 추가
export function addPlayersByNames(names) {
  const s = getState();
  const exist = new Set(Object.values(s.players).map(p => p.name.toLowerCase()));
  const ids = [];
  update(x => {
    names.forEach(n => {
      n = n.trim(); if (!n || exist.has(n.toLowerCase())) return;
      const np = newPlayer({ name: n }); x.players[np.id] = np; ids.push(np.id); exist.add(n.toLowerCase());
    });
  });
  return ids;
}
