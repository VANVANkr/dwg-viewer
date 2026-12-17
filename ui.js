// ===== 화면 구성: 메뉴, 도구줄, 레이어, 창들 =====
'use strict';

const UI = {
  app: null,
  build(app) {
    this.app = app;
    this.buildMenu(); this.buildToolbar(); this.buildQuickColor(); this.buildStatus();
    try { this.initPal(); } catch (e) { console.warn(e); }
    try { this.initRecent(); } catch (e) { console.warn(e); }
    this.initWindows();
    this.initBN(); this.initHelp(); this.initDcol(); this.initDimSet(); this.initPrint(); this.initKeys(); this.initImgSet();
    $('emptyOpen').onclick = () => app.openDialog();
    $('layAllOn').onclick = () => this.allLayersOn();
    document.addEventListener('mousedown', (ev) => {
      if (!ev.target.closest('.menu')) document.querySelectorAll('.menu.open').forEach((m) => m.classList.remove('open'));
      if (!ev.target.closest('#colorPop') && !ev.target.closest('[data-colorbtn]')) this.hideColor();
    });
  },

  // ---------- 메뉴 ----------
  buildMenu() {
    const app = this.app;
    const M = [
      ['파일', [['열기… (새 탭)', 'OPEN', 'Ctrl+O'], ['최근에 연 도면…', 'RECENT', 'Ctrl+Shift+O'], ['탭 닫기', 'CLOSETAB', 'Ctrl+W'], ['새 창', 'NEWWIN', ''], '-', ['저장 (DXF)', 'SAVE', 'Ctrl+S'], ['다른 이름으로 저장…', 'SAVEAS', 'Ctrl+Shift+S'], '-', ['인쇄 · PDF…', 'PRINT', 'Ctrl+P'], ['그림으로 복사 (카톡용)', 'COPYIMG', 'Ctrl+Shift+C'], ['그림으로 저장 (PNG)…', 'SAVEIMG', 'PNG'], ['그림 복사·저장 설정…', () => UI.openImgSet(app), ''], '-', ['끝내기', () => app.confirmClose(), '']]],
      ['편집', [['되돌리기', 'UNDO', 'Ctrl+Z'], ['다시 하기', 'REDO', 'Ctrl+Y'], '-', ['복사', 'COPYCLIP', 'Ctrl+C'], ['잘라내기', 'CUTCLIP', 'Ctrl+X'], ['붙여넣기', 'PASTECLIP', 'Ctrl+V'], ['모두 선택', 'SELALL', 'Ctrl+A'], '-', ['복사 (도면 안)', 'COPY', 'CO'], ['이동', 'MOVE', 'M'], ['회전', 'ROTATE', 'RO'], ['대칭', 'MIRROR', 'MI'], ['크기 조절', 'SCALE', 'SC'], ['지우기', 'ERASE', 'E'], ['분해', 'EXPLODE', 'X'], ['속성 복사', 'MATCHPROP', 'MA'], ['색 바꾸기', 'COLOR', 'COL'], ['색 칠하기', 'COLORPAINT', 'CP']]],
      ['고치기', [['자르기', 'TRIM', 'TR'], ['연장', 'EXTEND', 'EX'], ['모깎기 (둥글게 · 두 선 연결)', 'FILLET', 'F'], ['모따기', 'CHAMFER', 'CHA'], '-', ['잇기', 'JOIN', 'J'], ['끊기', 'BREAK', 'BRK'], ['늘이기', 'STRETCH', 'S'], ['길이 바꾸기', 'LENGTHEN', 'LEN'], ['배열 (여러 개 복사)', 'ARRAY', 'AR']]],
      ['보기', [['전체 보기', 'ZE', '휠 두 번'], ['창 확대', 'ZOOM', 'Z'], ['화면만 돌리기', 'VR', 'VR'], '-', ['배경 검정/흰색', () => app.toggle('bg'), ''], ['레이어 창', () => app.toggle('side'), ''], ['명령 기록 크게', 'T_HIST', 'F2']]],
      ['그리기', [['선', 'LINE', 'L'], ['구성선', 'XLINE', 'XL'], ['원', 'CIRCLE', 'C'], ['사각형', 'RECTANG', 'REC'], ['폴리선', 'PLINE', 'PL'], ['호', 'ARC', 'A'], ['타원', 'ELLIPSE', 'EL'], ['해치 (빗금·채우기)', 'HATCH', 'H'], ['간격 띄우기', 'OFFSET', 'O'], '-', ['한 줄 글자', 'DTEXT', 'DT'], ['여러 줄 글자', 'MTEXT', 'T']]],
      ['치수', [['수평·수직 치수', 'DIMLINEAR', 'DLI'], ['정렬 치수', 'DIMALIGNED', 'DAL'], ['반지름', 'DIMRADIUS', 'DRA'], ['지름', 'DIMDIAMETER', 'DDI'], ['각도', 'DIMANGULAR', 'DAN'], ['연속 치수', 'DIMCONTINUE', 'DCO'], ['기준선 치수', 'DIMBASELINE', 'DBA'], '-', ['거리 재기', 'DIST', 'DI'], ['면적 재기', 'AREA', 'AA'], ['좌표 보기', 'ID', 'ID'], '-', ['치수 색 바꾸기…', 'DCOL', 'DCOL'], ['축척 (고른 부분 크기 바꾸기)', 'SCALEBOX', 'SCB'], ['치수 축척', 'DIMLFAC', 'DLF'], ['치수에 맞게 실제 크기로', 'REALSIZE', 'RS'], ['치수 설정…', 'DIMSET', 'DST']]],
      ['도구', [['★ 내 버튼 칸 열기/닫기', 'MYBTN', 'MB'], ['① 번호 풍선', 'BN', 'F5'], ['번호 다시 매기기', 'BR', 'BR'], ['지시선 (화살표 + 글자)', 'LEADER', 'LE'], '-', ['객체 스냅 켜기/끄기', 'T_OSNAP', 'F3'], ['직교', 'T_ORTHO', 'F8'], ['스냅 추적', 'T_OTRACK', 'F11']]],
      ['도움말', [['명령어 도움말', 'HELP', 'F1'], ['DWG 뷰어 정보', () => UI.alert('DWG 뷰어 v2.9\n\nDWG 읽기: LibreDWG (GPL v3, 소스 함께 제공)\n저장: DXF (오토캐드에서 열어 DWG로 다시 저장 가능)'), '']]],
    ];
    const bar = $('menubar');
    for (const [title, items] of M) {
      const m = document.createElement('div'); m.className = 'menu';
      const b = document.createElement('button'); b.textContent = title;
      b.onmousedown = (ev) => { ev.preventDefault(); const was = m.classList.contains('open'); document.querySelectorAll('.menu.open').forEach((x) => x.classList.remove('open')); if (!was) m.classList.add('open'); };
      b.onmouseenter = () => { if (document.querySelector('.menu.open') && !m.classList.contains('open')) { document.querySelectorAll('.menu.open').forEach((x) => x.classList.remove('open')); m.classList.add('open'); } };
      const box = document.createElement('div'); box.className = 'items';
      for (const it of items) {
        if (it === '-') { box.appendChild(document.createElement('hr')); continue; }
        const ib = document.createElement('button');
        ib.innerHTML = `<span>${it[0]}</span><span>${it[2] || ''}</span>`;
        ib.onclick = () => { m.classList.remove('open'); typeof it[1] === 'function' ? it[1]() : app.run(it[1]); };
        box.appendChild(ib);
      }
      m.appendChild(b); m.appendChild(box); bar.appendChild(m);
    }
  },
  // ---------- 최근에 연 도면 ----------
  recentList() { const s = this.app.settings; if (!Array.isArray(s.recent)) s.recent = []; return s.recent; },
  whenText(t) {
    if (!t) return '';
    const d = new Date(t), now = new Date();
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((day(now) - day(d)) / 86400000);
    const hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    if (diff === 0) return '오늘 ' + hm;
    if (diff === 1) return '어제 ' + hm;
    const wd = '일월화수목금토'[d.getDay()];
    return (d.getFullYear() !== now.getFullYear() ? d.getFullYear() % 100 + '/' : '') + (d.getMonth() + 1) + '/' + d.getDate() + ` (${wd})`;
  },
  recentFilter(q) {
    q = (q || '').trim().toLowerCase();
    return this.recentList().filter((r) => !q || r.n.toLowerCase().includes(q) || r.p.toLowerCase().includes(q));
  },
  initRecent() {
    // 툴바 [열기] 옆 ▾
    const o = document.querySelector('#toolbar .tb[data-cmd="OPEN"]');
    if (o && !o.parentNode.classList.contains('tbsplit')) {
      const w = document.createElement('div'); w.className = 'tbsplit';
      o.parentNode.insertBefore(w, o); w.appendChild(o);
      const d = document.createElement('button'); d.className = 'dd'; d.id = 'recentDD'; d.textContent = '▾'; d.title = '최근에 연 도면 (Ctrl+Shift+O)';
      d.addEventListener('mousedown', (ev) => ev.preventDefault());
      d.onclick = (ev) => { ev.stopPropagation(); this.toggleRecentPop(); };
      w.appendChild(d);
    }
    window.addEventListener('mousedown', (ev) => { const p = $('recentPop'); if (p && !p.contains(ev.target) && ev.target.id !== 'recentDD') this.hideRecentPop(); }, true);
    window.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && $('recentPop')) { this.hideRecentPop(); } }, true);
    this.showStart(!!this.app.doc);
  },
  showStart(hidden) {
    const em = $('emptyMsg'); if (!em) return;
    if (hidden === true) { em.style.display = 'none'; return; }
    em.style.display = '';
    this.renderStart();
  },
  renderStart() {
    const app = this.app; const em = $('emptyMsg'); if (!em || app.doc) return;
    const all = this.recentList(); const q = this.rsQ || '';
    const list = this.recentFilter(q);
    const pins = list.filter((r) => r.pin), rest = list.filter((r) => !r.pin);
    const tag = (r) => (/\.dxf$/i.test(r.p) ? 'dxf' : 'dwg');
    const thumb = (r) => `<div class="thumb"><img src="/thumb?p=${encodeURIComponent(r.p)}&t=${r.th || 0}" alt="" onerror="this.remove()"><span class="tg ${tag(r)}">${tag(r).toUpperCase()}</span></div>`;
    const row = (r) => `<div class="row" data-p="${esc(r.p)}" title="${esc(r.p)}">${thumb(r)}<div class="nm"><b>${esc(r.n)}</b><span>${esc(r.p.replace(/[\\/][^\\/]*$/, ''))}</span></div><div class="when">${esc(this.whenText(r.t))}</div><button class="pin ${r.pin ? '' : 'off'}" title="${r.pin ? '고정 풀기' : '맨 위에 고정'}">${r.pin ? '★' : '☆'}</button><button class="x" title="목록에서만 빼기 (파일은 그대로)">✕</button></div>`;
    const ver = (typeof APP_VERSION !== 'undefined' ? APP_VERSION : '');
    em.className = app.settings.dark ? '' : 'lt';
    em.innerHTML = `<div class="rs">
      <div class="hd"><h1>DWG 뷰어</h1><span class="v" id="rsVer">${esc(ver)}</span></div>
      <div class="acts"><button class="big pri" id="emptyOpen">📂 도면 열기 <span class="k">Ctrl+O</span></button><div class="big drop">⬇ 여기에 DWG·DXF 파일을 끌어다 놓아도 돼요</div></div>
      ${all.length ? `<div class="bar"><b>최근에 연 도면</b><span class="cnt">${all.length}개${all.some((r) => r.pin) ? ` · ★ 고정 ${all.filter((r) => r.pin).length}` : ''}</span><span class="sp"></span><input id="rsQ" placeholder="🔍 이름·폴더로 찾기" value="${esc(q)}"></div>
      <div class="list">${pins.length ? '<div class="grp">★ 고정</div>' + pins.map(row).join('') : ''}${rest.length ? (pins.length ? '<div class="grp">최근</div>' : '') + rest.map(row).join('') : ''}${!list.length ? '<div class="none">찾는 도면이 없어요</div>' : ''}</div>
      <div class="foot"><span>클릭: 열기</span><span>☆ 누르면 맨 위에 고정</span><span>✕ 목록에서만 빼기 (파일은 그대로)</span><span class="sp"></span><button class="clr" id="rsClear">목록 지우기</button></div>`
      : '<div class="none0">아직 연 도면이 없어요. 도면을 열면 여기에 최근 목록이 쌓여요.</div>'}
    </div>`;
    if (!ver) Bridge.call('goVersion').then((v) => { if (v && $('rsVer')) $('rsVer').textContent = 'v' + v; }).catch(() => {});
    $('emptyOpen').onclick = () => app.openDialog();
    const qi = $('rsQ');
    if (qi) {
      qi.oninput = () => { this.rsQ = qi.value; const pos = qi.selectionStart; this.renderStart(); const n = $('rsQ'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } };
      qi.onkeydown = (ev) => { if (ev.key === 'Enter') { const f = em.querySelector('.row'); if (f) app.openRecent(f.dataset.p); } };
    }
    if ($('rsClear')) $('rsClear').onclick = async () => {
      const a = await this.ask('최근 목록을 지울까요?\n(★ 고정한 건 남겨요. 파일은 지워지지 않아요)', [['ok', '지우기', true], ['cancel', '취소']]);
      if (a === 'ok') { this.recentList().filter((r) => !r.pin).forEach((r) => fetch('/thumb?p=' + encodeURIComponent(r.p), { method: 'DELETE' }).catch(() => {})); app.settings.recent = this.recentList().filter((r) => r.pin); app.saveSettings(); this.renderStart(); }
    };
    em.querySelectorAll('.row').forEach((el) => {
      const p = el.dataset.p;
      el.onclick = (ev) => {
        const r = this.recentList().find((x) => x.p === p); if (!r) return;
        if (ev.target.classList.contains('pin')) { r.pin = !r.pin; app.saveSettings(); this.renderStart(); return; }
        if (ev.target.classList.contains('x')) { app.settings.recent = this.recentList().filter((x) => x.p !== p); app.saveSettings(); fetch('/thumb?p=' + encodeURIComponent(p), { method: 'DELETE' }).catch(() => {}); this.renderStart(); return; }
        app.openRecent(p);
      };
    });
    this.markMissing(em);
  },
  // 없어진 파일은 회색으로
  markMissing(root) {
    root.querySelectorAll('[data-p]').forEach((el) => {
      Bridge.call('goFileExists', el.dataset.p).then((ok) => {
        if (ok === false) { el.classList.add('miss'); const w = el.querySelector('.when,.w'); if (w) w.textContent = '파일이 없어요'; }
      }).catch(() => {});
    });
  },
  toggleRecentPop() { if ($('recentPop')) this.hideRecentPop(); else this.showRecentPop(); },
  hideRecentPop() { const p = $('recentPop'); if (p) p.remove(); const d = $('recentDD'); if (d) d.classList.remove('on'); },
  showRecentPop() {
    const app = this.app;
    this.hideRecentPop();
    const anchor = document.querySelector('#toolbar .tbsplit') || $('toolbar');
    const r = anchor.getBoundingClientRect();
    const pop = document.createElement('div'); pop.id = 'recentPop';
    pop.style.left = Math.max(4, Math.min(window.innerWidth - 470, r.left)) + 'px'; pop.style.top = (r.bottom + 4) + 'px';
    document.body.appendChild(pop);
    const d = $('recentDD'); if (d) d.classList.add('on');
    const render = () => {
      const q = (pop.querySelector('input') || {}).value || '';
      const list = this.recentFilter(q);
      const items = [...list.filter((x) => x.pin), ...list.filter((x) => !x.pin)];
      const body = items.length ? items.map((x) => {
        const open = app.tabOfPath(x.p) >= 0;
        const t = /\.dxf$/i.test(x.p) ? 'dxf' : 'dwg';
        return `<div class="r" data-p="${esc(x.p)}" title="${esc(x.p)}"><div class="pt"><img src="/thumb?p=${encodeURIComponent(x.p)}&t=${x.th || 0}" alt="" onerror="this.remove()"><span class="t ${t}">${t.toUpperCase()}</span></div><div class="n"><b>${x.pin ? '★ ' : ''}${esc(x.n)}</b><span>${esc(x.p.replace(/[\\/][^\\/]*$/, ''))}</span></div>${open ? '<span class="open">열려 있음</span>' : `<span class="w">${esc(this.whenText(x.t))}</span>`}</div>`;
      }).join('') : `<div class="none">${this.recentList().length ? '찾는 도면이 없어요' : '아직 연 도면이 없어요'}</div>`;
      pop.querySelector('.body').innerHTML = body;
      pop.querySelectorAll('.r').forEach((el) => (el.onclick = () => app.openRecent(el.dataset.p)));
      this.markMissing(pop);
    };
    pop.innerHTML = `<div class="h">최근에 연 도면<span class="sp"></span><input placeholder="🔍 찾기"></div><div class="body"></div><div class="f"><span>클릭: 열기 (새 탭)</span><span>열려 있는 건 그 탭으로 이동</span></div>`;
    const inp = pop.querySelector('input');
    inp.oninput = render;
    inp.onkeydown = (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') this.hideRecentPop(); if (ev.key === 'Enter') { const f = pop.querySelector('.r'); if (f) app.openRecent(f.dataset.p); } };
    render();
    setTimeout(() => inp.focus(), 0);
  },

  // ---------- 내 버튼 칸 (자주 쓰는 명령만 모아두기) ----------
  palCfg() {
    const s = this.app.settings;
    if (!s.myBtns || typeof s.myBtns !== 'object') s.myBtns = { show: false, x: null, y: null, cmds: [] };
    if (!Array.isArray(s.myBtns.cmds)) s.myBtns.cmds = [];
    return s.myBtns;
  },
  palLabel(name) {
    const tbb = document.querySelector(`#toolbar .tb[data-cmd="${name}"] span`);
    if (tbb) return tbb.textContent.replace(/^[★①]\s*/, '');
    const c = Cmds.map.get(name); if (!c) return name;
    return (c.title || name).replace(/\s*\(.*\)\s*$/, '').replace(/\s*—.*$/, '');
  },
  initPal() {
    const cfg = this.palCfg();
    cfg.cmds = cfg.cmds.filter((n) => Cmds.map.get(n));
    if (cfg.show) this.showPal(true);
  },
  togglePal() { this.showPal(!$('myPal')); },
  showPal(on) {
    const app = this.app; const cfg = this.palCfg();
    let el = $('myPal');
    if (!on) { if (el) el.remove(); cfg.show = false; app.saveSettings(); this.palBtnState(); return; }
    if (!el) {
      el = document.createElement('div'); el.id = 'myPal';
      el.innerHTML = '<div class="ph"><span>★ 내 버튼</span><span class="sp"></span><button data-a="add">+ 추가</button><button data-a="close" title="닫기 (툴바 [내 버튼]으로 다시 열어요)">✕</button></div><div class="pb"></div><div class="ps" style="display:none"><input placeholder="명령 검색 — 예: DLI, 치수, 원, 축척, 색"><div class="res"></div></div>';
      document.body.appendChild(el);
      el.addEventListener('mousedown', (ev) => { if (ev.target.tagName !== 'INPUT') ev.preventDefault(); });
      el.querySelector('[data-a=close]').onclick = () => this.showPal(false);
      el.querySelector('[data-a=add]').onclick = () => this.palSearch(el.querySelector('.ps').style.display === 'none');
      // 제목 끌어서 옮기기
      const ph = el.querySelector('.ph');
      ph.addEventListener('mousedown', (ev) => {
        if (ev.target.tagName === 'BUTTON') return;
        const r = el.getBoundingClientRect(); const ox = ev.clientX - r.left, oy = ev.clientY - r.top;
        const mv = (e2) => { el.style.left = Math.max(0, Math.min(window.innerWidth - 60, e2.clientX - ox)) + 'px'; el.style.top = Math.max(0, Math.min(window.innerHeight - 30, e2.clientY - oy)) + 'px'; };
        const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); cfg.x = parseInt(el.style.left, 10); cfg.y = parseInt(el.style.top, 10); app.saveSettings(); };
        window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up);
      });
      const inp = el.querySelector('.ps input');
      inp.addEventListener('input', () => { this.palCur = 0; this.palResults(); });
      inp.addEventListener('keydown', (ev) => {
        ev.stopPropagation();
        const items = [...el.querySelectorAll('.ps .it:not(.done)')];
        if (ev.key === 'Escape') { this.palSearch(false); }
        else if (ev.key === 'ArrowDown') { ev.preventDefault(); this.palCur = Math.min((this.palCur || 0) + 1, items.length - 1); this.palMark(); }
        else if (ev.key === 'ArrowUp') { ev.preventDefault(); this.palCur = Math.max((this.palCur || 0) - 1, 0); this.palMark(); }
        else if (ev.key === 'Enter') { ev.preventDefault(); const it = items[this.palCur || 0]; if (it) it.click(); }
      });
    }
    // 처음엔 툴바 [내 버튼] 아래쪽
    if (cfg.x == null || cfg.y == null || cfg.x > window.innerWidth - 60 || cfg.y > window.innerHeight - 30) {
      const tb = document.querySelector('#toolbar .tb[data-cmd="MYBTN"]');
      const r = tb ? tb.getBoundingClientRect() : { left: window.innerWidth - 360, bottom: 100 };
      cfg.x = Math.max(8, Math.min(window.innerWidth - 340, r.left - 120)); cfg.y = r.bottom + 46;
    }
    el.style.left = cfg.x + 'px'; el.style.top = cfg.y + 'px';
    cfg.show = true; app.saveSettings();
    this.palRender(); this.palBtnState();
    if (!cfg.cmds.length) this.palSearch(true);
  },
  palBtnState() { const b = document.querySelector('#toolbar .tb[data-cmd="MYBTN"]'); if (b) b.classList.toggle('on', !!$('myPal')); },
  palRender() {
    const app = this.app; const cfg = this.palCfg(); const el = $('myPal'); if (!el) return;
    const pb = el.querySelector('.pb'); pb.innerHTML = '';
    if (!cfg.cmds.length) { pb.innerHTML = '<div class="empty">아직 버튼이 없어요. [+ 추가]에서 검색해서 넣어 주세요.</div>'; return; }
    cfg.cmds.forEach((name, i) => {
      const c = Cmds.map.get(name); if (!c) return;
      const b = document.createElement('button'); b.className = 'tb'; b.draggable = true;
      b.innerHTML = `<span>${esc(this.palLabel(name))}</span><small>${esc((c.alias && c.alias[0]) || c.name)}</small><button class="x" title="칸에서 빼기">✕</button>`;
      b.title = c.desc || c.title || name;
      b.onclick = (ev) => { if (ev.target.classList.contains('x')) return; app.run(c.name); };
      b.querySelector('.x').onclick = (ev) => { ev.stopPropagation(); cfg.cmds.splice(i, 1); app.saveSettings(); this.palRender(); this.palResults(); };
      b.oncontextmenu = (ev) => { ev.preventDefault(); cfg.cmds.splice(i, 1); app.saveSettings(); this.palRender(); this.palResults(); };
      // 끌어서 순서 바꾸기
      b.addEventListener('dragstart', (ev) => { this.palDrag = i; b.classList.add('dragging'); ev.dataTransfer.effectAllowed = 'move'; try { ev.dataTransfer.setData('text/plain', name); } catch (e) { /* */ } });
      b.addEventListener('dragend', () => b.classList.remove('dragging'));
      b.addEventListener('dragover', (ev) => { ev.preventDefault(); });
      b.addEventListener('drop', (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        const from = this.palDrag; if (from == null || from === i) return;
        const [m] = cfg.cmds.splice(from, 1); cfg.cmds.splice(i, 0, m); this.palDrag = null;
        app.saveSettings(); this.palRender();
      });
      pb.appendChild(b);
    });
  },
  palSearch(on) {
    const el = $('myPal'); if (!el) return;
    const ps = el.querySelector('.ps'); ps.style.display = on ? '' : 'none';
    el.querySelector('[data-a=add]').textContent = on ? '추가 닫기' : '+ 추가';
    if (on) { const inp = ps.querySelector('input'); inp.value = ''; this.palCur = 0; this.palResults(); setTimeout(() => inp.focus(), 0); }
    else { const ci = $('cmdInput'); if (ci) ci.focus(); }
  },
  palFind(q) {
    q = (q || '').trim().toLowerCase();
    const seen = new Set(); const out = [];
    for (const c of Cmds.list) {
      if (c.hidden || seen.has(c.name) || c.name === 'MYBTN') continue; seen.add(c.name);
      const names = [c.name, ...(c.alias || [])].map((x) => x.toLowerCase());
      const label = this.palLabel(c.name).toLowerCase();
      const title = (c.title || '').toLowerCase(), cat = (c.cat || '').toLowerCase(), desc = (c.desc || '').toLowerCase();
      let sc = 0;
      if (!q) sc = 1;
      else {
        if (names.includes(q)) sc += 100;
        else if (names.some((n) => n.startsWith(q))) sc += 60;
        if (label.includes(q) || title.includes(q)) sc += 40;
        if (cat.includes(q)) sc += 25;
        if (desc.includes(q)) sc += 10;
      }
      if (sc > 0) out.push({ c, sc });
    }
    out.sort((a, b) => b.sc - a.sc || a.c.name.localeCompare(b.c.name));
    return out.map((x) => x.c);
  },
  palResults() {
    const app = this.app; const cfg = this.palCfg(); const el = $('myPal'); if (!el) return;
    const ps = el.querySelector('.ps'); if (ps.style.display === 'none') return;
    const q = ps.querySelector('input').value;
    const res = ps.querySelector('.res'); res.innerHTML = '';
    const list = this.palFind(q).slice(0, 40);
    if (!list.length) { res.innerHTML = '<div class="empty">찾는 명령이 없어요. 다른 말로 찾아보세요 (예: 치수, 선, 색)</div>'; return; }
    for (const c of list) {
      const done = cfg.cmds.includes(c.name);
      const it = document.createElement('div'); it.className = 'it' + (done ? ' done' : '');
      it.innerHTML = `<b>${esc((c.alias && c.alias[0]) || c.name)}</b><span>${esc(this.palLabel(c.name))}</span><span class="d">${done ? '추가됨' : esc(c.cat || '')}</span>`;
      it.title = c.desc || '';
      if (!done) it.onclick = () => { cfg.cmds.push(c.name); app.saveSettings(); this.palRender(); this.palResults(); this.toast(`[${this.palLabel(c.name)}] 버튼을 넣었어요`); };
      res.appendChild(it);
    }
    this.palMark();
  },
  palMark() { const el = $('myPal'); if (!el) return; [...el.querySelectorAll('.ps .it:not(.done)')].forEach((x, i) => x.classList.toggle('cur', i === (this.palCur || 0))); },
  buildToolbar() {
    const app = this.app;
    const groups = [
      [['열기', 'Ctrl+O', 'OPEN'], ['저장', 'Ctrl+S', 'SAVE'], ['인쇄', 'Ctrl+P', 'PRINT'], ['되돌리기', 'Ctrl+Z', 'UNDO']],
      [['복사', 'CO', 'COPY'], ['이동', 'M', 'MOVE'], ['회전', 'RO', 'ROTATE'], ['대칭', 'MI', 'MIRROR'], ['지우기', 'E', 'ERASE']],
      [['선', 'L', 'LINE'], ['구성선', 'XL', 'XLINE'], ['원', 'C', 'CIRCLE'], ['간격', 'O', 'OFFSET'], ['글자', 'DT', 'DTEXT']],
      [['수평·수직', 'DLI', 'DIMLINEAR'], ['정렬', 'DAL', 'DIMALIGNED'], ['거리 재기', 'DI', 'DIST'], ['반지름', 'DRA', 'DIMRADIUS'], ['지름', 'DDI', 'DIMDIAMETER'], ['각도', 'DAN', 'DIMANGULAR']],
      [['① 번호 풍선', 'BN · F5', 'BN', true], ['치수 색', 'DCOL', 'DCOL'], ['레이어', 'LA', 'LA'], ['전체 보기', 'ZE', 'ZE']],
      [['? 도움말', 'F1', 'HELP']],
      [['축척', 'SCB', 'SCALEBOX', 'acc'], ['실제크기', 'RS', 'REALSIZE', 'acc'], ['★ 내 버튼', 'MB', 'MYBTN', 'acc2']],
    ];
    const tb = $('toolbar');
    for (const g of groups) {
      const d = document.createElement('div'); d.className = 'tg';
      for (const [label, key, cmd, hot] of g) {
        const b = document.createElement('button'); b.className = 'tb' + (hot === true ? ' hot' : hot ? ' ' + hot : ''); b.dataset.cmd = cmd;
        b.innerHTML = `<span>${label}</span><small>${key}</small>`;
        b.title = (Cmds.find(cmd) || {}).desc || label;
        b.onmousedown = (ev) => ev.preventDefault();
        b.onclick = () => app.run(cmd);
        d.appendChild(b);
      }
      tb.appendChild(d);
    }
  },
  // ---------- 빠른 색 (맨 위 메뉴줄 오른쪽, 고른 것에 바로 색 넣기) ----------
  buildQuickColor() {
    const app = this.app;
    const bar = document.createElement('div'); bar.id = 'quickColor';
    bar.style.cssText = 'margin-left:auto;display:flex;align-items:center;gap:4px;padding-right:4px';
    $('menubar').appendChild(bar);
    this.quickRender();
  },
  quickRender() {
    const app = this.app; const bar = $('quickColor'); if (!bar) return;
    bar.innerHTML = '<span style="font-size:12px;color:var(--sub);margin-right:2px">빠른 색</span>';
    app.settings.quickSlots.forEach((sl, i) => {
      const c = sl.c;
      const b = document.createElement('button');
      b.dataset.c = c; b.dataset.i = i;
      b.title = (c === 256 ? '레이어 따라감' : colorName(c)) + (sl.key ? ` (${sl.key})` : '') + ' — 이 색으로 쭉 그리기 + 고른 것에 바로 적용';
      b.style.cssText = `width:24px;height:24px;border-radius:5px;border:1px solid rgba(0,0,0,.3);padding:0;font-size:10px;font-weight:700;color:#555;background:${c === 256 ? 'linear-gradient(135deg,#fff 45%,#bbb 55%)' : c === 7 ? 'linear-gradient(135deg,#fff 50%,#1f2328 50%)' : ACI[c]}`;
      if (c === 256) b.textContent = 'L';
      b.onmousedown = (ev) => ev.preventDefault();
      b.onclick = () => app.quickColor(c);
      bar.appendChild(b);
    });
    const mk = (label, title, fn) => { const b = document.createElement('button'); b.className = 'btn sm'; b.style.marginLeft = '4px'; b.textContent = label; b.title = title; b.onmousedown = (ev) => ev.preventDefault(); b.onclick = fn; bar.appendChild(b); return b; };
    mk('색 칠하기 (' + (app.settings.keys.paint || 'CP') + ')', '지금 색으로 클릭하는 것마다 바로 칠해요', () => app.run('COLORPAINT'));
    mk('⚙ 단축키', '빠른 색 단축키·색, 명령어 줄임말 바꾸기', () => this.openKeys(app));
    const lab = document.createElement('span'); lab.id = 'drawColorLab'; lab.style.cssText = 'font-size:12px;margin-left:6px;display:inline-flex;align-items:center;gap:4px;white-space:nowrap'; bar.appendChild(lab);
    this.quickShow();
  },
  quickShow() {
    const s = this.app.settings; const cur = s.drawColor == null ? 256 : s.drawColor;
    document.querySelectorAll('#quickColor button[data-c]').forEach((b) => { b.style.outline = +b.dataset.c === cur ? '2px solid #2563eb' : ''; b.style.outlineOffset = '1px'; });
    const lab = $('drawColorLab');
    if (lab) lab.innerHTML = cur === 256 ? '<span style="color:var(--sub)">그리는 색: 레이어</span>' : `<span style="color:var(--sub)">그리는 색:</span><span class="csw" style="width:12px;height:12px;display:inline-block;border-radius:3px;border:1px solid rgba(0,0,0,.3);background:${cur === 7 ? 'linear-gradient(135deg,#fff 50%,#1f2328 50%)' : ACI[cur]}"></span><b>${colorName(cur)}</b>`;
  },

  // ---------- 단축키 설정 ----------
  keyName(ev) {
    let k = ev.code;
    if (/^Digit\d$/.test(k)) k = k.slice(5); else if (/^Key[A-Z]$/.test(k)) k = k.slice(3); else if (/^Numpad\d$/.test(k)) k = 'Num' + k.slice(6); else if (/^F\d{1,2}$/.test(k)) { /* F키 */ } else return null;
    return (ev.ctrlKey ? 'Ctrl+' : '') + (ev.altKey ? 'Alt+' : '') + (ev.shiftKey ? 'Shift+' : '') + k;
  },
  RESERVED: ['Ctrl+Shift+C', 'Ctrl+Shift+O', 'Ctrl+W', 'Ctrl+Tab', 'Ctrl+Z', 'Ctrl+Y', 'Ctrl+C', 'Ctrl+V', 'Ctrl+X', 'Ctrl+O', 'Ctrl+S', 'Ctrl+Shift+S', 'Ctrl+P', 'Ctrl+A', 'Ctrl+N', 'F1', 'F2', 'F3', 'F5', 'F8', 'F11', 'F12'],
  openKeys(app) { this.renderKeys(); this.openWin('winKeys'); },
  renderKeys() {
    const app = this.app; const s = app.settings;
    const box = $('keysColors'); box.innerHTML = '';
    s.quickSlots.forEach((sl, i) => {
      const row = document.createElement('div'); row.className = 'row';
      const sw = document.createElement('button'); sw.className = 'btn sm'; sw.dataset.colorbtn = '1';
      sw.innerHTML = `<span class="csw" style="background:${sl.c === 256 ? '#bbb' : ACI[sl.c] === '#FFFFFF' ? '#1f2328' : ACI[sl.c]}"></span>${sl.c === 256 ? '레이어 따라감' : colorName(sl.c)}`;
      sw.onclick = async () => { const c = await this.pickColor(sw, sl.c); if (c === null || c === 0) return; sl.c = c; app.saveSettings(); this.renderKeys(); this.quickRender(); };
      const kb = this.keyButton(sl.key, (k) => { sl.key = k; });
      const lab = document.createElement('span'); lab.className = 'lab'; lab.textContent = `${i + 1}번 색`;
      const right = document.createElement('div'); right.style.cssText = 'display:flex;gap:6px'; right.appendChild(sw); right.appendChild(kb);
      row.appendChild(lab); row.appendChild(right); box.appendChild(row);
    });
    const kr = $('keysReapply'); kr.innerHTML = ''; kr.appendChild(this.keyButton(s.keys.reapply, (k) => { s.keys.reapply = k; }));
    // 명령어 줄임말
    const al = $('keysAlias'); al.innerHTML = '';
    for (const [a, cmd] of Object.entries(s.aliases || {})) {
      const row = document.createElement('div'); row.className = 'row';
      const c = Cmds.map.get(cmd);
      row.innerHTML = `<span><b style="font-family:var(--mono)">${esc(a)}</b> → ${esc(cmd)} <span class="hint">${c ? esc(c.title) : ''}</span></span>`;
      const del = document.createElement('button'); del.className = 'btn sm'; del.textContent = '지우기';
      del.onclick = () => { delete s.aliases[a]; app.saveSettings(); this.renderKeys(); };
      row.appendChild(del); al.appendChild(row);
    }
    if (!Object.keys(s.aliases || {}).length) al.innerHTML = '<span class="hint">아직 없어요. 예: DD → DLI 처럼 내 손에 맞는 줄임말을 만들 수 있어요.</span>';
  },
  keyButton(cur, set) {
    const app = this.app;
    const b = document.createElement('button'); b.className = 'btn sm'; b.style.minWidth = '84px'; b.style.fontFamily = 'var(--mono)';
    b.textContent = cur || '(없음)';
    b.onclick = () => {
      b.textContent = '키 누르기…'; b.style.background = '#fff6d6';
      this.capturing = (ev) => {
        if (ev.key === 'Escape') { this.capturing = null; this.renderKeys(); return; }
        if (['Control', 'Alt', 'Shift', 'Meta'].includes(ev.key)) return;
        if (ev.key === 'Delete' || ev.key === 'Backspace') { set(''); this.capturing = null; app.saveSettings(); this.renderKeys(); this.quickRender(); return; }
        const k = this.keyName(ev);
        if (!k) { UI.toast('숫자·영문·F키 조합만 쓸 수 있어요'); return; }
        if (!/^(Ctrl|Alt)\+|^(Shift\+)?F\d/.test(k)) { UI.toast('글자 키만으로는 명령어 입력이랑 겹쳐요. Alt 나 Ctrl 을 같이 누르거나 F키를 써 주세요'); return; }
        if (this.RESERVED.includes(k)) { UI.toast(k + ' 는 이미 다른 기능(저장·복사 등)에 쓰고 있어요'); return; }
        // 다른 칸에 같은 키가 있으면 거기서 빼기
        const s = app.settings;
        s.quickSlots.forEach((sl) => { if (sl.key === k) sl.key = ''; });
        if (s.keys.reapply === k) s.keys.reapply = '';
        set(k); this.capturing = null; app.saveSettings(); this.renderKeys(); this.quickRender();
      };
    };
    return b;
  },
  initKeys() {
    const app = this.app;
    window.addEventListener('keydown', (ev) => { if (this.capturing) { ev.preventDefault(); ev.stopImmediatePropagation(); this.capturing(ev); } }, true);
    $('keysAddBtn').onclick = () => {
      const a = $('keysNewAlias').value.trim().toUpperCase(); const cname = $('keysNewCmd').value.trim().toUpperCase();
      if (!/^[A-Z0-9]{1,8}$/.test(a)) { UI.toast('줄임말은 영문·숫자 1~8자로 써 주세요'); return; }
      const c = Cmds.find(cname);
      if (!c || c.hidden) { UI.toast(`"${cname}" 명령을 찾지 못했어요 (예: DLI, CO, BN)`); return; }
      const exist = Cmds.map.get(a);
      if (exist && exist !== c && !(app.settings.aliases || {})[a]) { UI.toast(`${a} 는 이미 "${exist.title}" 명령이에요`); return; }
      app.settings.aliases = app.settings.aliases || {}; app.settings.aliases[a] = c.name;
      $('keysNewAlias').value = ''; $('keysNewCmd').value = '';
      app.saveSettings(); this.renderKeys();
    };
    $('keysReset').onclick = () => { app.settings.quickSlots = JSON.parse(JSON.stringify(DEFAULT_SETTINGS.quickSlots)); app.settings.keys = JSON.parse(JSON.stringify(DEFAULT_SETTINGS.keys)); app.saveSettings(); this.renderKeys(); this.quickRender(); };
  },

  buildStatus() {
    const app = this.app;
    $('tOsnap').onclick = () => app.toggle('osnap');
    $('tOrtho').onclick = () => app.toggle('ortho');
    $('tTrack').onclick = () => app.toggle('otrack');
    $('tBg').onclick = () => app.toggle('bg');
    $('tSide').onclick = () => app.toggle('side');
    $('tLfac').onclick = () => {
      if (!app.doc) return;
      if (app.lfacManual() != null) { const k = app.lfacManual(); app.setLfac(null); app.log(`직접 넣은 치수 축척 ×${fmtK(k)} 를 풀었어요 → 자동 (주변 기존 치수를 따라가요)`, 'ok'); this.lfacBadge(); }
      else app.run('DIMLFAC');
    };
    setInterval(() => this.lfacBadge(), 700);
    const box = $('snapBtns');
    for (const k of ['end', 'mid', 'cen', 'int', 'quad', 'per', 'ins', 'nea']) {
      const b = document.createElement('button'); b.className = 'tgl'; b.dataset.k = k; b.textContent = SNAP_NAMES[k];
      b.onclick = () => { app.settings.snaps[k] = !app.settings.snaps[k]; if (app.settings.snaps[k]) app.settings.osnapOn = true; app.updateStatus(); app.saveSettings(); };
      box.appendChild(b);
    }
    document.querySelectorAll('#status button, #toolbar button, #menubar button').forEach((b) => b.addEventListener('mousedown', (ev) => ev.preventDefault()));
  },

  // 상태줄: 지금 걸린 치수 축척 (×1 이면 숨김)
  lfacBadge() {
    const app = this.app; const b = $('tLfac'); if (!b) return;
    let k = 1, man = null;
    try { if (app.doc) { man = app.lfacManual(); k = man != null ? man : app.dimLfac(null).k; } } catch (e) { k = 1; }
    const show = app.doc && Math.abs(k - 1) > 1e-9;
    const txt = !show ? '' : man != null ? `⚠ 치수 축척 ×${fmtK(k)} (직접 · 누르면 풀기)` : `치수 축척 ×${fmtK(k)} (자동)`;
    if (b.textContent !== txt) b.textContent = txt;
    b.style.display = show ? '' : 'none';
    b.style.cssText += man != null ? ';border-color:#f0a64a;background:#fff3e2;color:#b45309;font-weight:700' : ';border-color:#bcd0ff;background:#eef4ff;color:#1d4ed8;font-weight:700';
    b.title = man != null ? '이 파일에 직접 넣어둔 치수 축척이에요. DLI 숫자에 곱해져요. 누르면 풀려요 (자동으로).' : '도면의 기존 치수를 보고 자동으로 찾은 치수 축척이에요. 누르면 DLF 로 바꿀 수 있어요.';
  },

  // ---------- 레이어 ----------
  refreshLayers() {
    const app = this.app; const v = app.viewer;
    const box = $('layerList'); box.innerHTML = '';
    if (!app.doc) return;
    const used = new Map();
    for (const e of app.doc.ents) if (!e.paper) used.set(e.layer.toUpperCase(), (used.get(e.layer.toUpperCase()) || 0) + 1);
    const list = [...v.layers.values()].sort((a, b) => (a.name === '0' ? -1 : b.name === '0' ? 1 : a.name.localeCompare(b.name, 'ko')));
    for (const L of list) {
      const row = document.createElement('div');
      const isCur = L.name.toUpperCase() === (app.curLayer || '0').toUpperCase();
      row.className = 'lrow' + (isCur ? ' cur' : '') + (!L.on || L.frozen ? ' off' : '');
      const col = L.tcolor != null ? hexOfTrue(L.tcolor) : ACI[L.color] || '#fff';
      row.innerHTML = `<button class="sw" data-colorbtn style="background:${col}" title="레이어 색 바꾸기"></button><span class="nm" title="두 번 누르면 지금 레이어로">${esc(L.name)}${isCur ? ' ✓' : ''} <small style="color:var(--mute)">${used.get(L.name.toUpperCase()) || ''}</small></span><button class="eye">${L.frozen ? '얼림' : L.on ? '켬' : '끔'}</button>`;
      row.querySelector('.eye').onclick = () => this.setLayerOn(L, !(L.on && !L.frozen));
      row.querySelector('.sw').onclick = async (ev) => { const c = await this.pickColor(ev.target, L.color, true); if (c !== null) this.setLayerColor(L, c); };
      row.querySelector('.nm').ondblclick = () => { app.curLayer = L.name; app.log('지금 레이어: ' + L.name); this.refreshLayers(); };
      box.appendChild(row);
    }
  },
  setLayerOn(L, on) {
    const app = this.app; if (!L.entry) return;
    app.begin('레이어 켜기/끄기'); app.modTable(L.entry);
    const c = Math.abs(DXF.int(DXF.get(L.entry.raw, 62, '7'))) || 7;
    DXF.set(L.entry.raw, 62, String(on ? c : -c));
    if (on) { const f = DXF.int(DXF.get(L.entry.raw, 70, '0')); if (f & 1) DXF.set(L.entry.raw, 70, String(f & ~1)); }
    app.commit();
  },
  setLayerColor(L, c) {
    const app = this.app; if (!L.entry) return;
    app.begin('레이어 색'); app.modTable(L.entry);
    DXF.del(L.entry.raw, 420);
    DXF.set(L.entry.raw, 62, String(L.on ? c : -c));
    app.commit();
  },
  allLayersOn() {
    const app = this.app; if (!app.doc) return;
    app.begin('레이어 모두 켜기');
    for (const L of app.viewer.layers.values()) {
      if (!L.entry || (L.on && !L.frozen)) continue;
      app.modTable(L.entry);
      DXF.set(L.entry.raw, 62, String(Math.abs(DXF.int(DXF.get(L.entry.raw, 62, '7'))) || 7));
      const f = DXF.int(DXF.get(L.entry.raw, 70, '0')); if (f & 1) DXF.set(L.entry.raw, 70, String(f & ~1));
    }
    app.commit();
  },

  // ---------- 선택한 것 ----------
  refreshProps() {
    const app = this.app; const box = $('props'); box.innerHTML = '';
    const n = app.sel.size;
    $('selCount').textContent = n ? n + '개' : '';
    if (!app.doc) return;
    if (!n) { box.innerHTML = '<span class="hint">객체를 클릭하거나 끌어서 고르면 여기에 정보가 나와요.<br>왼→오 끌기: 완전히 들어간 것만<br>오→왼 끌기: 걸친 것도</span>'; return; }
    const list = [...app.sel];
    const types = {};
    list.forEach((e) => { types[e.type] = (types[e.type] || 0) + 1; });
    const row = (k, v) => { const d = document.createElement('div'); d.className = 'prow'; d.innerHTML = `<span>${k}</span><span>${v}</span>`; box.appendChild(d); return d; };
    const TN = { LINE: '선', CIRCLE: '원', ARC: '호', LWPOLYLINE: '폴리선', POLYLINE: '폴리선', TEXT: '글자', MTEXT: '여러 줄 글자', INSERT: '블록', DIMENSION: '치수', HATCH: '해치', SPLINE: '스플라인', ELLIPSE: '타원', XLINE: '구성선', SOLID: '채움', LEADER: '지시선', POINT: '점' };
    const tname = (t) => TN[t] || t;
    row('종류', Object.entries(types).map(([t, c]) => tname(t) + (c > 1 ? ' ' + c : '')).join(', '));
    const e0 = list[0];
    if (n === 1) {
      const r = e0.raw;
      if (Make.isBalloon(e0)) row('번호', esc(Make.balloonNum(e0)));
      if (e0.type === 'LINE') { const a = DXF.pt(r, 10), b = DXF.pt(r, 11); row('길이', fmtN(G.dist(a, b))); row('각도', fmtN(G.ang(a, b) * 180 / Math.PI) + '°'); }
      if (e0.type === 'CIRCLE' || e0.type === 'ARC') { row('반지름', fmtN(DXF.getNum(r, 40, 0))); row('지름', fmtN(DXF.getNum(r, 40, 0) * 2)); }
      if (e0.type === 'DIMENSION') {
        const g = app.viewer.dimGeoOf(e0); if (g) row('값', fmtN(g.value * ((DXF.int(DXF.get(r, 70, '0')) & 7) === 2 ? 180 / Math.PI : 1)) + ((DXF.int(DXF.get(r, 70, '0')) & 7) === 2 ? '°' : ''));
        row('누가', e0.mine ? '내가 넣은 치수' : '원래 도면 치수');
        const pc = Dims.partColors(app, e0);
        const sw = (c) => `<span class="csw" style="background:${c === 7 || c === undefined ? (app.viewer.dark ? '#fff' : '#000') : ACI[c]}"></span>${colorName(c === undefined ? 256 : c)}`;
        if (pc.dim !== undefined) row('치수선 색', sw(pc.dim));
        if (pc.ext !== undefined) row('보조선 색', sw(pc.ext));
        if (pc.text !== undefined) row('글자 색', sw(pc.text));
      }
      if (e0.type === 'TEXT' || e0.type === 'MTEXT') row('내용', esc(cadText(DXF.get(r, 1, '')).slice(0, 40)));
      if (e0.type === 'INSERT' && !Make.isBalloon(e0)) row('블록 이름', esc(DXF.get(r, 2, '')));
    }
    // 레이어 바꾸기
    const lr = document.createElement('div'); lr.className = 'prow';
    const sel = document.createElement('select');
    const layers = [...app.viewer.layers.values()].map((L) => L.name).sort((a, b) => a.localeCompare(b, 'ko'));
    const same = list.every((e) => e.layer === e0.layer);
    if (!same) { const o = document.createElement('option'); o.textContent = '(여러 개)'; o.value = ''; sel.appendChild(o); }
    for (const nm of layers) { const o = document.createElement('option'); o.value = nm; o.textContent = nm; if (same && nm.toUpperCase() === e0.layer.toUpperCase()) o.selected = true; sel.appendChild(o); }
    sel.onchange = () => { if (!sel.value) return; app.begin('레이어 바꾸기'); for (const e of app.sel) { app.mod(e); DXF.setLayer(e, sel.value); app.viewer.invalidate(e); } app.commit(); };
    lr.innerHTML = '<span>레이어</span>'; lr.appendChild(sel); box.appendChild(lr);
    const sameC = list.every((e) => e.color === e0.color);
    const cc = e0.color;
    const colHex = cc === 256 ? (ACI[app.viewer.layer(e0.layer).color] || '#fff') : cc === 0 ? '#999' : ACI[cc];
    row('색', sameC ? `<span class="csw" style="background:${colHex}"></span>${colorName(cc)}` : '(여러 개)');
    const btn = document.createElement('button'); btn.className = 'btn'; btn.textContent = '색 바꾸기…'; btn.dataset.colorbtn = '1';
    btn.onclick = async () => {
      const c = await this.pickColor(btn, sameC ? cc : null);
      if (c === null) return;
      app.begin('색 바꾸기');
      for (const e of app.sel) { app.mod(e); DXF.setColor(e, c); app.viewer.invalidate(e); }
      app.commit();
    };
    box.appendChild(btn);
    if (list.some((e) => e.type === 'DIMENSION')) { const b2 = document.createElement('button'); b2.className = 'btn'; b2.textContent = '치수 부분별 색…'; b2.onclick = () => UI.openDcol(app); box.appendChild(b2); }
  },

  // ---------- 떠 있는 창 ----------
  initWindows() {
    document.querySelectorAll('.win').forEach((w) => {
      const head = w.querySelector('.winHead');
      w.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => this.closeWin(w.id)));
      head.addEventListener('mousedown', (ev) => {
        if (ev.target.tagName === 'BUTTON') return;
        ev.preventDefault();
        const r = w.getBoundingClientRect(); const ox = ev.clientX - r.left, oy = ev.clientY - r.top;
        const mv = (e2) => { w.style.left = Math.max(0, Math.min(window.innerWidth - 60, e2.clientX - ox)) + 'px'; w.style.top = Math.max(0, Math.min(window.innerHeight - 40, e2.clientY - oy)) + 'px'; };
        const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); this.app.settings.winPos[w.id] = [w.style.left, w.style.top]; this.app.saveSettings(); };
        window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up);
      });
    });
  },
  openWin(id, defPos) {
    const w = $(id);
    const pos = this.app.settings.winPos[id];
    w.classList.add('show');
    if (pos) { w.style.left = pos[0]; w.style.top = pos[1]; }
    else if (defPos) { w.style.left = defPos[0] + 'px'; w.style.top = defPos[1] + 'px'; }
    else { const r = w.getBoundingClientRect(); w.style.left = Math.max(10, (window.innerWidth - r.width) / 2) + 'px'; w.style.top = Math.max(10, (window.innerHeight - r.height) / 2) + 'px'; }
    // 화면 밖이면 안으로
    const r = w.getBoundingClientRect();
    if (r.left > window.innerWidth - 60 || r.top > window.innerHeight - 40) { w.style.left = '40px'; w.style.top = '80px'; }
  },
  closeWin(id) {
    $(id).classList.remove('show');
    if (id === 'winBN' && this.app.cmdRunning === 'BN') this.app.cancelReq();
    if (id === 'winMText' && this._mtResolve) { const r = this._mtResolve; this._mtResolve = null; r(null); }
  },
  closeTopPopup() {
    if ($('colorPop').classList.contains('show')) { this.hideColor(true); return true; }
    if ($('modal').classList.contains('show')) { this.modalDone(this._modalCancel); return true; }
    if ($('textEdit').style.display === 'block') { $('textEdit').blur(); return true; }
    for (const id of ['winMText', 'winHelp', 'winPrint', 'winDimSet']) if ($(id).classList.contains('show')) { this.closeWin(id); return true; }
    return false;
  },

  // ---------- 번호 풍선 ----------
  initBN() {
    const app = this.app; const s = () => app.settings.bn;
    const sw = $('bnColors');
    for (const c of [1, 7, 5, 3, 30, 6, 2]) {
      const b = document.createElement('button'); b.style.background = ACI[c] === '#FFFFFF' ? '#1f2328' : ACI[c]; b.title = colorName(c); b.dataset.c = c;
      b.onclick = () => { s().color = c; this.bnRefresh(app); app.saveSettings(); };
      sw.appendChild(b);
    }
    const more = document.createElement('button'); more.style.width = 'auto'; more.style.padding = '0 8px'; more.textContent = '더보기…'; more.dataset.colorbtn = '1';
    more.onclick = async () => { const c = await this.pickColor(more, s().color); if (c !== null && c !== 256 && c !== 0) { s().color = c; this.bnRefresh(app); app.saveSettings(); } };
    sw.appendChild(more);
    $('bnShape').querySelectorAll('button').forEach((b) => (b.onclick = () => { s().shape = b.dataset.v; this.bnRefresh(app); app.saveSettings(); }));
    const num = (id, key) => { $(id).oninput = () => { const v = parseFloat($(id).value); if (v > 0) { s()[key] = v; this.bnDrawPrev(app); app.saveSettings(); app.requestFrame(); } }; };
    num('bnDia', 'dia'); num('bnTxt', 'txt');
    $('bnNext').oninput = () => { const v = parseInt($('bnNext').value, 10); if (isFinite(v)) { s().next = v; this.bnDrawPrev(app); app.saveSettings(); this.bnUpdatePrompt(); } };
    $('bnUp').onclick = () => { s().next = (parseInt(s().next, 10) || 0) + 1; this.bnRefresh(app); this.bnUpdatePrompt(); };
    $('bnDown').onclick = () => { s().next = Math.max(1, (parseInt(s().next, 10) || 2) - 1); this.bnRefresh(app); this.bnUpdatePrompt(); };
    $('bnLeader').onchange = () => { s().leader = $('bnLeader').checked; app.saveSettings(); if (app.cmdRunning === 'BN') { app.cancelReq(); setTimeout(() => app.run('BN'), 30); } };
    $('bnGo').onclick = () => { if (app.cmdRunning === 'BN') app.cancelReq(); else app.run('BN'); };
    $('bnRenum').onclick = () => { if (app.cmdRunning === 'BN') app.cancelReq(); setTimeout(() => Renum.fill(app), 30); };
  },
  bnUpdatePrompt() { const app = this.app; if (app.cmdRunning === 'BN' && app.req) { const cfg = app.settings.bn; app.req.prompt = app.req.prompt.replace(/^\d+번/, cfg.next + '번'); app.setPrompt(app.req.prompt); } },
  openBN(app) {
    this.openWin('winBN', [window.innerWidth - 330 - (app.settings.side ? 262 : 0), 130]);
    // 도면 크기에 비해 너무 작거나 크면 알맞게
    const s = app.settings.bn, v = app.viewer;
    if (v && app.doc) {
      const px = (+s.dia || 10) * v.scale;
      if (px < 14 || px > v.H * 0.4) {
        const want = (v.H / v.scale) * 0.035;
        const p10 = Math.pow(10, Math.floor(Math.log10(want)));
        const nice = [1, 2, 2.5, 5, 10].map((m) => m * p10).reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));
        s.dia = +nice.toPrecision(3); s.txt = +(nice / 2).toPrecision(3);
        app.log(`도면 크기에 맞춰 풍선 크기를 지름 ${s.dia} / 숫자 ${s.txt} 로 맞췄어요 (창에서 바꿀 수 있어요)`);
        app.saveSettings();
      }
    }
    this.bnRefresh(app);
  },
  bnRunning(on) {
    $('bnGo').textContent = on ? '■ 찍는 중 (Esc 멈춤)' : '▶ 찍기 시작';
    $('bnHint').textContent = on ? `도면을 클릭하면 ${this.app.settings.bn.next}번이 놓여요. 색·크기를 바꾸면 다음 클릭부터 바로 적용돼요.` : '[찍기 시작]을 누르고 도면을 클릭하면 번호가 놓여요. 색·크기를 바꾸면 다음 클릭부터 바로 적용돼요.';
  },
  bnSyncNext(onOpen) {
    const app = this.app; if (!app.doc) return;
    let max = 0; for (const e of app.doc.ents) if (Make.isBalloon(e)) { const n = parseInt(Make.balloonNum(e), 10); if (n > max) max = n; }
    if (onOpen) app.settings.bn.next = max + 1;
    this.bnRefresh(app);
  },
  bnRefresh(app) {
    const s = app.settings.bn;
    if (document.activeElement !== $('bnNext')) $('bnNext').value = s.next;
    if (document.activeElement !== $('bnDia')) $('bnDia').value = s.dia;
    if (document.activeElement !== $('bnTxt')) $('bnTxt').value = s.txt;
    $('bnLeader').checked = !!s.leader;
    $('bnShape').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === s.shape));
    $('bnColors').querySelectorAll('button[data-c]').forEach((b) => b.classList.toggle('on', +b.dataset.c === s.color));
    const fav = $('bnFavs'); fav.innerHTML = '';
    (s.favs || []).forEach((f, i) => {
      const b = document.createElement('button'); b.className = 'chip';
      const col = ACI[f.color]; b.style.borderColor = col === '#FFFFFF' ? '#1f2328' : col; b.style.color = col === '#FFFFFF' || col === '#FFFF00' ? '#1f2328' : col;
      b.textContent = `${colorName(f.color)} ${f.dia}/${f.txt}${f.shape === 'square' ? ' □' : f.shape === 'text' ? ' 숫자' : ''}`;
      b.onclick = () => { Object.assign(s, { color: f.color, dia: f.dia, txt: f.txt, shape: f.shape }); this.bnRefresh(app); app.saveSettings(); };
      b.oncontextmenu = (ev) => { ev.preventDefault(); s.favs.splice(i, 1); this.bnRefresh(app); app.saveSettings(); };
      fav.appendChild(b);
    });
    const add = document.createElement('button'); add.className = 'chip add'; add.textContent = '+ 지금 설정 저장';
    add.onclick = () => { s.favs = s.favs || []; s.favs.push({ color: s.color, dia: s.dia, txt: s.txt, shape: s.shape }); if (s.favs.length > 8) s.favs.shift(); this.bnRefresh(app); app.saveSettings(); };
    fav.appendChild(add);
    this.bnDrawPrev(app);
    if (app.cmdRunning === 'BN') this.bnRunning(true);
  },
  bnDrawPrev(app) {
    const s = app.settings.bn; const c = $('bnPrev'); const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 56, 56);
    const col = s.color === 7 ? '#1f2328' : ACI[s.color];
    const ratio = Math.min(1.6, (+s.txt || 5) / (+s.dia || 10));
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2;
    if (s.shape === 'circle') { ctx.beginPath(); ctx.arc(28, 28, 22, 0, Math.PI * 2); ctx.stroke(); }
    else if (s.shape === 'square') ctx.strokeRect(6, 6, 44, 44);
    ctx.font = `700 ${Math.max(8, Math.round(44 * ratio * 0.95))}px 'Malgun Gothic'`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(s.next), 28, 29);
    $('bnPrevTxt').textContent = `${colorName(s.color)} · 지름 ${s.dia} / 숫자 ${s.txt}`;
  },

  // ---------- 도움말 ----------
  initHelp() {
    this.helpCat = '전체'; this.helpSel = 'DIMLINEAR';
    $('helpQ').oninput = () => this.renderHelp();
  },
  openHelp(app) { this.openWin('winHelp'); this.renderHelp(); setTimeout(() => $('helpQ').focus(), 0); },
  renderHelp() {
    const app = this.app;
    const cats = ['전체', '보기', '편집', '고치기', '그리기', '치수', '번호·글자', '파일·인쇄', '마우스·키'];
    const cb = $('helpCats'); cb.innerHTML = '';
    for (const c of cats) { const b = document.createElement('button'); b.textContent = c; b.className = c === this.helpCat ? 'on' : ''; b.onclick = () => { this.helpCat = c; this.renderHelp(); }; cb.appendChild(b); }
    const q = $('helpQ').value.trim().toLowerCase();
    const extra = UI.mouseHelp;
    const shortName = (c) => [c.name].concat(c.alias || []).reduce((a, b) => (b.length < a.length ? b : a));
    let list = Cmds.list.filter((c) => !c.hidden).map((c) => ({ cmd: shortName(c), name: c.title, desc: c.desc, cat: c.cat, steps: c.steps, tip: c.tip, key: c.key || '없음', run: c.name }));
    list = list.concat(extra);
    if (this.helpCat !== '전체') list = list.filter((c) => c.cat === this.helpCat);
    if (q) list = list.filter((c) => (c.cmd + ' ' + c.name + ' ' + c.desc + ' ' + (c.tip || '') + ' ' + (c.steps || []).join(' ')).toLowerCase().includes(q));
    const lb = $('helpList'); lb.innerHTML = '';
    for (const c of list) {
      const b = document.createElement('button'); b.className = 'hrow' + (c.cmd === this.helpSel ? ' on' : '');
      b.innerHTML = `<b>${esc(c.cmd)}</b><span style="font-weight:600">${esc(c.name)}</span><span>${esc(c.desc)}</span>`;
      b.onclick = () => { this.helpSel = c.cmd; this.renderHelp(); };
      b.ondblclick = () => { if (c.run) { this.closeWin('winHelp'); app.run(c.run); } };
      lb.appendChild(b);
    }
    const d = list.find((c) => c.cmd === this.helpSel) || list[0];
    const box = $('helpDetail');
    if (!d) { box.innerHTML = '<span class="hint">찾는 명령이 없어요.</span>'; return; }
    box.innerHTML = `<div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap"><span style="font-family:var(--mono);font-size:22px;font-weight:600;color:var(--blue2)">${esc(d.cmd)}</span><span style="font-size:18px;font-weight:700">${esc(d.name)}</span></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><span class="chip" style="height:auto;padding:3px 8px;border-radius:4px;background:#eef0f3;border:0">${esc(d.cat)}</span><span class="chip" style="height:auto;padding:3px 8px;border-radius:4px;background:#eef0f3;border:0">단축키 ${esc(d.key || '없음')}</span></div>
      <p style="margin:0;line-height:1.6">${esc(d.desc)}</p>
      <div style="display:flex;flex-direction:column;gap:8px"><b>이렇게 써요</b>${(d.steps || []).map((s, i) => `<div class="step"><i>${i + 1}</i><span>${esc(s)}</span></div>`).join('')}</div>
      ${d.tip ? `<div class="tipbox"><b>팁</b> · ${esc(d.tip)}</div>` : ''}
      ${d.run ? '<div style="margin-top:auto;display:flex;gap:8px"><button class="btn pri" id="helpRun" style="flex:1 1 auto;height:40px">이 명령 바로 실행</button></div>' : ''}`;
    if (d.run) $('helpRun').onclick = () => { this.closeWin('winHelp'); app.run(d.run); };
  },
  mouseHelp: [
    { cmd: '휠', name: '확대·축소', desc: '마우스 휠을 굴리면 커서 위치를 중심으로 확대/축소돼요.', cat: '마우스·키', steps: ['휠 위로: 확대', '휠 아래로: 축소', '휠 누른 채 끌기: 화면 이동', '휠 두 번 빠르게 누르기: 전체 보기'], tip: '', key: '휠' },
    { cmd: '선택', name: '객체 고르기', desc: '클릭하거나 끌어서 객체를 골라요.', cat: '마우스·키', steps: ['클릭: 하나 고르기 (계속 클릭하면 더해짐)', '왼쪽→오른쪽 끌기: 상자 안에 완전히 들어간 것만', '오른쪽→왼쪽 끌기: 상자에 걸친 것도', 'Shift+클릭: 고른 것에서 빼기', 'Esc: 고른 것 풀기'], tip: '먼저 고르고 명령을 쳐도 되고, 명령을 먼저 치고 골라도 돼요.', key: '왼쪽 버튼' },
    { cmd: '그립', name: '파란 점 끌기', desc: '고른 객체의 파란 네모(그립)를 클릭하면 끝점을 옮기거나 통째로 옮길 수 있어요.', cat: '마우스·키', steps: ['객체 클릭해서 고르기', '파란 네모 클릭 (빨갛게 바뀜)', '새 위치 클릭 (스냅·거리 입력 돼요)'], tip: '선의 가운데 그립은 선 전체를 옮겨요.', key: '없음' },
    { cmd: 'Enter', name: '확인·반복', desc: '명령을 끝내거나, 아무 명령이 없을 때 누르면 마지막 명령을 다시 해요.', cat: '마우스·키', steps: ['Enter, 스페이스, 오른쪽 클릭 모두 같아요'], tip: '', key: 'Enter / Space / 오른쪽 클릭' },
    { cmd: 'F3', name: '객체 스냅', desc: '끝점·중심·교차점 같은 곳에 커서가 자석처럼 붙게 해요.', cat: '마우스·키', steps: ['F3 로 전체 켜기/끄기', '아래 줄에서 끝점·중심 등을 하나씩 켜고 끌 수 있어요'], tip: '노란 표시: □ 끝점, △ 중간점, ○ 중심, ✕ 교차점', key: 'F3' },
    { cmd: 'F11', name: '스냅 추적', desc: '스냅점 위에 잠깐 멈췄다가 천천히 움직이면 초록 점선이 쭉 뻗어서 그 점과 수평·수직으로 줄을 맞춰줘요.', cat: '마우스·키', steps: ['점 그리기/복사 중에 끝점 위에 마우스를 0.5초 올리기 (초록 + 표시)', '옆이나 위로 천천히 움직이면 점선 따라 붙음', '점선 위에서 숫자 치고 Enter 하면 그 점에서 그 거리만큼'], tip: '두 점을 잡아두면 두 점선이 만나는 곳에도 붙어요. 같은 점에 다시 멈추면 잡은 게 풀려요.', key: 'F11' },
    { cmd: 'Alt+숫자', name: '빠른 색', desc: '객체를 고르고 Alt+숫자를 누르면 그 색이 바로 들어가요. 맨 위 오른쪽 색 네모를 눌러도 돼요.', cat: '마우스·키', steps: ['색 넣을 것 클릭 (여러 개 가능)', 'Alt+1 빨강, Alt+2 노랑, Alt+3 초록, Alt+4 하늘, Alt+5 파랑, Alt+6 자홍, Alt+7 흰/검, Alt+8 회색, Alt+9 연회색, Alt+0 레이어 따라감 (처음 설정)', '맨 위 오른쪽 [⚙ 단축키] 에서 색과 키를 내 마음대로 바꿀 수 있어요'], tip: 'F6 은 마지막에 쓴 색을 다시 넣어요. 색을 넣으면 선택이 풀려서 바뀐 색이 바로 보여요.', key: 'Alt+1~0, F6 (바꿀 수 있음)' },
    { cmd: '줄임말', name: '명령어 줄임말 만들기', desc: '내 손에 익은 줄임말을 명령어로 만들어요 (예: DD → DLI).', cat: '마우스·키', steps: ['맨 위 오른쪽 [⚙ 단축키]', '아래 "명령어 줄임말"에 줄임말과 명령 넣고 [추가]', '명령줄에 줄임말 치고 Enter'], tip: '원래 명령어도 그대로 쓸 수 있어요.', key: '없음' },
    { cmd: 'F8', name: '직교', desc: '점을 찍을 때 수평·수직으로만 움직이게 해요.', cat: '마우스·키', steps: ['F8 로 켜기/끄기'], tip: '선 그리기에서 직교 켜고 숫자만 치면 딱 수평·수직 길이로 그려져요.', key: 'F8' },
    { cmd: '좌표', name: '좌표·거리 입력', desc: '점을 물어볼 때 숫자로 정확히 넣을 수 있어요.', cat: '마우스·키', steps: ['50 : 마우스 방향으로 50', '@30,20 : 앞 점에서 X+30, Y+20', '@50<45 : 앞 점에서 45° 방향으로 50', '100,200 : 절대 좌표'], tip: '', key: '없음' },
  ],

  // ---------- 치수 색 ----------
  initDcol() {
    const app = this.app;
    this.dcolParts = { dim: null, ext: null, text: null };
    document.querySelectorAll('#winDcol [data-part]').forEach((b) => {
      b.dataset.colorbtn = '1';
      b.onclick = async () => { const c = await this.pickColor(b, this.dcolParts[b.dataset.part], false, true); if (c === undefined) return; this.dcolParts[b.dataset.part] = c; this.dcolShow(); };
    });
    $('dcolAllBtn').dataset.colorbtn = '1';
    $('dcolAllBtn').onclick = async () => { const c = await this.pickColor($('dcolAllBtn'), null); if (c === null) return; this.dcolParts = { dim: c, ext: c, text: c }; this.dcolShow(); };
    document.querySelectorAll('#dcolTarget input').forEach((r) => (r.onchange = () => { app.settings.dcol.target = r.value; app.saveSettings(); }));
    $('dcolApply').onclick = () => {
      const t = (document.querySelector('#dcolTarget input:checked') || {}).value || 'all';
      let list = app.doc.ents.filter((e) => e.type === 'DIMENSION' && !e.paper);
      if (t === 'sel') list = [...app.sel].filter((e) => e.type === 'DIMENSION');
      if (t === 'orig') list = list.filter((e) => !e.mine);
      if (t === 'mine') list = list.filter((e) => e.mine);
      if (!list.length) { UI.toast('바꿀 치수가 없어요'); return; }
      const p = this.dcolParts;
      if (p.dim == null && p.ext == null && p.text == null) { UI.toast('바꿀 색을 먼저 골라 주세요'); return; }
      app.begin('치수 색 바꾸기'); Dims.recolor(app, list, p); app.commit();
      app.log(`치수 ${list.length}개 색을 바꿨어요`, 'ok'); UI.toast(`치수 ${list.length}개 색을 바꿨어요`);
    };
    $('dcolPick').onclick = async () => {
      this.closeWin('winDcol');
      app.clearSel();
      app.cmdRunning = 'DCOLPICK';
      try { const list = await app.getSel('색 바꿀 치수 고르기 (끝나면 Enter):', { noPre: true, filter: (e) => e.type === 'DIMENSION' }); app.setSel(list); } catch (e) { }
      app.cmdRunning = null; app.setPrompt();
      this.openDcol(app, 'sel');
    };
  },
  openDcol(app, force) {
    const dims = app.doc ? app.doc.ents.filter((e) => e.type === 'DIMENSION' && !e.paper) : [];
    const selN = [...app.sel].filter((e) => e.type === 'DIMENSION').length;
    $('dcolSelN').textContent = `(${selN}개)`; $('dcolAllN').textContent = `(${dims.length}개)`;
    const t = force || (selN ? 'sel' : app.settings.dcol.target || 'all');
    document.querySelectorAll('#dcolTarget input').forEach((r) => (r.checked = r.value === t));
    this.dcolShow();
    this.openWin('winDcol');
  },
  dcolShow() {
    document.querySelectorAll('#winDcol [data-part]').forEach((b) => {
      const c = this.dcolParts[b.dataset.part];
      b.innerHTML = c == null ? '바꾸지 않음' : `<span class="csw" style="background:${ACI[c] === '#FFFFFF' ? '#1f2328' : ACI[c]}"></span>${colorName(c)}`;
    });
  },

  // ---------- 치수 설정 ----------
  initDimSet() {
    const app = this.app; const s = () => app.settings.dim;
    $('dsAuto').onchange = () => {
      const st = app.doc ? app.dimStyle() : null;
      if (!$('dsAuto').checked && st && s().auto) { s().txt = +st.txt.toPrecision(4); s().asz = +st.asz.toPrecision(4); }
      s().auto = $('dsAuto').checked; app.saveSettings(); this.dsShow();
    };
    // 크기를 바꾸면 '직접 정하기'로 바뀌고 저장돼서 다음에도 그대로
    $('dsTxt').oninput = () => {
      const v = parseFloat($('dsTxt').value); if (!(v > 0)) return;
      const d = s(); d.auto = false; d.txt = v;
      if (!d.aszManual) { d.asz = v; $('dsAsz').value = v; }
      $('dsAuto').checked = false; app.saveSettings(); this.dsInfo();
    };
    $('dsAsz').oninput = () => {
      const v = parseFloat($('dsAsz').value); if (!(v > 0)) return;
      const d = s(); d.auto = false; d.asz = v; d.aszManual = true;
      if (!(d.txt > 0)) d.txt = parseFloat($('dsTxt').value) || v;
      $('dsAuto').checked = false; app.saveSettings(); this.dsInfo();
    };
    $('dsDec').oninput = () => { const v = parseInt($('dsDec').value, 10); if (v >= 0 && v <= 8) { s().decOverride = v; s().dec = v; app.saveSettings(); } else if ($('dsDec').value === '') { s().decOverride = null; app.saveSettings(); } };
    $('dsLfacMode').querySelectorAll('button').forEach((b) => (b.onclick = () => {
      if (!app.doc) { this.toast('도면을 먼저 열어 주세요'); return; }
      if (b.dataset.v === 'auto') app.setLfac(null);
      else app.setLfac(app.dimLfac(null).k);
      this.dsShow();
    }));
    $('dsLfac').oninput = () => {
      if (!app.doc) return;
      const t = $('dsLfac').value.trim(); const m = /^(\d+(?:\.\d+)?)\s*[:\/]\s*(\d+(?:\.\d+)?)$/.exec(t);
      const v = m ? (+m[1]) / (+m[2]) : parseFloat(t);
      if (v > 0 && isFinite(v)) { app.setLfac(v); this.dsLfacShow(); }
    };
    $('dsLfacPick').onclick = () => { if (!app.doc) return; this.closeWin('winDimSet'); app.run('DIMLFAC_P'); };
    $('dsColor').dataset.colorbtn = '1';
    $('dsAunit').querySelectorAll('button').forEach((b) => (b.onclick = () => { s().aunit = b.dataset.v; app.saveSettings(); this.dsShow(); }));
    $('dsColor').onclick = async () => { const c = await this.pickColor($('dsColor'), s().color); if (c !== null) { s().color = c; app.saveSettings(); this.dsShow(); } };
  },
  dsInfo() {
    const app = this.app; const s = app.settings.dim;
    const st = app.doc ? app.dimStyle() : null;
    $('dsInfo').textContent = (s.auto ? '지금: 도면 치수 스타일 크기를 따라요.' : '지금: 직접 정한 크기 (저장돼서 다음에도 이 크기로 그려요).') + (app.doc ? ` 도면 스타일 ${DXF.dimStyleName(app.doc)}: 글자 ${fmtN(app.viewer.dimvars[140] * (app.viewer.dimvars[40] || 1))}` : '');
  },
  openDimSet(app) { this.dsShow(); this.openWin('winDimSet'); },
  dsShow() {
    const app = this.app; const s = app.settings.dim;
    $('dsAuto').checked = !!s.auto;
    const st = app.doc ? app.dimStyle() : { txt: s.txt, asz: s.asz, dec: s.dec };
    if (document.activeElement !== $('dsTxt')) $('dsTxt').value = s.auto ? +st.txt.toPrecision(4) : s.txt;
    if (document.activeElement !== $('dsAsz')) $('dsAsz').value = s.auto ? +st.asz.toPrecision(4) : s.asz;
    $('dsTxt').disabled = $('dsAsz').disabled = false;
    $('dsDec').value = s.decOverride != null ? s.decOverride : st.dec;
    $('dsAunit').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === (s.aunit === 'dms' ? 'dms' : 'dec')));
    $('dsColor').innerHTML = `<span class="csw" style="background:${ACI[s.color] === '#FFFFFF' ? '#1f2328' : ACI[s.color]}"></span>${colorName(s.color)}`;
    this.dsInfo(); this.dsLfacShow();
  },
  dsLfacShow() {
    const app = this.app;
    const set = (v) => $('dsLfacMode').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
    if (!app.doc) { set('auto'); $('dsLfac').value = ''; $('dsLfacInfo').textContent = '도면을 열면 기존 치수를 보고 축척을 알아서 찾아요.'; return; }
    const man = app.lfacManual();
    set(man != null ? 'man' : 'auto');
    const L = app.dimLfac(null);
    if (document.activeElement !== $('dsLfac')) $('dsLfac').value = fmtK(L.k);
    const sm = app.dimSamples(); const ks = [...new Set(sm.map((q) => q.k))];
    let info;
    if (man != null) info = `직접 정한 배율 ×${fmtK(man)} 를 써요 (이 파일에 기억돼요). 실제 길이 10 → ${fmtK(10 * man)} 로 적혀요.`;
    else if (!sm.length) info = '이 도면엔 읽을 수 있는 기존 치수가 없어서 ×' + fmtK(L.k) + ' 로 그려요.';
    else if (ks.length === 1) info = `기존 치수 ${sm.length}개가 모두 ×${fmtK(ks[0])} 예요. 새 치수도 똑같이 맞춰요.`;
    else info = `부분마다 축척이 달라요 (${ks.slice(0, 5).map((k) => '×' + fmtK(k)).join(', ')}). 새 치수는 근처 치수를 따라가요.`;
    $('dsLfacInfo').textContent = info;
  },

  // ---------- 색 고르기 ----------
  pickColor(anchor, cur, layerMode, allowNone) {
    return new Promise((resolve) => {
      const pop = $('colorPop');
      this._colorResolve = resolve;
      const std = [1, 2, 3, 4, 5, 6, 7, 8, 9, 250, 251, 252, 253, 254, 255, 30, 40, 140, 160, 200, 210];
      let html = '<div class="std">' + std.map((c) => `<button data-c="${c}" title="${colorName(c)} (${c})" style="background:${ACI[c]};${c === cur ? 'outline:2px solid #2563eb;outline-offset:1px' : ''}"></button>`).join('') + '</div>';
      html += '<div class="hint">전체 색 (번호 10~249)</div><div class="grid">';
      for (let row = 0; row < 10; row++) for (let col = 0; col < 24; col++) { const c = 10 + col * 10 + row; html += `<button data-c="${c}" title="색 ${c}" style="background:${ACI[c]}"></button>`; }
      html += '</div><div class="opt">';
      if (!layerMode) html += '<button class="btn sm" data-c="256">레이어 따라감</button><button class="btn sm" data-c="0">블록 따라감</button>';
      if (allowNone) html += '<button class="btn sm" data-c="none">바꾸지 않음</button>';
      html += '<span style="flex:1"></span><button class="btn sm" data-c="cancel">닫기</button></div>';
      pop.innerHTML = html;
      pop.querySelectorAll('button').forEach((b) => (b.onclick = () => {
        const v = b.dataset.c; const r = this._colorResolve; this._colorResolve = null; pop.classList.remove('show');
        if (!r) return;
        if (v === 'cancel') r(allowNone ? undefined : null); else if (v === 'none') r(null); else r(+v);
      }));
      pop.classList.add('show');
      const ar = anchor ? anchor.getBoundingClientRect() : { left: window.innerWidth / 2 - 158, bottom: window.innerHeight / 2 - 100, top: 0 };
      let x = Math.min(window.innerWidth - 326, Math.max(6, ar.left)), y = ar.bottom + 4;
      if (y + 300 > window.innerHeight) y = Math.max(6, ar.top - 304);
      pop.style.left = x + 'px'; pop.style.top = y + 'px';
    });
  },
  hideColor(cancel) {
    const pop = $('colorPop'); if (!pop.classList.contains('show')) return;
    pop.classList.remove('show');
    const r = this._colorResolve; this._colorResolve = null; if (r) r(null);
  },

  // ---------- 알림/질문 ----------
  modalDone(v) { $('modal').classList.remove('show'); $('modalBack').classList.remove('show'); const r = this._modalResolve; this._modalResolve = null; if (r) r(v); },
  ask(text, btns, input) {
    return new Promise((resolve) => {
      this._modalResolve = resolve;
      $('modalText').textContent = text;
      const bb = $('modalBtns'); bb.innerHTML = '';
      let inp = null;
      if (input !== undefined) {
        inp = document.createElement('input'); inp.value = input; inp.style.cssText = 'width:100%;height:36px;border:1px solid #c9cdd4;border-radius:8px;padding:0 10px;margin-bottom:14px;font-size:14px';
        $('modalText').appendChild(document.createElement('br')); $('modalText').appendChild(inp);
        inp.onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); this.modalDone(inp.value); } };
      }
      this._modalCancel = input !== undefined ? null : (btns.find((b) => b[0] === 'cancel') || btns[btns.length - 1])[0];
      for (const [v, label, pri] of btns) {
        const b = document.createElement('button'); b.className = 'btn' + (pri ? ' pri' : ''); b.textContent = label;
        b.onclick = () => this.modalDone(inp && v === 'ok' ? inp.value : v === 'ok' && !inp ? 'ok' : v === 'cancel' && inp ? null : v);
        bb.appendChild(b);
      }
      $('modal').classList.add('show'); $('modalBack').classList.add('show');
      setTimeout(() => { if (inp) { inp.focus(); inp.select(); } else bb.querySelector('.pri') && bb.querySelector('.pri').focus(); }, 0);
    });
  },
  alert(text) { return this.ask(text, [['ok', '확인', true]]); },
  prompt(title, value) { return this.ask(title, [['ok', '확인', true], ['cancel', '취소']], value || ''); },
  toast(msg) {
    let t = $('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.style.cssText = 'position:fixed;left:50%;bottom:110px;transform:translateX(-50%);background:#1f2328;color:#fff;padding:10px 18px;border-radius:8px;z-index:95;font-size:13px;box-shadow:0 8px 24px rgba(0,0,0,.3);transition:opacity .3s'; document.body.appendChild(t); }
    t.textContent = msg; t.style.opacity = '1'; t.style.display = 'block';
    clearTimeout(this._tt); this._tt = setTimeout(() => { t.style.opacity = '0'; setTimeout(() => (t.style.display = 'none'), 300); }, 2600);
  },
  tip(app) {
    const t = $('tip');
    let msg = '';
    if (app.snap) msg = SNAP_NAMES[app.snap.kind] || '';
    else if (app.track.line) { const L = app.track.line.lines[0]; msg = '추적: ' + fmtN(G.dist(L.p, app.eff)) + ' < ' + (L.d[0] === 1 ? (app.eff[0] >= L.p[0] ? '0°' : '180°') : (app.eff[1] >= L.p[1] ? '90°' : '270°')); if (app.track.line.lines.length > 1) msg = '추적: 두 줄 만나는 곳'; }
    if (!msg || !app.mouse.in) { t.style.display = 'none'; return; }
    t.textContent = msg; t.style.display = 'block';
    const p = app.eff ? app.viewer.w2s(app.eff) : app.mouse.s;
    t.style.left = (p[0] + 14) + 'px'; t.style.top = (p[1] + 14) + 'px';
  },

  // ---------- 글자 입력 ----------
  inlineText(app, p, h, rot) {
    return new Promise((resolve, reject) => {
      const el = $('textEdit');
      const s = app.viewer.w2s(p);
      el.value = '';
      el.style.display = 'block';
      el.style.left = s[0] + 'px'; el.style.top = Math.max(0, s[1] - Math.max(18, h * app.viewer.scale) - 6) + 'px';
      el.style.fontSize = Math.max(13, Math.min(40, h * app.viewer.scale)) + 'px';
      setTimeout(() => el.focus(), 0);
      let done = false;
      const fin = (v) => { if (done) return; done = true; el.style.display = 'none'; el.onkeydown = null; el.onblur = null; $('cmdInput').focus(); resolve(v); };
      el.onkeydown = (ev) => {
        if (ev.isComposing) return;
        if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); fin(el.value); }
        if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fin(''); }
      };
      el.onblur = () => setTimeout(() => fin(el.value), 0);
    });
  },
  mtextDialog(app, text, h) {
    return new Promise((resolve) => {
      this._mtResolve = resolve;
      $('mtText').value = text || ''; $('mtH').value = h;
      this.openWin('winMText');
      setTimeout(() => $('mtText').focus(), 0);
      $('mtOk').onclick = () => { const r = this._mtResolve; this._mtResolve = null; $('winMText').classList.remove('show'); r && r({ text: $('mtText').value, h: parseFloat($('mtH').value) || h }); };
    });
  },

  // ---------- 인쇄 ----------
  PAPER: { A4: [297, 210], A3: [420, 297], A5: [210, 148], B4: [364, 257] },
  initPrint() {
    const app = this.app;
    const seg = (id, key) => $(id).querySelectorAll('button').forEach((b) => (b.onclick = () => { app.settings.print[key] = b.dataset.v; app.saveSettings(); if (key === 'range' && b.dataset.v === 'win') { this.printPickWin(); return; } this.printShow(); }));
    seg('prRange', 'range'); seg('prPaper', 'paper'); seg('prOrient', 'orient'); seg('prScaleMode', 'mode'); seg('prColor', 'color'); seg('prLW', 'lw');
    $('prScale').oninput = () => { const v = parseFloat($('prScale').value); if (v > 0) { app.settings.print.scale = v; app.settings.print.mode = 'fix'; app.saveSettings(); this.printShow(); } };
    $('prGo').onclick = () => this.doPrint();
  },
  openPrint(app) { if (!app.doc) return; this.openWin('winPrint'); this.printShow(); },
  async printPickWin() {
    const app = this.app;
    $('winPrint').classList.remove('show');
    app.cmdRunning = 'PRINTWIN';
    try {
      const a = await app.getPoint('인쇄할 범위 첫 구석:', { noSnap: false });
      const b = await app.getPoint('반대 구석:', { base: a, rubber: false, preview: (p) => [{ poly: [a, [p[0], a[1]], p, [a[0], p[1]]], closed: true, dash: true }] });
      if (a && b) this.printWin = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
    } catch (e) { }
    app.cmdRunning = null; app.setPrompt();
    this.openWin('winPrint'); this.printShow();
  },
  printRange() {
    const app = this.app; const s = app.settings.print; const v = app.viewer;
    if (s.range === 'view') return v.viewRect();
    if (s.range === 'win' && this.printWin) return this.printWin;
    return v.extents() || [0, 0, 100, 100];
  },
  printLayout() {
    const s = this.app.settings.print;
    const r = this.printRange();
    const w = r[2] - r[0], h = r[3] - r[1];
    let [pw, ph] = this.PAPER[s.paper] || this.PAPER.A4;
    if (s.orient === 'port' || (s.orient === 'auto' && h > w)) [pw, ph] = [ph, pw];
    const margin = 7;
    const aw = pw - margin * 2, ah = ph - margin * 2;
    let k; // mm per 단위
    if (s.mode === 'fix') k = 1 / (+s.scale || 1); else k = Math.min(aw / (w || 1), ah / (h || 1));
    return { r, pw, ph, margin, aw, ah, k };
  },
  renderPrint(canvas, pxPerMm) {
    const app = this.app; const v = app.viewer; const s = app.settings.print;
    const L = this.printLayout();
    canvas.width = Math.round(L.aw * pxPerMm); canvas.height = Math.round(L.ah * pxPerMm);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    const sc = L.k * pxPerMm; // px per 단위
    const cx = (L.r[0] + L.r[2]) / 2, cy = (L.r[1] + L.r[3]) / 2;
    // 저장 후 바꾸기
    const save = { scale: v.scale, cx: v.cx, cy: v.cy, rot: v.rot, W: v.W, H: v.H, dark: v.dark, dpr: v.dpr };
    v.scale = sc; v.cx = cx; v.cy = cy; v.rot = 0; v.W = canvas.width; v.H = canvas.height; v.dark = false; v.dpr = 1;
    v.printMode = true; v.printLW = Math.max(1, (+s.lw || 0.25) * pxPerMm);
    const M = v.matrix();
    ctx.setTransform(M[0], M[1], M[2], M[3], M[4], M[5]);
    v.px = 1 / v.scale; v.vr = v.viewRect();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const bw = s.color === 'bw';
    for (const e of app.doc.ents) {
      if (e.paper || !v.visible(e)) continue;
      const Ly = v.layer(e.layer); if (Ly.plot === false) continue;
      const bb = v.bbox(e);
      if (bb && e.type !== 'XLINE' && (bb[2] < v.vr[0] || bb[0] > v.vr[2] || bb[3] < v.vr[1] || bb[1] > v.vr[3])) continue;
      v.drawEnt(ctx, e, null, null, 0, bw ? '#000000' : null);
    }
    v.printMode = false;
    Object.assign(v, save);
    v.redraw();
    return L;
  },
  // ---------- 이미지로 복사 (카톡·메신저용, 크게 다시 그려서 글씨가 안 깨지게) ----------
  renderImage(rect, longPx, opt) {
    const app = this.app; const v = app.viewer;
    const w = rect[2] - rect[0], h = rect[3] - rect[1];
    const pad = 0.03;
    const k = longPx / (Math.max(w, h) * (1 + pad * 2));
    const cw = Math.max(50, Math.round(w * (1 + pad * 2) * k)), ch = Math.max(50, Math.round(h * (1 + pad * 2) * k));
    const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = opt.dark ? '#1e2329' : '#ffffff'; ctx.fillRect(0, 0, cw, ch);
    const save = { scale: v.scale, cx: v.cx, cy: v.cy, rot: v.rot, W: v.W, H: v.H, dark: v.dark, dpr: v.dpr };
    v.scale = k; v.cx = (rect[0] + rect[2]) / 2; v.cy = (rect[1] + rect[3]) / 2; v.rot = save.rot; v.W = cw; v.H = ch; v.dark = !!opt.dark; v.dpr = 1;
    v.printMode = true; v.printDark = !!opt.dark; v.printLW = Math.max(1.5, longPx / 1600) * (opt.lw || 1);
    const M = v.matrix(); ctx.setTransform(M[0], M[1], M[2], M[3], M[4], M[5]);
    v.px = 1 / v.scale; v.vr = v.viewRect();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const e of app.doc.ents) {
      if (e.paper || !v.visible(e)) continue;
      const bb = v.bbox(e);
      if (bb && e.type !== 'XLINE' && e.type !== 'RAY' && (bb[2] < v.vr[0] || bb[0] > v.vr[2] || bb[3] < v.vr[1] || bb[1] > v.vr[3])) continue;
      v.drawEnt(ctx, e, null, null, 0, opt.bw ? (opt.dark ? '#ffffff' : '#000000') : null);
    }
    v.printMode = false; v.printDark = false;
    Object.assign(v, save); v.redraw();
    return canvas;
  },
  async copyImage(rect) {
    const app = this.app; const s = app.settings.img;
    app.showLoading('그림 만드는 중이에요…');
    try {
      await new Promise((r) => setTimeout(r, 30));
      const cv = this.renderImage(rect, +s.size || 3000, { dark: s.bg === 'black', bw: s.color === 'bw', lw: +s.lw || 1 });
      const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
      const res = await fetch('/clipimg', { method: 'POST', body: blob });
      if (!res.ok) throw new Error(await res.text());
      app.hideLoading();
      app.log(`그림으로 복사했어요 (${cv.width}×${cv.height}) — 카톡·메신저에서 Ctrl+V 로 붙여넣으세요`, 'ok');
      this.toast('그림으로 복사했어요! 카톡에서 Ctrl+V');
    } catch (e) {
      app.hideLoading();
      this.alert('그림을 복사하지 못했어요.\n\n' + e.message);
    }
  },
  async saveImage(rect) {
    const app = this.app; const s = app.settings.img;
    let def = '도면.png';
    if (app.file) def = (app.file.path || app.file.name).replace(/\.(dwg|dxf)$/i, '') + '.png';
    const dir = /[\\/]/.test(def) ? def.replace(/[\\/][^\\/]*$/, '') : (app.settings.lastDir || '');
    const path = await Bridge.call('goSaveDialog', def, dir, 'png');
    if (!path) return;
    app.showLoading('그림 만드는 중이에요…');
    try {
      await new Promise((r) => setTimeout(r, 30));
      const cv = this.renderImage(rect, +s.size || 3000, { dark: s.bg === 'black', bw: s.color === 'bw', lw: +s.lw || 1 });
      const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
      const res = await fetch('/save?path=' + encodeURIComponent(path), { method: 'POST', body: blob });
      if (!res.ok) throw new Error(await res.text());
      app.hideLoading();
      app.log(`그림으로 저장했어요 (${cv.width}×${cv.height}): ${path}`, 'ok');
      this.toast('PNG 그림으로 저장했어요!');
    } catch (e) {
      app.hideLoading();
      this.alert('그림을 저장하지 못했어요.\n\n' + e.message);
    }
  },
  openImgSet(app) {
    const s = app.settings.img;
    const set = (id, val) => $(id).querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === String(val)));
    set('imBg', s.bg); set('imSize', s.size); set('imColor', s.color); set('imLw', s.lw);
    this.openWin('winImg');
  },
  initImgSet() {
    const app = this.app;
    const seg = (id, key) => $(id).querySelectorAll('button').forEach((b) => (b.onclick = () => { app.settings.img[key] = b.dataset.v; app.saveSettings(); this.openImgSet(app); }));
    seg('imBg', 'bg'); seg('imSize', 'size'); seg('imColor', 'color'); seg('imLw', 'lw');
    $('imGo').onclick = () => { this.closeWin('winImg'); app.run('COPYIMG'); };
    $('imSave').onclick = () => { this.closeWin('winImg'); app.run('SAVEIMG'); };
  },
  printShow() {
    const app = this.app; const s = app.settings.print;
    const set = (id, val) => $(id).querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === String(val)));
    set('prRange', s.range === 'win' && !this.printWin ? 'ext' : s.range); set('prPaper', s.paper); set('prOrient', s.orient); set('prScaleMode', s.mode); set('prColor', s.color); set('prLW', s.lw);
    const L = this.printLayout();
    if (document.activeElement !== $('prScale')) $('prScale').value = s.mode === 'fix' ? s.scale : +(1 / L.k).toFixed(3);
    // 미리보기 (종이 모양)
    const c = $('printCanvas');
    const maxW = 500, maxH = 280;
    const ppm = Math.min(maxW / L.pw, maxH / L.ph);
    const tmp = document.createElement('canvas');
    this.renderPrint(tmp, ppm);
    c.width = Math.round(L.pw * ppm); c.height = Math.round(L.ph * ppm);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(tmp, Math.round(L.margin * ppm), Math.round(L.margin * ppm));
    ctx.strokeStyle = '#d4d7dc'; ctx.setLineDash([3, 3]); ctx.strokeRect(L.margin * ppm, L.margin * ppm, L.aw * ppm, L.ah * ppm);
  },
  doPrint() {
    const app = this.app;
    const L = this.printLayout();
    const dpi = 300; const ppm = dpi / 25.4;
    const maxPx = 7000;
    const ppm2 = Math.min(ppm, maxPx / L.aw, maxPx / L.ah);
    const cv = document.createElement('canvas');
    this.renderPrint(cv, ppm2);
    const url = cv.toDataURL('image/png');
    const area = $('printArea');
    area.innerHTML = `<style>@page{size:${L.pw}mm ${L.ph}mm;margin:${L.margin}mm}</style><img src="${url}" style="width:${L.aw}mm;height:${L.ah}mm">`;
    const img = area.querySelector('img');
    const go = () => { setTimeout(() => { window.print(); setTimeout(() => (area.innerHTML = ''), 1000); }, 50); };
    if (img.complete) go(); else img.onload = go;
  },
};
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
window.UI = UI;

// 시작
window.addEventListener('DOMContentLoaded', () => { window.app = new App(); window.app.init(); });
