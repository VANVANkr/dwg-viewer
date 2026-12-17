// ===== DWG 뷰어 본체: 입력, 명령줄, 스냅, 되돌리기 =====
'use strict';
const $ = (id) => document.getElementById(id);
const CANCEL = { cancel: true };
const D2R_ = Math.PI / 180;

// ---------- Go 연결 (브라우저 시험용 대체 포함) ----------
const Bridge = {
  has: () => typeof window.goLoad === 'function',
  async call(name, ...a) { if (typeof window[name] === 'function') return window[name](...a); return Bridge.mock(name, ...a); },
  mock(name, ...a) {
    const m = window.__mock || {};
    if (m[name]) return m[name](...a);
    if (name === 'goReadSettings') { try { return localStorage.getItem('dv_settings') || ''; } catch (e) { return ''; } }
    if (name === 'goWriteSettings') { try { localStorage.setItem('dv_settings', a[0]); } catch (e) { } return true; }
    if (name === 'goClipSet') { Bridge._clip = a[0]; return true; }
    if (name === 'goClipGet') return Bridge._clip || '';
    return '';
  },
};

// ---------- 설정 ----------
const DEFAULT_SETTINGS = {
  dark: true, side: true,
  osnapOn: true, ortho: false, otrack: true,
  snaps: { end: true, mid: true, cen: true, int: true, nea: false, quad: true, ins: true, node: true, per: true },
  dim: { auto: true, txt: 2.5, asz: 2.5, dec: 2, color: 5, aunit: 'dec' },
  bn: { next: 1, shape: 'circle', dia: 10, txt: 5, color: 1, leader: false, favs: [{ color: 1, dia: 10, txt: 5, shape: 'circle' }, { color: 7, dia: 10, txt: 5, shape: 'circle' }] },
  text: { h: 2.5 },
  print: { range: 'ext', paper: 'A4', orient: 'auto', mode: 'fit', scale: 1, color: 'bw', lw: '0.25' },
  winPos: {},
  dcol: { target: 'all' },
  lastDir: '',
  lfacByFile: {},
  recent: [],
  img: { bg: 'white', size: '3000', color: 'color', lw: '1' },
  quickColor: 1,
  drawColor: 256,
  myBtns: { show: false, x: null, y: null, cmds: ['DIMLINEAR', 'SCALEBOX', 'REALSIZE', 'DIST'] },
  quickSlots: [{ c: 1, key: 'Alt+1' }, { c: 2, key: 'Alt+2' }, { c: 3, key: 'Alt+3' }, { c: 4, key: 'Alt+4' }, { c: 5, key: 'Alt+5' }, { c: 6, key: 'Alt+6' }, { c: 7, key: 'Alt+7' }, { c: 8, key: 'Alt+8' }, { c: 9, key: 'Alt+9' }, { c: 256, key: 'Alt+0' }],
  keys: { reapply: 'F6', paint: 'CP' },
  aliases: {},
};
const SNAP_NAMES = { end: '끝점', mid: '중간점', cen: '중심', int: '교차점', nea: '근처점', quad: '사분점', ins: '삽입점', node: '점', per: '수직' };

class App {
  constructor() {
    this.settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    this.doc = null;
    this.file = null; // {path, name, isDwg}
    this.savedPath = '';
    this.modified = false;
    this.sel = new Set();
    this.undoStack = []; this.redoStack = [];
    this.tx = null;
    this.req = null; // 지금 받고 있는 입력
    this.cmdRunning = null;
    this.lastCmd = '';
    this.history = []; this.histIdx = -1;
    this.mouse = { s: [0, 0], w: [0, 0], in: false };
    this.eff = null; // 스냅/추적 적용된 점
    this.snap = null;
    this.track = { pts: [], hover: null, hoverT: 0, line: null };
    this.lastPoint = null;
    this.box = null;
    this.frameReq = false;
    this.clipInternal = null;
    this.grips = [];
    this.hover = null;
    this.prevViews = [];
    this.tabs = []; this.cur = -1;
  }

