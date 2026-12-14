// 상태 저장소: 하나의 JSON 상태를 localStorage에 자동 저장한다.
// 팀원 공유는 내보내기 JSON 파일 또는 압축 링크(#share=...)로 한다.
import { useState, useEffect } from '../vendor/htm-preact.mjs';

export const STORAGE_KEY = 'wbd-tm-v4';
export const POSITIONS = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'];
export const FIELD_POS = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
export const POS_KR = { P: '투수', C: '포수', '1B': '1루', '2B': '2루', '3B': '3루', SS: '유격', LF: '좌익', CF: '중견', RF: '우익', DH: '지타' };
export const POS_GROUPS = { IF: ['1B', '2B', '3B', 'SS'], OF: ['LF', 'CF', 'RF'], ALL: ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'] };

export const uid = (p = 'x') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function defaultState() {
  return {
    v: 1,
    season: {
      name: '새 시즌',
      teamCount: 9,
      pitchLimit: 200,           // 라운드당 투수 1명 투구수 한도 (7팀 150 / 9팀 200)
      heavy: { on: false, threshold: 80, pct: 10 }, // 한 경기 투구수가 기준 이상이면 초과분에 가중치(26 Summer식 추가 차감)
      rounds: [
        { id: 'r1', name: '1라운드', start: '', end: '' },
        { id: 'r2', name: '2라운드', start: '', end: '' },
      ],
      analyzerUrl: 'https://slaris29.github.io/WBD_Analyzer_/',
      analyzerGroups: [],          // 분석기 바로가기에서 기본으로 켤 기간(그룹 id)
    },
    myTeam: '',
    players: {},                   // id → 선수
    teams: [],                     // {id,name,short,color,managerId,roster:[pid]}
    draft: { order: [], picks: [] },
    games: [],                     // {id,date,round,stage,home,away,hs,as,note,pitch:{pid:n},plan:{...}}
    lineups: {},                   // teamId → [{id,name,field,order,bench,memo}]
    depth: {},                     // teamId → {pos:[pid]}
    oppNotes: {},                  // teamId → 메모
    meta: { createdAt: new Date().toISOString() },
  };
}

export function newPlayer(o = {}) {
  return {
    id: o.id || uid('p'), name: o.name || '', index: o.index || '', region: o.region || '',
    throwBat: o.throwBat || '', pos: o.pos || [], aname: o.aname || '',
    rating: o.rating || 0, tags: o.tags || [], memo: o.memo || '', links: o.links || [],
    intro: o.intro || '', favorite: !!o.favorite,
  };
}

function migrate(s) {
  const d = defaultState();
  const out = { ...d, ...s, season: { ...d.season, ...(s.season || {}), heavy: { ...d.season.heavy, ...(s.season?.heavy || {}) } } };
  out.draft = { ...d.draft, ...(s.draft || {}) };
  return out;
}

function load() {
  try { const raw = localStorage.getItem(STORAGE_KEY); if (raw) return migrate(JSON.parse(raw)); } catch (e) { console.warn(e); }
  return defaultState();
}

// ---- 아주 작은 전역 스토어 ----
let state = load();
const subs = new Set();
let saveTimer = null;
export let saveError = '';

export function getState() { return state; }
export function setState(next) {
  state = next;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); saveError = ''; }
    catch (e) { saveError = '브라우저 저장 공간이 부족해요. 설정에서 백업 파일로 내보내 주세요.'; }
  }, 300);
  subs.forEach(f => f(state));
}
// update(s => { s.x = 1 }) : 복사본을 고쳐서 저장
export function update(fn) {
  const n = structuredClone(state);
  fn(n);
  setState(n);
}
export function replaceState(s) { setState(migrate(s)); }
export function useStore() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force(x => x + 1); subs.add(f); return () => subs.delete(f); }, []);
  return state;
}

