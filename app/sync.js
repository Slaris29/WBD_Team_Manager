// 분석기 저장소의 경기 기록(원시 로그)을 직접 읽어 결과·투구수를 자동으로 채운다.
// 손으로 넣는 건 계획과 메모뿐이 되도록 하는 게 목적.
import { getState, update, uid } from './store.js';
import { makeIndex, findIn as findName } from './names.js';
import { gameDate } from './slim.js';

const LS_CACHE = 'wbd-tm-gamecache-v1';
const RAW_BASE = 'https://raw.githubusercontent.com/Slaris29/WBD_Analyzer_/main/';

function readCache() { try { return JSON.parse(localStorage.getItem(LS_CACHE) || '{}'); } catch (e) { return {}; } }
function writeCache(c) { try { localStorage.setItem(LS_CACHE, JSON.stringify(c)); } catch (e) { console.warn('경기 캐시 저장 실패', e); } }

function splitCsv(line) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur); return out;
}

// 경기 로그 한 파일 → 요약. half 1 = A팀(파일 이름 앞쪽) 공격.
export function parseGameLog(text, name) {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return null;
  const head = splitCsv(lines[0]).map(h => h.trim());
  const ix = (k) => head.indexOf(k);
  const iHalf = ix('half'), iA = ix('scoreA'), iB = ix('scoreB'), iP = ix('pName'), iBn = ix('bName'), iRes = ix('result');
  const iRun = [ix('b1Idx'), ix('b2Idx'), ix('b3Idx')];
  if (iHalf < 0 || iP < 0) return null;
  const pa = {}, pb = {}, ba = new Set(), bb = new Set();
  let sa = 0, sb = 0, last = null;
  for (let i = 1; i < lines.length; i++) {
    const c = splitCsv(lines[i]);
    const p = (c[iP] || '').trim(); if (!p) continue;
    const half = Number(c[iHalf]);
    const A = half === 1;                       // A 공격 → 투수는 B팀
    const tgt = A ? pb : pa; tgt[p] = (tgt[p] || 0) + 1;
    const b = (c[iBn] || '').trim(); if (b) (A ? ba : bb).add(b);
    sa = Math.max(sa, Number(c[iA]) || 0); sb = Math.max(sb, Number(c[iB]) || 0);
    last = c;
  }
  // 마지막 공이 홈런이면 그 점수는 다음 줄이 없어 기록에 안 잡힌다 → 더해 준다
  if (last && Number(last[iRes]) === 4) {
    const add = 1 + iRun.filter(k => k >= 0 && last[k] !== '' && Number(last[k]) !== 255).length;
    if (Number(last[iHalf]) === 1) sa += add; else sb += add;
  }
  const m = String(name).match(/(?:20\d\d[_-]\d\d[_-]\d\d)[_-](.+?)_vs_(.+?)(?:_[A-Za-z0-9]{10})?$/);
  return { name, date: gameDate(name), ca: m ? m[1] : '', cb: m ? m[2] : '', sa, sb, pa, pb, ba: [...ba], bb: [...bb] };
}