  // ---------- 시작 ----------
  async init() {
    try { const s = await Bridge.call('goReadSettings'); if (s) this.mergeSettings(JSON.parse(s)); } catch (e) { }
    this.viewer = new Viewer($('base'), $('over'), this);
    this.viewer.dark = this.settings.dark;
    UI.build(this);
    this.bindInput();
    window.addEventListener('resize', () => this.viewer.resize());
    this.viewer.resize();
    this.updateStatus();
    this.setPrompt();
    this.log('DWG 뷰어 v2.9 — 명령어를 바로 치거나 위 버튼을 눌러요. 명령어 설명은 F1');
    window.onCloseRequest = () => this.confirmClose();
    // 시작 파일
    try { const f = await Bridge.call('goStartupFile'); if (f) this.openPath(f); } catch (e) { }
  }
  mergeSettings(s) {
    const merge = (a, b) => { for (const k of Object.keys(b)) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') merge(a[k], b[k]); else a[k] = b[k]; } };
    merge(this.settings, s);
  }
  saveSettings() {
    clearTimeout(this._sst);
    this._sst = setTimeout(() => Bridge.call('goWriteSettings', JSON.stringify(this.settings)), 300);
  }

  // ---------- 파일 ----------
  async openDialog() {
    const p = await Bridge.call('goOpenDialog', this.settings.lastDir || '');
    if (p) this.openPath(p);
  }
  async openPath(path) {
    this.showLoading(/\.dwg$/i.test(path) ? 'DWG 도면을 여는 중이에요… (처음 한 번은 조금 걸려요)' : '도면을 여는 중이에요…');
    try {
      const id = await Bridge.call('goLoad', path);
      await this.finishJob(id, { path });
    } catch (e) { this.openFail(e); return; }
    this.hideLoading();
  }
  // 끌어다 놓은 파일: 내용을 보내서 열기 (DWG 도 변환)
  async openDropped(f) {
    this.showLoading(/\.dwg$/i.test(f.name) ? 'DWG 도면을 여는 중이에요… (처음 한 번은 조금 걸려요)' : '도면을 여는 중이에요…');
    try {
      const buf = await f.arrayBuffer();
      const r = await fetch('/upload?name=' + encodeURIComponent(f.name), { method: 'POST', body: buf });
      if (!r.ok) throw new Error(await r.text());
      const id = (await r.text()).trim();
      await this.finishJob(id, { path: '', dropped: true });
    } catch (e) { this.openFail(e); return; }
    this.hideLoading();
  }
  async finishJob(id, extra) {
    let job;
    for (;;) {
      job = await Bridge.call('goJob', id);
      if (job.done) break;
      if (job.stage) $('loadingMsg').textContent = job.stage;
      await new Promise((r) => setTimeout(r, 120));
    }
    if (job.err) throw new Error(job.err);
    if (job.big) {
      // 아주 큰 도면: 보기 전용으로
      const file = { path: extra.path || job.path || job.name, name: job.name, isDwg: job.isDwg, dropped: !!extra.dropped };
      Big.open(this, job.big, file);
      if (!file.dropped) this.addRecent(file.path, file.name);
      const p0 = extra.path || '';
      if (/[\\/]/.test(p0)) { this.settings.lastDir = p0.replace(/[\\/][^\\/]*$/, ''); this.saveSettings(); }
      return;
    }
    const resp = await fetch('/file/' + id);
    const buf = new Uint8Array(await resp.arrayBuffer());
    this.loadBytes(buf, { path: extra.path || job.path || job.name, name: job.name, isDwg: job.isDwg, dropped: !!extra.dropped });
    // 최근에 연 폴더 기억
    const p = extra.path || '';
    if (/[\\/]/.test(p)) { this.settings.lastDir = p.replace(/[\\/][^\\/]*$/, ''); this.saveSettings(); }
  }
  // ----- 최근에 연 도면 -----
  addRecent(path, name) {
    if (!path || !/[\\/]/.test(path)) return;
    const s = this.settings; if (!Array.isArray(s.recent)) s.recent = [];
    const key = path.toLowerCase();
    const old = s.recent.find((r) => r.p.toLowerCase() === key);
    const list = s.recent.filter((r) => r.p.toLowerCase() !== key);
    list.unshift({ p: path, n: name || path.replace(/^.*[\\/]/, ''), t: Date.now(), pin: !!(old && old.pin) });
    let rest = 0;
    s.recent = list.filter((r) => r.pin || ++rest <= 20);
    this.saveSettings();
  }
  // ----- 미리보기 그림 (최근 목록용) -----
  queueThumb() {
    const doc = this.doc, path = this.file && this.file.path;
    if (!doc || !path || !/[\\/]/.test(path)) return;
    clearTimeout(this._thumbT);
    this._thumbT = setTimeout(() => { if (this.doc === doc) this.makeThumb(path); }, 700);
  }
  async makeThumb(path) {
    try {
      if (!this.doc || !path) return;
      const v = this.viewer;
      const ents = this.doc.ents.filter((e) => !e.paper && v.visible(e));
      if (!ents.length) return;
      const b = v.extents(ents); if (!b || !(b[2] > b[0]) || !(b[3] > b[1])) return;
      const cv = UI.renderImage(b, 360, { dark: !!this.settings.dark, lw: 0.7 });
      await this.saveThumbCanvas(path, cv);
    } catch (e) { console.warn('thumb', e); }
  }
  async saveThumbCanvas(path, cv) {
    // 가로 4:3 칸에 맞춰 가운데
    const W = 240, H = 180;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = this.settings.dark ? '#1e2329' : '#ffffff'; g.fillRect(0, 0, W, H);
    const k = Math.min(W / cv.width, H / cv.height);
    const w = cv.width * k, h = cv.height * k;
    g.imageSmoothingQuality = 'high';
    g.drawImage(cv, (W - w) / 2, (H - h) / 2, w, h);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
    if (!blob) return;
    await fetch('/thumb?p=' + encodeURIComponent(path), { method: 'POST', body: blob });
    const r = (this.settings.recent || []).find((x) => x.p.toLowerCase() === path.toLowerCase());
    if (r) { r.th = Date.now(); this.saveSettings(); }
    if (!this.doc) UI.renderStart();
  }
  tabOfPath(path) {
    const key = (path || '').toLowerCase(); if (!key) return -1;
    return this.tabs.findIndex((t, i) => { const f = i === this.cur ? this.file : t.file; return f && f.path && f.path.toLowerCase() === key; });
  }
  async openRecent(path) {
    const ti = this.tabOfPath(path);
    if (ti >= 0) { this.switchTab(ti); UI.hideRecentPop(); return; }
    let ok = true; try { ok = await Bridge.call('goFileExists', path); } catch (e) { ok = true; }
    UI.hideRecentPop();
    if (!ok) {
      const a = await UI.ask(`이 파일을 찾지 못했어요.\n\n${path}\n\n지워졌거나 다른 곳으로 옮겨진 것 같아요.`, [['del', '목록에서 빼기', true], ['cancel', '그냥 두기']]);
      if (a === 'del') { this.settings.recent = this.settings.recent.filter((r) => r.p !== path); this.saveSettings(); UI.renderStart(); }
      return;
    }
    await this.openPath(path);
  }
  openFail(e) {
    this.hideLoading();
    this.log('도면을 열지 못했어요: ' + e.message, 'err');
    UI.alert('도면을 열지 못했어요.\n\n' + e.message);
  }
  loadBytes(buf, file) {
    const t0 = performance.now();
    if (window.Big && Big.active && !Big.hidden) Big.hide();
    const info = DXF.decodeBytes(buf);
    const doc = DXF.parse(info.text, info);
    doc.enc = info.enc;
    this.prepareTab();
    this.doc = doc;
    this.file = file;
    this.savedPath = '';
    this.sel.clear(); this.undoStack = []; this.redoStack = [];
    this.track.pts = [];
    this.setModified(false);
    this.viewer.setDoc(doc);
    this.curLayer = (DXF.hget(doc, '$CLAYER') || '0').trim();
    if (!this.viewer.layers.has(this.curLayer.toUpperCase())) this.curLayer = '0';
    UI.refreshLayers(); UI.refreshProps();
    $('emptyMsg').style.display = 'none';
    this.updateCursor();
    const n = doc.ents.filter((e) => !e.paper).length;
    const ms = Math.round(performance.now() - t0);
    this.log(`열었어요: ${file.name}  (객체 ${n.toLocaleString()}개, ${doc.ver}${file.isDwg ? ', DWG → 변환' : ''}, ${ms}ms)`, 'ok');
    const paperOnly = doc.ents.filter((e) => e.paper).length;
    if (n === 0 && paperOnly) this.log('이 도면은 그림이 대부분 배치(종이) 공간에 있어요. 지금 버전은 모형 공간만 보여줘요.', 'err');
    try {
      const man = this.lfacManual();
      if (man != null) this.log(`치수 축척: 이 파일은 전에 정한 ×${fmtK(man)} 로 그려요 (바꾸기: DLF)`);
      else {
        const sm = this.dimSamples(); const ks = [...new Set(sm.map((q) => q.k))];
        if (ks.length === 1 && Math.abs(ks[0] - 1) > 1e-9) this.log(`이 도면 치수는 실제 길이의 ×${fmtK(ks[0])} 로 적혀 있어요 — 새로 뽑는 치수도 자동으로 맞춰요 (바꾸기: DLF)`, 'ok');
        else if (ks.length > 1) this.log(`이 도면은 부분마다 치수 축척이 달라요 (${ks.slice(0, 4).map((k) => '×' + fmtK(k)).join(', ')}) — 새 치수는 근처 치수를 따라가요 (바꾸기: DLF)`, 'ok');
      }
    } catch (err) { console.warn(err); }
    this.updateTitle();
    if (!file.dropped) { this.addRecent(file.path, file.name); this.queueThumb(); }
    // 번호 풍선 다음 번호 자동
    UI.bnSyncNext(true);
    this.saveTab(); this.renderTabs();
  }

  // ---------- 탭 (여러 도면을 한 창에서) ----------
  TAB_KEYS() { return ['doc', 'file', 'savedPath', 'modified', 'undoStack', 'redoStack', 'sel', 'curLayer', 'prevViews']; }
  saveTab() {
    const t = this.tabs[this.cur]; if (!t) return;
    for (const k of this.TAB_KEYS()) t[k] = this[k];
    const v = this.viewer; t.view = { cx: v.cx, cy: v.cy, scale: v.scale, rot: v.rot };
    t.trackPts = this.track.pts;
  }
  // 도면을 열 때: 지금 탭에 도면이 있으면 새 탭을 만들어서 열기
  prepareTab() {
    if (this.cur >= 0 && !this.doc) return;
    this.saveTab();
    this.tabs.push({});
    this.cur = this.tabs.length - 1;
    this.sel = new Set(); this.undoStack = []; this.redoStack = []; this.prevViews = [];
  }
  switchTab(i) {
    if (window.Big && Big.active && !Big.hidden) Big.hide();
    if (i === this.cur || !this.tabs[i]) return;
    if (this.req) this.cancelReq();
    this.saveTab();
    this.cur = i;
    const t = this.tabs[i];
    for (const k of this.TAB_KEYS()) this[k] = t[k];
    this.track.pts = t.trackPts || [];
    this.box = null; this.hover = null; this.snap = null;
    const v = this.viewer;
    v.doc = this.doc;
    if (this.doc) {
      v.blockCache.clear(); v.loadTables();
      Object.assign(v, t.view || {});
      $('emptyMsg').style.display = 'none';
    } else UI.showStart();
    v.redraw();
    this.updateGrips(); this.updateCursor();
    UI.refreshLayers(); UI.refreshProps(); UI.bnSyncNext(false);
    this.updateTitle(); this.renderTabs();
    Bridge.call('goConfirmClose', this.tabs.some((x) => x.modified) || this.modified);
  }
  async closeTab(i) {
    if (i === undefined) i = this.cur;
    if (!this.tabs[i]) return;
    if (i !== this.cur) this.switchTab(i);
    if (!(await this.askSaveIfDirty())) return;
    if (this.req) this.cancelReq();
    this.tabs.splice(i, 1);
    this.cur = -1;
    if (this.tabs.length) { this.doc = null; this.switchTab(Math.min(i, this.tabs.length - 1)); return; }
    // 마지막 탭을 닫으면 빈 화면
    this.doc = null; this.file = null; this.savedPath = ''; this.modified = false; this.sel = new Set(); this.undoStack = []; this.redoStack = [];
    this.viewer.doc = null; this.viewer.redraw();
    UI.showStart(); this.updateCursor();
    UI.refreshLayers(); UI.refreshProps(); this.updateTitle(); this.renderTabs();
    Bridge.call('goConfirmClose', false);
  }
  nextTab(d) { if (this.tabs.length > 1) this.switchTab((this.cur + d + this.tabs.length) % this.tabs.length); }
  renderTabs() {
    const bar = $('tabbar'); if (!bar) return;
    bar.innerHTML = '';
    bar.style.display = this.tabs.length ? 'flex' : 'none';
    this.tabs.forEach((t, i) => {
      const on = i === this.cur;
      const f = on ? this.file : t.file; const mod = on ? this.modified : t.modified;
      const b = document.createElement('div'); b.className = 'tab' + (on ? ' on' : '');
      b.title = f ? (f.path || f.name) : '';
      b.innerHTML = `<span class="tn">${mod ? '● ' : ''}${esc(f ? f.name : '새 탭')}</span><button class="tx" title="탭 닫기 (Ctrl+W)">✕</button>`;
      b.onmousedown = (ev) => { if (ev.button === 1) { ev.preventDefault(); this.closeTab(i); } };
      b.onclick = (ev) => { if (ev.target.classList.contains('tx')) { this.closeTab(i); return; } this.switchTab(i); };
      bar.appendChild(b);
    });
    const plus = document.createElement('button'); plus.className = 'tadd'; plus.textContent = '+'; plus.title = '다른 도면 열기 (새 탭, Ctrl+N)';
    plus.onclick = () => this.openDialog();
    bar.appendChild(plus);
  }
  updateTitle() {
    const nm = this.file ? this.file.name : '';
    Bridge.call('goSetTitle', (this.modified ? '* ' : '') + (nm ? nm + ' — ' : '') + 'DWG 뷰어 v2.9');
    $('fileInfo').textContent = nm ? (this.savedPath ? '저장: ' + this.savedPath.split(/[\\/]/).pop() : (this.file.isDwg ? 'DXF로 저장 · 원본은 그대로' : '원본은 그대로 · 새 이름으로 저장')) : '';
  }
  setModified(v) {
    this.modified = v;
    if (this.tabs[this.cur]) this.tabs[this.cur].modified = v;
    Bridge.call('goConfirmClose', this.tabs.some((x) => x.modified) || v);
    this.updateTitle(); this.renderTabs();
  }
  defaultSaveName() {
    if (!this.file) return '도면_치수.dxf';
    const p = this.file.path;
    const base = p.replace(/\.(dwg|dxf)$/i, '');
    if (/_치수$/.test(base) && !this.file.isDwg) return base + '.dxf';
    return base + '_치수.dxf';
  }
  async save(asNew) {
    if (!this.doc) return false;
    let path = this.savedPath;
    if (!path || asNew) {
      const def = this.defaultSaveName();
      const dir = /[\\/]/.test(def) ? def.replace(/[\\/][^\\/]*$/, '') : (this.settings.lastDir || '');
      path = await Bridge.call('goSaveDialog', def, dir, 'dxf');
      if (!path) return false;
    }
    if (this.file && this.file.path && path.toLowerCase() === this.file.path.toLowerCase() && this.file.isDwg) { UI.alert('원본 DWG 파일에는 덮어쓸 수 없어요. 다른 이름으로 저장해 주세요.'); return false; }
    try {
      const text = DXF.serialize(this.doc);
      const bytes = DXF.encodeText(text, this.doc.enc === 'utf-8' ? 'utf-8' : this.doc.enc);
      const r = await fetch('/save?path=' + encodeURIComponent(path), { method: 'POST', body: bytes });
      if (!r.ok) throw new Error(await r.text());
      this.savedPath = path;
      this.setModified(false);
      this.log('저장했어요: ' + path, 'ok');
      this.addRecent(path, path.replace(/^.*[\\/]/, ''));
      this.makeThumb(path);
      return true;
    } catch (e) {
      UI.alert('저장하지 못했어요.\n\n' + e.message);
      return false;
    }
  }
  async askSaveIfDirty() {
    if (!this.modified) return true;
    const r = await UI.ask('바뀐 내용을 저장할까요?', [['save', '저장', true], ['no', '저장 안 함'], ['cancel', '취소']]);
    if (r === 'cancel') return false;
    if (r === 'save') return await this.save();
    return true;
  }
  async confirmClose() {
    this.saveTab();
    for (let i = 0; i < this.tabs.length; i++) {
      if (!this.tabs[i].modified) continue;
      this.switchTab(i);
      if (!(await this.askSaveIfDirty())) return;
    }
    Bridge.call('goQuit');
  }
  showLoading(msg) { $('loadingMsg').textContent = msg; $('loading').classList.add('show'); }
  hideLoading() { $('loading').classList.remove('show'); }

  // ---------- 화면 갱신 ----------
  requestFrame() {
    if (this.frameReq) return;
    this.frameReq = true;
    requestAnimationFrame(() => { this.frameReq = false; this.frame(); });
  }
  frame() {
    const v = this.viewer;
    if (v.dirty) {
      v.dirty = false;
      v.drawBase();
      this.drawSelection();
    }
    this.drawOverlay();
  }
  drawSelection() {
    const v = this.viewer;
    if (!this.doc || !this.sel.size) return;
    const ctx = v.bctx;
    v.hlMode = true;
    let n = 0;
    for (const e of this.sel) { if (++n > 20000) break; if (!v.visible(e)) continue; v.drawEnt(ctx, e, null, null, 0, '#4da3ff'); }
    v.hlMode = false;
  }
  drawOverlay() {
    const v = this.viewer;
    const ctx = v.octx;
    const d = v.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, v.over.width, v.over.height);
    if (!this.doc) return;
    const M = v.matrix();
    const toWorld = () => ctx.setTransform(M[0] * d, M[1] * d, M[2] * d, M[3] * d, M[4] * d, M[5] * d);
    const toScreen = () => ctx.setTransform(d, 0, 0, d, 0, 0);
    v.px = 1 / v.scale; v.vr = v.viewRect();
    const acc = v.dark ? '#ffd23f' : '#d97706';
    // 마우스 올린 객체 강조
    if (this.hover && (!this.req || this.req.type === 'sel' || this.req.type === 'ent') && !this.box) {
      toWorld(); v.hoverMode = true; v.drawEnt(ctx, this.hover, null, null, 0, v.dark ? '#9fd0ff' : '#1d4ed8'); v.hoverMode = false;
    }
    // 명령줄에 친 숫자·좌표 (Enter 전) → 그 값으로 미리보기
    const ty = this.typedPreview();
    if (ty && ty.num !== undefined) {
      toWorld();
      try { this.drawPreview(ctx, this.req.opts.previewNum(ty.num)); } catch (e) { console.warn(e); }
    }
    const effP = ty && ty.p ? ty.p : this.eff;
    if (this.tempPreview) { toWorld(); try { this.drawPreview(ctx, this.tempPreview); } catch (e) { console.warn(e); } }
    // 미리보기
    if (!(ty && ty.num !== undefined) && this.req && this.req.opts && this.req.opts.preview && effP) {
      toWorld();
      try { this.drawPreview(ctx, this.req.opts.preview(effP)); } catch (e) { console.warn(e); }
    }
    if (ty && ty.p) {
      toScreen();
      const q = v.w2s(ty.p);
      ctx.strokeStyle = acc; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(q[0] - 6, q[1] - 6); ctx.lineTo(q[0] + 6, q[1] + 6); ctx.moveTo(q[0] + 6, q[1] - 6); ctx.lineTo(q[0] - 6, q[1] + 6); ctx.stroke();
    }
    // 고무줄 선
    if (this.req && this.req.type === 'point' && this.req.opts.base && this.eff && this.req.opts.rubber !== false) {
      toScreen();
      const a = v.w2s(this.req.opts.base), b = v.w2s(effP);
      ctx.strokeStyle = v.dark ? '#ffffff' : '#000000'; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
    }
    toScreen();
    // 그립
    if (!this.req && this.grips.length) {
      for (const g of this.grips) {
        const s = v.w2s(g.p);
        if (App.TOL > 1) break; // 폰: 손잡이 네모 안 그림 (치수 글자를 가려서)
        ctx.fillStyle = g.hot ? '#ff3b30' : '#2563eb'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1;
        ctx.fillRect(s[0] - 4, s[1] - 4, 8, 8); ctx.strokeRect(s[0] - 4.5, s[1] - 4.5, 9, 9);
      }
    }
    // 추적점
    for (const p of this.track.pts) {
      const s = v.w2s(p); ctx.strokeStyle = '#3ddc84'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(s[0] - 5, s[1]); ctx.lineTo(s[0] + 5, s[1]); ctx.moveTo(s[0], s[1] - 5); ctx.lineTo(s[0], s[1] + 5); ctx.stroke();
    }
    if (this.track.line) {
      ctx.strokeStyle = '#3ddc84'; ctx.setLineDash([2, 4]); ctx.lineWidth = 1;
      for (const L of this.track.line.lines) {
        const a = v.w2s(L.p), dir = L.d;
        const far1 = v.w2s(G.add(L.p, G.mul(dir, 1e5 / v.scale))), far2 = v.w2s(G.add(L.p, G.mul(dir, -1e5 / v.scale)));
        ctx.beginPath(); ctx.moveTo(far2[0], far2[1]); ctx.lineTo(far1[0], far1[1]); ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    // 선택 상자
    if (this.box) {
      const a = v.w2s(this.box.a), b = this.mouse.s;
      const crossing = b[0] < a[0];
      ctx.fillStyle = crossing ? 'rgba(22,163,74,.15)' : 'rgba(37,99,235,.15)';
      ctx.strokeStyle = crossing ? '#16a34a' : '#2563eb';
      ctx.setLineDash(crossing ? [5, 4] : []); ctx.lineWidth = 1;
      ctx.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
      ctx.strokeRect(Math.min(a[0], b[0]) + 0.5, Math.min(a[1], b[1]) + 0.5, Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
      ctx.setLineDash([]);
    }
    // 스냅 표시
    if (this.snap) {
      const s = v.w2s(this.snap.p);
      ctx.strokeStyle = acc; ctx.lineWidth = 2;
      const r = 7;
      ctx.beginPath();
      switch (this.snap.kind) {
        case 'end': ctx.rect(s[0] - r, s[1] - r, 2 * r, 2 * r); break;
        case 'mid': ctx.moveTo(s[0], s[1] - r); ctx.lineTo(s[0] + r, s[1] + r * 0.8); ctx.lineTo(s[0] - r, s[1] + r * 0.8); ctx.closePath(); break;
        case 'cen': ctx.arc(s[0], s[1], r, 0, Math.PI * 2); break;
        case 'int': ctx.moveTo(s[0] - r, s[1] - r); ctx.lineTo(s[0] + r, s[1] + r); ctx.moveTo(s[0] + r, s[1] - r); ctx.lineTo(s[0] - r, s[1] + r); break;
        case 'quad': ctx.moveTo(s[0], s[1] - r); ctx.lineTo(s[0] + r, s[1]); ctx.lineTo(s[0], s[1] + r); ctx.lineTo(s[0] - r, s[1]); ctx.closePath(); break;
        case 'nea': ctx.moveTo(s[0] - r, s[1] - r); ctx.lineTo(s[0] + r, s[1] - r); ctx.lineTo(s[0] - r, s[1] + r); ctx.lineTo(s[0] + r, s[1] + r); ctx.closePath(); break;
        case 'ins': ctx.rect(s[0] - r, s[1] - r, r, r); ctx.rect(s[0], s[1], r, r); break;
        case 'per': ctx.moveTo(s[0] - r, s[1] - r); ctx.lineTo(s[0] - r, s[1] + r); ctx.lineTo(s[0] + r, s[1] + r); ctx.moveTo(s[0] - r, s[1]); ctx.lineTo(s[0], s[1]); ctx.lineTo(s[0], s[1] + r); break;
        default: ctx.arc(s[0], s[1], r, 0, Math.PI * 2); ctx.moveTo(s[0] - r, s[1]); ctx.lineTo(s[0] + r, s[1]);
      }
      ctx.stroke();
    }
    // 십자 커서
    if (this.mouse.in) {
      const p = this.eff && this.req && this.req.type === 'point' ? v.w2s(this.eff) : this.mouse.s;
      const isPick = !this.req || this.req.type === 'sel' || this.req.type === 'ent';
      ctx.strokeStyle = v.dark ? '#ffffff' : '#000000'; ctx.lineWidth = 1;
      const L = isPick && !this.req ? 22 : 40;
      ctx.beginPath();
      ctx.moveTo(Math.round(p[0] - L) + 0.5, Math.round(p[1]) + 0.5); ctx.lineTo(Math.round(p[0] + L) + 0.5, Math.round(p[1]) + 0.5);
      ctx.moveTo(Math.round(p[0]) + 0.5, Math.round(p[1] - L) + 0.5); ctx.lineTo(Math.round(p[0]) + 0.5, Math.round(p[1] + L) + 0.5);
      ctx.stroke();
      if (isPick || (this.req && this.req.type === 'point' && this.req.opts.pick)) ctx.strokeRect(Math.round(p[0]) - 4.5, Math.round(p[1]) - 4.5, 9, 9);
    }
  }
  drawPreview(ctx, items) {
    if (!items) return;
    const v = this.viewer;
    const col = v.dark ? '#ffffff' : '#000000';
    for (const it of items) {
      ctx.strokeStyle = it.color || col; ctx.fillStyle = it.color || col; ctx.lineWidth = v.px * (it.w || 1); ctx.setLineDash(it.dash ? [5 * v.px, 4 * v.px] : []);
      if (it.ents) {
        ctx.save();
        if (it.M) ctx.transform(it.M[0], it.M[1], it.M[2], it.M[3], it.M[4], it.M[5]);
        const sc = it.M ? Math.sqrt(Math.abs(DXF.Xf.det(it.M))) || 1 : 1;
        const opx = v.px, os = v.scale; v.px = opx / sc; v.scale = os * sc;
        let n = 0;
        for (const e of it.ents) { if (++n > 3000) break; v.drawEnt(ctx, e, null, null, 0, it.color); }
        v.px = opx; v.scale = os;
        ctx.restore();
        continue;
      }
      ctx.beginPath();
      if (it.seg) { ctx.moveTo(it.seg[0][0], it.seg[0][1]); ctx.lineTo(it.seg[1][0], it.seg[1][1]); ctx.stroke(); }
      else if (it.circle) { ctx.arc(it.circle[0][0], it.circle[0][1], Math.abs(it.circle[1]), 0, Math.PI * 2); ctx.stroke(); }
      else if (it.poly) { ctx.moveTo(it.poly[0][0], it.poly[0][1]); for (const p of it.poly.slice(1)) ctx.lineTo(p[0], p[1]); if (it.closed) ctx.closePath(); ctx.stroke(); }
      else if (it.fill) { ctx.moveTo(it.fill[0][0], it.fill[0][1]); for (const p of it.fill.slice(1)) ctx.lineTo(p[0], p[1]); ctx.closePath(); ctx.fill(); }
      else if (it.text) { v.drawMText(ctx, { k: 'mtext', p: it.text.p, h: it.text.h, rot: it.text.rot || 0, width: 0, attach: it.text.attach || 5, lines: parseMText(it.text.str, it.text.h), spacing: 1, wf: 1 }, it.color || col); }
      else if (it.arcw) { ctx.arc(it.arcw.c[0], it.arcw.c[1], it.arcw.r, it.arcw.a0, it.arcw.a1, false); ctx.stroke(); }
    }
    ctx.setLineDash([]);
  }

  // ---------- 상태 ----------
  updateStatus() {
    const s = this.settings;
    $('tOsnap').classList.toggle('on', s.osnapOn);
    $('tOrtho').classList.toggle('on', s.ortho);
    $('tTrack').classList.toggle('on', s.otrack);
    $('tBg').textContent = s.dark ? '배경: 검정' : '배경: 흰색';
    $('tSide').classList.toggle('on', s.side);
    $('side').classList.toggle('hide', !s.side);
    $('canvasWrap').style.background = s.dark ? '#1e2329' : '#ffffff';
    document.querySelectorAll('#snapBtns .tgl').forEach((b) => b.classList.toggle('on', s.snaps[b.dataset.k] && s.osnapOn));
  }
  toggle(key) {
    const s = this.settings;
    if (key === 'osnap') { s.osnapOn = !s.osnapOn; this.log('객체 스냅 ' + (s.osnapOn ? '켬' : '끔')); }
    if (key === 'ortho') { s.ortho = !s.ortho; this.log('직교 ' + (s.ortho ? '켬' : '끔')); }
    if (key === 'otrack') { s.otrack = !s.otrack; if (!s.otrack) this.track.pts = []; this.log('객체 스냅 추적 ' + (s.otrack ? '켬' : '끔')); }
    if (key === 'bg') { s.dark = !s.dark; this.viewer.dark = s.dark; this.viewer.redraw(); if (!this.doc) UI.renderStart(); }
    if (key === 'side') { s.side = !s.side; setTimeout(() => this.viewer.resize(), 0); }
    this.updateStatus(); this.saveSettings(); this.requestFrame();
  }

  // ---------- 기록 ----------
  log(msg, cls) {
    const h = $('cmdHist');
    const div = document.createElement('div');
    div.textContent = msg;
    if (cls) div.className = cls;
    h.appendChild(div);
    while (h.childNodes.length > 300) h.removeChild(h.firstChild);
    h.scrollTop = h.scrollHeight;
  }
  setPrompt(text, kws) {
    $('cmdPrompt').textContent = text || '명령:';
    const box = $('cmdKw'); box.innerHTML = '';
    for (const k of kws || []) {
      const b = document.createElement('button');
      b.textContent = k.label + '(' + k.key + ')';
      b.onclick = (ev) => { ev.preventDefault(); this.submitInput(k.key); };
      box.appendChild(b);
    }
  }

  // ---------- 되돌리기 ----------
  begin(name) { this.tx = { name, mods: new Map(), adds: [], dels: [], tables: new Map(), viewOnly: false }; return this.tx; }
  snap_(e) {
    const s = { raw: DXF.cloneRaw(e.raw), kids: e.kids ? e.kids.map((k) => ({ type: k.type, raw: DXF.cloneRaw(k.raw) })) : null, seqend: e.seqend ? DXF.cloneRaw(e.seqend) : null };
    if (e.type === 'DIMENSION') {
      const bn = DXF.get(e.raw, 2); const b = bn && this.doc.blocks.get(bn.toUpperCase());
      if (b) s.blk = { b, ents: b.ents.map((be) => ({ e: be, raw: DXF.cloneRaw(be.raw) })) };
    }
    return s;
  }
  mod(e) { if (this.tx && !this.tx.mods.has(e) && !this.tx.adds.includes(e)) this.tx.mods.set(e, this.snap_(e)); }
  modTable(en) { if (this.tx && !this.tx.tables.has(en)) this.tx.tables.set(en, DXF.cloneRaw(en.raw)); }
  add(e) {
    // 그리기 명령으로 새로 만든 건 '지금 그리는 색'으로
    const dc = this.settings.drawColor;
    if (dc != null && dc !== 256 && App.DRAW_CMDS.has(this.cmdRunning)) DXF.setColor(e, dc);
    this.doc.ents.push(e); if (this.tx) this.tx.adds.push(e); this.viewer.invalidate(e); }
  del(e) {
    const i = this.doc.ents.indexOf(e); if (i < 0) return;
    this.doc.ents.splice(i, 1);
    if (this.tx) { const ai = this.tx.adds.indexOf(e); if (ai >= 0) this.tx.adds.splice(ai, 1); else this.tx.dels.push({ e, i }); }
    this.sel.delete(e);
  }
  commit() {
    const tx = this.tx; this.tx = null;
    if (!tx) return;
    if (this.doc) this.doc._lfacCache = null;
    if (!tx.mods.size && !tx.adds.length && !tx.dels.length && !tx.tables.size) return;
    this.undoStack.push(tx); if (this.undoStack.length > 400) this.undoStack.shift();
    this.redoStack = [];
    this.setModified(true);
    this.afterEdit();
  }
  afterEdit() {
    this.viewer.loadTables();
    for (const e of this.doc.ents) if (!e.prims) this.viewer.invalidate(e);
    this.viewer.redraw();
    this.updateGrips();
    UI.refreshProps(); UI.refreshLayers();
  }
  swapTx(tx, undo) {
    // 바뀐 것 되돌리며 지금 상태를 반대편에 저장
    for (const [e, s] of tx.mods) {
      const cur = this.snap_(e);
      e.raw = s.raw; e.kids = s.kids; e.seqend = s.seqend;
      if (s.blk) for (const it of s.blk.ents) { const now = DXF.cloneRaw(it.e.raw); it.e.raw = it.raw; it.raw = now; DXF.parseEnt(it.e); }
      if (cur.blk && s.blk) cur.blk = s.blk;
      tx.mods.set(e, cur);
      DXF.parseEnt(e); this.viewer.invalidate(e);
    }
    for (const [en, raw] of tx.tables) { const now = DXF.cloneRaw(en.raw); en.raw.length = 0; raw.forEach((p) => en.raw.push(p)); tx.tables.set(en, now); }
    if (undo) {
      for (const e of tx.adds) { const i = this.doc.ents.indexOf(e); if (i >= 0) this.doc.ents.splice(i, 1); this.sel.delete(e); }
      for (const d of tx.dels.slice().sort((a, b) => a.i - b.i)) this.doc.ents.splice(Math.min(d.i, this.doc.ents.length), 0, d.e);
    } else {
      for (const d of tx.dels) { const i = this.doc.ents.indexOf(d.e); if (i >= 0) this.doc.ents.splice(i, 1); this.sel.delete(d.e); }
      for (const e of tx.adds) this.doc.ents.push(e);
    }
  }
  undo() {
    if (this.doc) this.doc._lfacCache = null;
    // 명령 중 '객체 선택' 하는 중이면: 마지막에 고른 것부터 하나씩 빼기
    if (this.req && this.req.type === 'sel' && this.pendHist && this.pendHist.length) {
      const prev = this.pendHist.pop();
      this.pending = new Set(prev.filter((e) => this.doc.ents.includes(e)));
      this.selPreview && this.req && this.selPreview();
      this.log(`마지막 선택을 취소했어요 (지금 ${this.pending.size}개 선택)`);
      this.requestFrame();
      return;
    }
    if (this.req) { this.cancelReq(); }
    const tx = this.undoStack.pop();
    if (!tx) { this.log('더 되돌릴 게 없어요'); return; }
    if (tx.kind === 'sel') { this.applySelHist(tx.before); this.redoStack.push(tx); this.log(`선택을 되돌렸어요 (지금 ${this.sel.size}개 선택)`); return; }
    this.swapTx(tx, true); this.redoStack.push(tx);
    if (tx.lfac) { this.setLfac(tx.lfac.before); }
    this.log('되돌렸어요: ' + tx.name);
    this.setModified(true); this.afterEdit();
  }
  redo() {
    if (this.doc) this.doc._lfacCache = null;
    const tx = this.redoStack.pop();
    if (!tx) { this.log('다시 할 게 없어요'); return; }
    if (tx.kind === 'sel') { this.applySelHist(tx.after); this.undoStack.push(tx); this.log(`선택을 다시 했어요 (지금 ${this.sel.size}개 선택)`); return; }
    this.swapTx(tx, false); this.undoStack.push(tx);
    if (tx.lfac) { this.setLfac(tx.lfac.after); }
    this.log('다시 했어요: ' + tx.name);
    this.setModified(true); this.afterEdit();
  }

  // ---------- 선택 ----------
  setSel(list, mode) {
    if (mode === 'add') list.forEach((e) => this.sel.add(e));
    else if (mode === 'remove') list.forEach((e) => this.sel.delete(e));
    else { this.sel.clear(); list.forEach((e) => this.sel.add(e)); }
    this.viewer.redraw(); this.updateGrips(); UI.refreshProps();
  }
  clearSel() { if (this.sel.size) this.setSel([]); }
  // 사람이 직접 고른 선택 → 되돌리기 기록에도 남김 (Ctrl+Z 로 하나씩 취소)
  userSel(list, mode) {
    const before = [...this.sel];
    this.setSel(list, mode);
    const after = [...this.sel];
    if (before.length === after.length && before.every((e) => this.sel.has(e))) return;
    this.undoStack.push({ kind: 'sel', name: '선택', before, after });
    if (this.undoStack.length > 400) this.undoStack.shift();
    this.redoStack = [];
  }
  applySelHist(list) {
    const alive = new Set(this.doc ? this.doc.ents : []);
    this.setSel(list.filter((e) => alive.has(e) && !e.deleted));
    this.requestFrame();
  }
  pushPend() {
    if (!this.pendHist) this.pendHist = [];
    this.pendHist.push([...this.pending]);
  }
  updateGrips() {
    this.grips = [];
    if (this.sel.size === 0 || this.sel.size > 60) return;
    for (const e of this.sel) this.grips.push(...Grips.of(this, e));
  }

  // ---------- 입력 받기 ----------
  ask(type, prompt, opts) {
    opts = opts || {};
    return new Promise((resolve, reject) => {
      this.req = { type, prompt, opts, resolve, reject };
      this.typedText = '';
      const kws = (opts.keywords || []).map((k) => (typeof k === 'string' ? { key: k, label: k } : k));
      this.req.kws = kws;
      this.setPrompt(prompt, kws);
      this.updateCursor();
      this.requestFrame();
    });
  }
  getPoint(prompt, opts) { return this.ask('point', prompt, opts); }
  getSel(prompt, opts) {
    opts = opts || {};
    if (!opts.noPre && this.sel.size) { const list = [...this.sel]; return Promise.resolve(list); }
    this.pending = new Set(); this.pendHist = [];
    return this.ask('sel', prompt || '객체 선택 (끝나면 Enter):', opts);
  }
  getEnt(prompt, opts) { return this.ask('ent', prompt, opts || {}); }
  getText(prompt, opts) { return this.ask('text', prompt, opts || {}); }
  // 명령줄에 치는 중인 값 → {p: 점} 또는 {num: 숫자}
  typedPreview() {
    const r = this.req; const t = this.typedText;
    if (!r || !t || !this.doc) return null;
    const up = t.toUpperCase();
    if (r.kws && r.kws.some((k) => k.key === up)) return null;
    if (r.opts && r.opts.previewNum) {
      const m = /^(-?\d*\.?\d+)\s*[:\/]\s*(\d*\.?\d+)$/.exec(t);
      const v = m ? (+m[1]) / (+m[2]) : (/^-?\d*\.?\d+$/.test(t) ? parseFloat(t) : NaN);
      return isFinite(v) ? { num: v } : null;
    }
    if (r.type === 'point') { try { const p = this.parsePoint(t, r.opts); return p ? { p } : null; } catch (e) { return null; } }
    return null;
  }
  // 치수 축척 (적힌 숫자 ÷ 실제 길이). 입력 길이를 치수 숫자 기준으로 받을 때 씀
  dimK(pt) { if (!this.doc) return 1; try { const k = this.dimLfac(pt || null).k; return k > 0 && isFinite(k) ? k : 1; } catch (e) { return 1; } }
  kNote(k) { return k ? `   (치수 축척 ×${fmtK(k)} 반영 — 치수로 재면 입력한 숫자 그대로 나와요)` : ''; }
  async getNumber(prompt, def, opts) {
    for (;;) {
      const r = await this.ask('text', prompt + (def !== undefined && def !== null ? ` <${fmtN(def)}>` : '') + ':', opts);
      if (r === '' && def !== undefined) return def;
      if (opts && opts.keywords && typeof r === 'string' && opts.keywords.some((k) => (k.key || k) === r.toUpperCase())) return r.toUpperCase();
      const v = parseFloat(r);
      if (isFinite(v)) return v;
      this.log('숫자를 넣어 주세요', 'err');
    }
  }
  resolveReq(v) {
    const r = this.req; if (!r) return;
    this.typedText = '';
    this.req = null; this.pending = null;
    this.setPrompt(this.cmdRunning ? '…' : '명령:');
    this.updateCursor();
    if (r.type === 'point' && Array.isArray(v)) this.lastPoint = v;
    r.resolve(v);
    this.requestFrame();
  }
  cancelReq() {
    const r = this.req; if (!r) return;
    this.typedText = '';
    this.req = null; this.pending = null;
    this.setPrompt();
    this.updateCursor();
    r.reject(CANCEL);
    this.viewer.redraw();
  }
  updateCursor() { $('over').style.cursor = this.doc ? 'none' : 'default'; }

  // ---------- 명령 실행 ----------
  async run(name, fromUser) {
    if (!this.doc && !['OPEN', 'HELP', 'NEWWIN', 'QUIT', 'NEWTAB', 'CLOSETAB', 'MYBTN', 'MB', 'RECENT'].includes(name)) { this.log('먼저 도면을 열어 주세요 (Ctrl+O)', 'err'); return; }
    const c = Cmds.find(name);
    if (!c) { this.log(`"${name}" 명령은 없어요. F1 도움말에서 찾아보세요.`, 'err'); return; }
    if (c.instant) { c.fn(this); return; }
    if (this.cmdRunning) { this.cancelReq(); await new Promise((r) => setTimeout(r, 0)); }
    this.cmdRunning = c.name;
    if (!c.noRepeat) this.lastCmd = c.name;
    this.log('명령: ' + c.name + (c.title ? ' — ' + c.title : ''));
    this.track.pts = [];
    try {
      await c.fn(this);
    } catch (e) {
      if (e !== CANCEL) { console.error(e); this.log('문제가 생겨 명령을 멈췄어요: ' + (e && e.message), 'err'); }
      else this.log('*취소*');
      if (this.tx) this.commit();
    }
    this.cmdRunning = null;
    if (this.tx) this.commit();
    this.req = null; this.pending = null;
    this.setPrompt();
    this.track.pts = []; this.track.line = null;
    this.snap = null;
    this.viewer.redraw();
    this.updateCoord();
  }

  // 명령줄 입력 처리
  submitInput(text) {
    const t = (text !== undefined ? text : $('cmdInput').value).trim();
    $('cmdInput').value = '';
    if (t) { this.history.push(t); this.histIdx = this.history.length; }
    const r = this.req;
    if (!r) {
      if (!t) { if (this.lastCmd) this.run(this.lastCmd); return; }
      this.run(t.toUpperCase(), true);
      return;
    }
    const up = t.toUpperCase();
    const kw = r.kws && r.kws.find((k) => k.key === up);
    if (r.type === 'point') {
      if (!t) { this.resolveReq(null); return; }
      if (kw) { this.resolveReq(kw.key); return; }
      const p = this.parsePoint(t, r.opts);
      if (p) { this.log(r.prompt + ' ' + t + this.kNote(this._kUsed)); this.resolveReq(p); return; }
      if (r.opts.allowText) { this.resolveReq({ text: t }); return; }
      this.log('점을 클릭하거나 좌표/거리를 넣어 주세요 (예: 100,50  @20,0  @50<45  50)', 'err');
      return;
    }
    if (r.type === 'sel' || r.type === 'ent') {
      if (!t) { if (r.type === 'sel') { const list = [...(this.pending || [])]; this.resolveReq(list); } else this.resolveReq(null); return; }
      if (kw) { this.resolveReq(kw.key); return; }
      if (up === 'ALL' || up === '전체') { if (r.type === 'sel') { this.pending = new Set(this.doc.ents.filter((e) => !e.paper && this.viewer.visible(e))); this.selPreview(); } return; }
      return;
    }
    if (r.type === 'text') { if (kw) { this.resolveReq(kw.key); return; } this.log(r.prompt + ' ' + t); this.resolveReq(t); }
  }
  parsePoint(t, opts) {
    const base = opts.base || this.lastPoint;
    t = t.replace(/\s+/g, '');
    let m;
    // 치수 축척이 있으면, 입력한 길이는 '치수에 적히는 숫자' 기준 → 실제 그림 길이로 바꿈
    const k = this.dimK(base || this.eff); this._kUsed = Math.abs(k - 1) > 1e-9 ? k : 0;
    if ((m = t.match(/^@(-?[\d.]+)<(-?[\d.]+)$/))) { if (!base) return null; return G.polar(base, +m[2] * D2R_, +m[1] / k); }
    if ((m = t.match(/^@(-?[\d.]+),(-?[\d.]+)$/))) { if (!base) return null; return [base[0] + +m[1] / k, base[1] + +m[2] / k]; }
    if ((m = t.match(/^(-?[\d.]+),(-?[\d.]+)(,-?[\d.]+)?$/))) { this._kUsed = 0; return [+m[1], +m[2]]; }
    if ((m = t.match(/^(-?[\d.]+)<(-?[\d.]+)$/))) return G.polar([0, 0], +m[2] * D2R_, +m[1]);
    if ((m = t.match(/^-?[\d.]+$/))) {
      if (opts.numText) return null; // 각도·배율처럼 숫자를 그대로 받는 자리
      const dist = +t / k;
      // 추적선 위에 있으면 그 점에서 거리
      const tl = this.track.line;
      if (tl && tl.lines.length === 1 && this.eff) {
        const L = tl.lines[0];
        const dir = G.dot(G.sub(this.eff, L.p), L.d) >= 0 ? L.d : G.mul(L.d, -1);
        return G.add(L.p, G.mul(dir, dist));
      }
      if (opts.base && this.eff) {
        const dir = G.unit(G.sub(this.eff, opts.base));
        if (G.len(G.sub(this.eff, opts.base)) < 1e-12) return null;
        return G.add(opts.base, G.mul(dir, dist));
      }
      return null;
    }
    return null;
  }

  // ---------- 스냅 계산 ----------
  computeEff() {
    const v = this.viewer;
    const w = this.mouse.w;
    this.snap = null; this.track.line = null;
    const r = this.req;
    if (!r || r.type !== 'point' || !this.doc) { this.eff = w; return; }
    const tol = 10 * App.TOL / v.scale;
    let p = w;
    const base = r.opts.base;
    const s = this.settings;
    if (s.osnapOn && !r.opts.noSnap) {
      const sn = this.findSnap(w, tol, base);
      if (sn) { this.snap = sn; this.eff = sn.p; this.trackHover(sn.p); return; }
    }
    this.track.hover = null;
    // 추적
    if (s.otrack && this.track.pts.length) {
      const res = this.trackAlign(w, 6 / v.scale);
      if (res) { this.track.line = res; this.eff = res.p; return; }
    }
    if (s.ortho && base) {
      const d = G.sub(w, base);
      p = Math.abs(d[0]) >= Math.abs(d[1]) ? [w[0], base[1]] : [base[0], w[1]];
    }
    this.eff = p;
  }
  trackHover(p) {
    if (!this.settings.otrack) return;
    const h = this.track.hover;
    if (!h || G.dist(h.p, p) > 1e-9) { this.track.hover = { p, t: performance.now() }; clearTimeout(this._th); this._th = setTimeout(() => this.acquire(), 450); }
  }
  acquire() {
    const h = this.track.hover; if (!h || !this.snap || G.dist(this.snap.p, h.p) > 1e-9) return;
    const i = this.track.pts.findIndex((q) => G.dist(q, h.p) < 1e-9);
    if (i >= 0) this.track.pts.splice(i, 1); else { this.track.pts.push(h.p); if (this.track.pts.length > 7) this.track.pts.shift(); }
    this.requestFrame();
  }
  trackAlign(w, tol) {
    const cands = [];
    const pts = this.track.pts.slice();
    if (this.req && this.req.opts.base) pts.push(this.req.opts.base);
    for (const p of pts) {
      if (Math.abs(w[1] - p[1]) < tol) cands.push({ p, d: [1, 0], dist: Math.abs(w[1] - p[1]) });
      if (Math.abs(w[0] - p[0]) < tol) cands.push({ p, d: [0, 1], dist: Math.abs(w[0] - p[0]) });
    }
    if (!cands.length) return null;
    cands.sort((a, b) => a.dist - b.dist);
    // 두 줄이 만나는 곳
    for (let i = 0; i < cands.length; i++) for (let j = i + 1; j < cands.length; j++) {
      const a = cands[i], b = cands[j];
      if (a.d[0] !== b.d[0]) {
        const q = a.d[0] === 1 ? [b.p[0], a.p[1]] : [a.p[0], b.p[1]];
        if (G.dist(q, w) < tol * 2) return { p: q, lines: [a, b] };
      }
    }
    const c = cands[0];
    const q = c.d[0] === 1 ? [w[0], c.p[1]] : [c.p[0], w[1]];
    return { p: q, lines: [c] };
  }
  findSnap(w, tol, base) {
    const v = this.viewer, s = this.settings.snaps;
    let best = null;
    const consider = (p, kind, pri) => { const d = G.dist(p, w); if (d <= tol && (!best || d + pri * tol * 0.3 < best.d + best.pri * tol * 0.3)) best = { p, kind, d, pri }; };
    const near = [];
    for (const e of this.doc.ents) {
      if (e.paper || !v.visible(e)) continue;
      if (this.req && this.req.opts.exclude && this.req.opts.exclude.has(e)) continue;
      const bb = v.bbox(e);
      if (bb && e.type !== 'XLINE' && e.type !== 'RAY' && (w[0] < bb[0] - tol || w[0] > bb[2] + tol || w[1] < bb[1] - tol || w[1] > bb[3] + tol)) continue;
      near.push(e);
      if (near.length > 400) break;
    }
    const segs = [], arcs = [];
    for (const e of near) {
      const g = v.snapGeo(e);
      if (s.end) g.end.forEach((p) => consider(p, 'end', 0));
      if (s.mid) g.mid.forEach((p) => consider(p, 'mid', 0));
      if (s.cen) g.cen.forEach((p) => consider(p, 'cen', 0.5));
      if (s.quad) g.quad.forEach((p) => consider(p, 'quad', 0.2));
      if (s.ins) g.ins.forEach((p) => consider(p, 'ins', 0.5));
      if (s.node) g.node.forEach((p) => consider(p, 'node', 0));
      for (const sg of g.segs) if (G.segDist(w, sg[0], sg[1]) < tol * 1.5) segs.push(sg);
      for (const a of g.arcs) if (Math.abs(G.dist(w, a.c) - a.r) < tol * 1.5) arcs.push(a);
    }
    if (s.int && segs.length + arcs.length > 1 && segs.length + arcs.length < 300) {
      const onArc = (a, p) => a.full || G.inArc(G.ang(a.c, p), a.a0, a.a1);
      for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) { const q = G.lineLine(segs[i][0], segs[i][1], segs[j][0], segs[j][1], true); if (q) consider(q, 'int', 0); }
      for (const sg of segs) for (const a of arcs) for (const q of G.lineCircle(sg[0], sg[1], a.c, a.r)) if (onArc(a, q)) consider(q, 'int', 0);
      for (let i = 0; i < arcs.length; i++) for (let j = i + 1; j < arcs.length; j++) for (const q of G.circleCircle(arcs[i].c, arcs[i].r, arcs[j].c, arcs[j].r)) if (onArc(arcs[i], q) && onArc(arcs[j], q)) consider(q, 'int', 0);
    }
    if (s.per && base) {
      for (const sg of segs) {
        const d = G.sub(sg[1], sg[0]); const L = G.dot(d, d); if (!L) continue;
        const t = G.dot(G.sub(base, sg[0]), d) / L;
        if (t >= -1e-9 && t <= 1 + 1e-9) consider(G.add(sg[0], G.mul(d, t)), 'per', 0.4);
      }
      for (const a of arcs) { const q = G.polar(a.c, G.ang(a.c, base), a.r); if (onArcP(a, q)) consider(q, 'per', 0.4); }
    }
    if (!best && s.nea) {
      for (const sg of segs) consider(G.segNear(w, sg[0], sg[1]), 'nea', 1);
      for (const a of arcs) { const q = G.polar(a.c, G.ang(a.c, w), a.r); if (onArcP(a, q)) consider(q, 'nea', 1); }
    }
    return best;
  }

  // ---------- 마우스/키보드 ----------
  bindInput() {
    const over = $('over');
    const pos = (ev) => { const r = over.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
    let pan = null; let lastMid = 0;
    over.addEventListener('mousemove', (ev) => {
      this.mouse.s = pos(ev); this.mouse.in = true;
      if (pan) {
        const dx = this.mouse.s[0] - pan.s[0], dy = this.mouse.s[1] - pan.s[1];
        this.viewer.cx = pan.cx; this.viewer.cy = pan.cy; this.viewer.panPx(dx, dy); this.viewer.viewChanged();
      }
      if (!this.doc) return;
      this.mouse.w = this.viewer.s2w(this.mouse.s);
      this.computeEff();
      // 마우스 올린 객체
      if (!pan && !this.box && (!this.req || this.req.type === 'sel' || this.req.type === 'ent')) {
        const gh = this.gripAt(this.mouse.s);
        this.grips.forEach((g) => (g.hot = g === gh));
        this.hover = gh ? null : this.viewer.hitTest(this.mouse.w, 5 * App.TOL / this.viewer.scale, this.req && this.req.opts.filter);
      } else this.hover = null;
      this.updateCoord();
      UI.tip(this);
      this.requestFrame();
    });
    over.addEventListener('mouseleave', () => { this.mouse.in = false; this.hover = null; $('tip').style.display = 'none'; this.requestFrame(); });
    over.addEventListener('mousedown', (ev) => {
      over.focus && document.activeElement !== $('cmdInput') && $('cmdInput').focus({ preventScroll: true });
      this.mouse.s = pos(ev);
      if (this.doc) this.mouse.w = this.viewer.s2w(this.mouse.s);
      if (ev.button === 1) {
        ev.preventDefault();
        const now = performance.now();
        if (now - lastMid < 350) { this.zoomExtents(); lastMid = 0; return; }
        lastMid = now;
        pan = { s: this.mouse.s.slice(), cx: this.viewer.cx, cy: this.viewer.cy, fast: this.viewer.lastDrawMs > 30 };
        over.style.cursor = 'grabbing';
        return;
      }
      if (!this.doc) return;
      if (ev.button === 2) { ev.preventDefault(); this.rightClick(); return; }
      if (ev.button !== 0) return;
      this.leftDown(ev);
    });
    window.addEventListener('mouseup', (ev) => {
      if (ev.button === 1 && pan) {
        pan = null; this.updateCursor(); this.viewer.redraw();
        return;
      }
      if (ev.button === 0 && this.box && this.box.drag) {
        const a = this.viewer.w2s(this.box.a);
        if (G.dist(a, this.mouse.s) > 5) this.finishBox(ev.shiftKey);
      }
    });
    over.addEventListener('dblclick', (ev) => { if (ev.button === 0 && !this.req) this.dblClick(); });
    over.addEventListener('contextmenu', (ev) => ev.preventDefault());
    over.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      if (!this.doc) return;
      const f = ev.deltaY < 0 ? 1.25 : 0.8;
      this.viewer.zoomAt(pos(ev), Math.pow(f, Math.min(3, Math.max(1, Math.abs(ev.deltaY) / 100))));
      this.mouse.w = this.viewer.s2w(this.mouse.s); this.computeEff();
      this.updateCoord();
    }, { passive: false });
    // 끌어다 놓기
    const wrap = $('canvasWrap');
    window.addEventListener('dragover', (ev) => ev.preventDefault());
    window.addEventListener('drop', async (ev) => {
      ev.preventDefault();
      const f = ev.dataTransfer.files && ev.dataTransfer.files[0];
      if (!f) return;
      if (!(await this.askSaveIfDirty())) return;
      if (!/\.(dwg|dxf)$/i.test(f.name)) { UI.alert('DWG 또는 DXF 파일만 열 수 있어요.'); return; }
      this.openDropped(f);
    });
    // 키보드
    window.addEventListener('keydown', (ev) => this.keyDown(ev), true);
    // 명령줄에 숫자를 치는 동안 바로 미리보기
    $('cmdInput').addEventListener('input', () => { this.typedText = $('cmdInput').value.trim(); this.requestFrame(); });
    $('cmdInput').addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowUp') { ev.preventDefault(); if (this.histIdx > 0) { this.histIdx--; $('cmdInput').value = this.history[this.histIdx] || ''; } }
      if (ev.key === 'ArrowDown') { ev.preventDefault(); if (this.histIdx < this.history.length) { this.histIdx++; $('cmdInput').value = this.history[this.histIdx] || ''; } }
    });
  }
  keyDown(ev) {
    const tgt = ev.target;
    if (window.Big && Big.active && !Big.hidden && !(tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA') && tgt !== $('cmdInput'))) {
      if (Big.key(ev)) return;
      const kk = ev.key.toLowerCase();
      if (!(ev.ctrlKey && (kk === 'o' || kk === 'n'))) { if (ev.key.length === 1 || ev.key === 'Enter' || ev.key === 'Delete') ev.preventDefault(); return; }
    }
    const inDialog = tgt && tgt !== $('cmdInput') && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.tagName === 'SELECT');
    const k = ev.key;
    if (inDialog) {
      if (k === 'Escape') {
        tgt.blur();
        const w = tgt.closest && tgt.closest('.win');
        if (w && w.id !== 'winBN') UI.closeWin(w.id);
      }
      return;
    }
    const ctrl = ev.ctrlKey || ev.metaKey;
    // 빠른 색 단축키 (설정에서 바꿀 수 있음)
    const kn = UI.keyName(ev);
    if (kn) {
      const slot = this.settings.quickSlots.find((sl) => sl.key === kn);
      if (slot) { ev.preventDefault(); this.quickColor(slot.c); return; }
      if (kn === this.settings.keys.reapply) { ev.preventDefault(); this.quickColor(this.settings.quickColor || 1); return; }
    }
    if (ctrl && k === 'Tab') { ev.preventDefault(); this.nextTab(ev.shiftKey ? -1 : 1); return; }
    if (ctrl && (k === 'PageDown' || k === 'PageUp')) { ev.preventDefault(); this.nextTab(k === 'PageDown' ? 1 : -1); return; }
    if (ctrl) {
      const kk = k.toLowerCase();
      const map = { z: 'UNDO', y: 'REDO', c: ev.shiftKey ? 'COPYIMG' : 'COPYCLIP', v: 'PASTECLIP', x: 'CUTCLIP', o: ev.shiftKey ? 'RECENT' : 'OPEN', s: ev.shiftKey ? 'SAVEAS' : 'SAVE', p: 'PRINT', a: 'SELALL', n: 'OPEN', w: 'CLOSETAB' };
      if (map[kk]) { ev.preventDefault(); this.run(map[kk]); }
      return;
    }
    const fkeys = { F1: 'HELP', F3: 'T_OSNAP', F5: 'BN', F8: 'T_ORTHO', F11: 'T_OTRACK', F2: 'T_HIST' };
    if (fkeys[k]) { ev.preventDefault(); this.run(fkeys[k]); return; }
    if (k === 'Escape') {
      ev.preventDefault();
      if (UI.closeTopPopup()) return;
      $('cmdInput').value = '';
      if (this.box) { this.box = null; this.requestFrame(); return; }
      if (this.req) { this.cancelReq(); return; }
      if (this.sel.size) this.userSel([]);
      this.track.pts = []; this.requestFrame();
      return;
    }
    if (k === 'Enter' || (k === ' ' && !(this.req && this.req.type === 'text' && this.req.opts.allowSpace))) {
      ev.preventDefault();
      this.submitInput();
      return;
    }
    if (k === 'Delete') { ev.preventDefault(); if (!this.req && this.sel.size) this.run('ERASE'); return; }
    if (k.length === 1 && !ev.altKey) {
      if (document.activeElement !== $('cmdInput')) { $('cmdInput').focus({ preventScroll: true }); }
      return;
    }
    if (k === 'Backspace' && document.activeElement !== $('cmdInput')) { $('cmdInput').focus(); }
  }
  updateCoord() {
    const p = this.eff || this.mouse.w;
    let s = `X ${fmtN(p[0])}  Y ${fmtN(p[1])}`;
    if (this.req && this.req.type === 'point' && this.req.opts.base) {
      const b = this.req.opts.base; s += `   거리 ${fmtN(G.dist(b, p))} < ${fmtN(G.ang(b, p) * 180 / Math.PI)}°`;
    }
    $('coord').textContent = s;
  }
  zoomExtents() { this.prevViews.push([this.viewer.cx, this.viewer.cy, this.viewer.scale]); this.viewer.zoomExtents(); }

  leftDown(ev) {
    this.lastShift = !!ev.shiftKey;
    const r = this.req;
    const v = this.viewer;
    if (r && r.type === 'point') {
      this.computeEff();
      const p = this.eff || this.mouse.w;
      this.resolveReq(p.slice());
      return;
    }
    if (r && r.type === 'ent') {
      const e = v.hitTest(this.mouse.w, 5 * App.TOL / v.scale, r.opts.filter);
      if (e) this.resolveReq(e); else this.log('거기엔 고를 객체가 없어요', 'err');
      return;
    }
    if (r && r.type === 'text') return;
    // 상자 선택 마무리
    if (this.box) { this.finishBox(ev.shiftKey); return; }
    // 그립
    if (!r) {
      const g = this.gripAt(this.mouse.s);
      if (g) { this.runGrip(g); return; }
    }
    const e = v.hitTest(this.mouse.w, 5 * App.TOL / v.scale, r && r.opts.filter);
    if (e) {
      if (r && r.type === 'sel') {
        this.pushPend();
        if (ev.shiftKey) this.pending.delete(e); else this.pending.add(e);
        this.selPreview();
      } else this.userSel([e], ev.shiftKey ? 'remove' : 'add');
      return;
    }
    this.box = { a: this.mouse.w.slice(), drag: true };
    this.requestFrame();
  }
  finishBox(shift) {
    const v = this.viewer;
    const a = this.box.a, b = this.mouse.w;
    const crossing = v.w2s(b)[0] < v.w2s(a)[0];
    const rr = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
    this.box = null;
    let list = v.boxSelect(rr, crossing);
    if (this.req && this.req.opts && this.req.opts.filter) list = list.filter(this.req.opts.filter);
    if (this.req && this.req.type === 'sel') { this.pushPend(); list.forEach((e) => (shift ? this.pending.delete(e) : this.pending.add(e))); this.selPreview(); }
    else this.userSel(list, shift ? 'remove' : 'add');
    this.requestFrame();
  }
  selPreview() {
    if (this.req && this.req.opts.instant && this.pending.size) { const list = [...this.pending]; this.resolveReq(list); return; }
    // 고르는 중인 것을 선택처럼 보여주기
    this.sel = new Set(this.pending); this.viewer.redraw();
    this.setPrompt(this.req.prompt + `  (${this.pending.size}개)`, this.req.kws);
  }
  rightClick() {
    if (this.box) { this.box = null; this.requestFrame(); return; }
    if (this.req) { this.submitInput(''); return; }
    if (this.lastCmd) this.run(this.lastCmd);
  }
  dblClick() {
    const e = this.viewer.hitTest(this.mouse.w, 5 * App.TOL / this.viewer.scale);
    if (!e) return;
    if (['TEXT', 'MTEXT', 'INSERT', 'DIMENSION'].includes(e.type)) Cmds.editText(this, e);
  }
  gripAt(s) {
    for (const g of this.grips) { const q = this.viewer.w2s(g.p); if (Math.abs(q[0] - s[0]) <= 6 && Math.abs(q[1] - s[1]) <= 6) return g; }
    return null;
  }
  async runGrip(g) {
    if (this.cmdRunning) return;
    this.cmdRunning = 'GRIP';
    this.begin('그립 편집');
    try {
      const p = await this.getPoint('새 위치 지정:', { base: g.p, preview: (q) => g.preview(q), exclude: new Set([g.e]) });
      if (p) { this.mod(g.e); g.apply(p); DXF.parseEnt(g.e); this.viewer.invalidate(g.e); }
    } catch (e) { if (e !== CANCEL) console.error(e); }
    this.commit();
    this.cmdRunning = null; this.setPrompt();
    this.updateGrips(); this.viewer.redraw();
  }

  // 치수 글자가 화면에서 너무 작으면 한 번 알려주기
  dimSizeHint() {
    if (this._dimHinted) return;
    const px = this.dimStyle().txt * this.viewer.scale;
    if (px < 7) {
      this._dimHinted = true;
      this.log('치수 글자가 지금 화면에서 많이 작아요. 치수 → 치수 설정(DST)에서 크기를 키우면, 다음부터 계속 그 크기로 그려져요.', 'err');
    }
  }

  // 빠른 색 적용
  quickColor(c) {
    this.settings.quickColor = c; this.settings.drawColor = c; this.saveSettings(); UI.quickShow();
    const nm = c === 256 ? '레이어 따라감' : colorName(c);
    if (this.cmdRunning === 'COLORPAINT') { if (this.req) this.setPrompt(`색 칠할 객체 클릭 (지금 색: ${nm} · Alt+숫자로 바꾸기 · 끝: Enter)`, this.req.kws); return; }
    if (!this.doc) return;
    const list = this.req && this.req.type === 'sel' ? [...(this.pending || [])] : (!this.req ? [...this.sel] : []);
    if (!list.length) { this.log(`그리는 색: ${nm} — 이제 그리는 선·원·글자가 이 색으로 나와요 (고른 게 있으면 그것도 바로 바뀌어요)`); return; }
    this.begin('색 넣기');
    for (const e of list) { this.mod(e); DXF.setColor(e, c); this.viewer.invalidate(e); }
    this.commit();
    this.clearSel();
    this.log(`${list.length}개에 ${nm} 색을 넣었어요`);
  }

  // 선택한 것 대충 크기 (치수 크기 자동 정할 때)
  // ----- 치수 축척 (도면이 실제 크기와 다르게 그려졌을 때) -----
  lfacKey() { return this.file && this.file.path ? this.file.path.toLowerCase() : (this.file ? 'name:' + this.file.name : ''); }
  lfacManual() {
    if (!this.doc) return null;
    if (this.doc._lfac != null) return this.doc._lfac;
    const k = this.lfacKey(); const m = this.settings.lfacByFile || {};
    return k && m[k] > 0 ? m[k] : null;
  }
  setLfac(k) {
    if (!this.doc) return;
    this.doc._lfac = k;
    const key = this.lfacKey(); if (!key) return;
    const m = this.settings.lfacByFile = this.settings.lfacByFile || {};
    delete m[key];
    if (k != null) { m[key] = k; const ks = Object.keys(m); if (ks.length > 100) delete m[ks[0]]; }
    this.saveSettings();
  }
  // 기존 치수 하나: 적힌 숫자 ÷ 실제 길이
  dimSample(e) {
    const r = e.raw;
    const type = DXF.int(DXF.get(r, 70, '0')) & 7;
    if (type !== 0 && type !== 1 && type !== 3 && type !== 4) return null;
    const g = this.viewer.dimGeoOf(e);
    if (!g || !(g.value > 1e-9)) return null;
    let str = DXF.get(r, 1, '') || '';
    if (!str || str.includes('<>')) {
      const b = Dims.block(this, e); let t = '';
      if (b) for (const be of b.ents) if (be.type === 'TEXT' || be.type === 'MTEXT') t += ' ' + be.raw.filter((p) => p[0] === 3).map((p) => p[1]).join('') + (DXF.get(be.raw, 1, '') || '');
      if (!t.trim()) return null;
      str = t;
    }
    const clean = str.replace(/\\[A-Za-z][^;\\{}]*;/g, ' ').replace(/\\P/g, ' ').replace(/[{}]/g, '').replace(/%%[cC]/g, 'Ø').replace(/%%[dDpP]/g, ' ');
    let m = /[ØR⌀]\s*(\d+(?:\.\d+)?)/.exec(clean) || /(\d+(?:\.\d+)?)/.exec(clean);
    if (!m) return null;
    const n = parseFloat(m[1]); if (!(n > 0)) return null;
    let k = n / g.value;
    // 반올림된 숫자라 딱 안 떨어지면 흔한 배율에 맞추기
    const base = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 15, 20, 25, 30, 40, 50, 75, 100, 25.4];
    const nice = [...base, ...base.slice(1).map((q) => 1 / q)];
    const dec = (m[1].split('.')[1] || '').length;
    // 적힌 숫자는 반올림·버림돼 있으니 마지막 자리 1 정도 차이는 봐줘요
    const tol = Math.max(0.005, Math.pow(10, -dec) / n);
    let best = null;
    for (const q of nice) { const d = Math.abs(k / q - 1); if (d <= tol && (!best || d < best.d)) best = { q, d }; }
    if (!best) return null;
    k = best.q;
    const P = DXF.pt(r, type === 4 || type === 3 ? 15 : 13) || DXF.pt(r, 10);
    const P2 = type === 0 || type === 1 ? DXF.pt(r, 14) : DXF.pt(r, 10);
    return { k, v: g.value, n: m[1], p: P && P2 ? G.mid(P, P2) : (P || P2) };
  }
  dimSamples() {
    const doc = this.doc; if (!doc) return [];
    const n = doc.ents.length;
    if (doc._lfacCache && doc._lfacCache.n === n) return doc._lfacCache.list;
    const list = [];
    for (const e of doc.ents) {
      if (e.paper || e.type !== 'DIMENSION' || e.deleted) continue;
      if (e.raw.some((p) => p[0] === 1000 && p[1] === 'MYDIM')) continue;
      try { const q = this.dimSample(e); if (q && q.p) list.push(q); } catch (err) { /* 무시 */ }
    }
    doc._lfacCache = { n, list };
    return list;
  }
  dimLfac(pt) {
    const man = this.lfacManual();
    if (man != null) return { k: man, from: '직접 정한 값' };
    const sm = this.dimSamples();
    if (sm.length) {
      let use = sm;
      if (pt) {
        use = sm.map((q) => ({ q, d: G.dist(q.p, pt) })).sort((a, b) => a.d - b.d).slice(0, 5).map((x) => x.q);
      }
      const cnt = new Map(); for (const q of use) cnt.set(q.k, (cnt.get(q.k) || 0) + 1);
      let bk = 1, bc = -1; for (const [k, c] of cnt) if (c > bc) { bk = k; bc = c; }
      return { k: bk, from: pt ? '근처 기존 치수 기준' : '기존 치수 기준' };
    }
    const dv = this.viewer.dimvars;
    return { k: dv[144] || 1, from: '도면 설정 기준' };
  }
  dimStyle(pt) {
    const s = this.settings.dim;
    const dv = this.viewer.dimvars;
    const sc = dv[40] || 1;
    let st;
    if (s.auto) st = { txt: dv[140] * sc, asz: dv[41] * sc, exo: dv[42] * sc, exe: dv[44] * sc, gap: Math.abs(dv[147]) * sc, dec: s.decAuto === false ? s.dec : Math.round(dv[271]) };
    else st = { txt: +s.txt, asz: +s.asz, exo: +s.txt * 0.25, exe: +s.txt * 0.5, gap: +s.txt * 0.25, dec: +s.dec };
    if (s.decOverride !== undefined && s.decOverride !== null && s.decOverride !== '') st.dec = +s.decOverride;
    st.adec = st.dec; st.prefix = ''; st.suffix = ''; // 각도도 같은 소수점 자리
    st.aunit = s.aunit === 'dms' ? 'dms' : 'dec';
    const L = this.doc ? this.dimLfac(pt) : { k: dv[144] || 1, from: '' }; st.lfac = L.k; st.lfacFrom = L.from;
    return st;
  }
}
App.TOL = 1; // 손가락(폰)에서는 더 크게
App.DRAW_CMDS = new Set(['LINE', 'XLINE', 'CIRCLE', 'RECTANG', 'PLINE', 'DTEXT', 'MTEXT', 'ARC', 'ELLIPSE', 'HATCH']);
// Shift 누름 상태 (자르기↔연장 미리보기)
window.addEventListener('keydown', (ev) => { if (ev.key === 'Shift' && window.app && !window.app.shiftHeld) { window.app.shiftHeld = true; window.app.requestFrame(); } });
window.addEventListener('keyup', (ev) => { if (ev.key === 'Shift' && window.app) { window.app.shiftHeld = false; window.app.requestFrame(); } });
window.addEventListener('blur', () => { if (window.app) window.app.shiftHeld = false; });
const onArcP = (a, p) => a.full || G.inArc(G.ang(a.c, p), a.a0, a.a1);
const fmtN = (n) => { if (!isFinite(n)) return '0'; const v = Math.abs(n) >= 1e6 ? n.toFixed(0) : n.toFixed(2); return v === '-0.00' ? '0.00' : v; };
window.fmtN = fmtN;
