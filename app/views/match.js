// 경기 화면: 위에 시즌 일정 줄, 아래에 고른 경기의 작전판.
// 상대 공략 · 우리 투수(남은 투구수) · 라인업 · 메모가 전부 한 경기 안에 있다.
import { html, useState, useEffect, useRef } from '../../vendor/htm-preact.mjs';
import { useStore, update, uid, teamById, standings, today, hasScore, isDone } from '../store.js';
import { statsOf } from '../data.js';
import { gamesOf, nextGame, resultFor, RES_KR, scoreText, roundName, roundIdOf, oppOf, record, recText, readiness, pitcherCandidates, leftBeforeGame, pitcherOutlook, lineupForGame, battingOrder, posOfPlayer, lineupText, newLineup, isRegular } from '../logic.js';
import { Card, Empty, Photo, Modal, go, fmt1 } from '../ui.js';
import { PlayerIntel, TeamSummary, PlayerIntelOne } from '../intel.js';
import { teamProfile } from '../teamintel.js';
import { LineupBoard } from './board.js';

export function Match({ arg }) {
  const s = useStore();
  const my = teamById(s, s.myTeam);
  const games = my ? gamesOf(s, my.id) : [];
  const [gid, setGid] = useState(arg && games.some(g => g.id === arg) ? arg : '');
  const [adding, setAdding] = useState(false);
  useEffect(() => { if (arg && games.some(g => g.id === arg)) setGid(arg); }, [arg]);
  if (!my) return html`<${Empty}>화면 위에서 <b>⭐ 내 팀</b>을 고르면 경기별 작전판이 열려요. 팀이 아직 없으면 <a class="link" href="#/league">리그</a>나 <a class="link" href="#/draft">드래프트</a>에서 먼저 만들어 주세요.<//>`;
  const g = games.find(x => x.id === gid) || nextGame(s, my.id) || games[games.length - 1];
  return html`<div>
    <${Strip} s=${s} my=${my} games=${games} cur=${g} onPick=${id => { setGid(id); go('match', id); }} onAdd=${() => setAdding(true)} />
    ${g ? html`<${Board} s=${s} my=${my} g=${g} key=${g.id} />`
      : html`<${Empty}>아직 경기가 없어요. <button class="btn pri sm" onClick=${() => setAdding(true)}>+ 경기 추가</button> 하거나, 위쪽 <b>🔄 기록 동기화</b>로 분석기 경기 기록을 불러오세요.<//>`}
    ${adding && html`<${AddGame} s=${s} my=${my} onClose=${() => setAdding(false)} onAdded=${id => { setAdding(false); setGid(id); }} />`}
  </div>`;
}

function Strip({ s, my, games, cur, onPick, onAdd }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.querySelector('.gchip.on')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, [cur?.id, games.length]);
  const rec = record(s, my.id);
  let lastRound = null;
  return html`<div class="strip-wrap">
    <div class="strip-h"><b>${my.name}</b> <span class="muted small">${recText(rec)} · ${games.length}경기</span><div class="grow"></div><button class="btn sm" onClick=${onAdd}>+ 경기</button></div>
    <div class="strip" ref=${ref}>
      ${games.map(g => { const opp = teamById(s, oppOf(g, my.id)); const r = resultFor(s, g, my.id); const rd = roundName(s, g) || (g.stage === 'playoff' ? '플레이오프' : ''); const showRd = rd !== lastRound; lastRound = rd; const ready = readiness(s, g); const done = isDone(s, g);
        return html`${showRd && rd && html`<div class="strip-sep">${rd}</div>`}
        <button class=${'gchip' + (cur?.id === g.id ? ' on' : '') + (done ? ' done' : '') + (!done && g.date === today(s) ? ' today' : '')} onClick=${() => onPick(g.id)}>
          <div class="d">${g.date ? g.date.slice(5).replace('-', '/') : '미정'}${g.stage === 'playoff' ? ' PO' : ''}</div>
          <div class="o" style=${`color:${opp?.color}`}>${g.home === my.id ? 'vs' : '@'} ${opp?.short || opp?.name || '?'}</div>
          ${r ? html`<div class=${'r ' + r.toLowerCase()}>${RES_KR[r]} ${scoreText(s, g, my.id)}</div>`
            : html`<div class="dots" title="선발 · 라인업 · 메모 준비 상태"><i class=${ready.starter ? 'ok' : ''}></i><i class=${ready.lineup ? 'ok' : ''}></i><i class=${ready.memo ? 'ok' : ''}></i></div>`}
        </button>`; })}
    </div>
  </div>`;
}

function AddGame({ s, my, onClose, onAdded }) {
  const others = s.teams.filter(t => t.id !== my.id);
  const [date, setDate] = useState(today(s));
  const [opp, setOpp] = useState(others[0]?.id || '');
  const [home, setHome] = useState(true);
  const [stage, setStage] = useState('regular');
  const ok = () => { if (!opp) return; const id = uid('g'); update(x => { x.games.push({ id, date, round: '', stage, home: home ? my.id : opp, away: home ? opp : my.id, hs: '', as: '', note: '', pitch: {}, plan: {} }); }); onAdded(id); };
  return html`<${Modal} title="경기 추가" onClose=${onClose}>
    ${others.length === 0 ? html`<div class="muted">상대 팀이 있어야 해요. 리그 화면에서 팀을 추가해 주세요.</div>` : html`
    <label class="field"><span>날짜</span><input class="input w100" type="date" value=${date} onInput=${e => setDate(e.target.value)} /></label>
    <label class="field"><span>상대</span><select class="input w100" value=${opp} onChange=${e => setOpp(e.target.value)}>${others.map(t => html`<option value=${t.id}>${t.name}</option>`)}</select></label>
    <div class="row gap6"><span class="seg"><button class=${home ? 'on' : ''} onClick=${() => setHome(true)}>홈(말 공격)</button><button class=${!home ? 'on' : ''} onClick=${() => setHome(false)}>원정(초 공격)</button></span>
      <span class="seg"><button class=${stage === 'regular' ? 'on' : ''} onClick=${() => setStage('regular')}>정규</button><button class=${stage === 'playoff' ? 'on' : ''} onClick=${() => setStage('playoff')}>플레이오프</button></span></div>
    <div class="row mt12"><div class="grow"></div><button class="btn pri" onClick=${ok}>추가</button></div>`}
  <//>`;
}

