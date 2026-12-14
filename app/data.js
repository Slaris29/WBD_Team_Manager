// 분석기 기록 스냅샷 읽기, 선수 이름 매칭, 분석기 바로가기 링크
import { useState, useEffect } from '../vendor/htm-preact.mjs';
import { slimAnalytics } from './slim.js';

import { getState } from './store.js';

// 기록 스냅샷은 두 벌: season(이번 시즌 = 설정에서 고른 분석기 기간) · career(통산, 드래프트용)
const LS = { career: 'wbd-tm-analytics', season: 'wbd-tm-analytics-season' };
const snaps = { season: null, career: null };
const idx = { season: null, career: null };
let careerLoading = null, seasonLoading = null, seasonKey = null;
const subs = new Set();
const emit = () => subs.forEach(f => f());

export const norm = (s) => String(s || '').toLowerCase().normalize('NFKC').replace(/[\s_\-~.·・、,。ʚɞ˗ˋˏˎˊ「」『』()（）]/g, '');
export const groupsKey = (groups) => [...(groups || [])].sort().join('+').replace(/[^\w+]+/g, '_');
const curKey = () => groupsKey(getState().season.analyzerGroups);

function buildIndex(k) {
  const a = snaps[k]; idx[k] = { b: {}, p: {} };
  if (!a) return;
  Object.keys(a.batters || {}).forEach(n => { idx[k].b[norm(n)] = n; });
  Object.keys(a.pitchers || {}).forEach(n => { idx[k].p[norm(n)] = n; });
}

function loadCareer() {
  if (careerLoading) return careerLoading;
  careerLoading = (async () => {
    let a = null;
    try { const raw = localStorage.getItem(LS.career); if (raw) { a = JSON.parse(raw); a._source = 'import'; } } catch (e) { console.warn(e); }
    if (!a) {
      try { const r = await fetch('data/analytics.json', { cache: 'no-cache' }); if (r.ok) { a = await r.json(); a._source = 'default'; } } catch (e) { console.warn('analytics.json 없음', e); }
    }
    snaps.career = a; buildIndex('career'); emit();
  })();
  return careerLoading;
}
// 시즌별 기록: data/season/index.json에 적힌 순서(옛 시즌 → 새 시즌)대로 전부 읽어 둔다.
// 이번 시즌 = 내가 가져온 파일(같은 기간일 때) → 목록에서 기간이 같은 것 → 없으면 비움(통산으로 대신 보여 줌)
let hist = null, histLoading = null, reports = null, repIdx = null;
function loadHist() {
  if (histLoading) return histLoading;
  histLoading = (async () => {
    try {
      const r = await fetch('data/season/index.json', { cache: 'no-cache' });
      const list = r.ok ? await r.json() : [];
      hist = (await Promise.all(list.map(async e => { try { const x = await fetch(`data/season/${e.key}.json`, { cache: 'no-cache' }); return x.ok ? { ...e, data: await x.json() } : null; } catch (err) { return null; } }))).filter(Boolean);
    } catch (e) { hist = []; }
    try { const r = await fetch('data/reports.json', { cache: 'no-cache' }); if (r.ok) { reports = (await r.json()).reports || []; repIdx = {}; reports.forEach(x => (x.names || []).forEach(n => { repIdx[norm(n)] = x; })); } } catch (e) { /* 리포트 없음 */ }
  })();
  return histLoading;
}
function loadSeason() {
  const key = curKey();
  if (seasonLoading && seasonKey === key) return seasonLoading;
  seasonKey = key;
  seasonLoading = (async () => {
    await loadHist();
    let a = null;
    try { const raw = localStorage.getItem(LS.season); if (raw) { const o = JSON.parse(raw); if (o._key === key) { a = o; a._source = 'import'; } } } catch (e) { console.warn(e); }
    if (!a) { const h = hist.find(x => x.key === key); if (h) { a = h.data; a._source = 'default'; } }
    if (seasonKey !== key) return;
    snaps.season = a; buildIndex('season'); emit();
  })();
  return seasonLoading;
}
const findIn = (a, player, kind) => {
  if (!a || !player) return null;
  const src = kind === 'pit' ? a.pitchers : a.batters; if (!src) return null;
  for (const k of [player.aname, player.name].filter(Boolean)) { if (src[k]) return src[k]; }
  const want = [player.aname, player.name].filter(Boolean).map(norm);
  if (!a._idx) { a._idx = { bat: {}, pit: {} }; Object.keys(a.batters || {}).forEach(n => { a._idx.bat[norm(n)] = n; }); Object.keys(a.pitchers || {}).forEach(n => { a._idx.pit[norm(n)] = n; }); Object.defineProperty(a, '_idx', { enumerable: false }); }
  for (const w of want) { const n = a._idx[kind][w]; if (n) return src[n]; }
  return null;
};
// 시즌별 기록 흐름: [{label, d, current}] (옛 시즌 → 이번 시즌)
export function seasonHistory(player, kind) {
  const key = curKey(); const out = [];
  (hist || []).forEach(h => { if (h.key === key) return; const d = findIn(h.data, player, kind); if (d) out.push({ label: h.label, d }); });
  const idx = (hist || []).findIndex(h => h.key === key);
  const past = idx >= 0 ? out.filter((_, i) => i < (hist || []).slice(0, idx).filter(h => findIn(h.data, player, kind)).length) : out;
  const cur = findIn(snaps.season, player, kind);
  const res = past.slice();
  if (cur) res.push({ label: (hist || []).find(h => h.key === key)?.label || '이번 시즌', d: cur, current: true });
  return res;
}
export const seasonList = () => (hist || []).map(h => ({ key: h.key, label: h.label, current: h.key === curKey() }));
export const careerOf = (player, kind) => findIn(snaps.career, player, kind);
export const allReports = () => reports || [];
// 해체 분석 요약 (data/reports.json)
export function reportOf(player) {
  if (!repIdx || !player) return null;
  const n = analyzerNames(player);
  for (const k of [player.aname, player.name, n.b, n.p].filter(Boolean)) { const r = repIdx[norm(k)]; if (r) return r; }
  return null;
}
export function loadAnalytics() { return Promise.all([loadCareer(), loadSeason()]); }

