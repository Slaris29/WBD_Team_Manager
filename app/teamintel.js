// 팀 단위 강점·약점: 로스터 선수들의 분석기 카드 능력치를 리그 평균과 비교
import { rosterOf } from './store.js';
import { statsOf, leagueCardAvg } from './data.js';

const BAT_KR = { 파워: '장타력', 갭파워: '강한 타구', 컨택: '컨택', 선구: '선구안', 스윗스팟: '정타 각도' };
const PIT_KR = { 구속: '구속', 구위: '구위', 제구: '제구', 구변: '변화구 움직임', 탈삼진: '탈삼진', 구종: '구종 다양성', 안정성: '안정성' };

function avgStats(list, weightKey) {
  const sum = {}, w = {};
  list.forEach(d => {
    const wt = Math.max(1, Number(d.line?.[weightKey]) || 1);
    Object.entries(d.stats || {}).forEach(([k, v]) => { if (typeof v === 'number') { sum[k] = (sum[k] || 0) + v * wt; w[k] = (w[k] || 0) + wt; } });
  });
  const out = {}; Object.keys(sum).forEach(k => { out[k] = sum[k] / w[k]; });
  return out;
}

export function teamProfile(s, tid) {
  const roster = rosterOf(s, tid);
  const rows = roster.map(p => ({ p, ...statsOf(p) }));
  // 표본 적은 선수는 뒤로, 그다음 OVR 순
  const bats = rows.filter(r => r.bat).sort((a, b) => (a.bat.lowData ? 1 : 0) - (b.bat.lowData ? 1 : 0) || (b.bat.ovr ?? 0) - (a.bat.ovr ?? 0));
  const pits = rows.filter(r => r.pit).sort((a, b) => (b.pit.line?.pitches ?? 0) - (a.pit.line?.pitches ?? 0));
  const lgB = leagueCardAvg('bat'), lgP = leagueCardAvg('pit');
  const tb = avgStats(bats.map(r => r.bat), 'PA'), tp = avgStats(pits.map(r => r.pit), 'pitches');
  const items = [];
  Object.keys(BAT_KR).forEach(k => { if (tb[k] != null && lgB[k]) items.push({ side: '타선', key: k, label: BAT_KR[k], v: tb[k], lg: lgB[k], diff: tb[k] - lgB[k] }); });
  Object.keys(PIT_KR).forEach(k => { if (tp[k] != null && lgP[k]) items.push({ side: '투수진', key: k, label: PIT_KR[k], v: tp[k], lg: lgP[k], diff: tp[k] - lgP[k] }); });
  const sorted = [...items].sort((a, b) => b.diff - a.diff);
  const hand = { L: 0, R: 0, S: 0 };
  roster.forEach(p => { const tbs = p.throwBat || ''; if (/좌타|L$/i.test(tbs)) hand.L++; else if (/양타|S$/i.test(tbs)) hand.S++; else if (tbs) hand.R++; });
  return {
    roster, rows, bats, pits, items,
    strengths: sorted.filter(x => x.diff > 3).slice(0, 4),
    weaknesses: sorted.filter(x => x.diff < -3).reverse().slice(0, 4),
    matched: rows.filter(r => r.bat || r.pit).length,
    hand,
  };
}
