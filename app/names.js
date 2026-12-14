// 선수 이름 맞추기. 같은 선수인데 표기가 다른 경우(모양만 같은 글자, 괄호 순서, 닉네임 변경)를 흡수한다.
const FOLD = { 'ο': 'o', 'о': 'o', 'ѕ': 's', 'а': 'a', 'е': 'e', 'і': 'i', 'с': 'c', 'р': 'p', 'х': 'x', 'у': 'y', 'α': 'a', 'ν': 'v', 'ι': 'i', 'κ': 'k', '一': 'ー', '―': 'ー', '—': 'ー', '－': 'ー' };
const fold = (s) => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').normalize('NFKC').toLowerCase().replace(/./gu, c => FOLD[c] ?? c);
const PUNCT = /[\s_\-~.·・、,。ʚɞ˗ˋˏˎˊ「」『』()（）［］\[\]{}<>《》【】!?！？:：;'"`^*+=|/\\@#$%&]/gu;
export const norm = (s) => fold(s).replace(PUNCT, '');
// 낱말 순서가 달라도 같게: "Haru( 하루 )" = "하루（Haru）"
const tok = (s) => fold(s).split(PUNCT).filter(Boolean).sort().join('|');
// 닉네임이 바뀐 선수 (같은 줄 = 같은 선수)
const ALIAS = [['にゃんこ3K', 'にゃんこ65K'], ['낑깡__', '오띵__'], ['쟈가리코', 'じゃが一'], ['Ainy4', 'あいにゃ', 'Ainy4／あいにゃ']];
const aliasOf = {};
ALIAS.forEach(g => g.forEach(n => { aliasOf[norm(n)] = g.map(norm); }));

// names: 찾을 대상 이름들 → 색인. value(n)은 색인에 넣을 값(기본은 이름 그대로)
export function makeIndex(names, value = (n) => n) {
  const ix = { n: {}, t: {}, list: [] };
  names.forEach(name => {
    const v = value(name); const k = norm(name); if (!k) return;
    if (!(k in ix.n)) ix.n[k] = v;
    const t = tok(name); if (t && !(t in ix.t)) ix.t[t] = v;
    ix.list.push([k, v]);
  });
  return ix;
}
export function findIn(ix, name) {
  if (!ix || !name) return null;
  const k = norm(name); if (!k) return null;
  if (k in ix.n) return ix.n[k];
  for (const a of aliasOf[k] || []) if (a in ix.n) return ix.n[a];
  const t = tok(name); if (t in ix.t) return ix.t[t];
  // 한쪽이 다른 쪽을 포함 (5글자 이상, 후보가 하나뿐일 때만)
  if (k.length >= 5) { const c = ix.list.filter(([x]) => x.length >= 5 && (x.includes(k) || k.includes(x))); const u = [...new Set(c.map(x => x[1]))]; if (u.length === 1) return u[0]; }
  return null;
}
export const sameName = (a, b) => !!a && !!b && findIn(makeIndex([a]), b) !== null;
