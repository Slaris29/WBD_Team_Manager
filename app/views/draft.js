// 드래프트 (시즌 전): 선수 풀 평가 → 지명 기록 → 로스터 확정
// 규칙(섹션·입찰 등)은 시즌마다 바뀌므로 여기선 "누가 누구를 몇 라운드에 뽑았나"만 기록한다.
// 새 규칙이 정해지면 draft.rules 와 PickDialog 만 고치면 된다.
import { html, useState, useMemo } from '../../vendor/htm-preact.mjs';
import { useStore, update, getState, uid, newPlayer, expandPos, POSITIONS, readFileJSON, teamById } from '../store.js';
import { statsOf, allAnalyzerNames } from '../data.js';
import { Card, Empty, Photo, Pos, Modal, Stars, Tabs, FileButton, go } from '../ui.js';
import { PlayerIntel, IntelMini } from '../intel.js';
import { PlayerEdit, deletePlayer, addPlayersByNames } from './playerEdit.js';

const DEFAULT_RULES = { rosterSize: 11, useBudget: false, budget: 150, note: '' };
const rulesOf = (s) => ({ ...DEFAULT_RULES, ...(s.draft.rules || {}) });
const pickOf = (s, pid) => s.draft.picks.find(k => k.playerId === pid);

export function Draft() {
  const [tab, setTab] = useState('pool');
  return html`<div>
    <h2>드래프트 <span class="muted small">시즌 전 → 지명 결과를 로스터로 넘기면 시즌 운영 탭에서 이어서 써요</span></h2>
    <${Tabs} value=${tab} onChange=${setTab} tabs=${[['pool', '선수 풀·평가'], ['board', '드래프트 보드'], ['plan', '내 구상'], ['rules', '규칙·가져오기']]} />
    ${tab === 'pool' && html`<${Pool} />`}
    ${tab === 'board' && html`<${Board} />`}
    ${tab === 'plan' && html`<${MyPlan} />`}
    ${tab === 'rules' && html`<${Rules} />`}
  </div>`;
}

