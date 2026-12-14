import { html, useState, useEffect } from '../../vendor/htm-preact.mjs';
import { useStore, update, uid, getState, replaceState, defaultState, downloadJSON, readFileJSON, makeShareLink, STORAGE_KEY } from '../store.js';
import { useAnalytics, importAnalyticsFile, resetAnalytics, loadAnalyzerManifest, groupsKey } from '../data.js';
import { syncFromAnalyzer, runSync } from '../sync.js';
import { Card, FileButton } from '../ui.js';

// 테스트용: 지난 시즌(26 Summer) 로스터·일정을 불러오고 실제 경기 기록을 붙인 뒤, "오늘"을 시즌 중간으로 돌린다
export async function startTestSeason() {
  const r = await fetch('data/sample.json', { cache: 'no-cache' });
  if (!r.ok) { alert('예시 데이터를 못 불러왔어요'); return; }
  const o = await r.json();
  o.meta = { ...(o.meta || {}), debugDate: '2026-07-18', test: true };
  replaceState(o);
  try { await syncFromAnalyzer((d, n) => window.dispatchEvent(new CustomEvent('tm-sync', { detail: n ? `${d}/${n}` : '…' }))); }
  catch (e) { alert('경기 기록을 못 읽었어요. 로스터와 일정만 불러왔어요.\n' + e.message); }
  window.dispatchEvent(new CustomEvent('tm-sync', { detail: '' }));
}

