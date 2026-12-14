// 경기·투구수·라인업 계산 모음 (화면과 분리)
import { teamById, rosterOf, expandPos, roundOfDate, chargedPitches, today, hasScore, isDone, uid, POSITIONS, FIELD_POS } from './store.js';
import { statsOf } from './data.js';

// ---------- 경기 ----------
export const isRegular = (g) => (g.stage || 'regular') === 'regular';
export const roundIdOf = (s, g) => g.round || roundOfDate(s, g.date)?.id || '';
export const roundName = (s, g) => s.season.rounds.find(r => r.id === roundIdOf(s, g))?.name || '';
export const oppOf = (g, tid) => (g.home === tid ? g.away : g.home);
export const byDate = (a, b) => (a.date || '9999').localeCompare(b.date || '9999');
export const gamesOf = (s, tid) => s.games.filter(g => g.home === tid || g.away === tid).sort(byDate);

export function resultFor(s, g, tid) {
  if (!hasScore(s, g)) return '';
  const mine = g.home === tid ? Number(g.hs) : Number(g.as), opp = g.home === tid ? Number(g.as) : Number(g.hs);
  return mine > opp ? 'W' : mine < opp ? 'L' : 'T';
}
export const RES_KR = { W: '승', L: '패', T: '무' };
export function scoreText(s, g, tid) {
  if (!hasScore(s, g)) return '';
  return g.home === tid ? `${g.hs}:${g.as}` : `${g.as}:${g.hs}`;
}
export function nextGame(s, tid) {
  const list = gamesOf(s, tid); const t = today(s);
  return list.find(g => !isDone(s, g) && (!g.date || g.date >= t)) || list.find(g => !isDone(s, g)) || null;
}
export function record(s, tid, list) {
  const r = { W: 0, L: 0, T: 0 };
  (list || gamesOf(s, tid)).forEach(g => { const x = resultFor(s, g, tid); if (x) r[x]++; });
  return r;
}
export const recText = (r) => `${r.W}승 ${r.L}패${r.T ? ' ' + r.T + '무' : ''}`;

// 경기 준비 상태 (일정 줄의 점 표시)
export function readiness(s, g) {
  const p = g.plan || {};
  return { starter: !!p.starter, lineup: !!(p.lineup || p.lineupId), memo: !!(p.memo && p.memo.trim()) };
}

// ---------- 투구수 ----------
export function pitcherCandidates(s, tid) {
  const used = new Set();
  gamesOf(s, tid).forEach(g => { Object.keys(g.pitch || {}).forEach(id => used.add(id)); Object.keys(g.plan?.est || {}).forEach(id => used.add(id)); if (g.plan?.starter) used.add(g.plan.starter); });
  return rosterOf(s, tid).filter(p => expandPos(p.pos).includes('P') || statsOf(p).pit || used.has(p.id));
}

// 한 라운드에서 투수별 {used, planned, left, leftAfterPlan, outings:[{date,n}]}
export function roundBudget(s, tid, rid) {
  const out = {}; const lim = Number(s.season.pitchLimit) || 0;
  const mine = new Set(teamById(s, tid)?.roster || []);
  gamesOf(s, tid).forEach(g => {
    if (!isRegular(g) || roundIdOf(s, g) !== rid) return;
    const done = isDone(s, g);
    Object.entries((done ? g.pitch : (tid === s.myTeam ? g.plan?.est : null)) || {}).forEach(([pid, n]) => {
      if (!n || !mine.has(pid)) return;
      const o = (out[pid] ||= { used: 0, planned: 0, outings: [] });
      if (done) { o.used += chargedPitches(s, n); o.outings.push({ date: g.date, n: Number(n), gid: g.id }); } else o.planned += chargedPitches(s, n);
    });
  });
  Object.values(out).forEach(o => { o.left = lim - o.used; o.leftAfterPlan = lim - o.used - o.planned; });
  return out;
}
export function budgetOf(s, tid, rid, pid) {
  const lim = Number(s.season.pitchLimit) || 0;
  return roundBudget(s, tid, rid)[pid] || { used: 0, planned: 0, left: lim, leftAfterPlan: lim, outings: [] };
}
// 특정 경기 직전 기준 남은 투구수 (같은 라운드의 그 전 경기만 뺀다). 라운드를 모르면 null
export function leftBeforeGame(s, tid, g, pid) {
  const rid = roundIdOf(s, g); const lim = Number(s.season.pitchLimit) || 0;
  if (!rid || !isRegular(g)) return null;
  let spent = 0;
  gamesOf(s, tid).forEach(x => {
    if (x.id === g.id || !isRegular(x) || roundIdOf(s, x) !== rid) return;
    if ((x.date || '9999') >= (g.date || '9999')) return;
    const n = (isDone(s, x) ? x.pitch : (tid === s.myTeam ? x.plan?.est : null))?.[pid];
    if (n) spent += chargedPitches(s, n);
  });
  return lim - spent;
}
const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);

