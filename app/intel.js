// 선수 정보 카드: 분석기 기록(강점·약점·공략) + 내 메모·리포트 링크
import { html, useState } from '../vendor/htm-preact.mjs';
import { statsOf, analyzerLink, getScope, reportOf, seasonHistory, seasonList, careerOf } from './data.js';
import { changesOf } from './trend.js';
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

// 분석기 문장에 섞인 그림 문자를 걷어 낸다
const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2B50}\u{2705}]/gu;
export const clean = (t) => String(t || '').replace(/⚠️?\s*샘플\s*적음/g, '(표본 적음)').replace(EMO, '').replace(/\s+/g, ' ').trim();

export function AttackList({ attack, max = 4, detail = false }) {
  if (!attack || (!attack.summary && !(attack.items || []).length)) return null;
  return html`<div class="attack">
    ${attack.summary && html`<div class="callout"><span class="callout-l">공략</span>${clean(attack.summary)}</div>`}
    ${(attack.items || []).slice(0, max).map(w => html`<div class="attack-it">
      <div><b>${clean(w.title)}</b>${/강력/.test(w.tier) ? html` <span class="pill acc">강력</span>` : ''}${detail && w.conf ? html` <span class="muted small">신뢰도 ${w.conf}${w.n ? ' · 표본 ' + w.n : ''}</span>` : ''}</div>
      ${w.how && html`<div class="how">${clean(w.how)}</div>`}
      ${detail && w.why && html`<div class="muted small">${clean(w.why)}</div>`}
    </div>`)}
  </div>`;
}
function SW({ d, max }) {
  return html`<div class="two sw">
    <ul class="good-l">${(d.strength || []).slice(0, max).map(x => html`<li>${clean(x)}</li>`)}${!d.strength?.length && html`<li class="none">뚜렷한 강점 없음</li>`}</ul>
    <ul class="bad-l">${(d.weakness || []).slice(0, max).map(x => html`<li>${clean(x)}</li>`)}${!d.weakness?.length && html`<li class="none">뚜렷한 약점 없음</li>`}</ul>
  </div>`;
}
const repLine = (d, n = 4) => (d.scout?.repertoire || []).slice(0, n).map(r => `${r.pitch} ${Math.round(r.use)}%${r.velo ? ' ' + Math.round(r.velo) + 'km' : ''}`).join(' · ');
const handLine = (d, kind) => { const h = d.hand; if (!h || (!h.vsL && !h.vsR)) return ''; const w = kind === 'bat' ? '투' : '타'; const f = (x) => (x ? `${fmt3(x.AVG)} (${x.PA}타석)` : '-'); return `좌${w} 상대 ${f(h.vsL)} · 우${w} 상대 ${f(h.vsR)}`; };

// 지난 시즌 대비 달라진 점
export function Changes({ player, kind, max = 6, compact = false, always = false }) {
  if (!always && getScope() === 'career') return null;
  const c = changesOf(player, kind);
  if (!c || (!c.items.length && compact)) return null;
  return html`<div class="changes">
    <span class="changes-l" title=${`${c.prev} 기록과 ${c.cur} 기록을 비교했어요`}>${c.prev} 대비</span>
    ${c.thin ? html`<span class="muted small">비교하기엔 표본이 적어요</span>` : c.items.length === 0 ? html`<span class="muted small">큰 변화 없음</span>`
      : c.items.slice(0, max).map(x => html`<span class=${'chg ' + (x.tone || 'neu')}>${x.flat ? '' : x.up ? '▲ ' : '▼ '}${x.label} <b>${x.text}</b></span>`)}
  </div>`;
}
// 시즌별 기록 흐름 표
export function SeasonFlow({ player, kind }) {
  const h = seasonHistory(player, kind); const car = careerOf(player, kind);
  if (!h.length && !car) return null;
  const cols = COLS[kind].filter(c => (kind === 'bat' ? ['PA', 'BA', 'OBP', 'SLG', 'OPS', 'HR', 'BB', 'K', 'wRCplus'] : ['IP', 'ERA', 'WHIP', 'K', 'BB', 'HR', 'pitches']).includes(c[0]));
  const row = (label, d, cls) => html`<tr class=${cls}><td>${label}</td><td class="num">${d.ovr ?? '-'}</td>${kind === 'pit' ? html`<td class="muted">${(d.scout?.arch || '').split('—')[0]}</td>` : ''}${cols.map(c => html`<td class="num">${cell(d.line, c)}</td>`)}</tr>`;
  return html`<div class="mt6"><div class="sec-l">시즌별 흐름</div><div class="scroll-x"><table class="tbl stat small"><tr><th>시즌</th><th class="num">OVR</th>${kind === 'pit' ? html`<th>유형</th>` : ''}${cols.map(c => html`<th class="num">${c[1]}</th>`)}</tr>
    ${h.map(x => row(x.label, x.d, x.current ? 'me' : ''))}${car && row('통산', car, 'tot')}</table></div></div>`;
}
// 해체 분석 요약. mode: 'vs' = 상대할 때(상대법·약점), 'own' = 우리 선수(보완점), 'full' = 전부
export function ReportBox({ player, mode = 'vs' }) {
  const r = reportOf(player);
  if (!r) return null;
  const L = (title, arr, n) => (arr || []).length > 0 && html`<div class="rep-sec"><div class="sec-l">${title}</div><ul>${arr.slice(0, n).map(x => html`<li>${x}</li>`)}</ul></div>`;
  return html`<div class="report">
    <div class="report-h row between"><span><b>해체 분석</b> <span class="muted small">${r.kind} · 지난 시즌까지 기준</span></span>${r.id && html`<a class="link small" href=${'#/report/' + r.id} onClick=${e => e.stopPropagation()}>전문 보기 →</a>`}</div>
    ${mode === 'full' && r.concl && html`<div class="small" style="margin-bottom:6px">${r.concl}</div>`}
    ${mode !== 'own' && L('리그가 상대한 방법', r.vs, mode === 'full' ? 5 : 3)}
    ${mode !== 'own' && L('약점', r.weak, mode === 'full' ? 6 : 3)}
    ${mode === 'full' && L('강점', r.strong, 6)}
    ${mode !== 'vs' && L('보완할 점', r.fix, 4)}
  </div>`;
}