export function Settings() {
  const s = useStore();
  const an = useAnalytics();
  const [groups, setGroups] = useState(null);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const S = (fn) => update(x => { fn(x.season); });
  useEffect(() => { loadAnalyzerManifest(s.season).then(setGroups); }, []);
  const share = async () => {
    try { const u = await makeShareLink(getState()); setLink(u); await navigator.clipboard?.writeText(u); } catch (e) { alert('링크를 못 만들었어요: ' + e.message); }
  };
  return html`<div>
    <h2>설정</h2>
    <div class="grid2">
      <${Card} title="시즌 규칙">
        <label class="field"><span>시즌 이름</span><input class="input w100" value=${s.season.name} onInput=${e => S(x => { x.name = e.target.value; })} /></label>
        <div class="field"><span>라운드당 투수 1명 투구수 한도</span><div class="row gap6 wrap">
          <input class="input" type="number" style="width:90px" value=${s.season.pitchLimit} onInput=${e => S(x => { x.pitchLimit = Number(e.target.value) || 0; })} />
          <button class="btn sm" onClick=${() => S(x => { x.pitchLimit = 150; })}>7팀 · 150구</button><button class="btn sm" onClick=${() => S(x => { x.pitchLimit = 200; })}>9팀 · 200구</button></div></div>
        <label class="row gap6 small"><input type="checkbox" checked=${s.season.heavy.on} onChange=${e => S(x => { x.heavy.on = e.target.checked; })} /> 한 경기에 많이 던지면 추가 차감 (26 Summer 방식)</label>
        ${s.season.heavy.on && html`<div class="row gap6 small mt6 wrap">한 경기 <input class="input sm" type="number" style="width:60px" value=${s.season.heavy.threshold} onInput=${e => S(x => { x.heavy.threshold = Number(e.target.value) || 0; })} />구를 넘는 부분은
          <input class="input sm" type="number" style="width:60px" value=${s.season.heavy.pct} onInput=${e => S(x => { x.heavy.pct = Number(e.target.value) || 0; })} />% 더 차감</div>
          <div class="small muted mt4">정확한 공식은 새 시즌 규칙이 나오면 맞출게요. 지금은 대략 계산이에요.</div>`}
        <div class="field mt12"><span>라운드 기간 (경기 날짜로 라운드를 자동으로 나눠요)</span>
          ${s.season.rounds.map((r, i) => html`<div class="row gap4 mt4 wrap">
            <input class="input sm" style="width:90px" value=${r.name} onInput=${e => S(x => { x.rounds[i].name = e.target.value; })} />
            <input class="input sm" type="date" value=${r.start} onInput=${e => S(x => { x.rounds[i].start = e.target.value; })} /> ~
            <input class="input sm" type="date" value=${r.end} onInput=${e => S(x => { x.rounds[i].end = e.target.value; })} />
            <button class="btn sm ghost" onClick=${() => S(x => { x.rounds.splice(i, 1); })}>✕</button></div>`)}
          <button class="btn sm mt4" onClick=${() => S(x => { x.rounds.push({ id: uid('r'), name: (x.rounds.length + 1) + '라운드', start: '', end: '' }); })}>+ 라운드</button>
        </div>
      <//>

      <${Card} title="분석기 연결">
        <div class="field"><span><b>이번 시즌 기간</b> — 여기서 고른 기간의 경기 기록으로 결과·투구수를 자동으로 채우고, "분석기에서 보기"도 이 기간으로 열려요</span>
          ${groups === null ? html`<div class="small muted">분석기 경기 목록 불러오는 중…</div>` : groups.length === 0 ? html`<div class="small muted">분석기 경기 목록을 못 불러왔어요.</div>`
            : groups.map(g => html`<label class="row gap6 small" style="padding:2px 0"><input type="checkbox" checked=${s.season.analyzerGroups.includes(g.id)} onChange=${e => S(x => { x.analyzerGroups = e.target.checked ? [...x.analyzerGroups, g.id] : x.analyzerGroups.filter(z => z !== g.id); })} /> ${g.name} <span class="muted">${g.category} · ${g.files}경기</span></label>`)}
        </div>
        <div class="row gap6 wrap"><button class="btn pri" disabled=${busy || !s.season.analyzerGroups.length || s.teams.length < 2} onClick=${async () => { setBusy(true); await runSync(); setBusy(false); }}>🔄 지금 경기 기록 동기화</button>
          <span class="small muted">${s.meta?.lastSync ? '마지막: ' + s.meta.lastSync.slice(0, 16).replace('T', ' ') : '아직 안 함'}</span></div>
        <div class="small muted mt6">분석기 저장소에 경기 파일이 올라오면, 선수 이름으로 어느 팀 경기인지 찾아서 점수와 투수별 투구수를 넣어요. 손으로 고친 점수는 덮어쓰지 않아요.</div>
        <hr />
        <div class="small"><b>선수 기록 (강점·약점·공략법)</b> <span class="muted">화면 위 "이번 시즌 / 통산"으로 바꿔 볼 수 있고, 선수 전체 정보 창에서는 시즌별로 골라 볼 수 있어요.</span></div>
        ${[['season', '이번 시즌', an.season], ['career', '통산', an.career]].map(([k, name, a]) => html`<div class="mt6">
          <div class="small">${name}: <b>${a ? a.label : k === 'season' ? '없음 (통산으로 대신 보여 줘요)' : '없음'}</b> ${a && html`<span class="muted">(타자 ${Object.keys(a.batters || {}).length} · 투수 ${Object.keys(a.pitchers || {}).length} · 경기 ${(a.games || []).length}${a._source === 'import' ? ' · 내가 가져온 파일' : ' · 사이트 기본'})</span>`}</div>
          <div class="row gap6 wrap mt4">
            <${FileButton} label=${`📥 ${name} 기록 가져오기`} onFile=${async f => { try { const x = await importAnalyticsFile(f, k); alert(`가져왔어요: 타자 ${Object.keys(x.batters).length}명 · 투수 ${Object.keys(x.pitchers).length}명`); } catch (e) { alert('가져오기 실패: ' + e.message); } }} />
            ${a?._source === 'import' && html`<button class="btn" onClick=${() => resetAnalytics(k)}>사이트 기본으로 되돌리기</button>`}
            ${a && html`<button class="btn" onClick=${() => { const { _source, _key, ...rest } = a; downloadJSON(rest, k === 'season' ? `${groupsKey(s.season.analyzerGroups) || 'season'}.json` : 'analytics.json'); }}>줄인 파일 저장</button>`}
          </div></div>`)}
        <div class="small muted mt6">강점·약점은 분석기가 계산한 결과라서 경기 기록 동기화만으로는 바뀌지 않아요. 분석기에서 이번 시즌 경기만 켜고 "내보내기 → 분석 데이터 풀 패키지"로 받은 파일을 "이번 시즌 기록 가져오기"에 넣으면 갱신돼요. "줄인 파일 저장"으로 받은 파일을 저장소의 data/season/ 폴더(통산은 data/analytics.json)에 올리면 모두에게 적용돼요.</div>
        <label class="field mt12"><span>분석기 주소</span><input class="input w100" value=${s.season.analyzerUrl} onInput=${e => S(x => { x.analyzerUrl = e.target.value; })} /></label>
      <//>

      <${Card} title="백업 · 팀원 공유">
        <div class="row gap6 wrap">
          <button class="btn pri" onClick=${() => downloadJSON(getState(), `wbd-team-${new Date().toISOString().slice(0, 10)}.json`)}>💾 백업 파일 저장</button>
          <${FileButton} label="📂 백업 파일 불러오기" onFile=${async f => { try { const o = await readFileJSON(f); if (!o.teams || !o.players) throw new Error('팀 운영 센터 백업 파일이 아니에요'); if (confirm('지금 데이터를 이 파일 내용으로 바꿀까요?')) replaceState(o); } catch (e) { alert('불러오기 실패: ' + e.message); } }} />
          <button class="btn" onClick=${share}>🔗 공유 링크 만들기</button>
        </div>
        ${link && html`<div class="mt6"><input class="input w100 small" readonly value=${link} onFocus=${e => e.target.select()} /><div class="small muted mt4">링크를 복사했어요 (${Math.round(link.length / 1024)}KB). 팀원이 이 링크로 열면 지금 로스터·일정·라인업·작전을 그대로 볼 수 있어요. 만든 시점의 복사본이라, 고친 뒤에는 새로 만들어 보내야 해요. 링크가 너무 길다고 나오면 백업 파일을 보내 주세요.</div></div>`}
        <div class="small muted mt6">데이터는 이 브라우저에만 저장돼요. 브라우저 기록을 지우면 사라지니 가끔 백업해 주세요.</div>
      <//>

      <${Card} title="테스트 · 초기화">
        <div class="small muted" style="margin-bottom:6px">지난 시즌(26 Summer) 로스터·일정·실제 경기 기록을 불러와서, "오늘"을 시즌 중 아무 날로 바꿔 가며 기능을 시험할 수 있어요. 지금 데이터는 지워지니 먼저 백업해 주세요.</div>
        <div class="row gap6 wrap">
          <button class="btn" disabled=${busy} onClick=${async () => { if (!confirm('지금 데이터를 지우고 26 Summer 테스트 시즌을 불러올까요?')) return; setBusy(true); await startTestSeason(); setBusy(false); location.hash = '#/match'; }}>🧪 26 Summer로 테스트 시작</button>
          ${!s.meta?.debugDate && s.games.length > 0 && html`<button class="btn" onClick=${() => update(x => { x.meta.debugDate = [...new Set(x.games.map(g => g.date).filter(Boolean))].sort()[0] || new Date().toISOString().slice(0, 10); })}>지금 데이터에서 가상 날짜 켜기</button>`}
          <a class="btn" href="legacy/v1.html" target="_blank">예전 버전 열기</a>
          <button class="btn danger" onClick=${() => { if (confirm('모든 데이터를 지우고 처음 상태로 돌릴까요? 되돌릴 수 없어요.')) { localStorage.removeItem(STORAGE_KEY); replaceState(defaultState()); location.hash = '#/match'; } }}>전체 초기화</button>
        </div>
        ${busy && html`<div class="small warn mt6">읽는 중이에요…</div>`}
      <//>
    </div>
  </div>`;
}
