import { html, useState } from '../../vendor/htm-preact.mjs';
import { useStore, update, teamById, getState } from '../store.js';
import { useAnalytics, statsOf, analyzerLink } from '../data.js';
import { Card, Empty, Modal, Photo, Pos, Tabs, Grade, fmt3, fmt1 } from '../ui.js';
import { PlayerIntel, AttackList } from '../intel.js';
import { teamProfile } from '../teamintel.js';
import { PlayerEdit } from './playerEdit.js';

export function TeamSummary({ prof }) {
  const line = (x, good) => html`<div class="small"><span class=${good ? 'good' : 'bad'}>${good ? '▲' : '▼'}</span> ${x.side} <b>${x.label}</b> <span class="muted">${Math.round(x.v)} (리그 ${Math.round(x.lg)})</span></div>`;
  return html`<div class="two">
    <div><div class="good small b">팀 강점</div>${prof.strengths.map(x => line(x, true))}${!prof.strengths.length && html`<div class="small muted">리그 평균보다 뚜렷하게 높은 부분 없음</div>`}</div>
    <div><div class="bad small b">팀 약점</div>${prof.weaknesses.map(x => line(x, false))}${!prof.weaknesses.length && html`<div class="small muted">리그 평균보다 뚜렷하게 낮은 부분 없음</div>`}</div>
  </div>`;
}

export function Scout({ arg }) {
  const s = useStore();
  const an = useAnalytics();
  const firstOpp = s.teams.find(t => t.id !== s.myTeam)?.id;
  const [tid, setTid] = useState(arg && teamById(s, arg) ? arg : firstOpp || s.teams[0]?.id || '');
  const [tab, setTab] = useState('bat');
  const [detail, setDetail] = useState(null);
  const [edit, setEdit] = useState(null);
  const team = teamById(s, tid);
  if (!s.teams.length) return html`<div><h2>상대 분석</h2><${Empty}>팀·로스터가 있어야 분석할 수 있어요<//></div>`;
  const prof = team ? teamProfile(s, team.id) : null;
  const list = !prof ? [] : tab === 'bat' ? prof.bats : tab === 'pit' ? prof.pits : prof.rows.filter(r => !r.bat && !r.pit);

  return html`<div>
    <h2>상대 분석 <span class="muted small">${an ? '기록: ' + an.label : '분석기 기록 불러오는 중…'}</span></h2>
    <div class="row wrap gap6" style="margin-bottom:12px">
      ${s.teams.map(t => html`<button class=${'btn' + (tid === t.id ? ' pri' : '')} onClick=${() => setTid(t.id)}>${s.myTeam === t.id ? '⭐ ' : ''}${t.name}</button>`)}
    </div>
    ${team && prof && html`
    <${Card} title=${html`${team.name} <span class="muted small">로스터 ${prof.roster.length}명 · 기록 연결 ${prof.matched}명</span>`}>
      <${TeamSummary} prof=${prof} />
      <div class="small muted mt6">분석기 카드 능력치(타석·투구수 가중 평균)를 리그 평균과 비교한 값이에요. 시즌 초반엔 지난 시즌 기록 기준이라 참고용으로 봐 주세요.</div>
      <textarea class="input w100 mt6" rows="2" placeholder=${team.name + ' 상대 메모 (팀 성향, 주의할 점, 지난 맞대결에서 본 것)'} value=${s.oppNotes[team.id] || ''} onInput=${e => update(x => { x.oppNotes[team.id] = e.target.value; })} />
    <//>
    <${Tabs} value=${tab} onChange=${setTab} tabs=${[['bat', `타자 ${prof.bats.length}`], ['pit', `투수 ${prof.pits.length}`], ['none', `기록 없음 ${prof.rows.filter(r => !r.bat && !r.pit).length}`]]} />
    <div class="grid2">
      ${list.map(r => html`<div class="card" style="margin:0">
        ${tab === 'none' ? html`<div class="row gap8"><${Photo} p=${r.p} /><div class="grow"><b>${r.p.name}</b> ${(r.p.pos || []).map(x => html`<${Pos} p=${x} />`)}<div class="small muted">${r.p.memo || '분석기 기록 없음'}</div></div><button class="btn sm" onClick=${() => setEdit(r.p)}>분석기 이름 지정</button></div>`
          : html`<${OneSide} r=${r} side=${tab} /><div class="row mt6"><div class="grow"></div><button class="btn sm" onClick=${() => setDetail(r.p)}>자세히</button></div>`}
      </div>`)}
    </div>
    ${list.length === 0 && html`<${Empty}>해당 선수가 없어요<//>`}`}
    ${detail && html`<${Modal} wide title=${detail.name} onClose=${() => setDetail(null)}><${PlayerIntel} player=${s.players[detail.id]} detail />
      <div class="row mt12"><button class="btn" onClick=${() => { setEdit(detail); setDetail(null); }}>편집 (메모·리포트 링크)</button></div><//>`}
    ${edit && html`<${PlayerEdit} player=${s.players[edit.id]} onClose=${() => setEdit(null)} />`}
  </div>`;
}

// 타자 탭에서는 타격 면만, 투수 탭에서는 투구 면만 보여준다
function OneSide({ r, side }) {
  return html`<${PlayerIntelOne} player=${r.p} side=${side} />`;
}
export function PlayerIntelOne({ player, side, max = 3 }) {
  const st = statsOf(player);
  const d = side === 'bat' ? st.bat : st.pit;
  const name = side === 'bat' ? st.bName : st.pName;
  if (!d) return html`<div class="row gap8"><${Photo} p=${player} /><b>${player.name}</b><span class="muted small">기록 없음</span></div>`;
  const l = d.line || {};
  return html`<div>
    <div class="row gap8"><${Photo} p=${player} size=${40} />
      <div class="grow"><div class="row gap6 wrap"><b>${player.name}</b>${(player.pos || []).slice(0, 3).map(x => html`<${Pos} p=${x} />`)}<span class="ovr">OVR ${d.ovr ?? '-'}</span>${d.scout?.ofp != null && html`<${Grade} v=${d.scout.ofp} label="종합" />`}${d.lowData && html`<span class="warn small">표본 적음</span>`}</div>
        <div class="small muted">${side === 'bat' ? `${l.PA ?? '-'}타석 · ${fmt3(l.BA)} / OPS ${fmt3(l.OPS)} · HR ${l.HR ?? '-'}` : `${l.IPdisp ?? '-'}이닝 · ERA ${fmt1(l.ERA)} · K ${l.K ?? '-'} · ${d.scout?.arch || ''}`}</div></div>
      <a class="link small" href=${analyzerLink(getState().season, name, side)} target="_blank" rel="noopener">분석기 ↗</a></div>
    <div class="two mt6">
      <div>${(d.strength || []).slice(0, max).map(x => html`<div class="small"><span class="good">+</span> ${x}</div>`)}</div>
      <div>${(d.weakness || []).slice(0, max).map(x => html`<div class="small"><span class="bad">−</span> ${x}</div>`)}</div>
    </div>
    <${AttackList} attack=${d.scout?.attack} max=${2} side=${side} />
    ${player.memo && html`<div class="memo-box small mt6" style="white-space:pre-wrap">${player.memo}</div>`}
    ${(player.links || []).filter(x => x.url).length > 0 && html`<div class="row wrap gap6 small mt4">📄 ${player.links.filter(x => x.url).map(x => html`<a class="link" href=${x.url} target="_blank" rel="noopener">${x.label || '리포트'}</a>`)}</div>`}
  </div>`;
}