async function fetchText(season, path) {
  const base = (season.analyzerUrl || '').replace(/#.*$/, '').replace(/\/?$/, '/');
  const enc = path.split('/').map(encodeURIComponent).join('/');
  for (const u of [base + enc, RAW_BASE + enc]) {
    try { const r = await fetch(u); if (r.ok) return await r.text(); } catch (e) { /* 다음 주소 */ }
  }
  throw new Error('못 읽음: ' + path);
}
async function fetchManifest(season) {
  const t = await fetchText(season, 'data/manifest.json');
  return JSON.parse(t);
}

// 요약된 경기들을 현재 상태(팀·로스터)에 반영
export function applyParsed(list) {
  const s = getState();
  const nameToPid = {}; const pidTeam = {};
  s.teams.forEach(t => t.roster.forEach(pid => { const p = s.players[pid]; if (!p) return; pidTeam[pid] = t.id; [p.name, p.aname].filter(Boolean).forEach(n => { nameToPid[n] = pid; }); }));
  const pidIx = makeIndex(Object.keys(nameToPid), n => nameToPid[n]);
  const teamOfNames = (names) => {
    const cnt = {}; names.forEach(n => { const pid = findName(pidIx, n); if (pid) cnt[pidTeam[pid]] = (cnt[pidTeam[pid]] || 0) + 1; });
    const best = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
    return best && best[1] >= 2 ? best[0] : null;
  };
  const rep = { applied: 0, created: 0, skipped: [], unknown: new Set() };
  update(x => {
    list.forEach(pg => {
      if (!pg) return;
      const tA = teamOfNames([...Object.keys(pg.pa), ...pg.ba]);
      const tB = teamOfNames([...Object.keys(pg.pb), ...pg.bb]);
      if (!tA || !tB || tA === tB) { rep.skipped.push(pg.name); return; }
      let g = x.games.find(z => z.src === pg.path) ||
        x.games.find(z => !z.src && z.date === pg.date && ((z.home === tA && z.away === tB) || (z.home === tB && z.away === tA)));
      if (!g) {
        // 날짜가 바뀐(연기된) 경기: 같은 두 팀의 아직 기록 없는 일정 중 가장 가까운 날짜(2주 이내)에 붙인다
        const near = x.games.filter(z => !z.src && !pg.playoff && (z.stage || 'regular') === 'regular' && (z.hs === '' || z.hs == null) && ((z.home === tA && z.away === tB) || (z.home === tB && z.away === tA)) && z.date && pg.date)
          .map(z => ({ z, d: Math.abs(new Date(z.date) - new Date(pg.date)) / 86400000 })).filter(o => o.d <= 14).sort((p, q) => p.d - q.d)[0];
        if (near) { g = near.z; g.date = pg.date; }
      }
      if (!g) {
        g = { id: uid('g'), date: pg.date, round: '', stage: pg.playoff ? 'playoff' : 'regular', home: tB, away: tA, hs: '', as: '', note: '', pitch: {}, plan: {} };
        x.games.push(g); rep.created++;
      }
      g.src = pg.path;
      if (pg.playoff) g.stage = 'playoff';
      if (!g.manualScore) { if (g.home === tB) { g.hs = String(pg.sb); g.as = String(pg.sa); } else { g.hs = String(pg.sa); g.as = String(pg.sb); } g.auto = true; }
      g.pitch ||= {};
      [[pg.pa, tA], [pg.pb, tB]].forEach(([map, tid]) => Object.entries(map).forEach(([n, c]) => {
        const pid = findName(pidIx, n);
        if (pid && pidTeam[pid] === tid) g.pitch[pid] = c; else rep.unknown.add(n);
      }));
      // 팀 약칭이 비어 있으면 파일 이름의 팀 코드로 채움
      const ta = x.teams.find(t => t.id === tA), tb = x.teams.find(t => t.id === tB);
      if (ta && !ta.short && pg.ca && pg.ca.length <= 5) ta.short = pg.ca;
      if (tb && !tb.short && pg.cb && pg.cb.length <= 5) tb.short = pg.cb;
      rep.applied++;
    });
    x.meta ||= {}; x.meta.lastSync = new Date().toISOString();
  });
  return { ...rep, unknown: [...rep.unknown] };
}

// 설정에서 고른 기간(그룹)의 경기 파일을 읽어 반영. 이미 읽은 파일은 캐시를 쓴다.
export async function syncFromAnalyzer(onProgress = () => {}) {
  const s = getState();
  const groups = s.season.analyzerGroups || [];
  if (!groups.length) throw new Error('먼저 설정에서 이번 시즌에 해당하는 분석기 기간을 골라 주세요.');
  if (s.teams.length < 2) throw new Error('팀과 로스터가 있어야 경기 기록을 연결할 수 있어요.');
  const man = await fetchManifest(s.season);
  const files = [];
  (man.groups || []).filter(g => groups.includes(g.id)).forEach(g => (g.files || []).forEach(f => {
    files.push({ path: f.path, name: f.name || f.fileName, size: f.size, playoff: /포스트|post|playoff|플레이오프/i.test(f.phaseId || f.phaseName || '') }); }));
  const cache = readCache();
  const todo = files.filter(f => !cache[f.path] || cache[f.path].size !== f.size);
  let done = 0; onProgress(done, todo.length, files.length);
  let next = 0;
  async function worker() {
    while (next < todo.length) {
      const f = todo[next++];
      try { const pg = parseGameLog(await fetchText(s.season, f.path), f.name); if (pg) cache[f.path] = { ...pg, size: f.size }; }
      catch (e) { console.warn(e); }
      onProgress(++done, todo.length, files.length);
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, todo.length) }, worker));
  writeCache(cache);
  const list = files.map(f => cache[f.path] ? { ...cache[f.path], path: f.path, playoff: f.playoff } : null).filter(Boolean);
  const rep = applyParsed(list);
  return { ...rep, files: files.length, fetched: todo.length };
}

// 버튼에서 부르는 동기화: 진행 상황은 'tm-sync' 이벤트로 알리고, 끝나면 요약을 띄운다
export async function runSync(quiet) {
  const tell = (v) => window.dispatchEvent(new CustomEvent('tm-sync', { detail: v }));
  try {
    tell('…');
    const r = await syncFromAnalyzer((d, n) => tell(n ? `${d}/${n}` : '…'));
    tell('');
    if (!quiet) alert(`경기 기록 ${r.files}개 확인 (새로 읽음 ${r.fetched}) → ${r.applied}경기 반영${r.created ? `, 일정에 없던 ${r.created}경기 추가` : ''}` +
      (r.skipped.length ? `\n팀을 못 찾은 경기 ${r.skipped.length}개 (로스터에 없는 선수들)` : '') +
      (r.unknown.length ? `\n로스터에서 못 찾은 투수: ${r.unknown.slice(0, 8).join(', ')}${r.unknown.length > 8 ? ' 외' : ''}` : ''));
    return r;
  } catch (e) { tell(''); if (!quiet) alert(e.message); return null; }
}

