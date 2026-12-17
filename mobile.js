// ===== DWG 뷰어 폰 버전: 터치 · 돋보기 · 큰 버튼 · 최근 목록 · DWG 변환(폰 안에서) =====
'use strict';
const MVER = '폰 v1.4';
App.TOL = 2.4;
window.__mock = {
  goStartupFile: () => '', goVersion: () => MVER, goConfirmClose: () => true, goQuit: () => true, goNewWindow: () => true,
  goSetTitle: (t) => { const n = document.getElementById('mName'); if (n) n.textContent = String(t || '').replace(/\s*—\s*DWG 뷰어.*$/, '').replace(/^DWG 뷰어.*$/, '') || 'DWG 뷰어'; },
  goOpenDialog: () => { M.pick(); return ''; },
};
const SV = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`;
const IC = {
  open: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  dim: '<path d="M4 8v8M20 8v8M4 12h16M7 9.5 4 12l3 2.5M17 9.5 20 12l-3 2.5"/>',
  dist: '<path d="M3 17 17 3l4 4L7 21z"/><path d="m7 13 2 2M10 10l2 2M13 7l2 2"/>',
  ang: '<path d="M4 20h16M4 20 16 6"/><path d="M11 20a7 7 0 0 0-2-5"/>',
  area: '<path d="M4 5h16v14H4z"/><path d="m4 11 6-6M4 17l12-12M8 19 20 7M14 19l6-6"/>',
  line: '<path d="M4 20 20 4"/><circle cx="4" cy="20" r="1.8"/><circle cx="20" cy="4" r="1.8"/>',
  rot: '<path d="M20 12a8 8 0 1 1-3-6.2"/><path d="M20 4v5h-5"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>',
  rad: '<circle cx="12" cy="12" r="8"/><path d="M12 12l6-5"/>',
  dia: '<circle cx="12" cy="12" r="8"/><path d="M6 18 18 6"/>',
  aln: '<path d="M5 15 15 5M8 18 18 8M4 14l4 4M14 4l4 4"/>',
  angd: '<path d="M4 20h16M4 20 15 5"/><path d="M14 20a10 10 0 0 0-3-7"/><path d="m12 11 2 2"/>',
  cont: '<path d="M3 8v8M12 8v8M21 8v8M3 12h18"/>',
  bn: '<circle cx="12" cy="12" r="8"/><path d="M11 9l2-1v8"/>',
  set: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
  id: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><circle cx="12" cy="12" r="3"/>',
  pts: '<path d="M5 18 9 6l10 4-4 9z"/><circle cx="5" cy="18" r="1.5"/><circle cx="9" cy="6" r="1.5"/><circle cx="19" cy="10" r="1.5"/>',
  move: '<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  del: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  ze: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  layer: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  bg: '<circle cx="12" cy="12" r="8"/><path d="M12 4v16a8 8 0 0 0 0-16z" fill="currentColor"/>',
  snap: '<rect x="8" y="8" width="8" height="8"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  ortho: '<path d="M5 19V5M5 19h14"/>',
  img: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 8"/>',
  save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  hlp: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17v.5"/>',
};

const M = {
  // ---------- 화면 만들기 ----------
  build() {
    const h = (html) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; };
    document.body.appendChild(h(`<div id="mTop"><button id="mOpenB" aria-label="도면 열기">${SV(IC.open)}</button><div id="mName">DWG 뷰어</div><span id="mScale"></span><button id="mMoreB" aria-label="더보기">${SV(IC.more)}</button></div>`));
    const bar = [['MDIM', '치수', IC.dim], ['DIST', '거리', IC.dist], ['MANG', '각도', IC.ang], ['MAREA', '면적', IC.area], ['LINE', '선', IC.line], ['ROTATE', '회전', IC.rot], ['UNDO', '되돌리기', IC.undo]];
    document.body.appendChild(h(`<div id="mBar">${bar.map(([c, t, i]) => `<button data-c="${c}">${SV(i)}<span>${t}</span></button>`).join('')}</div>`));
    document.body.appendChild(h(`<div id="mCmd"><div id="mCmdTop"><span id="mCmdName"></span></div><div id="mCmdRow"><button id="mPadB">숫자 입력</button><button id="mBnB">풍선 설정</button><button id="mOkB" class="ok">완료</button><button id="mEscB" class="cancel">취소</button></div></div>`));
    // 데스크톱 명령줄 요소를 폰 막대로 옮김 (앱이 그대로 글을 바꿔 줌)
    $('mCmdTop').appendChild($('cmdPrompt'));
    $('mCmdRow').insertBefore($('cmdKw'), $('mPadB'));
    document.body.appendChild(h('<div id="mRes"><span></span></div>'));
    document.body.appendChild(h('<canvas id="mLoupe" width="280" height="280"></canvas>'));
    document.body.appendChild(h('<div id="mSheetBack"></div>'));
    const g = (title, items) => `<h3>${title}</h3><div class="mGrid">${items.map(([c, t, i]) => `<button data-c="${c}">${SV(i)}<span>${t}</span></button>`).join('')}</div>`;
    document.body.appendChild(h(`<div class="mSheet" id="mMore"><div class="grab"></div>
      ${g('치수', [['DIMLINEAR', '수평·수직<br>(두 점)', IC.dim], ['DIMALIGNED', '비스듬한<br>치수', IC.aln], ['DIMRADIUS', '반지름', IC.rad], ['DIMDIAMETER', '지름', IC.dia], ['DIMANGULAR', '각도 치수', IC.angd], ['DIMCONTINUE', '연속 치수', IC.cont], ['BN', '번호 풍선', IC.bn], ['@BIGDIM', '치수 글자<br>크기', IC.set], ['DIMSET', '치수 설정', IC.set]])}
      ${g('재기 · 편집', [['ID', '좌표', IC.id], ['AREA', '면적<br>(점 찍기)', IC.pts], ['MOVE', '이동', IC.move], ['COPY', '복사', IC.copy], ['ERASE', '지우기', IC.del], ['REDO', '다시 실행', IC.redo]])}
      ${g('보기', [['ZE', '전체 보기', IC.ze], ['@LAYER', '레이어', IC.layer], ['@BG', '배경<br>밝게·어둡게', IC.bg], ['@SNAP', '자석(스냅)', IC.snap], ['@ORTHO', '직교', IC.ortho]])}
      ${g('파일', [['@OPEN', '도면 열기', IC.open], ['@IMG', '그림 저장·<br>공유', IC.img], ['@DXF', 'DXF 저장', IC.save], ['HELP', '사용법', IC.hlp], ['@INFO', '정보', IC.info]])}
    </div>`));
    document.body.appendChild(h(`<div class="mSheet" id="mPad"><div class="grab"></div><div id="mPadShow" data-ph="길이 (방향은 50<90 처럼 각도)"></div><div id="mPadKeys">
      ${['7', '8', '9', '⌫', '4', '5', '6', '-', '1', '2', '3', ',', '0', '.', '<', '확인'].map((k) => `<button class="${k === '확인' ? 'go' : /[⌫,<-]/.test(k) ? 'fn' : ''}" data-k="${k}">${k === '<' ? '&lt;<small style="font-size:11px;display:block;opacity:.7">방향</small>' : k}</button>`).join('')}</div></div>`));
    document.body.appendChild(h(`<div class="mSheet" id="mDimSize"><div class="grab"></div><h3>새로 넣는 치수 글자 크기 (화면에 보이는 크기 기준)</h3><div class="mGrid" id="mDimSizes"></div><div class="mInfo">· 확대·축소한 지금 화면에서 이 크기로 보이게 넣어요<br>· 「도면 그대로」는 도면에 정해진 치수 크기를 써요<br>· 이미 넣은 치수는 안 바뀌어요 — 되돌리기 후 다시 넣으면 돼요</div></div>`));
    document.body.appendChild(h('<div class="mSheet" id="mLayers"><div class="grab"></div><h3>레이어 — 눌러서 켜고 끄기</h3><div id="mLayerList"></div></div>'));
    document.body.appendChild(h(`<div class="mSheet" id="mHelp"><div class="grab"></div><h3>사용법</h3><div class="mInfo">
      <b>손가락</b><br>
      · 두 손가락 벌리기·오므리기 → 확대·축소<br>
      · 한 손가락 끌기 → 화면 이동 (명령 중에는 두 손가락으로 이동)<br>
      · 두 번 톡톡 → 도면 전체 보기<br>
      · 점 찍을 때: 짧게 톡 = 바로 찍힘 / 꾹 누르거나 끌면 돋보기 → 맞추고 떼면 찍힘<br>
      · 끝점·중심에 자석처럼 붙어요 (더보기 → 자석으로 끄고 켜기)<br><br>
      <b>아래 버튼</b><br>
      · 치수: 선·원·호를 탭 → 치수 놓을 곳 탭<br>
      · 거리: 두 점을 차례로 탭<br>
      · 각도: 두 선을 차례로 탭<br>
      · 면적: 닫힌 영역 안쪽을 탭 (구멍 뺀 면적도 같이) / [점 찍기] / [도형 고르기]<br>
      · 선: 점 탭 → 다음 점 탭, 또는 [숫자 입력]으로 길이 (50&lt;90 = 위로 50)<br>
      · 회전: 돌릴 것 탭 → [완료] → 중심 탭 → 각도<br><br>
      <b>명령 중 버튼</b><br>
      · [완료] 다 했을 때 · [취소] 그만두기 · [숫자 입력] 길이·각도를 숫자로<br><br>
      <b>저장</b><br>
      · 더보기 → 그림 저장·공유 (지금 화면을 그림으로)<br>
      · 더보기 → DXF 저장 (넣은 치수까지 도면 파일로)
    </div></div>`));
    document.body.appendChild(h(`<div class="mSheet" id="mInfo"><div class="grab"></div><h3>정보</h3><div class="mInfo">
      <b>DWG 뷰어 ${MVER}</b><br>도면 파일은 이 폰 안에서만 열고 처리해요. 어디로도 보내지 않아요.<br><br>
      <b>DWG 변환기</b>: GNU LibreDWG 0.14 (dwg2dxf) — GPL-3.0 라이선스<br>
      원본 코드: <a href="https://github.com/LibreDWG/libredwg/tree/33bfac1" target="_blank" rel="noopener">github.com/LibreDWG/libredwg</a> · <a href="https://www.gnu.org/software/libredwg/" target="_blank" rel="noopener">gnu.org/software/libredwg</a><br>
      라이선스 전문: <a href="https://www.gnu.org/licenses/gpl-3.0.html" target="_blank" rel="noopener">gnu.org/licenses/gpl-3.0</a><br>
      WASI 연결: browser_wasi_shim (MIT / Apache-2.0)</div></div>`));
    document.body.appendChild(h('<input type="file" id="mFile" accept=".dwg,.dxf,application/acad,image/vnd.dwg,application/dxf,*/*" hidden>'));

    $('mOpenB').onclick = () => M.pick();
    $('mMoreB').onclick = () => M.sheet('mMore');
    $('mSheetBack').onclick = () => M.sheet(null);
    $('mFile').onchange = (ev) => { const f = ev.target.files[0]; ev.target.value = ''; if (f) M.openFile(f); };
    document.querySelectorAll('#mBar button, #mMore button').forEach((b) => (b.onclick = () => M.cmd(b.dataset.c)));
    $('mOkB').onclick = () => app.submitInput('');
    $('mEscB').onclick = () => M.esc();
    // 치수 설정 창: 글자 크기는 폰 전용 [치수 글자크기]에서 정하니 겹치는 칸은 숨기고 안내
    ['dsAuto', 'dsTxt', 'dsAsz'].forEach((id) => { const r = $(id) && $(id).closest('.row'); if (r) r.style.display = 'none'; });
    if ($('dsDec')) { const hn = document.createElement('div'); hn.className = 'hint'; hn.textContent = '치수 글자 크기는 [더보기 → 치수 글자크기]에서 바꿔요'; $('dsDec').closest('.row').before(hn); }
    if ($('dsLfacPick')) $('dsLfacPick').textContent = '치수 탭해서 맞추기';
    $('mBnB').onclick = () => { M._bnUser = true; UI.openWin('winBN'); UI.bnRefresh(app); };
    $('mPadB').onclick = () => {
      const r = app.req; const pt = ($('cmdPrompt').textContent || '');
      $('mPadShow').setAttribute('data-ph', /각도/.test(pt) ? '각도 (90 = 시계 반대 방향, -90 = 시계 방향)' : r && r.type === 'text' ? '숫자' : '길이 (방향까지: 50<90 → 위로 50)');
      M.padVal = ''; M.padShow(); M.sheet('mPad');
    };
    $('mPadKeys').onclick = (ev) => { const b = ev.target.closest('button'); if (b) M.padKey(b.dataset.k); };
    $('mDimSizes').onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return; try { localStorage.setItem('dwgm_dimpx', b.dataset.v); } catch (e) { } M.renderDimSize(); const t = M.dimSizes.find((x) => String(x[0]) === b.dataset.v); M.sheet(null); M.res('치수 글자 크기: ' + (t ? t[1] : b.dataset.v), 'ok'); };
    $('mScale').onclick = () => app.run && Cmds.find('DIMLFAC') && app.run('DIMLFAC');
  },
  sheet(id) {
    document.querySelectorAll('.mSheet').forEach((s) => s.classList.toggle('show', s.id === id));
    $('mSheetBack').classList.toggle('show', !!id);
    if (id === 'mLayers') M.renderLayers();
    if (id === 'mMore') M.syncToggles();
  },
  dimPx() { let v = null; try { v = localStorage.getItem('dwgm_dimpx'); if (v === null && localStorage.getItem('dwgm_bigdim') === '0') v = '0'; } catch (e) { } return v === null ? 18 : +v; },
  bigDim() { return M.dimPx() > 0; },
  dimSizes: [[0, '도면 그대로'], [14, '작게'], [18, '보통'], [24, '크게'], [32, '아주 크게']],
  renderDimSize() {
    const cur = M.dimPx();
    $('mDimSizes').innerHTML = M.dimSizes.map(([v, t]) => `<button data-v="${v}" class="${v === cur ? 'on' : ''}"><span style="font-size:${v ? Math.min(v, 26) : 13}px;font-weight:700">${v ? '25.00' : 'Aa'}</span><span>${t}</span></button>`).join('');
  },
  syncToggles() {
    const s = app.settings; const set = (c, on) => { const b = document.querySelector(`#mMore button[data-c="${c}"]`); if (b) b.classList.toggle('on', on); };
    set('@BIGDIM', M.bigDim()); set('@SNAP', !!s.osnapOn); set('@ORTHO', !!s.ortho); set('@BG', !s.dark);
  },
  cmd(c) {
    M.sheet(null);
    if (c[0] === '@') {
      const s = app.settings;
      if (c === '@OPEN') return M.pick();
      if (c === '@LAYER') return app.doc ? M.sheet('mLayers') : M.res('먼저 도면을 열어 주세요', 'err');
      if (c === '@BG') { app.toggle('bg'); M.res(s.dark ? '배경: 어둡게' : '배경: 밝게'); return; }
      if (c === '@BIGDIM') { M.renderDimSize(); M.sheet('mDimSize'); return; }
      if (c === '@SNAP') { s.osnapOn = !s.osnapOn; app.saveSettings(); M.res(s.osnapOn ? '자석(스냅) 켬 — 끝점·중심에 달라붙어요' : '자석(스냅) 끔'); return; }
      if (c === '@ORTHO') { s.ortho = !s.ortho; app.saveSettings(); M.res(s.ortho ? '직교 켬 — 가로·세로로만 그려요' : '직교 끔'); return; }
      if (c === '@IMG') return M.saveImage();
      if (c === '@DXF') return M.saveDxf();
      if (c === '@INFO') return M.sheet('mInfo');
      return;
    }
    if (c === 'HELP') { M.sheet('mHelp'); return; }
    app.run(c, true);
  },
  esc() {
    if (app.box) { app.box = null; app.requestFrame(); }
    if (app.req) { app.cancelReq(); return; }
    if (app.sel.size) app.userSel([]);
  },
  // ---------- 결과 줄 ----------
  res(msg, kind) {
    const r = $('mRes'), s = r.firstChild;
    s.textContent = msg; s.className = kind || '';
    r.classList.add('show');
    clearTimeout(M._rt);
    M._rt = setTimeout(() => r.classList.remove('show'), kind === 'ok' ? 9000 : 4000);
  },
  // ---------- 명령 중 막대 ----------
  syncCmd() {
    const on = !!app.cmdRunning;
    $('mCmd').classList.toggle('show', on);
    if (on) { const c = Cmds.find(app.cmdRunning); $('mCmdName').textContent = c ? (c.title || c.name).replace(/\s*\(.*$/, '') : app.cmdRunning; }
    document.querySelectorAll('#mBar button').forEach((b) => b.classList.toggle('on', b.dataset.c === app.cmdRunning));
    if (!on && $('mPad').classList.contains('show')) M.sheet(null);
    // 결과 줄이 명령 막대에 가리지 않게
    $('mRes').style.bottom = on ? ($('mCmd').offsetHeight + 10) + 'px' : '';
  },
  // ---------- 폰 말로 바꾼 안내 ----------
  // PC용 안내(클릭·Enter·Esc·지정)를 폰 말로 바꾸고, [가(A)/나(B)] 선택지는 버튼으로 만듦
  phoneText(t) {
    if (!t) return t;
    let x = String(t).trim(), cnt = '';
    const cm = /\s*\((\d+)개\)\s*$/.exec(x); if (cm) { cnt = ` · ${cm[1]}개 골랐어요`; x = x.slice(0, cm.index).trim(); }
    const D = {
      '첫 번째 보조선 원점 지정 또는 <객체 선택은 Enter>:': '첫 번째 점을 탭하세요',
      '두 번째 보조선 원점 지정:': '두 번째 점을 탭하세요',
      '치수선 위치 지정 또는 [수평(H)/수직(V)]:': '치수선 놓을 곳을 탭하세요',
      '치수선 위치 지정:': '치수선 놓을 곳을 탭하세요',
      '호 또는 원 선택:': '원이나 호의 테두리를 탭하세요',
      '첫 번째 선 선택:': '첫 번째 선을 탭하세요',
      '두 번째 선 선택:': '두 번째 선을 탭하세요',
      '치수 호 위치 지정:': '각도 숫자 놓을 곳을 탭하세요',
      '첫 번째 점 지정:': '첫 번째 점을 탭하세요',
      '두 번째 점 지정:': '두 번째 점을 탭하세요',
      '다음 점 지정:': '다음 점을 탭하세요 (길이는 [숫자 입력], 끝나면 [완료])',
      '다음 점 (끝내려면 Enter):': '다음 꼭짓점을 탭하세요 (다 찍었으면 [완료])',
      '첫 번째 꼭짓점 지정 또는 [객체(O)/안쪽 클릭(I)]:': '첫 번째 꼭짓점을 탭하세요',
      '원·닫힌 폴리선·타원·해치 선택:': '면적 잴 도형(원·닫힌 선)을 탭하세요',
      '점 지정:': '좌표를 볼 점을 탭하세요',
      '객체 선택 (끝나면 Enter):': '고를 것을 탭하고 [완료]',
      '기준점 지정:': '기준점(중심)을 탭하세요',
      '회전 각도 지정 또는 [복사(C)]:': '돌릴 각도를 [숫자 입력]으로 넣거나, 화면을 탭해서 돌리세요',
      '이어 갈 직선 치수 선택:': '이어 갈 치수를 탭하세요',
    };
    const run = app.cmdRunning;
    if ((run === 'MOVE' || run === 'COPY') && x === '기준점 지정:') return '잡을 점(기준점)을 탭하세요';
    if ((run === 'MOVE' || run === 'COPY') && /^두 번째 점/.test(x)) return '옮길 곳을 탭하세요 (거리는 [숫자 입력])';
    if (D[x]) return D[x] + cnt;
    let m;
    if ((m = /^(.*)번 놓을 위치 클릭/.exec(x))) return `${m[1]}번 풍선 놓을 곳을 탭하세요 (끝나면 [완료])`;
    if ((m = /^(.*)번 화살표 끝/.exec(x))) return `${m[1]}번 화살표가 가리킬 곳을 탭하세요`;
    if (/^다음 점 \(이어서 재기\)/.test(x)) return '이어서 잴 다음 점을 탭하세요 (끝나면 [완료])';
    if (/^두 번째 점/.test(x) && /변위/.test(x)) return '놓을 곳을 탭하세요 (거리는 [숫자 입력])';
    // 그 밖: PC 말만 바꿈
    x = x.replace(/\s*또는\s*<객체 선택은 Enter>/g, '').replace(/\[[^\]]*\([A-Z]{1,2}\)[^\]]*\]/g, '');
    x = x.replace(/<([^<>]+)>\s*:?\s*$/, ' (그대로면 [완료]: $1)');
    x = x.replace(/\(끝내려면 Enter\)|\(끝나면 Enter\)/g, '(끝나면 [완료])').replace(/Enter/g, '[완료]').replace(/Esc/g, '[취소]').replace(/클릭/g, '탭');
    x = x.replace(/\s*(지정|선택)\s*(또는)?\s*:?\s*$/, ' — 탭하세요').replace(/\s*:\s*$/, '').replace(/\s{2,}/g, ' ').trim();
    return x + cnt;
  },
  phonePrompt(t, kws) {
    const pr = $('cmdPrompt'); if (pr && t) pr.textContent = M.phoneText(t);
    const box = $('cmdKw'); if (!box) return;
    const list = (kws && kws.length) ? kws : [];
    // 안내 글에만 있고 버튼이 없는 선택지 → 버튼
    if (!list.length && t) {
      const m = /\[([^\]]*\([A-Z]{1,2}\)[^\]]*)\]/.exec(t);
      if (m) m[1].split('/').forEach((it) => { const q = /^(.*)\(([A-Z]{1,2})\)\s*$/.exec(it.trim()); if (q) list.push({ key: q[2], label: q[1].trim() }); });
    }
    box.innerHTML = '';
    for (const k of list) {
      const lb = String(k.label || k.key).replace(/클릭/g, '탭').replace(/^객체$/, '도형 고르기');
      const b = document.createElement('button'); b.textContent = lb;
      b.onclick = (ev) => { ev.preventDefault(); app.submitInput(k.key); };
      box.appendChild(b);
    }
    // [숫자 입력]은 숫자를 넣을 수 있을 때만 (길이·각도·값을 묻는 단계)
    const r = app.req;
    const num = !!r && (r.type === 'text' || (r.type === 'point' && !!(r.opts && r.opts.base)));
    $('mPadB').style.display = num ? '' : 'none';
    const bnB = $('mBnB'); if (bnB) bnB.style.display = app.cmdRunning === 'BN' ? '' : 'none';
  },
  // ---------- 숫자판 ----------
  padVal: '',
  padShow() { $('mPadShow').textContent = M.padVal; const ci = $('cmdInput'); ci.value = M.padVal; ci.dispatchEvent(new Event('input', { bubbles: true })); },
  padKey(k) {
    if (k === '⌫') M.padVal = M.padVal.slice(0, -1);
    else if (k === '확인') {
      let v = M.padVal; M.padVal = ''; M.sheet(null);
      const r = app.req;
      // 폰: 손가락을 떼면 방향이 없으니, 길이만 넣으면 오른쪽(0°), "길이<각도" 면 그 방향
      if (r && r.type === 'point' && r.opts.base && !r.opts.numText) {
        if (/^-?[\d.]+<-?[\d.]+$/.test(v)) v = '@' + v;
        else if (/^-?[\d.]+$/.test(v) && (!app.eff || G.dist(app.eff, r.opts.base) < 1e-9)) v = '@' + v + '<0';
      }
      app.submitInput(v); return;
    }
    else M.padVal += k;
    M.padShow();
  },
  // ---------- 터치 ----------
  bindTouch() {
    const over = $('over'); const v = app.viewer;
    const rel = (t) => { const r = over.getBoundingClientRect(); return [t.clientX - r.left, t.clientY - r.top]; };
    const fire = (type, t, extra) => over.dispatchEvent(new MouseEvent(type, Object.assign({ clientX: t.clientX, clientY: t.clientY, button: 0, buttons: type === 'mouseup' ? 0 : 1, bubbles: true, cancelable: true }, extra || {})));
    let st = null; let lastTap = 0;
    const aimMode = () => app.req && (app.req.type === 'point' || app.req.type === 'ent');
    over.addEventListener('touchstart', (ev) => {
      ev.preventDefault();
      if (!app.doc) return;
      const ts = ev.touches;
      if (ts.length >= 2) {
        if (st && st.lt) clearTimeout(st.lt);
        if (st && st.mode === 'box' && app.box) { app.box = null; app.requestFrame(); }
        M.loupe(null);
        const a = rel(ts[0]), b = rel(ts[1]);
        st = { mode: 'pinch', d: G.dist(a, b), m: G.mid(a, b) };
        return;
      }
      const t = ts[0];
      st = { mode: aimMode() ? 'aim' : 'wait', t0: performance.now(), s0: [t.clientX, t.clientY], last: t, sel: app.req && app.req.type === 'sel' };
      // 돋보기: 짧게 톡이면 안 나오고, 꾹 누르거나(0.3초) 누른 채로 끌 때만 나옴
      if (st.mode === 'aim') { fire('mousemove', t); st.lt = setTimeout(() => { if (st && st.mode === 'aim') { st.lp = true; M.loupe(st.last); } }, 300); }
    }, { passive: false });
    over.addEventListener('touchmove', (ev) => {
      ev.preventDefault();
      if (!st || !app.doc) return;
      const ts = ev.touches;
      if (st.mode === 'pinch') {
        if (ts.length < 2) return;
        const a = rel(ts[0]), b = rel(ts[1]); const d = G.dist(a, b), m = G.mid(a, b);
        if (st.d > 0 && d > 0) v.zoomAt(m, d / st.d);
        v.panPx(m[0] - st.m[0], m[1] - st.m[1]); v.viewChanged();
        st.d = d; st.m = m;
        app.mouse.w = v.s2w(app.mouse.s || m); app.requestFrame();
        return;
      }
      const t = ts[0];
      const moved = Math.hypot(t.clientX - st.s0[0], t.clientY - st.s0[1]);
      if (st.mode === 'aim') { fire('mousemove', t); st.last = t; if (st.lp || moved > 8) { st.lp = true; M.loupe(t); } return; }
      if (st.mode === 'wait' && moved > 10) {
        if (st.sel) { st.mode = 'box'; fire('mousemove', { clientX: st.s0[0], clientY: st.s0[1] }); fire('mousedown', { clientX: st.s0[0], clientY: st.s0[1] }); }
        else st.mode = 'pan';
      }
      if (st.mode === 'pan') { v.panPx(t.clientX - st.last.clientX, t.clientY - st.last.clientY); v.viewChanged(); app.requestFrame(); }
      if (st.mode === 'box') fire('mousemove', t);
      st.last = t;
    }, { passive: false });
    const end = (ev) => {
      ev.preventDefault();
      if (!st || !app.doc) return;
      if (st.lt) clearTimeout(st.lt);
      if (st.mode === 'pinch') { if (ev.touches.length === 0) st = null; return; }
      const t = st.last;
      if (ev.type === 'touchcancel') { M.loupe(null); if (st.mode === 'box') app.box = null; st = null; app.requestFrame(); return; }
      if (st.mode === 'aim') { M.loupe(null); fire('mousemove', t); fire('mousedown', t); fire('mouseup', t); }
      else if (st.mode === 'wait') {
        const now = performance.now();
        if (!app.req && now - lastTap < 350) { app.clearSel(); app.zoomExtents(); lastTap = 0; } // 두 번 톡톡 = 전체 보기 (도형 위여도)
        else {
          fire('mousemove', t); fire('mousedown', t); fire('mouseup', t); lastTap = now;
          // 폰: 빈 곳 탭은 '두 번 찍는 상자 선택'을 시작하지 않음 (다음 탭이 엉뚱하게 상자로 묶이던 문제) → 대신 선택 해제
          if (app.box) { app.box = null; if (!app.req) app.clearSel(); app.requestFrame(); }
        }
      } else if (st.mode === 'box') fire('mouseup', t);
      else if (st.mode === 'pan') v.redraw();
      st = null;
    };
    over.addEventListener('touchend', end, { passive: false });
    over.addEventListener('touchcancel', end, { passive: false });
  },
  // ---------- 돋보기 ----------
  loupe(t) {
    const L = $('mLoupe');
    if (!t) { L.style.display = 'none'; M._lt = null; return; }
    M._lt = t;
    const S = 140, gap = 90; // 손가락·손에 안 가리게: 항상 손가락보다 위, 위가 모자라면 옆으로 (아래는 손바닥에 가려서 안 씀)
    let top = t.clientY - S - gap, left = t.clientX - S / 2;
    if (top < 4) {
      top = Math.max(4, t.clientY - S - 20);
      left = t.clientX > window.innerWidth / 2 ? t.clientX - S - gap : t.clientX + gap;
    }
    left = Math.max(4, Math.min(window.innerWidth - S - 4, left));
    L.style.left = left + 'px'; L.style.top = top + 'px'; L.style.display = 'block';
    M.drawLoupe();
  },
  drawLoupe() {
    const t = M._lt; if (!t) return;
    const L = $('mLoupe'); const g = L.getContext('2d'); const v = app.viewer; const d = v.dpr || 1;
    const r = $('over').getBoundingClientRect(); const x = t.clientX - r.left, y = t.clientY - r.top;
    const half = 35; // 2배
    g.fillStyle = app.settings.dark ? '#1e2329' : '#fff'; g.fillRect(0, 0, L.width, L.height);
    for (const id of ['base', 'over']) { try { g.drawImage($(id), (x - half) * d, (y - half) * d, half * 2 * d, half * 2 * d, 0, 0, L.width, L.height); } catch (e) { } }
  },
  // ---------- 파일 열기 ----------
  pick() { $('mFile').click(); },
  async openFile(f) {
    if (f.size > 150e6) { M.res('파일이 너무 커요 (150MB 넘음) — 폰에서는 열기 어려워요', 'err'); return; }
    const buf = new Uint8Array(await f.arrayBuffer());
    await M.openBytes(buf, f.name, true);
  },
  isDwg: (buf, name) => /\.dwg$/i.test(name) || (buf[0] === 0x41 && buf[1] === 0x43 && buf[2] === 0x31 && !/\.dxf$/i.test(name)),
  async openBytes(buf, name, store) {
    const dwg = M.isDwg(buf, name);
    if (app.req) app.cancelReq();
    app.showLoading(dwg ? 'DWG 도면을 바꾸는 중이에요… (폰 안에서 처리)' : '도면을 여는 중이에요…');
    await new Promise((r) => setTimeout(r, 30));
    try {
      const dxf = dwg ? new Uint8Array(await M.convert(buf)) : buf;
      app.tabs = []; app.cur = -1; app.doc = null;
      app.loadBytes(dxf, { path: '', name, isDwg: dwg, dropped: true });
      app.zoomExtents();
      M.cur = { name, size: buf.length };
      if (store) M.recentAdd(name, buf).then(() => setTimeout(() => M.thumb(), 400));
      else setTimeout(() => M.thumb(), 400);
    } catch (e) {
      console.error(e);
      M.res('열지 못했어요: ' + (e && e.message || e), 'err');
      UI.showStart && UI.showStart();
    } finally { app.hideLoading(); }
  },
  convert(buf) {
    if (!M.worker) { M.worker = new Worker('conv-worker.js', { type: 'module' }); M.wq = new Map(); M.worker.onmessage = (ev) => { const p = M.wq.get(ev.data.id); if (!p) return; M.wq.delete(ev.data.id); ev.data.ok ? p.res(ev.data.dxf) : p.rej(new Error(ev.data.err)); }; M.worker.onerror = (e) => { for (const p of M.wq.values()) p.rej(new Error('변환기를 실행하지 못했어요')); M.wq.clear(); M.worker = null; }; }
    const id = Math.random().toString(36).slice(2);
    return new Promise((res, rej) => { M.wq.set(id, { res, rej }); const copy = buf.slice().buffer; M.worker.postMessage({ id, bytes: copy }, [copy]); });
  },
  // ---------- 최근 목록 (폰 안 저장소) ----------
  db() {
    return (M._db = M._db || new Promise((res, rej) => {
      const r = indexedDB.open('dwgm', 1);
      r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('meta', { keyPath: 'id' }); d.createObjectStore('blob', { keyPath: 'id' }); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
  },
  async tx(store, mode, fn) { const d = await M.db(); return new Promise((res, rej) => { const t = d.transaction(store, mode); const out = fn(t.objectStore(store)); t.oncomplete = () => res(out && out.result !== undefined ? out.result : out); t.onerror = () => rej(t.error); }); },
  async recentAll() { try { const list = await M.tx('meta', 'readonly', (s) => s.getAll()); return (list || []).sort((a, b) => b.t - a.t); } catch (e) { return []; } },
  async recentAdd(name, buf) {
    try {
      const all = await M.recentAll();
      const old = all.find((r) => r.name === name && r.size === buf.length);
      const id = old ? old.id : Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const keep = buf.length <= 60e6;
      await M.tx('meta', 'readwrite', (s) => s.put({ id, name, size: buf.length, t: Date.now(), thumb: old ? old.thumb : '', kept: keep }));
      if (keep) await M.tx('blob', 'readwrite', (s) => s.put({ id, bytes: buf }));
      M.cur.id = id;
      const rest = (await M.recentAll()).slice(20);
      for (const r of rest) await M.recentDel(r.id, true);
    } catch (e) { console.warn('recent', e); }
  },
  async recentDel(id, quiet) {
    try { await M.tx('meta', 'readwrite', (s) => s.delete(id)); await M.tx('blob', 'readwrite', (s) => s.delete(id)); } catch (e) { }
    if (!quiet) UI.renderStart();
  },
  async recentOpen(id) {
    try {
      const b = await M.tx('blob', 'readonly', (s) => s.get(id));
      const all = await M.recentAll(); const m = all.find((r) => r.id === id);
      if (!b || !m) { M.res('이 도면은 커서 보관하지 못했어요 — 📂 로 다시 골라 주세요', 'err'); return; }
      await M.tx('meta', 'readwrite', (s) => s.put(Object.assign(m, { t: Date.now() })));
      await M.openBytes(new Uint8Array(b.bytes), m.name, false);
      M.cur.id = id;
    } catch (e) { M.res('열지 못했어요: ' + e.message, 'err'); }
  },
  async thumb() {
    try {
      if (!app.doc || !M.cur || !M.cur.id) return;
      const v = app.viewer; const ents = app.doc.ents.filter((e) => !e.paper && v.visible(e)); if (!ents.length) return;
      const b = v.extents(ents); if (!b || !(b[2] > b[0]) || !(b[3] > b[1])) return;
      const cv = UI.renderImage(b, 360, { dark: true, lw: 0.7 });
      const c = document.createElement('canvas'); c.width = 240; c.height = 180; const g = c.getContext('2d');
      g.fillStyle = '#1e2329'; g.fillRect(0, 0, 240, 180);
      const k = Math.min(240 / cv.width, 180 / cv.height); g.drawImage(cv, (240 - cv.width * k) / 2, (180 - cv.height * k) / 2, cv.width * k, cv.height * k);
      const url = c.toDataURL('image/jpeg', 0.8);
      const id = M.cur.id; const all = await M.recentAll(); const m = all.find((r) => r.id === id); if (!m) return;
      m.thumb = url; await M.tx('meta', 'readwrite', (s) => s.put(m));
    } catch (e) { console.warn('thumb', e); }
  },
  async renderStart() {
    const em = $('emptyMsg'); if (!em || app.doc) return;
    const list = await M.recentAll();
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const when = (t) => { const d = new Date(t); const n = new Date(); const same = d.toDateString() === n.toDateString(); return same ? `오늘 ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}` : `${d.getMonth() + 1}월 ${d.getDate()}일`; };
    const mb = (n) => (n > 1e6 ? (n / 1e6).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1e3)) + 'KB');
    em.innerHTML = `<div class="mStart"><h1>DWG 뷰어</h1><p>도면을 열어서 보고, 재고, 치수를 넣어요. 도면은 이 폰 밖으로 나가지 않아요.</p>
      <button class="mOpen" id="mOpenBig">${SV(IC.open)}도면 열기 (DWG · DXF)</button>
      <div class="mRecent"><h2><span>최근에 연 도면</span><span>${list.length ? list.length + '개' : ''}</span></h2>
      ${list.length ? `<ul>${list.map((r) => `<li data-id="${esc(r.id)}"><div class="im">${r.thumb ? `<img src="${esc(r.thumb)}" alt="">` : '미리보기 없음'}</div><span class="tag ${/\.dxf$/i.test(r.name) ? 'dxf' : ''}">${/\.dxf$/i.test(r.name) ? 'DXF' : 'DWG'}</span><div class="nm"><b>${esc(r.name)}</b><span>${when(r.t)} · ${mb(r.size)}${r.kept ? '' : ' · 큰 파일(다시 골라야 해요)'}</span></div><button class="x" data-x="${esc(r.id)}" aria-label="목록에서 빼기">✕</button></li>`).join('')}</ul>` : '<div class="mEmpty">아직 연 도면이 없어요. 한 번 열면 여기에 미리보기와 함께 쌓여요.</div>'}
      </div><div class="mNote">카톡 등에서 받은 도면은 파일을 누르고 <b>공유 → DWG 뷰어</b>로 바로 열 수도 있어요 (앱으로 설치했을 때).<br>${MVER}</div></div>`;
    $('mOpenBig').onclick = () => M.pick();
    em.querySelectorAll('li').forEach((li) => (li.onclick = (ev) => { const x = ev.target.closest('[data-x]'); if (x) { ev.stopPropagation(); M.recentDel(x.dataset.x); return; } M.recentOpen(li.dataset.id); }));
  },
  // ---------- 저장 · 공유 ----------
  async deliver(blob, name, type) {
    const f = new File([blob], name, { type });
    try { if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: name }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    M.res('저장했어요: ' + name + ' (다운로드 폴더)', 'ok');
  },
  base() { return ((M.cur && M.cur.name) || '도면').replace(/\.(dwg|dxf)$/i, ''); },
  async saveImage() {
    if (!app.doc) return M.res('먼저 도면을 열어 주세요', 'err');
    const v = app.viewer; const cs = [[0, 0], [v.W, 0], [v.W, v.H], [0, v.H]].map((q) => v.s2w(q));
    const rect = [Math.min(...cs.map((q) => q[0])), Math.min(...cs.map((q) => q[1])), Math.max(...cs.map((q) => q[0])), Math.max(...cs.map((q) => q[1]))];
    app.showLoading('그림 만드는 중이에요…');
    try {
      const cv = UI.renderImage(rect, 2400, { dark: !!app.settings.dark, lw: 1 });
      const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
      app.hideLoading();
      await M.deliver(blob, M.base() + '_화면.png', 'image/png');
    } catch (e) { app.hideLoading(); M.res('그림을 만들지 못했어요: ' + e.message, 'err'); }
  },
  async saveDxf() {
    if (!app.doc) return M.res('먼저 도면을 열어 주세요', 'err');
    const text = DXF.serialize(app.doc);
    const bytes = DXF.encodeText(text, app.doc.enc === 'utf-8' ? 'utf-8' : app.doc.enc);
    const name = M.base().replace(/_치수$/, '') + '_치수.dxf';
    await M.deliver(new Blob([bytes], { type: 'application/dxf' }), name, 'application/dxf');
    app.setModified(false);
  },
  // ---------- 레이어 ----------
  renderLayers() {
    const box = $('mLayerList'); const v = app.viewer;
    const list = [...v.layers.values()].sort((a, b) => String(a.name).localeCompare(String(b.name)));
    box.innerHTML = '';
    for (const L of list) {
      const row = document.createElement('div'); row.className = 'row';
      const sw = document.createElement('span'); sw.className = 'sw'; sw.style.background = (typeof ACI !== 'undefined' && ACI[Math.abs(L.color)]) || '#ccc';
      const nm = document.createElement('b'); nm.textContent = L.name;
      const bt = document.createElement('button'); const on = L.on && !L.frozen; bt.textContent = on ? '켬' : L.frozen ? '얼림' : '끔'; bt.className = on ? '' : 'off';
      bt.onclick = () => { UI.setLayerOn(L, !on); M.renderLayers(); };
      row.append(sw, nm, bt); box.appendChild(row);
    }
  },
  // ---------- 다른 앱에서 공유로 받은 도면 ----------
  async shared() {
    if (!/[?&]shared=1/.test(location.search)) return;
    history.replaceState(null, '', location.pathname);
    try {
      const c = await caches.open('dwgm-share'); const r = await c.match('shared-file'); if (!r) return;
      const name = decodeURIComponent(r.headers.get('x-name') || 'shared.dwg');
      const buf = new Uint8Array(await r.arrayBuffer()); await c.delete('shared-file');
      await M.openBytes(buf, name, true);
    } catch (e) { M.res('공유받은 파일을 열지 못했어요', 'err'); }
  },
  // ---------- 앱 기능 연결 ----------
  hook() {
    const a = app;
    const log0 = a.log.bind(a);
    a.log = (msg, cls) => { log0(msg, cls); if (/^명령:|^\*취소\*$/.test(msg)) return; if (cls === 'ok' || cls === 'err' || / = /.test(msg)) M.res(msg, cls === 'err' ? 'err' : 'ok'); };
    const sp0 = a.setPrompt.bind(a);
    a.setPrompt = (t, k) => { sp0(t, k); M.phonePrompt(t, k); M.syncCmd(); };
    // 번호 풍선: 폰에선 설정 창이 도면을 가리니 처음엔 닫아 두고, 명령 막대의 [풍선 설정]으로 열기
    const ob0 = UI.openBN.bind(UI);
    UI.openBN = (ap) => { ob0(ap); if (ap.cmdRunning === 'BN' || !M._bnUser) UI.closeWin('winBN'); M._bnUser = false; };
    const br0 = UI.bnRunning.bind(UI);
    UI.bnRunning = (on) => { br0(on); $('bnGo').textContent = on ? '■ 찍는 중 ([취소]로 멈춤)' : '▶ 찍기 시작'; if (on) $('bnHint').textContent = `창을 닫고 도면을 탭하면 ${app.settings.bn.next}번이 놓여요. 바꾼 색·크기는 다음 번호부터 적용돼요.`; };
    const fr0 = a.frame.bind(a);
    a.frame = () => { fr0(); if (M._lt) M.drawLoupe(); };
    // 폰: 새 치수 글자가 화면에서 너무 작으면 보기 좋은 크기로 키움 (더보기 → 치수 크게 로 끄고 켬)
    const ds0 = a.dimStyle.bind(a);
    a.dimStyle = (pt) => {
      const st = ds0(pt);
      if (!M.bigDim() || !a.viewer || !(st.txt > 0)) return st;
      const want = M.dimPx() / a.viewer.scale; // 화면에서 글자 높이 (설정한 px) 이상
      if (st.txt >= want) return st;
      const e10 = Math.pow(10, Math.floor(Math.log10(want)));
      const nice = [1, 1.2, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 10].map((m) => m * e10).find((v) => v >= want) || want;
      const f = nice / st.txt;
      for (const k of ['txt', 'asz', 'exo', 'exe', 'gap']) if (st[k]) st[k] *= f;
      return st;
    };
    a.dimSizeHint = () => {};
    a.openDialog = () => M.pick();
    a.save = () => M.saveDxf();
    a.addRecent = () => {}; a.queueThumb = () => {}; a.makeThumb = async () => {};
    UI.tip = () => {};
    UI.renderStart = () => M.renderStart();
    const up0 = a.updateTitle ? a.updateTitle.bind(a) : null;
    if (up0) a.updateTitle = () => { up0(); const n = $('mName'); if (n) n.textContent = (a.modified ? '● ' : '') + ((a.file && a.file.name) || 'DWG 뷰어'); };
    setInterval(() => { const sc = $('mScale'); if (!sc || !a.doc) { if (sc) sc.textContent = ''; return; } let k = 1; try { k = a.dimK(a.mouse && a.mouse.w); } catch (e) { } sc.textContent = Math.abs(k - 1) > 1e-9 ? '×' + fmtK(k) : ''; }, 1000);
    window.addEventListener('beforeunload', (ev) => { if (a.modified) { ev.preventDefault(); ev.returnValue = ''; } });
  },
};

