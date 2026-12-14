import { html } from '../../vendor/htm-preact.mjs';
import { useStore, teamById, standings, roundOfDate, replaceState } from '../store.js';
import { useAnalytics } from '../data.js';
import { Card, Photo, go } from '../ui.js';
import { nextGame, myGames } from './plan.js';
import { hasScore, resultFor, roundName } from './schedule.js';
import { pitcherCandidates, roundBudget, roundIdOf } from './rotation.js';

export async function loadSample() {
  const r = await fetch('data/sample.json', { cache: 'no-cache' });
  if (!r.ok) { alert('예시 데이터를 못 불러왔어요'); return; }
  replaceState(await r.json());
}

export function Home() {
  const s = useStore();
  const an = useAnalytics();
  const my = teamById(s, s.myTeam);
  const nPlayers = Object.keys(s.players).length;
  const steps = [
    [nPlayers > 0, '선수 명단 넣기', '드래프트 탭에서 명단 가져오기 (드래프트 헬퍼 JSON, 이름 붙여넣기, 분석기 선수)', 'draft'],
    [s.teams.length > 1, '팀 만들기', '드래프트 보드에서 지명을 기록하고 "로스터로 확정", 또는 팀·로스터 탭에서 직접', 'draft'],
    [!!my, '내 팀 고르기', '화면 위 "⭐ 내 팀"', 'teams'],
    [s.season.rounds.some(r => r.start && r.end), '시즌 설정', '라운드 기간, 투구수 한도 (설정·데이터 탭)', 'settings'],
    [s.games.length > 0, '경기 일정 넣기', '일정·순위 탭', 'schedule'],
    [my && (s.lineups[my.id] || []).length > 0, '라인업 짜기', '라인업·뎁스 탭', 'lineup'],
  ];
  const done = steps.filter(x => x[0]).length;
  const ng = my ? nextGame(s) : null;
  const opp = ng ? teamById(s, ng.home === my.id ? ng.away : ng.home) : null;
  const today = new Date().toISOString().slice(0, 10);
  const rid = ng ? roundIdOf(s, ng) : roundOfDate(s, today)?.id || s.season.rounds[0]?.id;
  const budget = my ? roundBudget(s, my.id, rid) : {};
  const lim = Number(s.season.pitchLimit) || 0;
  const recent = my ? myGames(s).filter(hasScore).slice(-5).reverse() : [];
  const st = standings(s);

  return html`<div>
    <h2>${my ? my.name + ' 작전 현황' : 'WBD 팀 운영 센터'}</h2>
    ${done < steps.length && html`<${Card} title=${`시작하기 (${done}/${steps.length})`} right=${nPlayers === 0 && html`<button class="btn sm" onClick=${loadSample}>예시 데이터로 둘러보기</button>`}>
      ${steps.map(([ok, t, d, page]) => html`<div class="row gap8" style="padding:4px 0;cursor:pointer" onClick=${() => go(page)}>
        <span style=${`color:${ok ? 'var(--good)' : 'var(--mu)'}`}>${ok ? '✔' : '○'}</span><div><b style=${ok ? 'color:var(--mu);text-decoration:line-through' : ''}>${t}</b> <span class="small muted">${d}</span></div></div>`)}
    <//>`}
    <div class="grid2">
      <${Card} title="다음 경기" right=${ng && html`<button class="btn sm pri" onClick=${() => go('plan', ng.id)}>🧠 작전 짜기</button>`}>
        ${ng ? html`<div class="row gap12"><div class="grow">
            <div class="b" style="font-size:18px">vs <span style=${`color:${opp?.color}`}>${opp?.name}</span></div>
            <div class="small muted">${ng.date || '날짜 미정'} · ${roundName(s, ng) || '라운드 미정'}${ng.stage === 'playoff' ? ' · 플레이오프' : ''}</div>
            <div class="small mt4">선발: <b>${s.players[ng.plan?.starter]?.name || '미정'}</b> · 라인업: <b>${(s.lineups[my.id] || []).find(l => l.id === ng.plan?.lineupId)?.name || (s.lineups[my.id] || [])[0]?.name || '미정'}</b></div>
            ${ng.plan?.memo && html`<div class="small muted mt4" style="white-space:pre-wrap">${ng.plan.memo.slice(0, 140)}</div>`}
          </div><button class="btn sm" onClick=${() => go('scout', opp?.id)}>🔍 상대 분석</button></div>`
          : html`<div class="small muted">${my ? '예정된 경기가 없어요. 일정 탭에서 경기를 넣어 주세요.' : '내 팀을 고르면 다음 경기가 여기 보여요.'}</div>`}
      <//>
      <${Card} title=${'투수 남은 투구수 · ' + (s.season.rounds.find(r => r.id === rid)?.name || '')} right=${html`<a class="link small" href="#/rotation">자세히</a>`}>
        ${my ? pitcherCandidates(s, my.id).slice(0, 8).map(p => { const b = budget[p.id] || { used: 0, planned: 0, leftAfterPlan: lim }; return html`<div class="row gap8" style="margin-bottom:5px">
          <${Photo} p=${p} size=${22} /><div style="width:110px" class="small b">${p.name}</div>
          <div class="grow bar"><div style=${`width:${lim ? Math.min(100, (b.used + b.planned) / lim * 100) : 0}%;background:${b.leftAfterPlan < 0 ? 'var(--bad)' : '#3b82f6'}`}></div></div>
          <div class="small b" style=${`width:40px;text-align:right;color:${b.leftAfterPlan < lim * 0.25 ? 'var(--warn)' : 'var(--good)'}`}>${b.leftAfterPlan}</div></div>`; }) : html`<div class="small muted">내 팀을 고르면 보여요.</div>`}
        ${my && pitcherCandidates(s, my.id).length === 0 && html`<div class="small muted">투수 자원이 없어요.</div>`}
      <//>
      <${Card} title="순위" right=${html`<a class="link small" href="#/schedule">일정·순위</a>`}>
        ${st.some(r => r.G) ? html`<table class="tbl small">${st.map((r, i) => html`<tr class=${r.tid === s.myTeam ? 'me' : ''}><td>${i + 1}</td><td>${teamById(s, r.tid)?.name}</td><td class="num">${r.W}승 ${r.L}패${r.T ? ' ' + r.T + '무' : ''}</td><td class="num">${r.diff > 0 ? '+' : ''}${r.diff}</td></tr>`)}</table>`
          : html`<div class="small muted">경기 결과를 넣으면 순위가 계산돼요.</div>`}
      <//>
      <${Card} title="최근 경기">
        ${recent.length ? recent.map(g => { const o = teamById(s, g.home === my.id ? g.away : g.home); const r = resultFor(g, my.id); return html`<div class="row gap8 small" style="padding:3px 0;cursor:pointer" onClick=${() => go('plan', g.id)}>
          <span class=${'pill ' + r.toLowerCase()}>${r === 'W' ? '승' : r === 'L' ? '패' : '무'}</span><span class="muted">${g.date}</span><span class="grow">vs ${o?.name}</span><b>${g.home === my.id ? `${g.hs}:${g.as}` : `${g.as}:${g.hs}`}</b></div>`; })
          : html`<div class="small muted">아직 끝난 경기가 없어요.</div>`}
      <//>
    </div>
    <div class="small muted">선수 기록: ${an ? an.label : '불러오는 중…'} · 데이터는 이 브라우저에 자동 저장돼요. 백업·팀원 공유는 설정·데이터 탭에서.</div>
  </div>`;
}