function Pool() {
  const s = useStore();
  const [q, setQ] = useState('');
  const [pos, setPos] = useState('');
  const [only, setOnly] = useState('free');
  const [sort, setSort] = useState('rating');
  const [detail, setDetail] = useState(null);
  const [edit, setEdit] = useState(null);
  const [picking, setPicking] = useState(null);
  const players = Object.values(s.players);
  const rows = useMemo(() => players.filter(p => {
    if (q && !p.name.toLowerCase().includes(q.toLowerCase()) && !(p.tags || []).some(t => t.includes(q))) return false;
    if (pos && !expandPos(p.pos).includes(pos)) return false;
    const pk = pickOf(s, p.id);
    if (only === 'free' && pk) return false;
    if (only === 'fav' && !p.favorite) return false;
    return true;
  }).map(p => ({ p, st: statsOf(p) })).sort((a, b) => {
    if (sort === 'rating') return (b.p.rating - a.p.rating) || (b.p.favorite - a.p.favorite) || a.p.name.localeCompare(b.p.name);
    const tb = (x) => ((x.st.bat?.line?.PA ?? 0) < 20 ? 1 : 0), tp = (x) => ((x.st.pit?.line?.IP ?? 0) < 5 ? 1 : 0);
    if (sort === 'bat' || sort === 'ops') { if (tb(a) !== tb(b)) return tb(a) - tb(b); }
    if (sort === 'pit' || sort === 'era') { if (tp(a) !== tp(b)) return tp(a) - tp(b); }
    if (sort === 'bat') return (b.st.bat?.ovr ?? -1) - (a.st.bat?.ovr ?? -1);
    if (sort === 'ops') return (b.st.bat?.line?.OPS ?? -1) - (a.st.bat?.line?.OPS ?? -1);
    if (sort === 'era') return (a.st.pit?.line?.ERA ?? 99) - (b.st.pit?.line?.ERA ?? 99);
    if (sort === 'pit') return (b.st.pit?.ovr ?? -1) - (a.st.pit?.ovr ?? -1);
    return a.p.name.localeCompare(b.p.name);
  }), [s, q, pos, only, sort]);

  return html`<div>
    ${players.length === 0 && html`<${Card} title="선수 명단부터 넣어 주세요">
      <div class="small muted">명단이 나오면 아래 방법 중 하나로 넣으면 돼요. 나중에 언제든 추가할 수 있어요.</div>
      <div class="row gap6 wrap mt6"><${ImportButtons} /></div><//>`}
    <div class="row gap6 wrap" style="margin-bottom:10px">
      <input class="input" placeholder="이름·태그 검색" value=${q} onInput=${e => setQ(e.target.value)} style="width:160px" />
      <select class="input" value=${pos} onChange=${e => setPos(e.target.value)}><option value="">전 포지션</option>${POSITIONS.map(x => html`<option>${x}</option>`)}</select>
      <select class="input" value=${only} onChange=${e => setOnly(e.target.value)}><option value="free">미지명만</option><option value="all">전체</option><option value="fav">관심 선수</option></select>
      <select class="input" value=${sort} onChange=${e => setSort(e.target.value)}><option value="rating">내 평가순</option><option value="bat">타격 OVR순</option><option value="ops">OPS순</option><option value="pit">투구 OVR순</option><option value="era">ERA순</option><option value="name">이름순</option></select>
      <span class="muted small">${rows.length}명</span><div class="grow"></div>
      <button class="btn sm" onClick=${() => setEdit('new')}>+ 선수</button>
    </div>
    <div class="plist">
      ${rows.map(({ p }) => { const pk = pickOf(s, p.id); const t = pk && teamById(s, pk.teamId); return html`<div class="pi" style=${pk ? 'opacity:.55' : ''}>
        <button class="btn ghost sm" title="관심" onClick=${() => update(x => { x.players[p.id].favorite = !p.favorite; })}>${p.favorite ? '💛' : '🤍'}</button>
        <${Photo} p=${p} size=${34} />
        <div class="grow" style="cursor:pointer" onClick=${() => setDetail(p)}>
          <div class="row gap6 wrap"><b>${p.name}</b>${(p.pos || []).map((x, j) => html`<${Pos} p=${x} dim=${j > 0} />`)}${p.section && html`<span class="pill">${p.section}</span>`}${(p.tags || []).map(tg => html`<span class="pill">#${tg}</span>`)}</div>
          <${IntelMini} player=${p} rich />${p.memo && html`<div class="small">${p.memo.slice(0, 60)}</div>`}
        </div>
        <${Stars} value=${p.rating} onChange=${v => update(x => { x.players[p.id].rating = v; })} />
        ${pk ? html`<span class="small" style=${`color:${t?.color}`}>${t?.name} ${pk.round ? pk.round + 'R' : ''}</span>`
          : html`<button class="btn sm pri" onClick=${() => setPicking(p)}>지명</button>`}
      </div>`; })}
    </div>
    ${detail && html`<${Modal} wide title=${detail.name} onClose=${() => setDetail(null)}>
      <${PlayerIntel} player=${s.players[detail.id]} detail />
      <div class="row gap6 mt12"><button class="btn" onClick=${() => { setEdit(detail); setDetail(null); }}>편집</button></div><//>`}
    ${edit && html`<${PlayerEdit} player=${edit === 'new' ? null : edit} onClose=${() => setEdit(null)} onDelete=${deletePlayer} />`}
    ${picking && html`<${PickDialog} player=${picking} onClose=${() => setPicking(null)} />`}
  </div>`;
}

function PickDialog({ player, onClose }) {
  const s = useStore();
  const r = rulesOf(s);
  const teams = s.teams;
  const [tid, setTid] = useState(s.myTeam || teams[0]?.id || '');
  const lastRound = Math.max(0, ...s.draft.picks.filter(k => k.teamId === tid).map(k => Number(k.round) || 0));
  const [round, setRound] = useState(lastRound + 1);
  const [cost, setCost] = useState(0);
  const ok = () => {
    if (!tid) { alert('팀을 먼저 만들어 주세요 (드래프트 보드 탭에서 감독/팀 추가)'); return; }
    update(x => { x.draft.picks.push({ id: uid('k'), teamId: tid, playerId: player.id, round: Number(round) || '', cost: Number(cost) || 0, at: Date.now() }); });
    onClose();
  };
  return html`<${Modal} title=${player.name + ' 지명'} onClose=${onClose}>
    ${teams.length === 0 ? html`<div class="muted">드래프트 보드 탭에서 팀(감독)을 먼저 추가해 주세요.</div>` : html`
    <label class="field"><span>지명한 팀</span><select class="input w100" value=${tid} onChange=${e => setTid(e.target.value)}>${teams.map(t => html`<option value=${t.id}>${t.name}</option>`)}</select></label>
    <div class="two"><label class="field"><span>라운드</span><input class="input w100" type="number" value=${round} onInput=${e => setRound(e.target.value)} /></label>
    ${r.useBudget && html`<label class="field"><span>사용 포인트</span><input class="input w100" type="number" value=${cost} onInput=${e => setCost(e.target.value)} /></label>`}</div>
    <div class="row mt12"><div class="grow"></div><button class="btn pri" onClick=${ok}>지명 기록</button></div>`}
  <//>`;
}

function Board() {
  const s = useStore();
  const r = rulesOf(s);
  const teams = s.teams;
  const maxRound = Math.max(r.rosterSize, ...s.draft.picks.map(k => Number(k.round) || 0));
  const addTeam = () => {
    const name = prompt('팀 이름 (또는 감독 이름)'); if (!name) return;
    update(x => { x.teams.push({ id: uid('t'), name, short: '', color: ['#3b82f6', '#ef4444', '#22c55e', '#f59e0b', '#a855f7', '#06b6d4', '#ec4899', '#84cc16', '#f97316'][x.teams.length % 9], managerId: '', roster: [] }); });
  };
  const commit = () => {
    if (!confirm('지명 결과로 각 팀 로스터를 만들까요? 지명 기록이 있는 팀은 로스터가 "감독 + 지명 선수"로 바뀌어요.')) return;
    update(x => {
      x.teams.forEach(t => {
        const picks = x.draft.picks.filter(k => k.teamId === t.id).sort((a, b) => (a.round || 99) - (b.round || 99)).map(k => k.playerId);
        if (!picks.length) return;
        t.roster = [...new Set([t.managerId, ...picks].filter(Boolean))];
      });
    });
    alert('로스터를 만들었어요. 팀·로스터 탭에서 확인해 주세요.');
  };
  return html`<div>
    <div class="row gap6 wrap" style="margin-bottom:10px">
      <button class="btn" onClick=${addTeam}>+ 팀(감독) 추가</button>
      <button class="btn pri" onClick=${commit} disabled=${!s.draft.picks.length}>✅ 지명 결과를 로스터로 확정</button>
      <span class="muted small">지명 ${s.draft.picks.length}명</span>
    </div>
    ${teams.length === 0 ? html`<${Empty}>팀(감독)을 추가하면 라운드 × 팀 보드가 생겨요<//>` : html`
    <div class="scroll-x"><table class="tbl small">
      <tr><th>R</th>${teams.map(t => html`<th style=${`color:${t.color}`}>${s.myTeam === t.id ? '⭐' : ''}${t.name}${t.managerId ? html`<div class="muted">감독 ${s.players[t.managerId]?.name || ''}</div>` : ''}</th>`)}</tr>
      ${Array.from({ length: maxRound }, (_, i) => i + 1).map(rd => html`<tr><td class="muted">${rd}</td>${teams.map(t => {
        const ks = s.draft.picks.filter(k => k.teamId === t.id && Number(k.round) === rd);
        return html`<td>${ks.map(k => { const p = s.players[k.playerId]; return html`<div class="row gap4"><${Photo} p=${p} size=${20} /><span>${p?.name}</span>${k.label && html`<span class="muted">${k.label}</span>`}${k.cost ? html`<span class="muted">${k.cost}P</span>` : ''}<button class="btn ghost sm" title="지명 취소" onClick=${() => update(x => { x.draft.picks = x.draft.picks.filter(z => z.id !== k.id); })}>✕</button></div>`; })}</td>`;
      })}</tr>`)}
      ${r.useBudget && html`<tr><td class="muted">잔여</td>${teams.map(t => html`<td>${r.budget - s.draft.picks.filter(k => k.teamId === t.id).reduce((a, k) => a + (k.cost || 0), 0)}P</td>`)}</tr>`}
    </table></div>`}
  </div>`;
}

// 내 팀 구상: 지금 지명된 선수 + 관심 선수로 포지션이 채워지는지
function MyPlan() {
  const s = useStore();
  const my = teamById(s, s.myTeam);
  if (!my) return html`<${Empty}>위쪽 "⭐ 내 팀"을 먼저 골라 주세요 (드래프트 보드 탭에서 팀 추가)<//>`;
  const mine = [my.managerId, ...s.draft.picks.filter(k => k.teamId === my.id).map(k => k.playerId)].filter(Boolean).map(id => s.players[id]).filter(Boolean);
  const favs = Object.values(s.players).filter(p => p.favorite && !pickOf(s, p.id) && p.id !== my.managerId);
  const cover = (list, pos) => list.filter(p => expandPos(p.pos).includes(pos));
  const pitchers = mine.filter(p => statsOf(p).pit || expandPos(p.pos).includes('P'));
  return html`<div class="grid2">
    <${Card} title=${'내 팀 지금까지 (' + mine.length + '명)'}>
      <div class="plist">${mine.map(p => html`<div class="pi"><${Photo} p=${p} size=${28} /><div class="grow"><b>${p.name}</b> ${(p.pos || []).map(x => html`<${Pos} p=${x} />`)}<div><${IntelMini} player=${p} /></div></div></div>`)}</div>
      <div class="small mt6">투수 자원 <b>${pitchers.length}</b>명 <span class="muted">(보통 선발 3~4명 운영)</span></div>
    <//>
    <${Card} title="포지션별 채워짐 (확보 / 관심)">
      <table class="tbl small"><tr><th>포지션</th><th>확보</th><th>관심 후보</th></tr>
      ${POSITIONS.filter(x => x !== 'DH').map(pos => { const a = cover(mine, pos), b = cover(favs, pos); return html`<tr>
        <td><${Pos} p=${pos} /></td><td class=${a.length ? '' : 'bad'}>${a.length ? a.map(p => p.name).join(', ') : '없음'}</td><td class="muted">${b.map(p => p.name).join(', ')}</td></tr>`; })}
      </table>
    <//>
  </div>`;
}

export function ImportButtons() {
  const s = useStore();
  const fromHelper = async (file) => {
    try {
      const obj = await readFileJSON(file);
      const res = importDraftHelper(obj);
      alert(`드래프트 헬퍼에서 선수 ${res.players}명, 팀 ${res.teams}개, 지명 ${res.picks}건을 가져왔어요.`);
    } catch (e) { alert('가져오기 실패: ' + e.message); }
  };
  const fromAnalyzer = () => {
    const names = allAnalyzerNames();
    if (!names.length) { alert('분석기 기록이 아직 없어요'); return; }
    if (!confirm(`분석기 기록에 있는 ${names.length}명을 선수 풀에 넣을까요? (이미 있는 이름은 건너뜀)`)) return;
    const ids = addPlayersByNames(names); alert(ids.length + '명 추가');
  };
  const paste = () => {
    const t = prompt('선수 이름을 쉼표나 줄바꿈으로 구분해서 붙여넣어 주세요'); if (!t) return;
    const ids = addPlayersByNames(t.split(/[,\n]/)); alert(ids.length + '명 추가');
  };
  return html`<${FileButton} label="📥 드래프트 헬퍼 JSON 가져오기" onFile=${fromHelper} />
    <button class="btn" onClick=${paste}>📝 이름 붙여넣기</button>
    <button class="btn" onClick=${fromAnalyzer}>📊 분석기 기록 선수 전부 추가</button>`;
}

// 드래프트 헬퍼(wbd-draft-v3 / 시뮬레이터 wbd-sim-v4h) 내보내기 JSON → 선수 풀 + 팀 + 지명
export function importDraftHelper(obj) {
  const src = obj.state || obj;
  if (!Array.isArray(src.players)) throw new Error('players 목록이 없어요');
  const s = getState();
  const byName = {}; Object.values(s.players).forEach(p => { byName[p.name.toLowerCase()] = p.id; });
  const idMap = {}; let np = 0, nt = 0, nk = 0;
  update(x => {
    src.players.forEach(hp => {
      if (!hp.name) return;
      const pos = [...(hp.positions || []), ...(hp.subPositions || [])].filter((v, i, a) => a.indexOf(v) === i);
      let id = byName[hp.name.toLowerCase()];
      if (id) {
        const cur = x.players[id];
        Object.assign(cur, { index: cur.index || hp.index || '', region: cur.region || hp.region || '', pos: cur.pos.length ? cur.pos : pos, intro: cur.intro || hp.intro || '', section: hp.section || cur.section || '' });
        if (!cur.rating && hp.rating) cur.rating = Math.min(5, hp.rating);
        if (!cur.memo && hp.memo) cur.memo = hp.memo;
        if (hp.favorite) cur.favorite = true;
      } else {
        const p = newPlayer({ name: hp.name, index: hp.index, region: hp.region, pos, intro: hp.intro, rating: Math.min(5, hp.rating || 0), memo: hp.memo, tags: hp.tags, favorite: hp.favorite });
        p.section = hp.section || '';
        x.players[p.id] = p; id = p.id; np++;
      }
      idMap[hp.id] = id; byName[hp.name.toLowerCase()] = id;
    });
    (src.managers || []).forEach(m => {
      if (!m.name) return;
      let t = x.teams.find(t => t.name === m.name || x.players[t.managerId]?.name === m.name);
      if (!t) {
        let mid = byName[m.name.toLowerCase()];
        if (!mid) { const p = newPlayer({ name: m.name, index: m.index }); x.players[p.id] = p; mid = p.id; byName[m.name.toLowerCase()] = mid; }
        t = { id: uid('t'), name: m.name, short: '', color: ['#3b82f6', '#ef4444', '#22c55e', '#f59e0b', '#a855f7', '#06b6d4', '#ec4899', '#84cc16', '#f97316'][x.teams.length % 9], managerId: mid, roster: [mid] };
        x.teams.push(t); nt++;
      }
      (m.picks || []).forEach((k, i) => {
        const pid = idMap[k.playerId] || byName[String(k.playerName || '').toLowerCase()];
        if (!pid || x.draft.picks.some(z => z.playerId === pid)) return;
        // 헬퍼의 라운드는 'S1-1' 같은 섹션 이름이라 지명 순서로 바꾸고, 원래 이름은 label에 남긴다
        x.draft.picks.push({ id: uid('k'), teamId: t.id, playerId: pid, round: i + 1, label: String(k.round ?? ''), cost: k.cost || 0, at: Date.now() }); nk++;
      });
    });
  });
  return { players: np, teams: nt, picks: nk };
}

function Rules() {
  const s = useStore();
  const r = rulesOf(s);
  const R = (k, v) => update(x => { x.draft.rules = { ...rulesOf(x), [k]: v }; });
  return html`<div class="grid2">
    <${Card} title="드래프트 규칙 (시즌마다 바뀌는 부분)">
      <div class="small muted" style="margin-bottom:8px">섹션제·입찰 같은 세부 규칙은 다음 시즌 규칙이 나오면 이 부분에 붙일 예정이에요. 지금은 지명 기록에 필요한 것만 있어요.</div>
      <label class="field"><span>팀당 지명 인원 (감독 제외)</span><input class="input" type="number" value=${r.rosterSize} onInput=${e => R('rosterSize', Number(e.target.value) || 0)} /></label>
      <label class="row gap6 small"><input type="checkbox" checked=${r.useBudget} onChange=${e => R('useBudget', e.target.checked)} /> 포인트(입찰) 사용</label>
      ${r.useBudget && html`<label class="field mt6"><span>팀당 시작 포인트</span><input class="input" type="number" value=${r.budget} onInput=${e => R('budget', Number(e.target.value) || 0)} /></label>`}
      <label class="field mt6"><span>규칙 메모</span><textarea class="input w100" rows="6" value=${r.note} onInput=${e => R('note', e.target.value)} placeholder="예: 1라운드 밀봉 입찰, 2라운드 순서 입찰…" /></label>
    <//>
    <${Card} title="명단 가져오기">
      <div class="row gap6 wrap"><${ImportButtons} /></div>
      <div class="small muted mt6">드래프트 헬퍼의 "JSON 내보내기" 파일을 넣으면 선수(인덱스·포지션·자기소개·별점·메모)와 감독별 지명이 같이 들어와요.</div>
      <div class="row gap6 mt12"><button class="btn danger sm" onClick=${() => { if (confirm('지명 기록을 전부 지울까요? (선수와 팀은 남아요)')) update(x => { x.draft.picks = []; }); }}>지명 기록 비우기</button></div>
    <//>
  </div>`;
}
