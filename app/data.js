// 분석기 기록 스냅샷 읽기, 선수 이름 매칭, 분석기 바로가기 링크
import { useState, useEffect } from '../vendor/htm-preact.mjs';
import { slimAnalytics } from './slim.js';

const LS_ANALYTICS = 'wbd-tm-analytics';
let analytics = null;
let loading = null;
const subs = new Set();
let index = null; // 정규화 이름 → 원래 이름

export const norm = (s) => String(s || '').toLowerCase().normalize('NFKC').replace(/[\s_\-~.·・、,。ʚɞ˗ˋˏˎˊ「」『』()（）]/g, '');

function buildIndex() {
  index = { b: {}, p: {} };
  if (!analytics) return;
  Object.keys(analytics.batters || {}).forEach(n => { index.b[norm(n)] = n; });
  Object.keys(analytics.pitchers || {}).forEach(n => { index.p[norm(n)] = n; });
}

export function loadAnalytics() {
  if (analytics) return Promise.resolve(analytics);
  if (loading) return loading;
  loading = (async () => {
    try {
      const raw = localStorage.getItem(LS_ANALYTICS);
      if (raw) { analytics = JSON.parse(raw); analytics._source = 'import'; }
    } catch (e) { console.warn(e); }
    if (!analytics) {
      try {
        const r = await fetch('data/analytics.json', { cache: 'no-cache' });
        if (r.ok) { analytics = await r.json(); analytics._source = 'default'; }
      } catch (e) { console.warn('analytics.json 없음', e); }
    }
    buildIndex();
    subs.forEach(f => f());
    return analytics;
  })();
  return loading;
}

export function useAnalytics() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force(x => x + 1); subs.add(f); loadAnalytics(); return () => subs.delete(f); }, []);
  return analytics;
}

// 분석기에서 내보낸 JSON(풀 패키지 또는 이미 줄인 것)을 가져와 브라우저에 저장
export async function importAnalyticsFile(file, label) {
  const obj = JSON.parse(await file.text());
  const slim = obj.kind === 'wbd-tm-analytics' ? obj : slimAnalytics(obj, label || file.name.replace(/\.json$/, ''));
  localStorage.setItem(LS_ANALYTICS, JSON.stringify(slim));
  analytics = slim; analytics._source = 'import'; loading = null;
  buildIndex(); subs.forEach(f => f());
  return slim;
}
export function resetAnalytics() {
  localStorage.removeItem(LS_ANALYTICS);
  analytics = null; loading = null; index = null;
  return loadAnalytics();
}

// 선수 → 분석기 이름. 사용자가 지정한 '분석기 이름'(aname)이 우선.
export function analyzerNames(player) {
  if (!analytics || !player) return { b: null, p: null };
  if (!index) buildIndex();
  const keys = [player.aname, player.name].filter(Boolean);
  let b = null, p = null;
  for (const k of keys) {
    if (!b) b = analytics.batters?.[k] ? k : index.b[norm(k)] || null;
    if (!p) p = analytics.pitchers?.[k] ? k : index.p[norm(k)] || null;
  }
  return { b, p };
}
export function statsOf(player) {
  const { b, p } = analyzerNames(player);
  return { bat: b ? analytics.batters[b] : null, pit: p ? analytics.pitchers[p] : null, bName: b, pName: p };
}
export function allAnalyzerNames() {
  if (!analytics) return [];
  return [...new Set([...Object.keys(analytics.batters || {}), ...Object.keys(analytics.pitchers || {})])].sort((a, b) => a.localeCompare(b));
}

// 리그 평균(카드 능력치) — 팀 강약 비교 기준
export function leagueCardAvg(kind) {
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

// 분석기 경기 기록에서 날짜 + 투수 이름으로 투구수 찾기
export function analyzerPitchCount(date, player) {
  if (!analytics?.games || !date) return null;
  const { p } = analyzerNames(player);
  const names = [p, player.aname, player.name].filter(Boolean).map(norm);
  let total = null;
  analytics.games.filter(g => g.date === date).forEach(g => {
    Object.entries(g.ps || {}).forEach(([n, v]) => { if (names.includes(norm(n))) total = (total || 0) + v[0]; });
  });
  return total;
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
