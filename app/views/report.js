// 해체 분석 전문: 목록(#/report) + 선수별 본문(#/report/<id>)
import { html, useState, useEffect, useRef } from '../../vendor/htm-preact.mjs';
import { useStore } from '../store.js';
import { useAnalytics, allReports, reportOf } from '../data.js';
import { Card, Empty, Photo, go } from '../ui.js';

const cache = {};
async function loadReport(id) {
  if (cache[id]) return cache[id];
  const r = await fetch(`data/reports/${id}.json`, { cache: 'no-cache' });
  if (!r.ok) throw new Error('본문 파일을 찾지 못했어요');
  cache[id] = await r.json();
  return cache[id];
}

export function Report({ arg }) {
  useAnalytics();
  return arg ? html`<${Doc} id=${arg} key=${arg} />` : html`<${Index} />`;
}

function Index() {
  const s = useStore();
  const [q, setQ] = useState('');
  const [mineOnly, setMineOnly] = useState('all');
  const list = allReports();
  const owner = new Map(); Object.values(s.players).forEach(p => { const r = reportOf(p); if (r && !owner.has(r)) owner.set(r, p); });
  const teamOf = (r) => { const p = owner.get(r); const t = p && s.teams.find(tm => tm.roster.includes(p.id)); return { p, t }; };
  const rows = list.map(r => ({ r, ...teamOf(r) })).filter(x => {
    if (q && !x.r.names.some(n => n.toLowerCase().includes(q.toLowerCase()))) return false;
    if (mineOnly !== 'all' && x.t?.id !== mineOnly) return false;
    return true;
  }).sort((a, b) => a.r.names[0].localeCompare(b.r.names[0]));
  return html`<div>
    <div class="row gap8 wrap" style="margin-bottom:10px"><h2 style="margin:0">해체 분석</h2><span class="muted small">${list.length}명 · 지난 시즌까지 기준</span></div>
    <div class="row gap6 wrap" style="margin-bottom:10px">
      <input class="input" placeholder="선수 이름 검색" value=${q} onInput=${e => setQ(e.target.value)} style="width:200px" />
      ${s.teams.length > 0 && html`<select class="input" value=${mineOnly} onChange=${e => setMineOnly(e.target.value)}><option value="all">전체 선수</option>${s.teams.map(t => html`<option value=${t.id}>${t.name}</option>`)}</select>`}
      <span class="muted small">${rows.length}명</span>
    </div>
    ${list.length === 0 ? html`<${Empty}>해체 분석 자료를 불러오는 중이거나 없어요<//>` : html`<div class="rep-grid">
      ${rows.map(({ r, p, t }) => html`<a class="rep-card" href=${'#/report/' + r.id}>
        <div class="row gap8">${p ? html`<${Photo} p=${p} size=${30} />` : ''}<div class="grow"><b>${r.names[0]}</b> <span class="pill">${r.kind}</span>${t ? html` <span class="xs" style=${`color:${t.color}`}>${t.short || t.name}</span>` : ''}</div></div>
        <div class="small muted clamp3">${r.concl}</div></a>`)}
    </div>`}
  </div>`;
}

function Doc({ id }) {
  const [doc, setDoc] = useState(cache[id] || null);
  const [err, setErr] = useState('');
  const body = useRef(null);
  const [toc, setToc] = useState([]);
  useEffect(() => { loadReport(id).then(setDoc).catch(e => setErr(e.message)); window.scrollTo(0, 0); }, [id]);
  useEffect(() => {
    if (!doc || !body.current) return;
    const hs = [...body.current.querySelectorAll('h2')];
    hs.forEach((h, i) => { h.id = 'sec-' + i; });
    setToc(hs.map((h, i) => ({ i, t: h.textContent })));
    body.current.querySelectorAll('table').forEach(t => { if (!t.parentElement.classList.contains('scroll-x')) { const w = document.createElement('div'); w.className = 'scroll-x'; t.parentNode.insertBefore(w, t); w.appendChild(t); } });
  }, [doc]);
  const jump = (i) => document.getElementById('sec-' + i)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (err) return html`<${Empty}>${err} <a class="link" href="#/report">목록으로</a><//>`;
  if (!doc) return html`<${Empty}>불러오는 중…<//>`;
  return html`<div class="doc-wrap">
    <div class="row gap6 wrap" style="margin-bottom:10px">
      <button class="btn sm" onClick=${() => (history.length > 1 ? history.back() : go('report'))}>← 돌아가기</button>
      <a class="btn sm" href="#/report">전체 목록</a>
    </div>
    <div class="doc-grid">
      <aside class="doc-toc">${toc.map(x => html`<a onClick=${() => jump(x.i)}>${x.t}</a>`)}</aside>
      <article class="doc card">
        <h1>${doc.name} <span class="muted">${doc.kind} 해체 분석</span></h1>
        ${doc.lead && html`<p class="doc-lead">${doc.lead}</p>`}
        <div ref=${body} dangerouslySetInnerHTML=${{ __html: doc.html }} />
      </article>
    </div>
  </div>`;
}