// ===== 폰 전용 명령 =====
{
  const KW = (key, label) => ({ key, label });
  const tapTol = (app) => 5 * App.TOL / app.viewer.scale;
  const segAt = (app, e, p) => {
    if (e.type === 'LINE') return { seg: [DXF.pt(e.raw, 10), DXF.pt(e.raw, 11)] };
    if (e.type === 'CIRCLE') return { arc: { c: DXF.pt(e.raw, 10), r: DXF.getNum(e.raw, 40, 0), full: true } };
    if (e.type === 'ARC') return { arc: { c: DXF.pt(e.raw, 10), r: DXF.getNum(e.raw, 40, 0) } };
    const P = Edit2.Path.of(app, e); if (!P) return null;
    const s = Edit2.Path.nearest(P, p).s; const q = P.pcs[Math.min(Math.floor(s), P.pcs.length - 1)];
    return q.t === 'L' ? { seg: [q.a, q.b] } : { arc: { c: q.c, r: q.r } };
  };
  const dimable = (x) => ['LINE', 'CIRCLE', 'ARC', 'LWPOLYLINE'].includes(x.type) || (x.type === 'POLYLINE' && Edit2.Path.ok(x));
  Cmds.add({ name: 'MDIM', alias: ['TD'], cat: '치수', title: '치수 (선 탭)', desc: '선을 탭하면 그 선 길이, 원은 지름, 호는 반지름 치수를 바로 넣어요. 폰에서 제일 빠른 방법이에요.', steps: ['치수 버튼', '치수 넣을 선·원·호를 탭', '치수선 놓을 곳 탭 (계속 다른 선 탭 가능)'], tip: '가로·세로 선은 수평·수직 치수, 비스듬한 선은 선 방향 그대로 길이를 재요. 점 두 개로 재려면 [두 점].',
    fn: async (app) => {
      app.dimSizeHint && app.dimSizeHint();
      for (;;) {
        const r = await app.getPoint('치수 넣을 선·원·호를 탭하세요', { pick: true, noSnap: true, keywords: [KW('P', '두 점으로')] });
        if (!r) return;
        if (r === 'P') { setTimeout(() => app.run('DIMLINEAR'), 0); return; }
        if (typeof r === 'string') continue;
        const e = app.viewer.hitTest(r, tapTol(app), dimable);
        if (!e) { app.log('거기엔 선·원·호가 없어요 — 선 위를 탭하거나 확대해 보세요', 'err'); continue; }
        const g = segAt(app, e, r); if (!g) continue;
        app.setSel([e]);
        if (g.seg) {
          const [p1, p2] = g.seg; const st = app.dimStyle(p1);
          const a = G.ang(p1, p2); const flat = Math.abs(Math.sin(a)) < 0.009, upright = Math.abs(Math.cos(a)) < 0.009;
          const ortho = flat || upright; const th = flat ? 0 : upright ? 90 : a * 180 / Math.PI;
          const loc = await app.getPoint('치수선 놓을 곳을 탭하세요', { rubber: false, noSnap: true, preview: (c) => dimPreview(DimGeo.linear(p1, p2, c, th, st, !ortho), app) });
          app.clearSel(); if (!loc || typeof loc === 'string') return;
          app.begin('치수');
          const res = ortho ? Make.dim(app, 'rot', { p1, p2, loc, theta: th }) : Make.dim(app, 'aligned', { p1, p2, loc });
          app.commit();
          app._lastDim = { doc: app.doc, p1, p2, loc, theta: th };
          app.log('치수 = ' + DimGeo.fmtNum(res.g.value * st.lfac, st.dec) + lfacNote(st), 'ok');
        } else {
          const A = g.arc; const st = app.dimStyle(A.c); const dia = !!A.full;
          const loc = await app.getPoint('치수 글자 놓을 곳을 탭하세요', { rubber: false, noSnap: true, preview: (c) => dimPreview(DimGeo.radial(A.c, A.r, c, st, dia), app) });
          app.clearSel(); if (!loc || typeof loc === 'string') return;
          app.begin('치수'); Make.dim(app, dia ? 'dia' : 'rad', { c: A.c, r: A.r, loc }); app.commit();
          app.log((dia ? '지름 = ' : '반지름 = ') + DimGeo.fmtNum((dia ? A.r * 2 : A.r) * st.lfac, st.dec) + lfacNote(st), 'ok');
        }
      }
    } });
  Cmds.add({ name: 'MANG', alias: ['ANG'], cat: '치수', title: '각도 재기', desc: '선 두 개를 차례로 탭하면 사이 각도를 알려줘요 (치수는 안 남겨요).', steps: ['각도 버튼', '첫 번째 선 탭', '두 번째 선 탭'], tip: '반대쪽 각도(180°에서 뺀 값)도 같이 보여줘요. 치수로 남기려면 더보기 → 각도 치수.',
    fn: async (app) => {
      const lineAt = async (prompt) => {
        for (;;) {
          const r = await app.getPoint(prompt, { pick: true, noSnap: true });
          if (!r || typeof r === 'string') return null;
          const e = app.viewer.hitTest(r, tapTol(app), dimable);
          const g = e && segAt(app, e, r);
          if (g && g.seg) { app.setSel([...app.sel, e]); return g.seg; }
          app.log(e ? '곧은 선을 탭해 주세요' : '거기엔 선이 없어요', 'err');
        }
      };
      const a = await lineAt('첫 번째 선을 탭하세요'); if (!a) { app.clearSel(); return; }
      const b = await lineAt('두 번째 선을 탭하세요'); app.clearSel(); if (!b) return;
      const u = G.unit(G.sub(a[1], a[0])), w = G.unit(G.sub(b[1], b[0]));
      let t = Math.acos(Math.min(1, Math.abs(G.dot(u, w)))) * 180 / Math.PI;
      const dec = app.settings.dim.dec != null ? app.settings.dim.dec : 2;
      app.log(`각도 = ${t.toFixed(dec)}°   (반대쪽 ${(180 - t).toFixed(dec)}°)`, 'ok');
    } });
  Cmds.add({ name: 'MAREA', cat: '치수', title: '면적 (안쪽 탭)', desc: '닫힌 영역 안쪽을 탭하면 면적과 둘레를 알려줘요. 선 4개로 된 사각형도 찾아요.', steps: ['면적 버튼', '잴 영역 안쪽 탭'], tip: '안에 원 같은 구멍이 있으면 뺀 면적도 같이 보여줘요. 점을 찍어서 재려면 [점 찍기].',
    fn: async (app) => {
      for (;;) {
        const r = await app.getPoint('면적 잴 영역 안쪽을 탭하세요', { pick: true, noSnap: true, keywords: [KW('P', '점 찍기'), KW('O', '도형 고르기')] });
        if (!r) return;
        if (r === 'P') { setTimeout(() => app.run('AREA'), 0); return; }
        if (r === 'O') { setTimeout(() => { app.run('AREA'); setTimeout(() => app.submitInput('O'), 80); }, 0); return; }
        if (typeof r === 'string') continue;
        const B = Edit2.Bnd.find(app, r);
        if (B.err) { app.log(B.err, 'err'); continue; }
        const k = app.dimK(r); const per = Edit2.Path.len(B.loop);
        const hA = B.holes.reduce((s, h) => s + Math.abs(Edit2.Bnd.area(h)), 0);
        app.log(`면적 = ${fmtN(B.area * k * k)},  둘레 = ${fmtN(per * k)}` + (B.holes.length ? `   (구멍 ${B.holes.length}개 빼면 ${fmtN((B.area - hA) * k * k)})` : ''), 'ok');
      }
    } });
}

window.addEventListener('DOMContentLoaded', () => {
  const go = () => {
    if (!window.app || !app.viewer) { setTimeout(go, 30); return; }
    M.build(); M.hook(); M.bindTouch();
    UI.renderStart();
    M.shared();
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  };
  go();
});
window.M = M;
