// 선수 정보 카드: 분석기 기록(강점·약점·공략) + 내 메모·리포트 링크
import { html, useState } from '../vendor/htm-preact.mjs';
import { statsOf, analyzerLink } from './data.js';
import { getState, update } from './store.js';
import { Photo, Pos, Grade, fmt3, fmt1 } from './ui.js';

function batLine(b) {
  const l = b.line || {};
  return `${l.PA ?? '-'}타석 · 타율 ${fmt3(l.BA)} · OPS ${fmt3(l.OPS)} · HR ${l.HR ?? '-'}${l.wRCplus != null ? ' · wRC+ ' + l.wRCplus : ''}`;
}
function pitLine(p) {
  const l = p.line || {};
  return `${l.IPdisp ?? fmt1(l.IP)}이닝 · ERA ${fmt1(l.ERA)} · K ${l.K ?? '-'} · BB ${l.BB ?? '-'} · ${l.pitches ?? '-'}구`;
}

export function AttackList({ attack, max = 4, side }) {
  if (!attack) return null;
  return html`<div class="attack">
    ${attack.summary && html`<div class="attack-sum">${side === 'pit' ? '🏏 이 투수 공략' : '⚾ 이 타자 공략'}: ${attack.summary}</div>`}
    ${(attack.items || []).slice(0, max).map(w => html`<div class="attack-it">
      <span class="tier">${w.tier}</span> <b>${w.title}</b>
      <div class="muted small">${w.why}</div>
      ${w.how && html`<div class="small">→ ${w.how}${w.conf ? html` <span class="muted">(신뢰도 ${w.conf}${w.n ? ' · ' + w.n : ''})</span>` : ''}</div>`}
    </div>`)}
  </div>`;
}

function Side({ kind, d, name, player, detail }) {
  const s = getState();
  const label = kind === 'bat' ? '타격' : '투구';
  return html`<div class="intel-side">
    <div class="row gap6 between">
      <div class="row gap6"><b>${label}</b> ${d.ovr != null && html`<span class="ovr">OVR ${d.ovr}</span>`}
        ${d.scout?.ofp != null && html`<${Grade} v=${d.scout.ofp} label="종합" />`}
        ${d.lowData && html`<span class="warn small">표본 적음</span>`}</div>
      <a class="link small" href=${analyzerLink(s.season, name, kind)} target="_blank" rel="noopener">분석기에서 보기 ↗</a>
    </div>
    <div class="muted small">${kind === 'bat' ? batLine(d) : pitLine(d)}</div>
    ${kind === 'pit' && d.scout?.arch && html`<div class="small">${d.scout.arch}${d.scout.tags?.length ? ' · ' + d.scout.tags.join(' · ') : ''}</div>`}
    ${d.styles?.length > 0 && html`<div class="small muted">${d.styles.join(' · ')}</div>`}
    ${detail && d.scout?.tools && html`<div class="row wrap gap4 mt4">${Object.entries(d.scout.tools).map(([k, t]) => html`<span title=${t.note}><${Grade} v=${t.g} label=${TOOL_KR[k] || k} /></span>`)}</div>`}
    <div class="two mt6">
      <div><div class="good small b">강점</div>${(d.strength || []).slice(0, detail ? 8 : 3).map(x => html`<div class="small">+ ${x}</div>`)}${!d.strength?.length && html`<div class="small muted">-</div>`}</div>
      <div><div class="bad small b">약점</div>${(d.weakness || []).slice(0, detail ? 8 : 3).map(x => html`<div class="small">− ${x}</div>`)}${!d.weakness?.length && html`<div class="small muted">뚜렷한 약점 없음</div>`}</div>
    </div>
    ${d.scout?.attack && html`<${AttackList} attack=${d.scout.attack} max=${detail ? 6 : 2} side=${kind} />`}
    ${detail && kind === 'pit' && d.scout?.repertoire?.length > 0 && html`<div class="mt6"><div class="small b">구종</div>
      <table class="tbl small"><tr><th>구종</th><th>비중</th><th>구속</th><th>헛스윙</th><th>피안타</th></tr>
      ${d.scout.repertoire.slice(0, 7).map(r => html`<tr><td>${r.pitch}</td><td>${fmt1(r.use)}%</td><td>${fmt1(r.velo)}</td><td>${fmt1(r.whiff)}%</td><td>${fmt3(r.baa)}</td></tr>`)}</table></div>`}
    ${detail && kind === 'pit' && d.scout?.stamina?.length > 0 && html`<div class="small mt4"><b>투구수별</b> ${d.scout.stamina.map(x => `${x.bucket} 피안타 ${fmt3(x.baa)}·${fmt1(x.velo)}km`).join(' / ')}</div>`}
    ${detail && kind === 'bat' && d.scout?.approach?.length > 0 && html`<div class="small mt4"><b>어프로치</b> ${d.scout.approach.join(' ')}</div>`}
    ${detail && d.hand && html`<div class="small mt4 muted">좌${kind === 'bat' ? '투' : '타'} ${d.hand.vsL ? `${d.hand.vsL.PA}타석 ${fmt3(d.hand.vsL.AVG)}` : '-'} · 우${kind === 'bat' ? '투' : '타'} ${d.hand.vsR ? `${d.hand.vsR.PA}타석 ${fmt3(d.hand.vsR.AVG)}` : '-'}</div>`}
  </div>`;
}
const TOOL_KR = { hit: '타격', power: '파워', contact: '컨택', eye: '선구', kav: '삼진회피', swing: '스윙', breaking: '변화구', twoStrike: '2S', clutch: '클러치', velo: '구속', mov: '무브', stuff: '구위', command: '커맨드', ctrl: '제구', cmd: '커맨드', hitSup: '피안타억제' };