// 지금 화면에 쓸 기준: 'season'(기본) 또는 'career'
export const getScope = () => (getState().meta?.statScope === 'career' ? 'career' : 'season');
const snapOf = (scope) => (scope === 'career' ? snaps.career : (snaps.season || snaps.career));

export function useAnalytics() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force(x => x + 1); subs.add(f); loadAnalytics(); return () => subs.delete(f); }, []);
  if (seasonKey !== null && seasonKey !== curKey()) loadSeason();
  const scope = getScope();
  const active = snapOf(scope);
  return { season: snaps.season, career: snaps.career, scope, active,
    label: !active ? '' : scope === 'career' ? `통산 · ${active.label}` : snaps.season ? snaps.season.label : `이번 시즌 기록 없음 → 통산 · ${active.label}` };
}

// 분석기에서 내보낸 JSON(풀 패키지 또는 이미 줄인 것)을 가져와 브라우저에 저장. which = 'season' | 'career'
export async function importAnalyticsFile(file, which = 'season') {
  const obj = JSON.parse(await file.text());
  const slim = obj.kind === 'wbd-tm-analytics' ? obj : slimAnalytics(obj, file.name.replace(/\.json$/, ''));
  if (which === 'season') slim._key = curKey();
  localStorage.setItem(LS[which], JSON.stringify(slim));
  slim._source = 'import'; snaps[which] = slim; buildIndex(which); emit();
  return slim;
}
export function resetAnalytics(which = 'season') {
  localStorage.removeItem(LS[which]);
  snaps[which] = null; idx[which] = null;
  if (which === 'career') { careerLoading = null; return loadCareer(); }
  seasonLoading = null; return loadSeason();
}