// 상대 투수 현황: 남은 투구수, 마지막 등판, 선발로 나온 횟수 → 이 경기 예상 선발 추천
export function pitcherOutlook(s, tid, g) {
  const rows = pitcherCandidates(s, tid).map(p => {
    const outs = [];
    gamesOf(s, tid).forEach(x => { if (x.id !== g.id && isDone(s, x) && (!g.date || !x.date || x.date < g.date) && x.pitch?.[p.id]) outs.push({ date: x.date, n: Number(x.pitch[p.id]), top: Math.max(...Object.entries(x.pitch).filter(([id]) => (teamById(s, tid)?.roster || []).includes(id)).map(([, n]) => Number(n))) === Number(x.pitch[p.id]) }); });
    outs.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const lastOut = outs[outs.length - 1];
    const st = statsOf(p).pit;
    return {
      p, pit: st, left: leftBeforeGame(s, tid, g, p.id), outings: outs.length, starts: outs.filter(o => o.top).length,
      total: outs.reduce((a, o) => a + o.n, 0), last: lastOut || null, rest: lastOut && g.date && lastOut.date ? daysBetween(lastOut.date, g.date) : null,
    };
  });
  // 점수: 선발 경험 많고, 남은 투구수 넉넉하고, 쉰 날이 긴 투수
  rows.forEach(r => {
    const leftOk = r.left == null ? 1 : Math.max(0, Math.min(1, r.left / 80));
    const base = r.starts * 3 + r.total / 60 + (r.pit ? (r.pit.line?.pitches || 0) / 200 : 0);
    r.score = base * leftOk * (r.rest == null ? 1 : Math.min(1.5, 0.5 + r.rest / 7));
  });
  rows.sort((a, b) => b.score - a.score);
  if (rows[0] && rows[0].score > 0) rows[0].likely = true;
  return rows;
}

// ---------- 라인업 ----------
export const newLineup = (name = '기본 라인업') => ({ id: uid('l'), name, field: {}, subs: {}, order: [], memo: '' });
// 타순: DH가 있으면 투수는 타순에서 빠진다
export function battingOrder(lu) {
  const f = lu?.field || {};
  const batters = POSITIONS.filter(pos => f[pos] && !(pos === 'P' && f.DH)).map(pos => f[pos]);
  const uniq = [...new Set(batters)];
  const kept = (lu.order || []).filter(id => uniq.includes(id));
  return [...kept, ...uniq.filter(id => !kept.includes(id))];
}
export const posOfPlayer = (lu, pid) => POSITIONS.find(pos => lu?.field?.[pos] === pid) || '';
export const baseLineup = (s, tid) => (s.lineups[tid] || [])[0] || null;
// 그 경기에 쓸 라인업: 경기 전용 → 고른 프리셋 → 기본
export function lineupForGame(s, g, tid) {
  const p = g.plan || {};
  if (p.lineup) return { lu: p.lineup, kind: 'game' };
  const list = s.lineups[tid] || [];
  const lu = list.find(l => l.id === p.lineupId) || list[0] || null;
  return { lu, kind: lu ? 'preset' : 'none' };
}
export function autoFillLineup(s, tid, lu) {
  const roster = rosterOf(s, tid); const taken = new Set(Object.values(lu.field));
  FIELD_POS.forEach(pos => {
    if (lu.field[pos]) return;
    const c = roster.find(p => !taken.has(p.id) && p.pos?.[0] === pos) || roster.find(p => !taken.has(p.id) && expandPos(p.pos).includes(pos));
    if (c) { lu.field[pos] = c.id; taken.add(c.id); }
  });
}
// 기록 기준 타순 추천: OPS 순으로 세운 뒤 1·2번에 출루 좋은 타자, 3·4번에 가장 강한 타자
export function suggestOrder(s, lu) {
  const ids = battingOrder(lu);
  const val = (id) => { const b = statsOf(s.players[id]).bat; return b ? { ops: b.line?.OPS ?? 0, obp: b.line?.OBP ?? 0, has: true } : { ops: 0, obp: 0, has: false }; };
  const ranked = ids.map(id => ({ id, ...val(id) })).sort((a, b) => b.ops - a.ops);
  if (ranked.filter(r => r.has).length < 3) return null;
  const top4 = ranked.slice(0, 4), rest = ranked.slice(4);
  const core = top4.slice(0, 2);                               // 가장 강한 둘 → 3, 4번
  const table = top4.slice(2).sort((a, b) => b.obp - a.obp);  // 나머지 둘 → 1, 2번 (출루 순)
  return [...table, ...core, ...rest].map(r => r.id);
}
export function lineupText(s, team, lu) {
  const ord = battingOrder(lu);
  const lines = [`[${team.name}] ${lu.name || '라인업'}`];
  ord.forEach((id, i) => lines.push(`${i + 1}. ${posOfPlayer(lu, id)} ${s.players[id]?.name || ''}`));
  if (lu.field?.P && lu.field?.DH) lines.push(`P ${s.players[lu.field.P]?.name || ''}`);
  const used = new Set(Object.values(lu.field || {}));
  const bench = team.roster.filter(id => !used.has(id)).map(id => s.players[id]?.name);
  if (bench.length) lines.push('벤치: ' + bench.join(', '));
  if (lu.memo) lines.push('메모: ' + lu.memo);
  return lines.join('\n');
}
