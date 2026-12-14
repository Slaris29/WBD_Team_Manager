// 사용법: node scripts/slim-analytics.mjs <분석기 내보내기.json> [라벨]
// 결과: data/analytics.json (사이트가 처음 열릴 때 기본으로 읽는 분석기 스냅샷)
import { readFileSync, writeFileSync } from 'node:fs';
import { slimAnalytics } from '../app/slim.js';

const [, , src, label] = process.argv;
if (!src) { console.error('사용법: node scripts/slim-analytics.mjs <export.json> [라벨]'); process.exit(1); }
const full = JSON.parse(readFileSync(src, 'utf8'));
const slim = slimAnalytics(full, label);
const out = new URL('../data/analytics.json', import.meta.url);
writeFileSync(out, JSON.stringify(slim));
console.log(`타자 ${Object.keys(slim.batters).length} · 투수 ${Object.keys(slim.pitchers).length} · 경기 ${slim.games.length} → data/analytics.json`);