function Side({ kind, d, name, player, detail, career, thin }) {
  const s = getState();
  const label = kind === 'bat' ? '타격' : '투구';
  return html`<div class="intel-side">
    <div class="row gap6 between">
      <div class="row gap6"><b>${label}</b> ${d.ovr != null && html`<span class="ovr">OVR ${d.ovr}</span>`}
        ${d.scout?.ofp != null && html`<${Grade} v=${d.scout.ofp} label="종합" />`}
        ${career && html`<span class="pill" title="이번 시즌 기록이 없어서 통산 기록을 보여 줘요">통산</span>`}
        ${d.lowData && html`<span class="warn small">표본 적음</span>`}</div>
      <a class="link small" href=${analyzerLink(s.season, name, kind, career || getScope() === 'career' ? [] : null)} target="_blank" rel="noopener">분석기에서 보기 ↗</a>
    </div>
    <div class="muted small">${kind === 'bat' ? batLine(d) : pitLine(d)}</div>
    ${thin && html`<div class="small warn">이번 시즌은 아직 ${kind === 'bat' ? `${thin.PA ?? 0}타석 · 타율 ${fmt3(thin.BA)} · OPS ${fmt3(thin.OPS)}` : `${thin.IPdisp ?? '-'}이닝 · ${thin.pitches ?? 0}구 · ERA ${fmt1(thin.ERA)}`} (표본이 적어 지난 기록을 기준으로 보여 줘요)</div>`}
    <${Changes} player=${player} kind=${kind} compact=${!detail} always=${detail} />
    ${kind === 'pit' && d.scout?.arch && html`<div class="small">${d.scout.arch}${d.scout.tags?.length ? ' · ' + d.scout.tags.join(' · ') : ''}</div>`}
    ${d.styles?.length > 0 && html`<div class="small muted">${d.styles.map(clean).join(' · ')}</div>`}
    ${detail && d.scout?.tools && html`<div class="row wrap gap4 mt4">${Object.entries(d.scout.tools).map(([k, t]) => html`<span title=${t.note}><${Grade} v=${t.g} label=${TOOL_KR[k] || k} /></span>`)}</div>`}
    <${SW} d=${d} max=${detail ? 8 : 3} />
    <${AttackList} attack=${d.scout?.attack} max=${detail ? 6 : 2} detail=${detail} />
    ${detail && kind === 'pit' && d.scout?.repertoire?.length > 0 && html`<div class="mt6"><div class="small b">구종</div>
      <table class="tbl small"><tr><th>구종</th><th>비중</th><th>구속</th><th>헛스윙</th><th>피안타</th></tr>
      ${d.scout.repertoire.slice(0, 7).map(r => html`<tr><td>${r.pitch}</td><td>${fmt1(r.use)}%</td><td>${fmt1(r.velo)}</td><td>${fmt1(r.whiff)}%</td><td>${fmt3(r.baa)}</td></tr>`)}</table></div>`}
    ${detail && kind === 'pit' && d.scout?.stamina?.length > 0 && html`<div class="small mt4"><b>투구수별</b> ${d.scout.stamina.map(x => `${x.bucket} 피안타 ${fmt3(x.baa)}·${fmt1(x.velo)}km`).join(' / ')}</div>`}
    ${detail && html`<${SeasonFlow} player=${player} kind=${kind} />`}
    ${detail && kind === 'bat' && d.scout?.approach?.length > 0 && html`<div class="small mt4"><b>어프로치</b> ${d.scout.approach.join(' ')}</div>`}
    ${detail && d.hand && html`<div class="small mt4 muted">좌${kind === 'bat' ? '투' : '타'} ${d.hand.vsL ? `${d.hand.vsL.PA}타석 ${fmt3(d.hand.vsL.AVG)}` : '-'} · 우${kind === 'bat' ? '투' : '타'} ${d.hand.vsR ? `${d.hand.vsR.PA}타석 ${fmt3(d.hand.vsR.AVG)}` : '-'}</div>`}
  </div>`;
}
const TOOL_KR = { hit: '타격', power: '파워', contact: '컨택', eye: '선구', kav: '삼진회피', swing: '스윙', breaking: '변화구', twoStrike: '2S', clutch: '클러치', velo: '구속', mov: '무브', stuff: '구위', command: '커맨드', ctrl: '제구', cmd: '커맨드', hitSup: '피안타억제' };