export function PlayerIntel({ player, detail = false, showMemo = true }) {
  const { bat, pit, bName, pName } = statsOf(player);
  const [edit, setEdit] = useState(false);
  return html`<div class="intel">
    <div class="row gap8">
      <${Photo} p=${player} size=${detail ? 52 : 40} />
      <div class="grow">
        <div class="row gap6 wrap"><b class="pname">${player.name}</b>${(player.pos || []).map(p => html`<${Pos} p=${p} />`)}
          ${player.throwBat && html`<span class="muted small">${player.throwBat}</span>`}
          ${player.region && html`<span class="muted small">${player.region}</span>`}</div>
        ${!bat && !pit && html`<div class="small muted">분석기 기록을 못 찾았어요. 선수 편집에서 '분석기 이름'을 지정해 보세요.</div>`}
      </div>
    </div>
    ${bat && html`<${Side} kind="bat" d=${bat} name=${bName} player=${player} detail=${detail} />`}
    ${pit && html`<${Side} kind="pit" d=${pit} name=${pName} player=${player} detail=${detail} />`}
    ${showMemo && html`<div class="memo-box">
      ${(player.links || []).length > 0 && html`<div class="row wrap gap6 small">📄 ${player.links.map(l => html`<a class="link" href=${l.url} target="_blank" rel="noopener">${l.label || '리포트'}</a>`)}</div>`}
      ${edit
        ? html`<textarea class="input w100" rows="3" value=${player.memo} placeholder="공략 메모, 리포트 요점 등" onInput=${e => update(s => { s.players[player.id].memo = e.target.value; })} onBlur=${() => setEdit(false)} autoFocus />`
        : html`<div class="small memo" onClick=${() => setEdit(true)}>${player.memo || html`<span class="muted">✎ 메모 추가 (리포트 요점, 공략법 등)</span>`}</div>`}
    </div>`}
  </div>`;
}

// 한 줄 요약(목록용)
export function IntelMini({ player }) {
  const { bat, pit } = statsOf(player);
  return html`<span class="small muted">
    ${bat ? `타 ${bat.ovr ?? '-'} · OPS ${fmt3(bat.line?.OPS)}` : ''}${bat && pit ? ' │ ' : ''}${pit ? `투 ${pit.ovr ?? '-'} · ERA ${fmt1(pit.line?.ERA)}` : ''}${!bat && !pit ? '기록 없음' : ''}
  </span>`;
}

// 팀 강점·약점 요약
export function TeamSummary({ prof }) {
  const line = (x, good) => html`<div class="small"><span class=${good ? 'good' : 'bad'}>${good ? '▲' : '▼'}</span> ${x.side} <b>${x.label}</b> <span class="muted">${Math.round(x.v)} (리그 ${Math.round(x.lg)})</span></div>`;
  return html`<div class="two">
    <div><div class="good small b">팀 강점</div>${prof.strengths.map(x => line(x, true))}${!prof.strengths.length && html`<div class="small muted">리그 평균보다 뚜렷하게 높은 부분 없음</div>`}</div>
    <div><div class="bad small b">팀 약점</div>${prof.weaknesses.map(x => line(x, false))}${!prof.weaknesses.length && html`<div class="small muted">리그 평균보다 뚜렷하게 낮은 부분 없음</div>`}</div>
  </div>`;
}


// 한쪽 면(타격 또는 투구)만 보여주는 간단 카드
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