function Board({ s, my, g }) {
  const [detail, setDetail] = useState(null);
  const [editLu, setEditLu] = useState(false);
  const [allBat, setAllBat] = useState(false);
  const opp = teamById(s, oppOf(g, my.id));
  const G = (fn) => update(x => { const gg = x.games.find(z => z.id === g.id); gg.plan ||= {}; gg.plan.est ||= {}; fn(gg, gg.plan); });
  const plan = { est: {}, ...(g.plan || {}) };
  const done = isDone(s, g);
  const prof = opp ? teamProfile(s, opp.id) : null;
  const st = standings(s);
  const rank = (tid) => { const i = st.findIndex(r => r.tid === tid); const r = st[i]; return r && r.G ? `${i + 1}위 · ${r.W}승 ${r.L}패${r.T ? ' ' + r.T + '무' : ''}` : ''; };
  const h2h = gamesOf(s, my.id).filter(x => x.id !== g.id && hasScore(s, x) && oppOf(x, my.id) === opp?.id);
  const oppRecent = opp ? gamesOf(s, opp.id).filter(x => hasScore(s, x) && (!g.date || x.date < g.date)).slice(-5) : [];
  const pitchers = pitcherCandidates(s, my.id);
  const outlook = opp ? pitcherOutlook(s, opp.id, g) : [];
  const oppStarter = outlook.find(r => r.p.id === plan.oppStarter) || outlook.find(r => r.likely);
  const { lu, kind } = lineupForGame(s, g, my.id);
  const presets = s.lineups[my.id] || [];
  const rid = roundIdOf(s, g);
  const myScore = g.home === my.id ? 'hs' : 'as', opScore = g.home === my.id ? 'as' : 'hs';

  const briefing = () => {
    const L = [`■ ${g.date || ''} ${my.name} vs ${opp?.name || ''} ${roundName(s, g)}`];
    if (plan.starter) L.push(`선발: ${s.players[plan.starter]?.name}${plan.est[plan.starter] ? ` (예상 ${plan.est[plan.starter]}구)` : ''}`);
    const rel = Object.entries(plan.est).filter(([id, n]) => n && id !== plan.starter).map(([id, n]) => `${s.players[id]?.name} ${n}구`);
    if (rel.length) L.push('이어 던질 투수: ' + rel.join(', '));
    if (lu) L.push('', lineupText(s, my, lu));
    if (oppStarter) { L.push('', `상대 예상 선발: ${oppStarter.p.name}${oppStarter.left != null ? ` (남은 투구수 ${oppStarter.left})` : ''}`); const a = oppStarter.pit?.scout?.attack; if (a?.summary) L.push('· ' + a.summary); (a?.items || []).slice(0, 2).forEach(w => L.push(`· ${w.title}: ${w.how}`)); }
    if (prof?.bats.length) { L.push('', '상대 주요 타자'); prof.bats.slice(0, 5).forEach(r => { const a = r.bat.scout?.attack; L.push(`· ${r.p.name}: ${a?.summary || (r.bat.weakness || [])[0] || '-'}`); }); }
    if (plan.memo) L.push('', '작전 메모', plan.memo);
    navigator.clipboard?.writeText(L.join('\n')).then(() => alert('브리핑을 복사했어요. 디스코드에 붙여넣으면 돼요.'));
  };
  const setLu = (fn) => G((gg, pl) => { if (!pl.lineup) pl.lineup = structuredClone(lu || newLineup('이 경기 라인업')); fn(pl.lineup); });

  return html`<div>
    <div class="card hero">
      <div class="row gap12 wrap" style="justify-content:center;align-items:center">
        <div class="side-t"><div class="tn" style=${`color:${my.color}`}>⭐ ${my.name}</div><div class="small muted">${rank(my.id)}</div></div>
        <div class="row gap6">
          <input class="score" inputmode="numeric" placeholder="-" value=${hasScore(s, g) || !s.meta?.debugDate ? g[myScore] : ''} onInput=${e => G(gg => { gg[myScore] = e.target.value; gg.manualScore = true; })} />
          <span class="muted b">:</span>
          <input class="score" inputmode="numeric" placeholder="-" value=${hasScore(s, g) || !s.meta?.debugDate ? g[opScore] : ''} onInput=${e => G(gg => { gg[opScore] = e.target.value; gg.manualScore = true; })} />
        </div>
        <div class="side-t"><div class="tn" style=${`color:${opp?.color}`}><a href=${'#/league/' + (opp?.id || '')}>${opp?.name}</a></div><div class="small muted">${rank(opp?.id)}</div></div>
      </div>
      <div class="row gap6 wrap mt6" style="justify-content:center">
        <input type="date" class="input sm" value=${g.date} onInput=${e => G(gg => { gg.date = e.target.value; })} />
        <select class="input sm" value=${g.round || ''} onChange=${e => G(gg => { gg.round = e.target.value; })}><option value="">${roundName(s, g) && !g.round ? '자동: ' + roundName(s, g) : '라운드 자동'}</option>${s.season.rounds.map(r => html`<option value=${r.id}>${r.name}</option>`)}</select>
        <select class="input sm" value=${g.stage || 'regular'} onChange=${e => G(gg => { gg.stage = e.target.value; })}><option value="regular">정규</option><option value="playoff">플레이오프</option></select>
        <span class="pill">${g.home === my.id ? '홈' : '원정'}</span>
        ${g.auto && !g.manualScore && hasScore(s, g) && html`<span class="pill" title="분석기 경기 기록에서 자동으로 채운 결과">자동 기록</span>`}
        ${h2h.length > 0 && html`<span class="pill">맞대결 ${h2h.map(x => RES_KR[resultFor(s, x, my.id)]).join(' ')}</span>`}
        <button class="btn sm" onClick=${briefing}>📋 브리핑 복사</button>
        <button class="btn sm ghost danger" onClick=${() => { if (confirm('이 경기를 지울까요?')) update(x => { x.games = x.games.filter(z => z.id !== g.id); }); }}>삭제</button>
      </div>
    </div>

    ${done && html`<${Card} title="경기 결과 · 실제 투구수">
      <div class="two">${[my, opp].filter(Boolean).map(t => html`<div><div class="small b" style=${`color:${t.color}`}>${t.name}</div>
        ${t.roster.filter(id => g.pitch?.[id]).map(id => html`<div class="row gap6 small"><span class="grow">${s.players[id]?.name}</span><b>${g.pitch[id]}구</b></div>`)}
        ${!t.roster.some(id => g.pitch?.[id]) && html`<div class="small muted">투구수 기록 없음 (기록 동기화 또는 우리 팀 → 투수 운용에서 입력)</div>`}</div>`)}</div>
      <textarea class="input w100 mt6" rows="2" placeholder="경기 복기 (잘된 점, 다음에 바꿀 점)" value=${g.note || ''} onInput=${e => G(gg => { gg.note = e.target.value; })} />
    <//>`}

    <div class="cols2">
      <div>
        <div class="col-h">우리</div>
        <${Card} title="투수 계획" right=${html`<a class="link small" href="#/team/pitch">투수 운용 전체</a>`}>
          ${done && html`<div class="small muted" style="margin-bottom:6px">끝난 경기예요. 아래는 경기 전에 세운 계획이에요.</div>`}
          ${pitchers.length === 0 && html`<div class="small muted">투수 자원이 없어요. 우리 팀 화면에서 선수 포지션에 P를 넣어 주세요.</div>`}
          ${pitchers.map(p => { const est = plan.est[p.id] || ''; const isS = plan.starter === p.id; const pit = statsOf(p).pit; const left = leftBeforeGame(s, my.id, g, p.id); return html`<div class="prow">
            <button class=${'star' + (isS ? ' on' : '')} title="선발로 지정" onClick=${() => G((gg, pl) => { pl.starter = isS ? '' : p.id; })}>${isS ? '★' : '☆'}</button>
            <${Photo} p=${p} size=${28} />
            <div class="grow"><b>${p.name}</b>${isS ? html` <span class="pill acc">선발</span>` : ''}
              <div class="small muted">${pit ? `ERA ${fmt1(pit.line?.ERA)} · ` : ''}남은 투구수 <b class=${left == null ? '' : left < 30 ? 'bad' : left < 60 ? 'warn' : 'good'}>${left == null ? (isRegular(g) ? '?' : '별도') : left}</b>${left != null && Number(est) > left ? html` <b class="bad">한도 초과</b>` : ''}</div></div>
            <input class="input sm num-in" inputmode="numeric" placeholder="예상" value=${est} onChange=${e => G((gg, pl) => { const n = parseInt(e.target.value, 10); if (n > 0) pl.est[p.id] = n; else delete pl.est[p.id]; })} /><span class="small muted">구</span>
          </div>`; })}
          ${!rid && isRegular(g) && html`<div class="small warn">라운드를 알 수 없어 남은 투구수를 계산하지 못했어요. 날짜를 넣거나 설정에서 라운드 기간을 정해 주세요.</div>`}
        <//>
        <${Card} title="라인업" right=${html`<div class="row gap4">
            ${presets.length > 0 && !plan.lineup && html`<select class="input sm" value=${lu?.id || ''} onChange=${e => G((gg, pl) => { pl.lineupId = e.target.value; })}>${presets.map(l => html`<option value=${l.id}>${l.name}</option>`)}</select>`}
            ${plan.lineup && html`<span class="pill acc">이 경기 전용</span><button class="btn sm ghost" onClick=${() => { if (confirm('이 경기 전용 라인업을 지우고 기본 라인업으로 돌아갈까요?')) { G((gg, pl) => { delete pl.lineup; }); setEditLu(false); } }}>되돌리기</button>`}
            <button class="btn sm" onClick=${() => setEditLu(!editLu)}>${editLu ? '접기' : '이 경기만 바꾸기'}</button></div>`}>
          ${!lu && !editLu && html`<div class="small muted">아직 라인업이 없어요. <a class="link" href="#/team/board">우리 팀 → 배치판</a>에서 기본 라인업을 만들거나, "이 경기만 바꾸기"로 바로 짜도 돼요.</div>`}
          ${editLu ? html`<${LineupBoard} team=${my} lu=${plan.lineup || lu || newLineup()} onChange=${setLu} />`
            : lu && html`<ol class="order two-col">${battingOrder(lu).map((id, i) => html`<li><span class="num-badge">${i + 1}</span><span class="pill">${posOfPlayer(lu, id)}</span><b class="grow">${s.players[id]?.name}</b></li>`)}</ol>
              ${lu.field?.P && lu.field?.DH && html`<div class="small muted">투수 ${s.players[lu.field.P]?.name}</div>`}`}
        <//>
        <${Card} title="작전 메모">
          <textarea class="input w100" rows="5" placeholder="투수 교체 타이밍, 수비 시프트, 번트·도루, 주의할 타자…" value=${plan.memo || ''} onInput=${e => G((gg, pl) => { pl.memo = e.target.value; })} />
        <//>
      </div>
      <div>
        <div class="col-h">상대 · ${opp?.name || ''}</div>
        <${Card} title="한눈에" right=${html`<a class="link small" href=${'#/league/' + (opp?.id || '')}>팀 전체 보기</a>`}>
          ${prof && html`<${TeamSummary} prof=${prof} />`}
          ${oppRecent.length > 0 && html`<div class="small mt6">최근 ${oppRecent.length}경기: ${oppRecent.map(x => html`<span class=${'pill ' + resultFor(s, x, opp.id).toLowerCase()}>${RES_KR[resultFor(s, x, opp.id)]}</span> `)}</div>`}
          <textarea class="input w100 mt6" rows="2" placeholder=${(opp?.name || '') + ' 팀 메모 (성향, 주의할 점)'} value=${s.oppNotes[opp?.id] || ''} onInput=${e => update(x => { x.oppNotes[opp.id] = e.target.value; })} />
        <//>
        <${Card} title="상대 투수 · 누가 나올까">
          ${outlook.length === 0 ? html`<div class="small muted">상대 투수 정보가 없어요</div>` : html`
          <div class="scroll-x"><table class="tbl small"><tr><th>투수</th><th class="num">남은 투구수</th><th class="num">선발</th><th>마지막 등판</th><th></th></tr>
            ${outlook.slice(0, 7).map(r => html`<tr class=${plan.oppStarter === r.p.id ? 'me' : ''}>
              <td><a onClick=${() => setDetail(r.p)} style="cursor:pointer"><b>${r.p.name}</b></a> ${r.likely && !plan.oppStarter && html`<span class="pill acc">예상 선발</span>`}<div class="muted">${r.pit ? `ERA ${fmt1(r.pit.line?.ERA)} · ${r.pit.scout?.arch || ''}` : '기록 없음'}</div></td>
              <td class="num"><b class=${r.left == null ? '' : r.left < 40 ? 'bad' : r.left < 80 ? 'warn' : 'good'}>${r.left ?? '-'}</b></td>
              <td class="num">${r.starts}/${r.outings}</td>
              <td>${r.last ? `${r.last.date?.slice(5)} · ${r.last.n}구${r.rest != null ? ` · ${r.rest}일 전` : ''}` : '-'}</td>
              <td><button class=${'star' + (plan.oppStarter === r.p.id ? ' on' : '')} title="예상 선발로 지정" onClick=${() => G((gg, pl) => { pl.oppStarter = plan.oppStarter === r.p.id ? '' : r.p.id; })}>${plan.oppStarter === r.p.id ? '★' : '☆'}</button></td></tr>`)}
          </table></div>
          <div class="small muted mt4">남은 투구수와 등판 기록은 경기 기록 기준이에요. "예상 선발"은 선발 횟수, 남은 투구수, 쉰 날로 추정한 값이라 참고만 해 주세요.</div>
          ${oppStarter && html`<div class="intel-side mt6"><div class="small b" style="margin-bottom:4px">${plan.oppStarter ? '예상 선발' : '추정 선발'} 공략</div><${PlayerIntelOne} player=${oppStarter.p} side="pit" max=${2} /></div>`}`}
        <//>
        <${Card} title="상대 타선 · 이렇게 잡는다" right=${prof && prof.bats.length > 5 && html`<button class="btn sm" onClick=${() => setAllBat(!allBat)}>${allBat ? '주요 5명만' : `전원 ${prof.bats.length}명`}</button>`}>
          ${(!prof || prof.bats.length === 0) && html`<div class="small muted">상대 타자 기록이 없어요</div>`}
          ${prof && (allBat ? prof.bats : prof.bats.slice(0, 5)).map(r => html`<div class="intel-side" style="margin-bottom:6px;cursor:pointer" onClick=${() => setDetail(r.p)}><${PlayerIntelOne} player=${r.p} side="bat" max=${2} /></div>`)}
        <//>
      </div>
    </div>
    ${detail && html`<${Modal} wide title=${detail.name} onClose=${() => setDetail(null)}><${PlayerIntel} player=${s.players[detail.id]} detail /><//>`}
  </div>`;
}