export function PlayerIntel({ player, detail = false, showMemo = true }) {
  const [basis, setBasis] = useState('');
  const sc = basis || getScope();
  const { bat, pit, bName, pName, batCareer, pitCareer, batThin, pitThin } = statsOf(player, sc);
  const [edit, setEdit] = useState(false);
  const seasons = detail ? seasonList() : [];
  const tabs = [...(seasons.some(x => x.current) ? [['season', '이번 시즌']] : []), ...seasons.filter(x => !x.current).reverse().map(x => ['h:' + x.key, x.label]), ['career', '통산']];
  return html`<div class="intel">
    <div class="row gap8">
      <${Photo} p=${player} size=${detail ? 52 : 40} />
      <div class="grow">
        <div class="row gap6 wrap"><b class="pname">${player.name}</b>${(player.pos || []).map(p => html`<${Pos} p=${p} />`)}
          ${player.throwBat && html`<span class="muted small">${player.throwBat}</span>`}
          ${player.region && html`<span class="muted small">${player.region}</span>`}</div>
        ${!bat && !pit && !sc.startsWith('h:') && html`<div class="small muted">분석기 기록을 못 찾았어요. 선수 편집에서 '분석기 이름'을 지정해 보세요.</div>`}
      </div>
    </div>
    ${detail && tabs.length > 1 && html`<div class="row gap8 wrap"><span class="sec-l" style="margin:0">강점·약점·공략 기준</span><div class="seg">${tabs.map(([k, l]) => html`<button class=${sc === k ? 'on' : ''} onClick=${() => setBasis(k)}>${l}</button>`)}</div>
      ${!bat && !pit && sc.startsWith('h:') && html`<span class="small muted">이 시즌 기록이 없어요</span>`}</div>`}
    ${bat && html`<${Side} kind="bat" d=${bat} name=${bName} player=${player} detail=${detail} career=${batCareer} thin=${batThin} />`}
    ${pit && html`<${Side} kind="pit" d=${pit} name=${pName} player=${player} detail=${detail} career=${pitCareer} thin=${pitThin} />`}
    ${detail && html`<${ReportBox} player=${player} mode="full" />`}
    ${showMemo && html`<div class="memo-box">
      ${(player.links || []).length > 0 && html`<div class="row wrap gap6 small">${player.links.map(l => html`<a class="link" href=${l.url} target="_blank" rel="noopener">${l.label || '리포트'}</a>`)}</div>`}
      ${edit
        ? html`<textarea class="input w100" rows="3" value=${player.memo} placeholder="공략 메모, 리포트 요점 등" onInput=${e => update(s => { s.players[player.id].memo = e.target.value; })} onBlur=${() => setEdit(false)} autoFocus />`
        : html`<div class="small memo" onClick=${() => setEdit(true)}>${player.memo || html`<span class="muted">✎ 메모 추가 (리포트 요점, 공략법 등)</span>`}</div>`}
    </div>`}
  </div>`;
}

