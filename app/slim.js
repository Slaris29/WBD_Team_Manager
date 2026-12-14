// 분석기(WBD Analyzer) 내보내기 JSON → 팀 운영 센터용 가벼운 스냅샷.
// 브라우저(가져오기 버튼)와 node 스크립트(scripts/slim-analytics.mjs)가 같이 쓴다.

const stripHtml = (s) => String(s ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const pick = (o, keys) => { const r = {}; if (!o) return r; keys.forEach(k => { if (o[k] !== undefined && o[k] !== null) r[k] = o[k]; }); return r; };
const r1 = (v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v);

function slimTools(tools) {
  const out = {};
  Object.entries(tools || {}).forEach(([k, v]) => { if (v) out[k] = { g: v.grade, note: stripHtml(v.note) }; });
  return out;
}
function slimAttack(a) {
  if (!a) return null;
  return {
    summary: stripHtml(a.summary),
    items: (a.weaknesses || []).slice(0, 8).map(w => ({
      tier: stripHtml(w.tier), title: stripHtml(w.title), why: stripHtml(w.why), how: stripHtml(w.how), conf: w.conf, n: w.n,
    })),
  };
}
function slimHand(splits) {
  const h = splits && splits.byHand; if (!h) return null;
  const f = (x) => x ? pick(x, ['PA', 'AVG', 'SLG', 'K', 'BB', 'HR', 'whiffPct', 'avgEV']) : null;
  return { vsL: f(h.vsL), vsR: f(h.vsR) };
}

function slimBatter(b, sc) {
  const s = b.season || {};
  return {
    team: b.team || '', ovr: b.OVR, lowData: !!b.lowData,
    stats: b.stats || {}, detail: stripHtml(b.detail),
    badges: (b.badges || []).map(x => x.name), styles: (b.styles || []).map(x => stripHtml(x.label)),
    strength: (b.strength || []).map(stripHtml).filter(x => x && !x.includes('눈에 띄는')),
    weakness: (b.weakness || []).map(stripHtml).filter(x => x && !x.includes('눈에 띄는')),
    line: { ...pick(s, ['games', 'PA', 'AB', 'H', 'HR', 'BB', 'K', 'BA', 'OBP', 'SLG', 'OPS', 'BABIP']), wRCplus: s.advanced?.wRCplus },
    hand: slimHand(b.splits),
    scout: sc ? {
      ofp: sc.ofp, tools: slimTools(sc.tools),
      approach: (sc.approach || []).map(stripHtml), battedBall: (sc.battedBall || []).map(stripHtml),
      risk: (sc.risk || []).map(x => stripHtml(x.t)), attack: slimAttack(sc.attack),
    } : null,
  };
}

function slimPitcher(p, sc) {
  const s = p.season || {};
  return {
    team: p.team || '', ovr: p.OVR, lowData: !!p.lowData,
    stats: p.stats || {}, detail: stripHtml(p.detail),
    badges: (p.badges || []).map(x => x.name), styles: (p.styles || []).map(x => stripHtml(x.label)),
    strength: (p.strength || []).map(stripHtml).filter(x => x && !x.includes('눈에 띄는')),
    weakness: (p.weakness || []).map(stripHtml).filter(x => x && !x.includes('눈에 띄는')),
    line: pick(s, ['games', 'IP', 'IPdisp', 'ERA', 'WHIP', 'K', 'BB', 'H', 'HR', 'pitches', 'Kper9', 'BBper9']),
    hand: slimHand(p.splits),
    scout: sc ? {
      ofp: sc.ofp, tools: slimTools(sc.tools),
      arch: sc.profile?.arch?.name || '', tags: sc.profile?.tags || [],
      repertoire: (sc.repertoire || []).map(x => ({ pitch: x.pitch, use: r1(x.usagePct), velo: r1(x.velo), whiff: r1(x.whiffPct), baa: x.baa })),
      sequencing: (sc.sequencing || []).map(x => ({ count: x.count, top: (x.top || []).map(t => `${t.pitch} ${r1(t.pct)}%`) })),
      command: (sc.command || []).map(stripHtml),
      stamina: (sc.stamina?.byPitchCount || []).map(x => ({ bucket: x.bucket, n: x.n, velo: r1(x.velo), baa: x.baa })),
      risk: (sc.risk || []).map(x => stripHtml(x.t)), attack: slimAttack(sc.attack),
    } : null,
  };
}

export function gameDate(name) {
  const m = String(name).match(/(20\d\d)[_-](\d\d)[_-](\d\d)/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : '';
}

export function slimAnalytics(full, label) {
  if (!full || (!full.batters && !full.pitchers)) throw new Error('분석기 내보내기 JSON이 아니에요 (batters/pitchers 없음)');
  const scB = full.scouting?.batters || {}; const scP = full.scouting?.pitchers || {};
  const batters = {}; const pitchers = {};
  (full.batters || []).forEach(b => { if (b && b.name) batters[b.name] = slimBatter(b, scB[b.name]); });
  (full.pitchers || []).forEach(p => { if (p && p.name) pitchers[p.name] = slimPitcher(p, scP[p.name]); });
  const games = (full.games || []).map(g => {
    const ps = {};
    Object.entries(g.pitcherStats || {}).forEach(([n, v]) => { ps[n] = [v.pitches || 0, v.outs || 0, v.runs || 0]; });
    return { name: g.name, date: gameDate(g.name), ps };
  });
  const teams = (full.teams || []).map(t => ({ team: t.team, grade: t.grade, areas: t.areas }));
  return {
    kind: 'wbd-tm-analytics', version: 1,
    label: label || `분석기 ${full.meta?.appVersion || ''} · ${String(full.meta?.generatedAt || '').slice(0, 10)}`.trim(),
    generatedAt: full.meta?.generatedAt || '', appVersion: full.meta?.appVersion || '',
    league: full.league || null, batters, pitchers, games, teams,
  };
}