function lookup(k, player) {
  const a = snaps[k]; if (!a || !player) return { b: null, p: null };
  if (!idx[k]) buildIndex(k);
  const keys = [player.aname, player.name].filter(Boolean);
  let b = null, p = null;
  for (const key of keys) {
    if (!b) b = a.batters?.[key] ? key : idx[k].b[norm(key)] || null;
    if (!p) p = a.pitchers?.[key] ? key : idx[k].p[norm(key)] || null;
  }
  return { b, p };
}
// 선수 → 분석기 이름. 사용자가 지정한 '분석기 이름'(aname)이 우선.
export function analyzerNames(player) {
  const s = lookup('season', player), c = lookup('career', player);
  return { b: s.b || c.b, p: s.p || c.p };
}
// 선수 기록. 이번 시즌 기준일 때 시즌 기록이 없는 쪽(타격/투구)은 통산으로 채우고 career 표시를 붙인다.
export function statsOf(player, scope) {
  scope = scope || getScope();
  if (scope.startsWith('h:')) { // 특정 시즌만 (대체 없음)
    const h = (hist || []).find(x => x.key === scope.slice(2)); const n = analyzerNames(player);
    return { bat: findIn(h?.data, player, 'bat'), pit: findIn(h?.data, player, 'pit'), bName: n.b, pName: n.p, basis: h?.label };
  }
  const c = lookup('career', player);
  const car = { bat: c.b ? snaps.career.batters[c.b] : null, pit: c.p ? snaps.career.pitchers[c.p] : null };
  if (scope === 'career' || !snaps.season) return { ...car, bName: c.b, pName: c.p, batCareer: scope !== 'career' && !!car.bat, pitCareer: scope !== 'career' && !!car.pit };
  const se = lookup('season', player);
  let bat = se.b ? snaps.season.batters[se.b] : null, pit = se.p ? snaps.season.pitchers[se.p] : null;
  // 이번 시즌 표본이 너무 적으면 지난 기록(통산)을 기준으로 쓰고, 이번 시즌 숫자는 따로 붙여 준다
  const out = { bName: se.b || c.b, pName: se.p || c.p };
  if (bat && car.bat && (bat.line?.PA ?? 0) < THIN.bat) { out.batThin = bat.line; bat = null; }
  if (pit && car.pit && (pit.line?.pitches ?? 0) < THIN.pit) { out.pitThin = pit.line; pit = null; }
  return { ...out, bat: bat || car.bat, pit: pit || car.pit, batCareer: !bat && !!car.bat, pitCareer: !pit && !!car.pit };
}
export const THIN = { bat: 15, pit: 60 };
export function allAnalyzerNames() {
  const out = new Set();
  [snaps.season, snaps.career].forEach(a => { if (a) [...Object.keys(a.batters || {}), ...Object.keys(a.pitchers || {})].forEach(n => out.add(n)); });
  return [...out].sort((a, b) => a.localeCompare(b));
}

// 리그 평균(카드 능력치) — 팀 강약 비교 기준
export function leagueCardAvg(kind, scope) {
  const analytics = snapOf(scope || getScope());
  if (!analytics) return {};
  const src = kind === 'pit' ? analytics.pitchers : analytics.batters;
  const sum = {}, cnt = {};
  Object.values(src || {}).forEach(x => {
    if (x.lowData) return;
    Object.entries(x.stats || {}).forEach(([k, v]) => { if (typeof v === 'number') { sum[k] = (sum[k] || 0) + v; cnt[k] = (cnt[k] || 0) + 1; } });
  });
  const out = {}; Object.keys(sum).forEach(k => { out[k] = sum[k] / cnt[k]; });
  return out;
}

// ---- 분석기 바로가기 ----
// 분석기의 #tm= 해시를 쓴다 (분석기 쪽에 같이 추가한 기능). 기간 = manifest 그룹 id 목록.
export function analyzerLink(season, name, type, groups) {
  const base = (season.analyzerUrl || 'https://slaris29.github.io/WBD_Analyzer_/').replace(/#.*$/, '');
  const st = { player: name, type: type === 'pit' ? 'pitcher' : 'batter' };
  const g = groups || season.analyzerGroups;
  if (g && g.length) st.groups = g;
  const enc = btoa(unescape(encodeURIComponent(JSON.stringify(st))));
  return base + '#tm=' + enc;
}

let manifestCache = null;
export async function loadAnalyzerManifest(season) {
  if (manifestCache) return manifestCache;
  const base = (season.analyzerUrl || '').replace(/#.*$/, '').replace(/\/?$/, '/');
  const urls = [base + 'data/manifest.json', 'https://raw.githubusercontent.com/Slaris29/WBD_Analyzer_/main/data/manifest.json'];
  for (const u of urls) {
    try { const r = await fetch(u, { cache: 'no-cache' }); if (r.ok) { const m = await r.json(); manifestCache = (m.groups || []).map(g => ({ id: g.id, name: g.name, category: g.categoryName || g.category, files: (g.files || []).length })); return manifestCache; } } catch (e) { /* 다음 주소 */ }
  }
  return [];
}