// 한 줄 요약(목록용)
export function IntelMini({ player, rich = false }) {
  const { bat, pit } = statsOf(player);
  const base = html`<span class="small muted">
    ${bat ? `타 ${bat.ovr ?? '-'} · OPS ${fmt3(bat.line?.OPS)}` : ''}${bat && pit ? ' │ ' : ''}${pit ? `투 ${pit.ovr ?? '-'} · ERA ${fmt1(pit.line?.ERA)}` : ''}${!bat && !pit ? '기록 없음' : ''}
  </span>`;
  if (!rich) return base;
  // 드래프트 목록용: 시즌별 한 줄 흐름 + 유형 + 달라짐 + 해체 분석 여부
  const hb = seasonHistory(player, 'bat'), hp = seasonHistory(player, 'pit');
  const big = (k) => (changesOf(player, k)?.items || []).filter(x => x.flat || x.size >= 1.6).length > 0;
  return html`<div class="small muted">
    ${hb.length > 0 && html`<div>타 ${hb.map((x, i) => html`${i ? ' → ' : ''}<span title=${x.label}>${x.label} <b class="tx">${fmt3(x.d.line?.OPS)}</b><span class="xs"> ${x.d.line?.PA ?? 0}타석</span></span>`)}${big('bat') ? html` <span class="pill chgd">크게 달라짐</span>` : ''}</div>`}
    ${hp.length > 0 && html`<div>투 ${hp.map((x, i) => html`${i ? ' → ' : ''}<span>${x.label} <b class="tx">${fmt1(x.d.line?.ERA)}</b><span class="xs"> ${x.d.line?.IPdisp ?? '-'}이닝</span></span>`)} · ${(hp[hp.length - 1].d.scout?.arch || '').split('—')[0]}${big('pit') ? html` <span class="pill chgd">크게 달라짐</span>` : ''}</div>`}
    ${!hb.length && !hp.length && base}
    ${reportOf(player) && html`<a class="pill rep" href=${'#/report/' + reportOf(player).id} onClick=${e => e.stopPropagation()}>해체 분석 전문 →</a>`}
  </div>`;
}