// ---- 헬퍼 ----
export const teamById = (s, id) => s.teams.find(t => t.id === id);
export const playerOf = (s, id) => s.players[id];
export const teamOfPlayer = (s, pid) => s.teams.find(t => t.roster.includes(pid));
export const rosterOf = (s, tid) => (teamById(s, tid)?.roster || []).map(id => s.players[id]).filter(Boolean);

export function expandPos(list) {
  const out = new Set();
  (list || []).forEach(p => { (POS_GROUPS[p] || [p]).forEach(x => out.add(x)); });
  return [...out];
}

export function roundOfDate(s, date) {
  if (!date) return null;
  return s.season.rounds.find(r => r.start && r.end && date >= r.start && date <= r.end) || null;
}

// 투구수 한도 계산: heavy 규칙이 켜져 있으면 기준 초과분에 가중치
export function chargedPitches(s, n) {
  n = Number(n) || 0;
  const h = s.season.heavy;
  if (!h?.on || n <= h.threshold) return n;
  return Math.round(h.threshold + (n - h.threshold) * (1 + (Number(h.pct) || 0) / 100));
}

// 라운드별 투수 사용량: {roundId: {pid: {raw, charged, games}}}
export function pitchUsage(s, tid) {
  const out = {};
  s.games.forEach(g => {
    if (tid && g.home !== tid && g.away !== tid) return;
    const rid = g.round || roundOfDate(s, g.date)?.id || '_';
    Object.entries(g.pitch || {}).forEach(([pid, n]) => {
      if (!n) return;
      const o = ((out[rid] ||= {})[pid] ||= { raw: 0, charged: 0, games: 0 });
      o.raw += Number(n) || 0; o.charged += chargedPitches(s, n); o.games += 1;
    });
  });
  return out;
}

// ---- 순위표 ----
export function standings(s, stage = 'regular') {
  const rows = {};
  s.teams.forEach(t => { rows[t.id] = { tid: t.id, W: 0, L: 0, T: 0, RF: 0, RA: 0, G: 0, streak: '' }; });
  const played = s.games.filter(g => (g.stage || 'regular') === stage && g.hs !== '' && g.as !== '' && g.hs != null && g.as != null)
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  played.forEach(g => {
    const hs = Number(g.hs), as = Number(g.as);
    if (Number.isNaN(hs) || Number.isNaN(as)) return;
    const H = rows[g.home], A = rows[g.away];
    if (!H || !A) return;
    H.G++; A.G++; H.RF += hs; H.RA += as; A.RF += as; A.RA += hs;
    if (hs > as) { H.W++; A.L++; H.last = 'W'; A.last = 'L'; }
    else if (hs < as) { A.W++; H.L++; H.last = 'L'; A.last = 'W'; }
    else { H.T++; A.T++; H.last = 'T'; A.last = 'T'; }
  });
  return Object.values(rows).map(r => ({ ...r, pct: r.W + r.L ? r.W / (r.W + r.L) : 0, diff: r.RF - r.RA }))
    .sort((a, b) => b.pct - a.pct || b.diff - a.diff || b.W - a.W);
}

// ---- 백업 / 공유 ----
export function downloadJSON(obj, filename) {
  const blob = new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export function readFileJSON(file) {
  return file.text().then(t => JSON.parse(t));
}

async function deflate(str) {
  const cs = new CompressionStream('deflate-raw');
  const buf = await new Response(new Blob([str]).stream().pipeThrough(cs)).arrayBuffer();
  let bin = ''; new Uint8Array(buf).forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function inflate(b64) {
  const bin = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
  const ds = new DecompressionStream('deflate-raw');
  return await new Response(new Blob([bytes]).stream().pipeThrough(ds)).text();
}
export async function makeShareLink(obj) {
  const enc = await deflate(JSON.stringify(obj));
  return location.origin + location.pathname + '#share=' + enc;
}
export async function readShareHash() {
  const m = location.hash.match(/#share=([A-Za-z0-9_-]+)/);
  if (!m) return null;
  try { return JSON.parse(await inflate(m[1])); } catch (e) { console.warn(e); return null; }
}
