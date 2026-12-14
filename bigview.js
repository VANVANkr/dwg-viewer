// 큰 도면 보기 (보기 전용) — 화면에 보이는 부분만 받아서 그려요
'use strict';
const Big = {
  active: false, hidden: false, info: null, file: null,
  cx: 0, cy: 0, ppu: 1, mode: '', pts: [], snapPt: null, rect: null, img: null, imgView: null, ctl: null,

  open(app, info, file) {
    if (this.active) this.close(true);
    this.app = app; this.info = info; this.file = file; this.active = true; this.hidden = false; this._thumbDone = false;
    this.mode = ''; this.pts = []; this.rect = null; this.measure = null;
    const wrap = $('canvasWrap');
    let el = $('bigView');
    if (!el) {
      el = document.createElement('div'); el.id = 'bigView';
      el.innerHTML = `<div class="bvbar"><span class="bvt"></span><span class="sp"></span>
        <button data-a="fit">전체 보기</button><button data-a="dist">📏 거리 재기</button><button data-a="cut" class="cut">✂ 구간 잘라 저장</button><button data-a="bg">배경</button><button data-a="close">✕ 닫기</button></div>
        <div class="bvhint"></div><div class="bvarea"><canvas id="bvCanvas"></canvas><div class="bvwait">그리는 중…</div></div>`;
      wrap.appendChild(el);
      el.querySelector('[data-a=fit]').onclick = () => this.fit();
      el.querySelector('[data-a=dist]').onclick = () => this.setMode(this.mode === 'dist' ? '' : 'dist');
      el.querySelector('[data-a=cut]').onclick = () => this.setMode(this.mode === 'cut' ? '' : 'cut');
      el.querySelector('[data-a=bg]').onclick = () => { this.app.toggle('bg'); this.draw(); };
      el.querySelector('[data-a=close]').onclick = () => this.close();
      const cv = el.querySelector('canvas');
      cv.addEventListener('wheel', (ev) => this.onWheel(ev), { passive: false });
      cv.addEventListener('mousedown', (ev) => this.onDown(ev));
      window.addEventListener('mousemove', (ev) => this.onMove(ev));
      window.addEventListener('mouseup', (ev) => this.onUp(ev));
      cv.addEventListener('contextmenu', (ev) => ev.preventDefault());
      new ResizeObserver(() => { if (this.active && !this.hidden) { this.resize(); this.fetchView(); } }).observe(el);
    }
    el.style.display = '';
    this.el = el;
    const back = $('bigBack'); if (back) back.remove();
    el.querySelector('.bvt').innerHTML = `🗺 <b>큰 도면 보기</b> <span class="ro">보기 전용</span> ${esc(file.name || '')} · 객체 ${(info.ents / 10000).toFixed(1)}만 개 · ${info.sizeMB}MB`;
    this.resize();
    this.fit();
    this.setMode('');
    app.updateTitle && document.title !== undefined && Bridge.call('goSetTitle', `${file.name} (큰 도면 보기) — DWG 뷰어`);
    app.log(`큰 도면이라 '보기 전용'으로 열었어요: ${file.name} (객체 ${info.ents.toLocaleString()}개, ${info.sizeMB}MB) — 거리 재기, 구간 잘라 저장(✂)을 쓸 수 있어요`, 'ok');
    if (info.cut) app.log('너무 커서 일부 선은 빠졌어요. 필요한 구간을 잘라 저장해서 열어 보세요.', 'err');
  },
  close(silent) {
    if (!this.active) return;
    fetch(`/big/close?id=${this.info.id}`).catch(() => {});
    this.active = false; this.hidden = false;
    if (this.el) this.el.style.display = 'none';
    const back = $('bigBack'); if (back) back.remove();
    this.img = null;
    if (!silent) { this.app.updateTitle(); if (!this.app.doc) UI.showStart(); }
  },
  // 잘라 저장한 도면을 열 때: 잠깐 숨기고 돌아가기 버튼
  hide() {
    if (!this.active) return;
    this.hidden = true; this.el.style.display = 'none';
    let b = $('bigBack');
    if (!b) { b = document.createElement('button'); b.id = 'bigBack'; $('canvasWrap').appendChild(b); }
    b.textContent = '🗺 큰 도면 보기로 돌아가기';
    b.onclick = () => this.show();
  },
  show() {
    if (!this.active) return;
    this.hidden = false; this.el.style.display = '';
    const b = $('bigBack'); if (b) b.remove();
    this.resize(); this.fetchView();
  },
  setMode(m) {
    this.mode = m; this.pts = []; this.rect = null; this.snapPt = null;
    const bar = this.el.querySelector('.bvbar');
    bar.querySelector('[data-a=dist]').classList.toggle('on', m === 'dist');
    bar.querySelector('[data-a=cut]').classList.toggle('on', m === 'cut');
    const h = this.el.querySelector('.bvhint');
    h.textContent = m === 'dist' ? '📏 거리 재기: 첫 점 클릭 → 둘째 점 클릭 (끝점에 붙어요 · Esc 그만)'
      : m === 'cut' ? '✂ 구간 잘라 저장: 저장할 구간을 드래그하세요 (Esc 그만)'
        : '휠: 확대·축소 · 끌기: 이동 · 휠 두 번 클릭: 전체 보기';
    this.el.querySelector('canvas').style.cursor = m ? 'crosshair' : 'grab';
    this.drawOverlay();
  },
  resize() {
    const cv = this.el.querySelector('canvas');
    const r = this.el.querySelector('.bvarea').getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.W = Math.max(1, r.width); this.H = Math.max(1, r.height); this.dpr = dpr;
    cv.width = Math.round(this.W * dpr); cv.height = Math.round(this.H * dpr);
  },
  fit() {
    const v = this.info.view;
    this.cx = (v[0] + v[2]) / 2; this.cy = (v[1] + v[3]) / 2;
    this.ppu = Math.min(this.W / Math.max(1e-9, v[2] - v[0]), this.H / Math.max(1e-9, v[3] - v[1])) * 0.95;
    this.fetchView(true);
  },
  w2s(x, y) { return [(x - this.cx) * this.ppu + this.W / 2, this.H / 2 - (y - this.cy) * this.ppu]; },
  s2w(sx, sy) { return [(sx - this.W / 2) / this.ppu + this.cx, (this.H / 2 - sy) / this.ppu + this.cy]; },
  evPt(ev) { const r = this.el.querySelector('canvas').getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; },

  // 받아온 그림을 바로 옮겨서 보여주고(빠르게), 잠시 뒤 새로 받아오기
  quick() {
    this.draw();
    clearTimeout(this._ft);
    this._ft = setTimeout(() => this.fetchView(), 90);
  },
  async fetchView(now) {
    if (!this.active || this.hidden) return;
    if (this.ctl) this.ctl.abort();
    const ctl = new AbortController(); this.ctl = ctl;
    const m = 0.15; // 가장자리 조금 더
    const [x0, y1] = this.s2w(-this.W * m, -this.H * m), [x1, y0] = this.s2w(this.W * (1 + m), this.H * (1 + m));
    const view = { cx: this.cx, cy: this.cy, ppu: this.ppu };
    const wait = this.el.querySelector('.bvwait');
    const t = setTimeout(() => { wait.style.display = 'block'; }, 250);
    try {
      const r = await fetch(`/big/view?id=${this.info.id}&x0=${x0}&y0=${y0}&x1=${x1}&y1=${y1}&ppu=${this.ppu}`, { signal: ctl.signal });
      const buf = await r.arrayBuffer();
      if (ctl.signal.aborted) return;
      this.render(buf, view);
    } catch (e) { if (e.name !== 'AbortError') console.warn(e); }
    finally { clearTimeout(t); if (this.ctl === ctl) { wait.style.display = 'none'; this.ctl = null; } }
  },
  col(c) {
    const dark = !!this.app.settings.dark;
    if (c === 7 || c === 0 || c > 255) return dark ? '#ffffff' : '#000000';
    if (dark && c === 5) return '#3d6dff';
    if (!dark && (c === 2 || c === 51 || c === 50)) return '#b59b00';
    return (window.ACI && ACI[c]) || (dark ? '#ffffff' : '#000000');
  },
  decode(bytes) {
    let s;
    try { s = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (e) { try { s = new TextDecoder('euc-kr').decode(bytes); } catch (e2) { s = ''; } }
    s = s.replace(/\\U\+([0-9A-Fa-f]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
    s = s.replace(/\\P/g, ' ').replace(/\\[A-Za-z][^;\\{}]*;/g, '').replace(/[{}]/g, '').replace(/\\~/g, ' ');
    try { if (window.cadText) s = cadText(s); } catch (e) { /* */ }
    return s.replace(/%%[cC]/g, 'Ø').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±');
  },
  // 받은 자료를 화면 크기 그림으로 그려두기
  render(buf, view) {
    const dv = new DataView(buf);
    const W = this.W, H = this.H, dpr = this.dpr;
    const off = document.createElement('canvas'); off.width = Math.round(W * dpr); off.height = Math.round(H * dpr);
    const ctx = off.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = this.app.settings.dark ? '#1e2128' : '#ffffff'; ctx.fillRect(0, 0, W, H);
    let o = 0;
    const ox = dv.getFloat64(o, true); o += 8; const oy = dv.getFloat64(o, true); o += 8;
    const nc = dv.getUint32(o, true); o += 4;
    const k = view.ppu, bx = (ox - view.cx) * k + W / 2, by = H / 2 + (oy - view.cy) * k;
    ctx.lineWidth = 1; ctx.lineJoin = 'round';
    for (let ci = 0; ci < nc; ci++) {
      const c = dv.getUint8(o); o += 1;
      const npl = dv.getUint32(o, true); o += 4; const npt = dv.getUint32(o, true); o += 4;
      const counts = new Uint32Array(buf.slice(o, o + npl * 4)); o += npl * 4;
      const pts = new Float32Array(buf.slice(o, o + npt * 8)); o += npt * 8;
      ctx.strokeStyle = this.col(c);
      ctx.beginPath();
      let p = 0;
      for (let i = 0; i < npl; i++) {
        const n = counts[i];
        ctx.moveTo(bx + pts[p * 2] * k, by - pts[p * 2 + 1] * k);
        for (let j = 1; j < n; j++) ctx.lineTo(bx + pts[(p + j) * 2] * k, by - pts[(p + j) * 2 + 1] * k);
        p += n;
      }
      ctx.stroke();
    }
    const nt = dv.getUint32(o, true); o += 4;
    ctx.textBaseline = 'alphabetic';
    for (let i = 0; i < nt; i++) {
      const x = dv.getFloat32(o, true), y = dv.getFloat32(o + 4, true), h = dv.getFloat32(o + 8, true), rot = dv.getFloat32(o + 12, true); o += 16;
      const c = dv.getUint8(o); o += 1;
      const len = dv.getUint16(o, true); o += 2;
      const s = this.decode(new Uint8Array(buf, o, len)); o += len;
      const px = h * k; if (px < 4) continue;
      ctx.save();
      ctx.translate(bx + x * k, by - y * k);
      if (rot) ctx.rotate(-rot * Math.PI / 180);
      ctx.font = `${px}px "Malgun Gothic","맑은 고딕",sans-serif`;
      ctx.fillStyle = this.col(c);
      ctx.fillText(s, 0, 0);
      ctx.restore();
    }
    this.img = off; this.imgView = view;
    this.draw();
    if (!this._thumbDone && this.file && /[\\/]/.test(this.file.path || '')) { this._thumbDone = true; this.app.saveThumbCanvas(this.file.path, off).catch(() => {}); }
  },
  draw() {
    if (!this.el) return;
    const cv = this.el.querySelector('canvas'); const ctx = cv.getContext('2d');
    const dpr = this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = this.app.settings.dark ? '#1e2128' : '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
    if (this.img && this.imgView) {
      // 받아둔 그림을 지금 보기에 맞게 옮기고 늘려서
      const v = this.imgView, s = this.ppu / v.ppu;
      const dx = (v.cx - this.cx) * this.ppu, dy = (v.cy - this.cy) * this.ppu;
      ctx.setTransform(s, 0, 0, s, (this.W / 2 * (1 - s) + dx) * dpr, (this.H / 2 * (1 - s) - dy) * dpr);
      ctx.drawImage(this.img, 0, 0);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    this.drawOverlay();
  },
  drawOverlay() {
    if (!this.el || !this.img) return;
    const cv = this.el.querySelector('canvas'); const ctx = cv.getContext('2d');
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const acc = this.app.settings.dark ? '#ffd23f' : '#e11d48';
    if (this.snapPt) { const [x, y] = this.w2s(...this.snapPt); ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 2; ctx.strokeRect(x - 6, y - 6, 12, 12); }
    if (this.mode === 'dist' && this.pts.length) {
      const a = this.w2s(...this.pts[0]); const b = this.pts[1] ? this.w2s(...this.pts[1]) : this.mouseS;
      if (b) { ctx.strokeStyle = acc; ctx.lineWidth = 2; ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); }
    }
    if (this.measure) {
      const a = this.w2s(...this.measure.a), b = this.w2s(...this.measure.b);
      ctx.strokeStyle = acc; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
      ctx.font = 'bold 14px "Malgun Gothic",sans-serif';
      const t = this.measure.label; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 - 8;
      const tw = ctx.measureText(t).width;
      ctx.fillStyle = 'rgba(0,0,0,.72)'; ctx.fillRect(mx - tw / 2 - 6, my - 16, tw + 12, 22);
      ctx.fillStyle = '#fff'; ctx.fillText(t, mx - tw / 2, my);
    }
    if (this.rect) {
      const [a, b] = this.rect; const p = this.w2s(...a), q = this.w2s(...b);
      ctx.strokeStyle = '#16a34a'; ctx.lineWidth = 2; ctx.setLineDash([8, 5]);
      ctx.fillStyle = 'rgba(22,163,74,.10)';
      ctx.fillRect(Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1]));
      ctx.strokeRect(Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1]));
      ctx.setLineDash([]);
    }
  },
  onWheel(ev) {
    ev.preventDefault();
    const [sx, sy] = this.evPt(ev); const [wx, wy] = this.s2w(sx, sy);
    const f = ev.deltaY < 0 ? 1.25 : 1 / 1.25;
    this.ppu *= f;
    this.cx = wx - (sx - this.W / 2) / this.ppu; this.cy = wy + (sy - this.H / 2) / this.ppu;
    this.quick();
  },
  onDown(ev) {
    const s = this.evPt(ev);
    if (ev.button === 1) {
      ev.preventDefault();
      const now = Date.now();
      if (now - (this._mid || 0) < 350) { this.fit(); this._mid = 0; return; }
      this._mid = now;
    }
    if (ev.button === 1 || (ev.button === 0 && !this.mode) || ev.button === 2 && !this.mode) {
      this.drag = { s, cx: this.cx, cy: this.cy, moved: false };
      this.el.querySelector('canvas').style.cursor = 'grabbing';
      return;
    }
    if (ev.button !== 0) return;
    const w = this.snapPt || this.s2w(...s);
    if (this.mode === 'dist') {
      if (this.pts.length === 0 || this.pts.length === 2) { this.pts = [w]; this.measure = null; }
      else {
        this.pts.push(w);
        const [a, b] = this.pts; const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const f = (v) => (Math.abs(v) >= 1000 ? v.toFixed(1) : v.toFixed(3)).replace(/\.?0+$/, '');
        this.measure = { a, b, label: `${f(d)}  (ΔX ${f(b[0] - a[0])}, ΔY ${f(b[1] - a[1])})` };
        this.app.log(`거리 = ${f(d)},  X 차이 = ${f(b[0] - a[0])},  Y 차이 = ${f(b[1] - a[1])}`, 'ok');
      }
      this.draw();
    } else if (this.mode === 'cut') {
      this.cutStart = this.s2w(...s); this.rect = [this.cutStart, this.cutStart];
    }
  },
  onMove(ev) {
    if (!this.active || this.hidden || !this.el) return;
    const s = this.evPt(ev); this.mouseS = s;
    if (this.drag) {
      const dx = s[0] - this.drag.s[0], dy = s[1] - this.drag.s[1];
      if (Math.abs(dx) + Math.abs(dy) > 2) this.drag.moved = true;
      this.cx = this.drag.cx - dx / this.ppu; this.cy = this.drag.cy + dy / this.ppu;
      this.draw();
      return;
    }
    if (this.mode === 'cut' && this.cutStart) { this.rect = [this.cutStart, this.s2w(...s)]; this.draw(); return; }
    if (this.mode === 'dist') {
      this.draw();
      clearTimeout(this._st);
      this._st = setTimeout(async () => {
        const [wx, wy] = this.s2w(...s); const r = 10 / this.ppu;
        try {
          const j = await (await fetch(`/big/snap?id=${this.info.id}&x=${wx}&y=${wy}&r=${r}`)).json();
          this.snapPt = j.ok ? [j.x, j.y] : null; this.draw();
        } catch (e) { /* */ }
      }, 60);
    }
  },
  async onUp(ev) {
    if (!this.active || this.hidden) return;
    if (this.drag) {
      const moved = this.drag.moved; this.drag = null;
      this.el.querySelector('canvas').style.cursor = this.mode ? 'crosshair' : 'grab';
      if (moved) this.fetchView();
      return;
    }
    if (this.mode === 'cut' && this.cutStart) {
      const a = this.cutStart, b = this.s2w(...this.evPt(ev)); this.cutStart = null;
      if (Math.abs(a[0] - b[0]) * this.ppu < 5 || Math.abs(a[1] - b[1]) * this.ppu < 5) { this.rect = null; this.draw(); return; }
      this.rect = [a, b]; this.draw();
      await this.cut([Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]);
    }
  },
  async cut(r) {
    const q = `id=${this.info.id}&x0=${r[0]}&y0=${r[1]}&x1=${r[2]}&y1=${r[3]}`;
    let est;
    try { est = await (await fetch('/big/est?' + q)).json(); } catch (e) { UI.alert('구간을 확인하지 못했어요.\n' + e.message); return; }
    if (!est.n) { UI.toast('고른 구간에 객체가 없어요'); this.rect = null; this.draw(); return; }
    const mb = est.mb, heavy = mb > 60;
    const a = await UI.ask(`이 구간을 따로 저장할까요?\n\n객체 ${est.n.toLocaleString()}개 · 약 ${mb.toFixed(mb < 10 ? 1 : 0)}MB${heavy ? '\n\n⚠ 아직 꽤 커요. 더 좁게 고르면 빨리 열려요.' : ''}\n\n경계에 걸친 객체는 통째로 들어가요. 원본 도면은 그대로예요.`, [['ok', '저장하기', true], ['cancel', '다시 고르기']]);
    if (a !== 'ok') { this.rect = null; this.draw(); return; }
    this._n = (this._n || 0) + 1;
    const base = (this.file.path || this.file.name || '도면').replace(/\.(dwg|dxf)$/i, '');
    const dir = /[\\/]/.test(this.file.path || '') ? this.file.path.replace(/[\\/][^\\/]*$/, '') : (this.app.settings.lastDir || '');
    const path = await Bridge.call('goSaveDialog', base.replace(/^.*[\\/]/, '') + `_구간${this._n}.dxf`, dir, 'dxf');
    if (!path) { this.rect = null; this.draw(); return; }
    this.app.showLoading('구간을 저장하는 중이에요…');
    try {
      const res = await fetch(`/big/export?${q}&path=${encodeURIComponent(path)}`);
      if (!res.ok) throw new Error(await res.text());
      const j = await res.json();
      this.app.hideLoading();
      this.app.log(`구간을 저장했어요: ${path} (객체 ${j.n.toLocaleString()}개)`, 'ok');
      this.rect = null; this.draw();
      const go = await UI.ask(`저장했어요! ✔\n${path}\n\n지금 열어서 치수·편집을 해볼까요?`, [['open', '지금 열기', true], ['stay', '계속 큰 도면 보기']]);
      if (go === 'open') { this.hide(); await this.app.openPath(path); try { if (this.app.doc) this.app.viewer.zoomRect(r, 0.05); } catch (e) { /* */ } }
    } catch (e) {
      this.app.hideLoading();
      UI.alert('구간을 저장하지 못했어요.\n\n' + e.message);
    }
  },
  key(ev) {
    if (ev.key === 'Escape') { ev.preventDefault(); if (this.mode || this.measure) { this.measure = null; this.setMode(''); this.draw(); } return true; }
    return false;
  },
};
window.Big = Big;