// 팀 강점·약점 요약
export function TeamSummary({ prof }) {
  const line = (x, good) => html`<div class="small"><span class=${good ? 'good' : 'bad'}>${good ? '▲' : '▼'}</span> ${x.side} <b>${x.label}</b> <span class="muted">${Math.round(x.v)} · 리그 ${Math.round(x.lg)}</span></div>`;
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
    ${side === 'pit' && repLine(d) && html`<div class="small mt6"><span class="muted">구종</span> ${repLine(d)}</div>`}
    ${handLine(d, side) && html`<div class="small muted mt4">${handLine(d, side)}</div>`}
    <${Changes} player=${player} kind=${side} compact />
    <${SW} d=${d} max=${max} />
    <${AttackList} attack=${d.scout?.attack} max=${2} />
    <${ReportBox} player=${player} mode="vs" />
    ${player.memo && html`<div class="memo-box small mt6" style="white-space:pre-wrap">${player.memo}</div>`}
    ${(player.links || []).filter(x => x.url).length > 0 && html`<div class="row wrap gap6 small mt4">${player.links.filter(x => x.url).map(x => html`<a class="link" href=${x.url} target="_blank" rel="noopener">${x.label || '리포트'}</a>`)}</div>`}
  </div>`;
}

// 기록 표: 한 줄에 선수 한 명. 제목을 누르면 정렬, 줄을 누르면 강점·약점·공략이 펼쳐진다.
const COLS = {
  bat: [['PA', '타석', 0], ['BA', '타율', 3], ['OBP', '출루', 3], ['SLG', '장타', 3], ['OPS', 'OPS', 3], ['HR', '홈런', 0], ['BB', '볼넷', 0], ['K', '삼진', 0], ['wRCplus', 'wRC+', 0]],
  pit: [['IP', '이닝', 'ip'], ['ERA', 'ERA', 2], ['WHIP', 'WHIP', 2], ['K', '삼진', 0], ['BB', '볼넷', 0], ['HR', '피홈런', 0], ['pitches', '투구수', 0]],
};
const LOW_BETTER = new Set(['ERA', 'WHIP']);
const cell = (l, [k, , f]) => { const v = l?.[k]; if (v == null) return '-'; if (f === 'ip') return l.IPdisp ?? fmt1(v); if (f === 3) return fmt3(v); if (f === 2) return Number(v).toFixed(2); return v; };
export function IntelTable({ players, side, mine = false, showTeam = false, limit = 0, minSample = 0, defaultSort, onDetail, expandable = true }) {
  const s = getState();
  const cols = COLS[side];
  const [sort, setSort] = useState(defaultSort || (side === 'bat' ? 'OPS' : 'IP'));
  const [open, setOpen] = useState('');
  let rows = players.map(p => { const st = statsOf(p); const d = side === 'bat' ? st.bat : st.pit; return d ? { p, d, l: d.line || {}, career: side === 'bat' ? st.batCareer : st.pitCareer, name: side === 'bat' ? st.bName : st.pName, nchg: (getScope() === 'season' && (changesOf(p, side)?.items || []).filter(x => x.flat || x.size >= 1.6).length) || 0 } : null; }).filter(Boolean);
  const sample = (r) => (side === 'bat' ? r.l.PA : r.l.IP) ?? 0;
  if (minSample) rows = rows.filter(r => sample(r) >= minSample);
  const dir = LOW_BETTER.has(sort) ? 1 : -1;
  const thin = (r) => (sample(r) < (side === 'bat' ? 15 : 5) ? 1 : 0);
  rows.sort((a, b) => { if (thin(a) !== thin(b)) return thin(a) - thin(b); const x = a.l[sort], y = b.l[sort]; if (x == null) return 1; if (y == null) return -1; return (x - y) * dir; });
  const total = rows.length;
  if (limit) rows = rows.slice(0, limit);
  if (!total) return html`<div class="small muted">기록이 연결된 선수가 없어요</div>`;
  const teamOf = (p) => s.teams.find(t => t.roster.includes(p.id));
  return html`<div class="scroll-x"><table class="tbl stat">
    <tr><th class="num" style="width:26px">#</th><th>선수</th>${cols.map(c => html`<th class=${'num sortable' + (sort === c[0] ? ' on' : '')} onClick=${() => setSort(c[0])}>${c[1]}</th>`)}</tr>
    ${rows.map((r, i) => { const t = showTeam && teamOf(r.p); const isOpen = open === r.p.id; return html`
      <tr class=${'click' + (isOpen ? ' open' : '') + (thin(r) ? ' low' : '')} onClick=${() => (expandable ? setOpen(isOpen ? '' : r.p.id) : onDetail && onDetail(r.p))}>
        <td class="num muted">${i + 1}</td>
        <td><div class="row gap6"><${Photo} p=${r.p} size=${24} /><div><b>${r.p.name}</b>${r.career ? html` <span class="pill" title="이번 시즌 기록이 없거나 적어서 통산을 보여 줘요">통산</span>` : ''}${r.nchg ? html` <span class="pill chgd" title="지난 시즌과 달라진 점이 있어요. 눌러서 확인하세요">크게 달라짐</span>` : ''}
          <div class="muted xs">${t ? html`<span style=${`color:${t.color}`}>${t.short || t.name}</span> · ` : ''}${(r.p.pos || []).slice(0, 3).join(' ') || ' '}${side === 'pit' && r.d.scout?.arch ? ' · ' + r.d.scout.arch.split('—')[0].trim() : ''}</div></div></div></td>
        ${cols.map(c => html`<td class=${'num' + (sort === c[0] ? ' on' : '')}>${cell(r.l, c)}</td>`)}
      </tr>
      ${isOpen && html`<tr class="exp"><td colspan=${cols.length + 2}>
        ${side === 'pit' && repLine(r.d, 6) && html`<div class="small"><span class="muted">구종</span> ${repLine(r.d, 6)}</div>`}
        ${handLine(r.d, side) && html`<div class="small muted">${handLine(r.d, side)}</div>`}
        <${Changes} player=${r.p} kind=${side} />
        <${SW} d=${r.d} max=${4} />
        <${AttackList} attack=${r.d.scout?.attack} max=${3} />
        <${ReportBox} player=${r.p} mode=${mine ? 'own' : 'vs'} />
        ${r.p.memo && html`<div class="memo-box small mt6" style="white-space:pre-wrap">${r.p.memo}</div>`}
        <div class="row gap6 mt6">${onDetail && html`<button class="btn sm" onClick=${(e) => { e.stopPropagation(); onDetail(r.p); }}>전체 정보</button>`}
          <a class="btn sm" href=${analyzerLink(s.season, r.name, side, r.career || getScope() === 'career' ? [] : null)} target="_blank" rel="noopener" onClick=${e => e.stopPropagation()}>분석기에서 보기 ↗</a></div>
      </td></tr>`}`; })}
  </table>${limit && total > limit ? html`<div class="small muted mt4">상위 ${limit}명만 보여 줘요 (전체 ${total}명)</div>` : ''}</div>`;
}
