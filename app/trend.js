// 지난 시즌과 비교해 달라진 점을 뽑는다 (이번 시즌 기록 vs 바로 앞 시즌 기록)
import { seasonHistory } from './data.js';

const num = (t, re) => { const m = String(t || '').match(re); return m ? parseFloat(m[1]) : null; };
const archName = (d) => (d.scout?.arch || '').split('—')[0].trim();
const f3 = (v) => (v >= 1 ? v.toFixed(3) : v.toFixed(3).replace(/^0/, ''));

function pitFacts(d) {
  const t = d.scout?.tools || {}; const l = d.line || {};
  const bf = (l.IP || 0) * 3 + (l.H || 0) + (l.BB || 0);
  return {
    n: l.pitches || 0, arch: archName(d),
    zone: num(t.ctrl?.note, /존 투구율 ([\d.]+)%/), first: num(t.ctrl?.note, /초구 스트라이크 ([\d.]+)%/),
    velo: num(t.velo?.note, /직구 평균 ([\d.]+)/), whiff: num(t.stuff?.note, /실제 헛스윙 ([\d.]+)%/),
    kpct: bf ? (l.K || 0) / bf * 100 : null, era: l.ERA,
    mix: Object.fromEntries((d.scout?.repertoire || []).map(r => [r.pitch, r.use])),
  };
}
function batFacts(d) {
  const l = d.line || {}; const ap = (d.scout?.approach || []).join(' ');
  return {
    n: l.PA || 0, ops: l.OPS, kpct: l.PA ? (l.K || 0) / l.PA * 100 : null, hrpct: l.PA ? (l.HR || 0) / l.PA * 100 : null,
    chase: num(ap, /존 밖 스윙 ([\d.]+)%/), zsw: num(ap, /존 안 스윙 ([\d.]+)%/), first: num(ap, /초구 스윙 ([\d.]+)%/),
    power: d.stats?.['파워'], contact: d.stats?.['컨택'],
  };
}
// tone: good/bad = 결과가 좋아짐/나빠짐, 없으면 성향 변화(중립)
const ch = (label, a, b, { unit = '', min, fmt = (v) => Math.round(v), better } = {}) => {
  if (a == null || b == null || Math.abs(b - a) < min) return null;
  const up = b > a;
  return { label, text: `${fmt(a)}${unit} → ${fmt(b)}${unit}`, up, size: Math.abs(b - a) / min, tone: better ? ((better === 'up') === up ? 'good' : 'bad') : '' };
};

export function changesOf(player, kind) {
  const h = seasonHistory(player, kind);
  // 이번 시즌 기록이 아직 없으면(시즌 전·드래프트) 가장 최근 두 시즌을 비교한다
  const cur = h.find(x => x.current) || h[h.length - 1]; const prev = [...h].reverse().find(x => x !== cur);
  if (!cur || !prev) return null;
  const out = [];
  if (kind === 'pit') {
    const a = pitFacts(prev.d), b = pitFacts(cur.d);
    if (a.n < 80 || b.n < 80) return { prev: prev.label, cur: cur.label, items: [], thin: true };
    if (a.arch && b.arch && a.arch !== b.arch) out.push({ label: '유형', text: `${a.arch} → ${b.arch}`, size: 9, tone: '', flat: true });
    const mix = [...new Set([...Object.keys(a.mix), ...Object.keys(b.mix)])].map(p => ch(p, a.mix[p] || 0, b.mix[p] || 0, { unit: '%', min: 12 })).filter(Boolean).sort((x, y) => y.size - x.size).slice(0, 3);
    out.push(ch('존 투구율', a.zone, b.zone, { unit: '%', min: 7 }), ...mix,
      ch('초구 스트라이크', a.first, b.first, { unit: '%', min: 12 }),
      ch('직구 구속', a.velo, b.velo, { unit: 'km', min: 2.5, fmt: v => v.toFixed(1), better: 'up' }),
      ch('헛스윙', a.whiff, b.whiff, { unit: '%', min: 8, better: 'up' }),
      ch('삼진율', a.kpct, b.kpct, { unit: '%', min: 8, better: 'up' }),
      ch('ERA', a.era, b.era, { min: 1.5, fmt: v => v.toFixed(2), better: 'down' }));
  } else {
    const a = batFacts(prev.d), b = batFacts(cur.d);
    if (a.n < 20 || b.n < 20) return { prev: prev.label, cur: cur.label, items: [], thin: true };
    out.push(ch('OPS', a.ops, b.ops, { min: 0.2, fmt: f3, better: 'up' }),
      ch('홈런 비율', a.hrpct, b.hrpct, { unit: '%', min: 5, fmt: v => v.toFixed(1), better: 'up' }),
      ch('삼진율', a.kpct, b.kpct, { unit: '%', min: 10, better: 'down' }),
      ch('존 밖 스윙', a.chase, b.chase, { unit: '%', min: 12, better: 'down' }),
      ch('존 안 스윙', a.zsw, b.zsw, { unit: '%', min: 12 }),
      ch('초구 스윙', a.first, b.first, { unit: '%', min: 15 }),
      ch('파워', a.power, b.power, { min: 12, better: 'up' }),
      ch('컨택', a.contact, b.contact, { min: 12, better: 'up' }));
  }
  return { prev: prev.label, cur: cur.label, items: out.filter(Boolean) };
}
