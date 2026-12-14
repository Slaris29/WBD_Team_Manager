// 작전실: 한 경기를 골라 상대 강약점 · 내 선발/투구수 · 라인업 · 메모를 한 화면에서 짠다
import { html, useState } from '../../vendor/htm-preact.mjs';
import { useStore, update, teamById, standings } from '../store.js';
import { statsOf } from '../data.js';
import { Card, Empty, Photo, Modal, go } from '../ui.js';
import { PlayerIntel } from '../intel.js';
import { teamProfile } from '../teamintel.js';
import { TeamSummary, PlayerIntelOne } from './scout.js';
import { hasScore, resultFor, roundName } from './schedule.js';
import { pitcherCandidates, leftBeforeGame, roundIdOf, isDone } from './rotation.js';
import { battingOrder, posOfPlayer, lineupText } from './lineup.js';

export function myGames(s) {
  return s.games.filter(g => s.myTeam && (g.home === s.myTeam || g.away === s.myTeam)).sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
}
export function nextGame(s) {
  const today = new Date().toISOString().slice(0, 10);
  const list = myGames(s);
  return list.find(g => !hasScore(g) && (!g.date || g.date >= today)) || list.find(g => !hasScore(g)) || null;
}

export function Plan({ arg }) {
  const s = useStore();
  const games = myGames(s);
  const [gid, setGid] = useState(arg && games.some(g => g.id === arg) ? arg : nextGame(s)?.id || games[0]?.id || '');
  const [detail, setDetail] = useState(null);
  const [showAllBat, setShowAllBat] = useState(false);
  const my = teamById(s, s.myTeam);
  if (!my) return html`<div><h2>작전실</h2><${Empty}>위쪽에서 "⭐ 내 팀"을 먼저 골라 주세요<//></div>`;
  const g = games.find(x => x.id === gid);
  if (!g) return html`<div><h2>작전실</h2><${Empty}>내 팀 경기가 아직 없어요. <a class="link" href="#/schedule">일정 탭</a>에서 경기를 넣으면 경기별 작전을 짤 수 있어요.<//></div>`;
  const opp = teamById(s, g.home === my.id ? g.away : g.home);
  const P = (fn) => update(x => { const gg = x.games.find(z => z.id === g.id); gg.plan ||= {}; gg.plan.est ||= {}; fn(gg.plan, gg); });
  const plan = { est: {}, ...(g.plan || {}) };
  const prof = opp ? teamProfile(s, opp.id) : null;
  const rid = roundIdOf(s, g);
  const pitchers = pitcherCandidates(s, my.id);
  const h2h = games.filter(x => x.id !== g.id && hasScore(x) && (x.home === opp?.id || x.away === opp?.id));
  const rank = (tid) => { const st = standings(s); const i = st.findIndex(r => r.tid === tid); const r = st[i]; return r && r.G ? `${i + 1}위 ${r.W}승 ${r.L}패${r.T ? ' ' + r.T + '무' : ''}` : ''; };
  const lus = s.lineups[my.id] || [];
  const lu = lus.find(l => l.id === plan.lineupId) || lus[0];
  const oppPit = prof?.pits || [];
  const oppStarter = oppPit.find(r => r.p.id === plan.oppStarter);
  const oppBats = prof ? (showAllBat ? prof.bats : prof.bats.slice(0, 5)) : [];

  const briefing = () => {
    const L = [`■ ${g.date || ''} ${my.name} vs ${opp?.name || ''} ${roundName(s, g)}`];
    if (plan.starter) L.push(`선발: ${s.players[plan.starter]?.name}${plan.est[plan.starter] ? ` (예상 ${plan.est[plan.starter]}구)` : ''}`);
    const rel = Object.entries(plan.est).filter(([id, n]) => n && id !== plan.starter).map(([id, n]) => `${s.players[id]?.name} ${n}구`);
    if (rel.length) L.push('이어 던질 투수: ' + rel.join(', '));
    if (lu) L.push('', lineupText(s, my, lu));
    if (oppStarter) { L.push('', `상대 예상 선발: ${oppStarter.p.name}`); const a = oppStarter.pit.scout?.attack; if (a?.summary) L.push('· ' + a.summary); (a?.items || []).slice(0, 2).forEach(w => L.push(`· ${w.title}: ${w.how}`)); }
    if (prof?.bats.length) { L.push('', '상대 주요 타자'); prof.bats.slice(0, 5).forEach(r => { const a = r.bat.scout?.attack; L.push(`· ${r.p.name}: ${a?.summary || (r.bat.weakness || [])[0] || '-'}`); }); }
    if (plan.memo) L.push('', '작전 메모', plan.memo);
    navigator.clipboard?.writeText(L.join('\n')).then(() => alert('브리핑을 복사했어요. 디스코드에 붙여넣으면 돼요.'));
  };

  return html`<div>
    <h2>작전실</h2>
    <div class="row gap6 wrap" style="margin-bottom:12px">
      <select class="input" value=${g.id} onChange=${e => setGid(e.target.value)} style="max-width:100%">
        ${games.map(x => { const o = teamById(s, x.home === my.id ? x.away : x.home); const r = resultFor(x, my.id); return html`<option value=${x.id}>${x.date || '날짜 미정'} vs ${o?.name}${x.stage === 'playoff' ? ' (PO)' : ''}${r ? ` · ${r === 'W' ? '승' : r === 'L' ? '패' : '무'} ${x.home === my.id ? x.hs + ':' + x.as : x.as + ':' + x.hs}` : ''}</option>`; })}
      </select>
      <button class="btn" onClick=${briefing}>📋 브리핑 복사 (팀원 공유용)</button>
    </div>

    <${Card}>
      <div class="row gap12 wrap" style="justify-content:center">
        <div style="text-align:center"><div class="b" style=${`font-size:17px;color:${my.color}`}>⭐ ${my.name}</div><div class="small muted">${rank(my.id)}</div></div>
        <div class="vs">${hasScore(g) ? (g.home === my.id ? `${g.hs} : ${g.as}` : `${g.as} : ${g.hs}`) : 'VS'}</div>
        <div style="text-align:center"><div class="b" style=${`font-size:17px;color:${opp?.color}`}>${opp?.name}</div><div class="small muted">${rank(opp?.id)}</div></div>
      </div>
      <div class="small muted" style="text-align:center">${g.date || '날짜 미정'} · ${roundName(s, g) || '라운드 미정'}${g.stage === 'playoff' ? ' · 플레이오프' : ''}${h2h.length ? ' · 이번 시즌 맞대결 ' + h2h.map(x => { const r = resultFor(x, my.id); return (r === 'W' ? '승' : r === 'L' ? '패' : '무'); }).join(' ') : ''}</div>
    <//>

    <div class="cols2">
      <div>
        <${Card} title="① 우리 투수 계획" right=${html`<a class="link small" href="#/rotation">로테이션 전체 보기</a>`}>
          ${isDone(g) && html`<div class="small warn" style="margin-bottom:6px">이미 끝난 경기예요. 아래는 경기 전 계획이에요.</div>`}
          ${pitchers.length === 0 && html`<div class="small muted">투수 자원이 없어요 (선수 포지션에 P 추가)</div>`}
          ${pitchers.map(p => { const est = plan.est[p.id] || ''; const isS = plan.starter === p.id; const st = statsOf(p).pit; const leftNow = leftBeforeGame(s, my.id, g, p.id); return html`<div class="row gap6" style="margin-bottom:6px">
            <button class="btn sm ghost" style=${`padding:0 4px;font-size:16px;${isS ? 'color:var(--acc)' : ''}`} title="선발" onClick=${() => P(pl => { pl.starter = isS ? '' : p.id; })}>${isS ? '★' : '☆'}</button>
            <${Photo} p=${p} size=${26} />
            <div class="grow"><b>${p.name}</b>${isS ? html` <span class="pill" style="color:var(--acc)">선발</span>` : ''}<div class="small muted">${st ? `ERA ${st.line?.ERA ?? '-'}` : ''} · 이 경기 전 남은 투구수 <b style=${`color:${leftNow == null ? 'var(--mu)' : leftNow < 30 ? 'var(--bad)' : leftNow < 60 ? 'var(--warn)' : 'var(--good)'}`}>${leftNow == null ? (g.stage === 'playoff' ? '제한 별도' : '?') : leftNow}</b>${leftNow != null && Number(est) > leftNow ? html` <span class="bad">한도 초과!</span>` : ''}</div></div>
            <input class="input sm" inputmode="numeric" style="width:58px;text-align:right" placeholder="예상" value=${est} onChange=${e => P(pl => { const n = parseInt(e.target.value, 10); if (n > 0) pl.est[p.id] = n; else delete pl.est[p.id]; })} /><span class="small muted">구</span>
          </div>`; })}
          ${!rid && g.stage !== 'playoff' && html`<div class="small warn">이 경기의 라운드가 정해지지 않아 남은 투구수를 계산할 수 없어요 (일정 탭에서 날짜·라운드 입력).</div>`}
        <//>
        <${Card} title="② 우리 라인업" right=${html`<a class="link small" href=${'#/lineup/' + my.id}>라인업 편집</a>`}>
          ${lus.length === 0 ? html`<div class="small muted">라인업·뎁스 탭에서 라인업을 먼저 만들어 주세요.</div>` : html`
          <select class="input w100" value=${lu?.id || ''} onChange=${e => P(pl => { pl.lineupId = e.target.value; })}>${lus.map(l => html`<option value=${l.id}>${l.name}</option>`)}</select>
          <ol class="order mt6">${battingOrder(lu).map((id, i) => html`<li><span class="num-badge">${i + 1}</span><span class="pill">${posOfPlayer(lu, id)}</span><b>${s.players[id]?.name}</b></li>`)}</ol>
          ${lu?.memo && html`<div class="small muted">${lu.memo}</div>`}`}
        <//>
        <${Card} title="④ 작전 메모">
          <textarea class="input w100" rows="6" placeholder="이 경기 작전: 투수 교체 타이밍, 수비 시프트, 번트·도루, 주의할 타자…" value=${plan.memo || ''} onInput=${e => P(pl => { pl.memo = e.target.value; })} />
        <//>
      </div>
      <div>
        <${Card} title=${'③ 상대 분석 · ' + (opp?.name || '')} right=${html`<a class="link small" href=${'#/scout/' + (opp?.id || '')}>전체 보기</a>`}>
          ${prof && html`<${TeamSummary} prof=${prof} />`}
          ${opp && s.oppNotes[opp.id] && html`<div class="memo-box small mt6" style="white-space:pre-wrap">${s.oppNotes[opp.id]}</div>`}
        <//>
        <${Card} title="상대 투수 (우리 타자가 노릴 것)">
          ${oppPit.length === 0 && html`<div class="small muted">상대 투수 기록이 없어요</div>`}
          ${oppPit.length > 0 && html`<label class="field"><span>상대 예상 선발</span><select class="input w100" value=${plan.oppStarter || ''} onChange=${e => P(pl => { pl.oppStarter = e.target.value; })}><option value="">— 모름 —</option>${oppPit.map(r => html`<option value=${r.p.id}>${r.p.name} (${r.pit.line?.IPdisp ?? '-'}이닝 · ERA ${r.pit.line?.ERA ?? '-'})</option>`)}</select></label>`}
          ${(oppStarter ? [oppStarter] : oppPit.slice(0, 2)).map(r => html`<div class="intel-side" style="margin-bottom:6px;cursor:pointer" onClick=${() => setDetail(r.p)}><${PlayerIntelOne} player=${r.p} side="pit" max=${2} /></div>`)}
        <//>
        <${Card} title="상대 타선 (우리 투수가 공략할 것)" right=${prof && prof.bats.length > 5 && html`<button class="btn sm" onClick=${() => setShowAllBat(!showAllBat)}>${showAllBat ? '주요 5명만' : `전원 (${prof.bats.length})`}</button>`}>
          ${oppBats.length === 0 && html`<div class="small muted">상대 타자 기록이 없어요</div>`}
          ${oppBats.map(r => html`<div class="intel-side" style="margin-bottom:6px;cursor:pointer" onClick=${() => setDetail(r.p)}><${PlayerIntelOne} player=${r.p} side="bat" max=${2} /></div>`)}
        <//>
      </div>
    </div>
    ${detail && html`<${Modal} wide title=${detail.name} onClose=${() => setDetail(null)}><${PlayerIntel} player=${s.players[detail.id]} detail /><//>`}
  </div>`;
}
