// ===== 명령들 =====
'use strict';

const Make = {
  layer: (app) => app.curLayer || '0',
  kStyle: (doc) => {
    if (!DXF.table(doc, 'STYLE')) return null;
    return DXF.ensureStyle(doc, 'DV_KOREAN', 'malgun.ttf');
  },
  hasKorean: (s) => /[^\x00-\x7f]/.test(s || ''),
  // ----- 치수 -----
  dim(app, kind, d) {
    const doc = app.doc;
    const st = app.dimStyle(d.p1 || d.c || d.O);
    const color = app.settings.dim.color;
    let g; const raw10 = {}; let type = 0; let sub = null; let extra = [];
    if (kind === 'rot' || kind === 'aligned') {
      const th = kind === 'aligned' ? G.ang(d.p1, d.p2) * 180 / Math.PI : d.theta;
      g = DimGeo.linear(d.p1, d.p2, d.loc, th, st, kind === 'aligned');
      const t = th * Math.PI / 180; const n = [-Math.sin(t), Math.cos(t)];
      const q2 = G.add(d.p2, G.mul(n, G.dot(G.sub(d.loc, d.p2), n)));
      raw10.p10 = q2; type = kind === 'aligned' ? 1 : 0;
      sub = kind === 'aligned' ? [['AcDbAlignedDimension', [[13, d.p1], [14, d.p2]], []]] : [['AcDbAlignedDimension', [[13, d.p1], [14, d.p2]], [[50, DXF.fmt(th)]]], ['AcDbRotatedDimension', [], []]];
    } else if (kind === 'rad' || kind === 'dia') {
      g = DimGeo.radial(d.c, d.r, d.loc, st, kind === 'dia');
      if (kind === 'rad') { raw10.p10 = d.c; type = 4; sub = [['AcDbRadialDimension', [[15, g.chord]], [[40, DXF.fmt(G.dist(g.chord, d.loc))]]]]; }
      else { raw10.p10 = g.far; type = 3; sub = [['AcDbDiametricDimension', [[15, g.chord]], [[40, DXF.fmt(G.dist(g.chord, d.loc))]]]]; }
    } else if (kind === 'ang') {
      g = DimGeo.angular(d.O, d.a1, d.a2, d.rad, st, d.e1, d.e2);
      raw10.p10 = d.l2[1]; type = 2;
      sub = [['AcDb2LineAngularDimension', [[13, d.l1[0]], [14, d.l1[1]], [15, d.l2[0]], [16, d.arcP]], []]];
    }
    const textP = g.prims.find((q) => q.k === 'text');
    // 그림 블록
    const blk = DXF.newBlock(doc, DXF.anonName(doc, '*D'), true);
    const own = blk.brHandle;
    for (const q of g.prims) {
      if (q.k === 'line') blk.ents.push(DXF.mkLine(doc, q.a, q.b, '0', color, own));
      else if (q.k === 'fill') blk.ents.push(DXF.mkSolid(doc, q.pts, '0', color, own));
      else if (q.k === 'text') {
        if (doc.modern) blk.ents.push(DXF.mkMText(doc, q.p, q.h, q.str, 0, 5, q.rot, '0', color, null, own));
        else blk.ents.push(DXF.mkText(doc, q.p, q.h, q.str, q.rot, '0', color, 1, 2, null, own));
      }
    }
    // 치수 객체
    const r = DXF.entHead(doc, 'DIMENSION', Make.layer(app), color, 'AcDbDimension');
    r.push([2, blk.name]);
    DXF.P(r, 10, raw10.p10);
    DXF.P(r, 11, textP ? textP.p : raw10.p10);
    if (doc.modern) r.push([70, String(type | 32 | 128)], [71, '5']);
    else r.push([70, String(type | 32)]);
    if (doc.modern) r.push([42, DXF.fmt(g.value)]);
    r.push([3, DXF.dimStyleName(doc)]);
    for (const [sc, pts, more] of sub) {
      if (doc.modern && sc) r.push([100, sc]);
      for (const [c, p] of pts) DXF.P(r, c, p);
      for (const m of more) r.push(m);
    }
    // 크기·색 덮어쓰기 (오토캐드에서 다시 그려도 같게)
    DXF.ensureAppId(doc, 'ACAD'); DXF.ensureAppId(doc, 'DWGVIEWER');
    const ov = { 40: [1040, 1], 140: [1040, st.txt], 41: [1040, st.asz], 42: [1040, st.exo], 44: [1040, st.exe], 147: [1040, st.gap], 271: [1070, st.dec], 176: [1070, color], 177: [1070, color], 178: [1070, color], 77: [1070, 1], 73: [1070, 0], 74: [1070, 0], 179: [1070, st.adec || 0] };
    if (Math.abs((st.lfac || 1) - 1) > 1e-12) ov[144] = [1040, st.lfac];
    if (kind === 'ang') { ov[275] = [1070, st.aunit === 'dms' ? 1 : 0]; if (st.aunit === 'dms') ov[179] = [1070, 2]; }
    DXF.setDimOverrides(r, ov);
    r.push([1001, 'DWGVIEWER'], [1000, 'MYDIM']);
    const e = DXF.parseEnt({ type: 'DIMENSION', raw: r, kids: null, seqend: null });
    app.add(e);
    return { e, g };
  },
  // ----- 번호 풍선 -----
  bnBlock(doc, shape) {
    const name = shape === 'square' ? 'DV_BALLOON_SQ' : shape === 'text' ? 'DV_BALLOON_TX' : 'DV_BALLOON';
    if (doc.blocks.has(name.toUpperCase())) return name;
    const b = DXF.newBlock(doc, name, false);
    const own = b.brHandle;
    if (shape === 'circle') b.ents.push(DXF.mkCircle(doc, [0, 0], 0.5, '0', 0, own));
    else if (shape === 'square') b.ents.push(DXF.mkLwpoly(doc, [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]], null, true, '0', 0, own));
    // 번호 속성 정의
    const r = DXF.entHead(doc, 'ATTDEF', '0', 0, 'AcDbText', own);
    DXF.P(r, 10, [0, 0]); r.push([40, '0.5'], [1, ''], [72, '1']); DXF.P(r, 11, [0, 0]);
    if (doc.modern) r.push([100, 'AcDbAttributeDefinition']);
    r.push([3, 'NO'], [2, 'NO'], [70, '0'], [74, '2']);
    b.ents.push(DXF.parseEnt({ type: 'ATTDEF', raw: r, kids: null, seqend: null }));
    if (shape === 'square' && !doc.modern) { /* R12 사각형은 POLYLINE */ }
    return name;
  },
  balloon(app, c, num, cfg, tip) {
    const doc = app.doc;
    const layer = Make.layer(app);
    const color = cfg.color;
    const out = [];
    const dia = +cfg.dia || 10, th = +cfg.txt || 5;
    const name = Make.bnBlock(doc, cfg.shape);
    // 지시선
    if (tip) {
      const u = G.unit(G.sub(c, tip));
      let edge = cfg.shape === 'text' ? G.sub(c, G.mul(u, th * 0.8)) : G.sub(c, G.mul(u, dia / 2));
      if (cfg.shape === 'square') { const k = 0.5 * dia / Math.max(Math.abs(u[0]), Math.abs(u[1])); edge = G.sub(c, G.mul(u, k)); }
      if (G.dist(edge, tip) > 1e-9 && G.dot(G.sub(edge, tip), u) > 0) {
        const asz = Math.max(th * 0.6, dia * 0.25);
        out.push(DXF.mkLine(doc, tip, edge, layer, color));
        const a = []; DimGeo.arrow(a, tip, u, asz);
        out.push(DXF.mkSolid(doc, a[0].pts, layer, color));
      }
    }
    const r = DXF.entHead(doc, 'INSERT', layer, color, 'AcDbBlockReference');
    r.push([66, '1'], [2, name]);
    DXF.P(r, 10, c);
    r.push([41, DXF.fmt(dia)], [42, DXF.fmt(dia)], [43, DXF.fmt(dia)]);
    const ins = { type: 'INSERT', raw: r, kids: [], seqend: null };
    const ih = DXF.get(r, 5);
    const a = DXF.entHead(doc, 'ATTRIB', layer, color, 'AcDbText', ih);
    DXF.P(a, 10, [c[0], c[1] - th / 2]); a.push([40, DXF.fmt(th)], [1, String(num)], [72, '1']); DXF.P(a, 11, c);
    if (doc.modern) a.push([100, 'AcDbAttribute']);
    a.push([2, 'NO'], [70, '0'], [74, '2']);
    ins.kids.push({ type: 'ATTRIB', raw: a });
    const se = [[0, 'SEQEND']];
    if (doc.hasHandles) se.push([5, DXF.newHandle(doc)]);
    if (doc.modern) se.push([330, ih], [100, 'AcDbEntity']);
    se.push([8, layer]);
    ins.seqend = se;
    DXF.parseEnt(ins);
    out.push(ins);
    return out;
  },
  isBalloon: (e) => e.type === 'INSERT' && /^DV_BALLOON/i.test(DXF.get(e.raw, 2, '') || ''),
  balloonNum: (e) => { const a = e.kids && e.kids.find((k) => k.type === 'ATTRIB'); return a ? DXF.get(a.raw, 1, '') : ''; },
  setBalloonNum: (app, e, n) => { const a = e.kids && e.kids.find((k) => k.type === 'ATTRIB'); if (!a) return; app.mod(e); DXF.set(a.raw, 1, String(n)); DXF.parseEnt(e); app.viewer.invalidate(e); },
};
window.Make = Make;

// ----- 치수 부분 나누기 (치수선/보조선/글자) -----
const Dims = {
  block: (app, e) => { const bn = DXF.get(e.raw, 2); return bn ? app.doc.blocks.get(bn.toUpperCase()) : null; },
  classify(app, e) {
    const b = Dims.block(app, e);
    if (!b) return [];
    const r = e.raw;
    const type = DXF.int(DXF.get(r, 70, '0')) & 7;
    const out = [];
    const tol = Math.max(1e-6, (app.viewer.dimStyleOf(e).txt || 1) * 0.02);
    let extLines = [];
    if (type === 0 || type === 1) {
      const p1 = DXF.pt(r, 13), p2 = DXF.pt(r, 14), q = DXF.pt(r, 10);
      const th = type === 1 ? G.ang(p1, p2) : DXF.getNum(r, 50, 0) * Math.PI / 180;
      const n = [-Math.sin(th), Math.cos(th)];
      extLines = [[p1, n], [p2, n]];
    } else if (type === 2) {
      extLines = [[DXF.pt(r, 13), G.unit(G.sub(DXF.pt(r, 14), DXF.pt(r, 13)))], [DXF.pt(r, 15), G.unit(G.sub(DXF.pt(r, 10), DXF.pt(r, 15)))]];
    }
    for (const be of b.ents) {
      let part = 'dim';
      if (be.type === 'MTEXT' || be.type === 'TEXT') part = 'text';
      else if (be.type === 'LINE' && extLines.length) {
        const a = DXF.pt(be.raw, 10), c = DXF.pt(be.raw, 11);
        const dir = G.unit(G.sub(c, a));
        for (const [p, n] of extLines) {
          const par = Math.abs(G.cross(dir, n)) < 1e-3;
          const onLine = Math.abs(G.cross(G.sub(a, p), n)) < tol * 50 + 1e-9;
          if (par && onLine) { part = 'ext'; break; }
        }
      } else if (be.type === 'POINT') part = 'none';
      out.push({ be, part });
    }
    return out;
  },
  recolor(app, list, parts) {
    for (const e of list) {
      if (e.type !== 'DIMENSION') continue;
      app.mod(e);
      const cls = Dims.classify(app, e);
      for (const { be, part } of cls) {
        const c = parts[part];
        if (c === undefined || c === null) continue;
        DXF.setColor(be, c);
      }
      const ov = DXF.getDimOverrides(e.raw);
      if (parts.dim != null) ov[176] = [1070, parts.dim];
      if (parts.ext != null) ov[177] = [1070, parts.ext];
      if (parts.text != null) ov[178] = [1070, parts.text];
      DXF.ensureAppId(app.doc, 'ACAD');
      DXF.setDimOverrides(e.raw, ov);
      // 치수 전체 색: 세 부분이 같으면 그 색
      if (parts.dim != null && parts.dim === parts.ext && parts.ext === parts.text) DXF.setColor(e, parts.dim);
      DXF.parseEnt(e);
      app.viewer.invalidate(e);
    }
  },
  partColors(app, e) {
    const out = {};
    for (const { be, part } of Dims.classify(app, e)) if (out[part] === undefined) out[part] = be.color === 256 || be.color === 0 ? e.color : be.color;
    return out;
  },
};
window.Dims = Dims;

// ----- 그립 -----
const Grips = {
  of(app, e) {
    const r = e.raw; const out = [];
    const mk = (p, apply, preview) => out.push({ e, p, apply, preview: preview || (() => null) });
    const moveAll = (p0) => (p) => { const M = DXF.Xf.move(p[0] - p0[0], p[1] - p0[1]); DXF.transform(app.doc, e, M, Cmds.measure(app)); };
    const prevMove = (p0) => (p) => [{ ents: [e], M: DXF.Xf.move(p[0] - p0[0], p[1] - p0[1]), color: '#9fd0ff' }];
    switch (e.type) {
      case 'LINE': {
        const a = DXF.pt(r, 10), b = DXF.pt(r, 11);
        mk(a, (p) => DXF.setPt(r, 10, p), (p) => [{ seg: [p, b] }]);
        mk(b, (p) => DXF.setPt(r, 11, p), (p) => [{ seg: [a, p] }]);
        const m = G.mid(a, b); mk(m, moveAll(m), prevMove(m));
        break;
      }
      case 'CIRCLE': case 'ARC': {
        const c = DXF.pt(r, 10), rad = DXF.getNum(r, 40, 0);
        mk(c, moveAll(c), prevMove(c));
        if (e.type === 'CIRCLE') for (let i = 0; i < 4; i++) mk(G.polar(c, i * Math.PI / 2, rad), (p) => DXF.set(r, 40, G.dist(c, p)), (p) => [{ circle: [c, G.dist(c, p)] }]);
        else {
          const a0 = DXF.getNum(r, 50, 0) * D2R_, a1 = DXF.getNum(r, 51, 0) * D2R_;
          mk(G.polar(c, a0, rad), (p) => DXF.set(r, 50, G.ang(c, p) * 180 / Math.PI), (p) => [{ arcw: { c, r: rad, a0: G.ang(c, p), a1 } }]);
          mk(G.polar(c, a1, rad), (p) => DXF.set(r, 51, G.ang(c, p) * 180 / Math.PI), (p) => [{ arcw: { c, r: rad, a0, a1: G.ang(c, p) } }]);
        }
        break;
      }
      case 'LWPOLYLINE': {
        const pts = DXF.pts(r, 10);
        pts.forEach((pt, i) => mk(pt, (p) => DXF.setPt(r, 10, p, i), (p) => { const q = pts.slice(); q[i] = p; return [{ poly: q, closed: (DXF.int(DXF.get(r, 70, '0')) & 1) === 1 }]; }));
        break;
      }
      case 'TEXT': case 'MTEXT': case 'INSERT': case 'POINT': {
        const p0 = DXF.pt(r, (e.type === 'TEXT' && DXF.int(DXF.get(r, 72, '0')) + DXF.int(DXF.get(r, 73, '0')) > 0 && DXF.idx(r, 11) >= 0) ? 11 : 10);
        mk(p0, moveAll(p0), prevMove(p0));
        break;
      }
      case 'DIMENSION': {
        const t = DXF.pt(r, 11);
        mk(t, moveAll(t), prevMove(t));
        break;
      }
      default: break;
    }
    return out;
  },
};
window.Grips = Grips;

// ----- 명령 목록 -----
const Cmds = {
  list: [],
  map: new Map(),
  add(c) { this.list.push(c); this.map.set(c.name, c); for (const a of c.alias || []) this.map.set(a, c); },
  find(n) {
    n = n.toUpperCase();
    const al = window.app && window.app.settings.aliases;
    if (al && al[n] && this.map.get(al[n])) return this.map.get(al[n]);
    return this.map.get(n);
  },
  measure: (app) => (e) => {
    const r = e.raw;
    if (e.type === 'MTEXT') { const q = app.viewer.prims(e)[0]; if (!q) return 0; const L = app.viewer.layoutMText(q); return L.x1 - L.x0; }
    const st = app.viewer.styles.get((DXF.get(r, 7, 'STANDARD') || '').toUpperCase()) || { wf: 1 };
    return textWidth(cadText(DXF.get(r, 1, '') || ''), DXF.getNum(r, 40, 1), DXF.getNum(r, 41, st.wf || 1) || 1);
  },
  xform(app, list, M, copy) {
    const out = [];
    const mf = Cmds.measure(app);
    for (const e of list) {
      if (!DXF.canTransform(e)) continue;
      let t = e;
      if (copy) { t = DXF.cloneEnt(app.doc, e); app.add(t); }
      else app.mod(t);
      DXF.transform(app.doc, t, M, mf);
      app.viewer.invalidate(t);
      out.push(t);
    }
    return out;
  },
  editText: async (app, e) => {
    if (e.type === 'TEXT') {
      const v = await UI.prompt('글자 고치기', cadText(DXF.get(e.raw, 1, '')).replace(/Ø/g, '%%c'), DXF.get(e.raw, 1, ''));
      if (v === null) return;
      app.begin('글자 고치기'); app.mod(e); DXF.set(e.raw, 1, v);
      if (Make.hasKorean(v) && !DXF.get(e.raw, 7)) { const st = Make.kStyle(app.doc); if (st) DXF.set(e.raw, 7, st, 40); }
      DXF.parseEnt(e); app.viewer.invalidate(e); app.commit();
    } else if (e.type === 'MTEXT') {
      let txt = ''; for (const q of e.raw) if (q[0] === 3) txt += q[1]; txt += DXF.get(e.raw, 1, '') || '';
      const plain = DXF.unescapeU(txt).replace(/\\P/g, '\n');
      const res = await UI.mtextDialog(app, plain, DXF.getNum(e.raw, 40, 2.5));
      if (!res) return;
      app.begin('글자 고치기'); app.mod(e);
      DXF.del(e.raw, 3);
      let s = res.text.replace(/\r?\n/g, '\\P');
      const i1 = DXF.idx(e.raw, 1);
      const chunks = []; while (s.length > 250) { chunks.push([3, s.slice(0, 250)]); s = s.slice(250); }
      if (i1 >= 0) { e.raw[i1][1] = s; e.raw.splice(i1, 0, ...chunks); } else { e.raw.push(...chunks, [1, s]); }
      DXF.set(e.raw, 40, res.h);
      DXF.parseEnt(e); app.viewer.invalidate(e); app.commit();
    } else if (e.type === 'INSERT') {
      const at = e.kids && e.kids.find((k) => k.type === 'ATTRIB');
      if (!at) return;
      const v = await UI.prompt(Make.isBalloon(e) ? '번호 고치기' : '속성 값 고치기', DXF.get(at.raw, 1, ''));
      if (v === null) return;
      app.begin('속성 고치기'); app.mod(e); DXF.set(at.raw, 1, v); DXF.parseEnt(e); app.viewer.invalidate(e); app.commit();
    } else if (e.type === 'DIMENSION') {
      const v = await UI.prompt('치수 글자 바꾸기 (<> 는 실제 값, 비우면 원래대로)', DXF.get(e.raw, 1, '') || '<>');
      if (v === null) return;
      app.begin('치수 글자'); app.mod(e);
      const val = v === '<>' ? '' : v;
      DXF.set(e.raw, 1, val, 71);
      // 블록 안 글자도 바꿔서 바로 보이게
      const b = Dims.block(app, e);
      if (b) {
        const g = app.viewer.dimGeoOf(e);
        const measured = g ? (g.prims.find((q) => q.k === 'text') || {}).str : '';
        const base = measured ? measured : '';
        for (const be of b.ents) if (be.type === 'MTEXT' || be.type === 'TEXT') {
          const orig = e._origText || (e._origText = DXF.get(be.raw, 1, ''));
          const shown = val ? val.replace('<>', orig) : orig;
          DXF.set(be.raw, 1, shown); DXF.parseEnt(be);
        }
      }
      DXF.parseEnt(e); app.viewer.invalidate(e); app.commit();
    }
  },
};
window.Cmds = Cmds;

const KW = (key, label) => ({ key, label });
const pickPt = (app, p, o) => app.getPoint(p, o);

// ===== 보기 =====
Cmds.add({ name: 'ZOOM', alias: ['Z'], cat: '보기', title: '확대/축소', desc: '화면을 확대하거나 도면 전체가 보이게 맞춰요.', steps: ['Z 입력 후 Enter', 'E (전체) 또는 W (창으로 지정) 또는 P (이전 화면)'], tip: '마우스 휠로 확대/축소, 휠을 누른 채 끌면 이동, 휠 두 번 누르면 전체 보기예요.', key: '휠',
  fn: async (app) => {
    const r = await app.getPoint('창 구석 지정 또는 [전체(E)/창(W)/이전(P)] <전체>:', { keywords: [KW('E', '전체'), KW('W', '창'), KW('P', '이전')], noSnap: true });
    const v = app.viewer;
    if (r === null || r === 'E' || r === 'A') { app.zoomExtents(); return; }
    if (r === 'P') { const pv = app.prevViews.pop(); if (pv) { v.cx = pv[0]; v.cy = pv[1]; v.scale = pv[2]; v.redraw(); } return; }
    let a = r;
    if (r === 'W') a = await app.getPoint('첫 번째 구석:', { noSnap: true });
    const b = await app.getPoint('반대 구석:', { noSnap: true, base: a, preview: (p) => [{ poly: [a, [p[0], a[1]], p, [a[0], p[1]]], closed: true, dash: true }], rubber: false });
    app.prevViews.push([v.cx, v.cy, v.scale]);
    v.zoomRect([Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])], 0);
  } });
Cmds.add({ name: 'ZE', cat: '보기', title: '전체 보기', desc: '도면 전체가 화면에 딱 들어오게 맞춰요.', steps: ['ZE 입력 후 Enter (또는 Z → E)'], tip: '마우스 휠을 두 번 빠르게 눌러도 똑같아요.', key: '휠 두 번', instant: true, fn: (app) => app.zoomExtents() });
Cmds.add({ name: 'VR', alias: ['VIEWROT'], cat: '보기', title: '화면만 돌리기', desc: '도면은 그대로 두고 보는 방향만 돌려요.', steps: ['VR 입력 후 Enter', '각도 입력 (예: 90) — 0 이면 원래대로', '또는 P 로 두 점을 찍으면 그 선이 수평이 되게'], tip: '저장해도 도면 자체는 안 돌아가요.',
  fn: async (app) => {
    const v = app.viewer;
    const r = await app.getNumber('화면 각도 (시계 반대 방향) 또는 [두 점(P)]', +(v.rot * 180 / Math.PI).toFixed(3), { keywords: [KW('P', '두 점')] });
    if (r === 'P') {
      const a = await app.getPoint('수평으로 맞출 선의 첫 점:');
      const b = await app.getPoint('두 번째 점:', { base: a });
      v.rot = G.ang(a, b);
    } else v.rot = (+r) * D2R_;
    v.redraw();
  } });
Cmds.add({ name: 'LA', alias: ['LAYER'], cat: '보기', title: '레이어', desc: '레이어를 켜고 끄거나 색을 바꿔요. 오른쪽 레이어 창이 열려요.', steps: ['LA 입력 후 Enter', '오른쪽 레이어 목록에서 켬/끔 누르기', '색 네모를 누르면 레이어 색 바꾸기', '이름을 두 번 누르면 지금 레이어로'], tip: '"내가 넣은 것"은 지금 레이어(굵게 표시)에 들어가요.', instant: true,
  fn: (app) => { if (!app.settings.side) app.toggle('side'); $('layerList').scrollTop = 0; } });

// ===== 편집 =====
Cmds.add({ name: 'COPY', alias: ['CO', 'CP'], cat: '편집', title: '복사', desc: '고른 것을 다른 위치에 복사해요. 여러 번 놓을 수 있어요.', steps: ['CO 입력 후 Enter', '복사할 것 고르고 Enter', '기준점 클릭', '놓을 위치 클릭 (여러 번 가능, Enter 로 끝)'], tip: '놓을 때 거리를 숫자로 치고 Enter 하면 마우스 방향으로 그 거리만큼 놓여요.',
  fn: async (app) => {
    const list = await app.getSel(); if (!list || !list.length) return;
    app.clearSel();
    const base = await pickPt(app, '기준점 지정:');
    if (!base || typeof base === 'string') return;
    app.begin('복사');
    for (;;) {
      const p = await pickPt(app, '두 번째 점 지정 (끝내려면 Enter):', { base, preview: (q) => [{ ents: list, M: DXF.Xf.move(q[0] - base[0], q[1] - base[1]) }] });
      if (!p) break;
      Cmds.xform(app, list, DXF.Xf.move(p[0] - base[0], p[1] - base[1]), true);
      app.viewer.redraw();
    }
    app.commit();
  } });
Cmds.add({ name: 'MOVE', alias: ['M'], cat: '편집', title: '이동', desc: '고른 것을 다른 위치로 옮겨요.', steps: ['M 입력 후 Enter', '옮길 것 고르고 Enter', '기준점 클릭', '새 위치 클릭'], tip: '스냅을 켜두면 끝점·중심에 딱 맞춰 옮길 수 있어요.',
  fn: async (app) => {
    const list = await app.getSel(); if (!list || !list.length) return;
    app.clearSel();
    const base = await pickPt(app, '기준점 지정:');
    if (!base || typeof base === 'string') return;
    const p = await pickPt(app, '두 번째 점 지정:', { base, preview: (q) => [{ ents: list, M: DXF.Xf.move(q[0] - base[0], q[1] - base[1]) }], exclude: new Set(list) });
    if (!p) return;
    app.begin('이동'); Cmds.xform(app, list, DXF.Xf.move(p[0] - base[0], p[1] - base[1]), false); app.commit();
  } });
Cmds.add({ name: 'ROTATE', alias: ['RO'], cat: '편집', title: '회전', desc: '고른 것을 기준점을 중심으로 돌려요.', steps: ['RO 입력 후 Enter', '돌릴 것 고르고 Enter', '기준점 클릭', '각도 입력 (예: 90) 또는 마우스로 클릭'], tip: '각도 앞에 - 를 붙이면 시계 방향이에요. C 를 누르면 원본은 두고 복사본을 돌려요.',
  fn: async (app) => {
    const list = await app.getSel(); if (!list || !list.length) return;
    app.clearSel();
    const base = await pickPt(app, '기준점 지정:');
    if (!base || typeof base === 'string') return;
    let copy = false;
    for (;;) {
      const r = await pickPt(app, '회전 각도 지정 또는 [복사(C)]' + (copy ? ' (복사 모드)' : '') + ':', { base, keywords: [KW('C', '복사')], allowText: true, numText: true, preview: (q) => [{ ents: list, M: DXF.Xf.rot(G.ang(base, q), base[0], base[1]) }], previewNum: (a) => [{ ents: list, M: DXF.Xf.rot(a * D2R_, base[0], base[1]) }] });
      if (r === 'C') { copy = !copy; continue; }
      if (!r) return;
      let ang;
      if (r.text !== undefined) { ang = parseFloat(r.text); if (!isFinite(ang)) { app.log('각도를 숫자로 넣어 주세요', 'err'); continue; } ang *= D2R_; }
      else ang = G.ang(base, r);
      app.begin('회전'); Cmds.xform(app, list, DXF.Xf.rot(ang, base[0], base[1]), copy); app.commit();
      return;
    }
  } });
Cmds.add({ name: 'MIRROR', alias: ['MI'], cat: '편집', title: '대칭', desc: '선을 기준으로 거울처럼 뒤집어요.', steps: ['MI 입력 후 Enter', '뒤집을 것 고르고 Enter', '기준선 두 점 클릭', '원본 지울지 Y/N (Enter 는 N)'], tip: '글자는 뒤집히지 않고 바로 읽히게 놓여요.',
  fn: async (app) => {
    const list = await app.getSel(); if (!list || !list.length) return;
    app.clearSel();
    const a = await pickPt(app, '대칭선의 첫 번째 점:'); if (!a || typeof a === 'string') return;
    const b = await pickPt(app, '대칭선의 두 번째 점:', { base: a, preview: (q) => (G.dist(a, q) > 1e-9 ? [{ ents: list, M: DXF.Xf.mirror(a, q) }] : null) });
    if (!b) return;
    const r = await app.getText('원본 객체를 지울까요? [예(Y)/아니오(N)] <N>:', { keywords: [KW('Y', '예'), KW('N', '아니오')] });
    app.begin('대칭');
    Cmds.xform(app, list, DXF.Xf.mirror(a, b), r !== 'Y');
    app.commit();
  } });
Cmds.add({ name: 'SCALE', alias: ['SC'], cat: '편집', title: '크기 조절', desc: '고른 것을 기준점에서 몇 배로 키우거나 줄여요.', steps: ['SC 입력 후 Enter', '고르고 Enter', '기준점 클릭', '배율 입력 (예: 2, 0.5) 또는 R 로 참조 길이'], tip: 'R: 지금 길이(두 점) → 원하는 길이를 넣으면 그 비율로 맞춰줘요.',
  fn: async (app) => {
    const list = await app.getSel(); if (!list || !list.length) return;
    app.clearSel();
    const base = await pickPt(app, '기준점 지정:'); if (!base || typeof base === 'string') return;
    const r = await pickPt(app, '배율 입력 또는 [참조(R)]:', { base, keywords: [KW('R', '참조')], allowText: true, numText: true, preview: (q) => { const k = G.dist(base, q) / (app.viewer.px * 100); return k > 1e-9 ? [{ ents: list, M: DXF.Xf.scale(k, base[0], base[1]) }] : null; }, previewNum: (k) => (k > 1e-9 ? [{ ents: list, M: DXF.Xf.scale(k, base[0], base[1]) }] : null) });
    let k;
    if (r === 'R') {
      const p1 = await pickPt(app, '참조 길이 첫 점:'); const p2 = await pickPt(app, '두 번째 점:', { base: p1 });
      const L = G.dist(p1, p2);
      const nl = await app.getNumber('새 길이', L);
      k = nl / L;
    } else if (r && r.text !== undefined) { const m = /^(\d*\.?\d+)\s*[:\/]\s*(\d*\.?\d+)$/.exec(r.text.trim()); k = m ? (+m[1]) / (+m[2]) : parseFloat(r.text); }
    else if (r) k = G.dist(base, r) / (app.viewer.px * 100);
    if (!k || !isFinite(k) || k <= 0) { app.log('배율이 올바르지 않아요', 'err'); return; }
    app.begin('크기 조절'); Cmds.xform(app, list, DXF.Xf.scale(k, base[0], base[1]), false); app.commit();
  } });
Cmds.add({ name: 'ERASE', alias: ['E', 'DEL'], cat: '편집', title: '지우기', desc: '고른 것을 지워요.', steps: ['고르고 Delete 누르기 (또는 E 입력 후 고르고 Enter)'], tip: '잘못 지웠으면 Ctrl+Z 로 바로 되돌려요.', key: 'Delete',
  fn: async (app) => {
    const list = await app.getSel(); if (!list || !list.length) return;
    app.begin('지우기'); list.forEach((e) => app.del(e)); app.commit();
    app.log(list.length + '개 지웠어요');
  } });
Cmds.add({ name: 'MATCHPROP', alias: ['MA'], cat: '편집', title: '속성 복사', desc: '한 객체의 색·레이어·선 종류를 다른 객체에 그대로 입혀요.', steps: ['MA 입력 후 Enter', '본보기 객체 클릭', '바꿀 객체들 클릭/창 선택', 'Enter 로 끝'], tip: '치수끼리는 치수선·보조선·글자 색까지 똑같이 맞춰줘요.',
  fn: async (app) => {
    app.clearSel();
    const src = await app.getEnt('본보기 객체 선택:'); if (!src) return;
    app.log('본보기: ' + src.type + ' / 레이어 ' + src.layer + ' / ' + colorName(src.color));
    const list = await app.getSel('바꿀 객체 선택 (끝나면 Enter):', { noPre: true });
    if (!list || !list.length) return;
    app.begin('속성 복사');
    const dimParts = src.type === 'DIMENSION' ? Dims.partColors(app, src) : null;
    for (const t of list) {
      if (t === src) continue;
      app.mod(t);
      DXF.setLayer(t, src.layer);
      const tc = DXF.get(src.raw, 420);
      DXF.setColor(t, src.color);
      if (tc !== undefined && src.color !== 256 && src.color !== 0) { DXF.set(t.raw, 420, tc, 62); DXF.parseEnt(t); }
      const lt = DXF.get(src.raw, 6); if (lt) DXF.set(t.raw, 6, lt, 8); else DXF.del(t.raw, 6);
      const ls = DXF.get(src.raw, 48); if (ls) DXF.set(t.raw, 48, ls, 8); else DXF.del(t.raw, 48);
      DXF.parseEnt(t);
      if (dimParts && t.type === 'DIMENSION') Dims.recolor(app, [t], dimParts);
      app.viewer.invalidate(t);
    }
    app.commit();
  } });
Cmds.add({ name: 'EXPLODE', alias: ['X'], cat: '편집', title: '분해', desc: '블록·치수·폴리선을 낱개 선/글자로 풀어요.', steps: ['X 입력 후 Enter', '풀 것 고르고 Enter'], tip: '치수를 풀면 더 이상 치수로 인식되지 않으니 꼭 필요할 때만 쓰세요.',
  fn: async (app) => {
    const list = await app.getSel(); if (!list || !list.length) return;
    app.begin('분해');
    let n = 0;
    const v = app.viewer, doc = app.doc;
    for (const e of list) {
      const out = [];
      if (e.type === 'INSERT' || e.type === 'DIMENSION') {
        const P = v.prims(e);
        for (const q of P) {
          if (q.k === 'insert') for (const be of q.blk.ents) {
            if (be.type === 'ATTDEF') continue;
            const c = DXF.cloneEnt(doc, be, doc.msHandle);
            if (c.layer === '0') DXF.setLayer(c, e.layer);
            if (c.color === 0) DXF.setColor(c, e.color);
            DXF.transform(doc, c, q.M, Cmds.measure(app));
            out.push(c);
          }
          else if (q.k === 'ent') {
            const a = q.ent; const r = a.raw;
            const hj = DXF.int(DXF.get(r, 72, '0')), vj = DXF.int(DXF.get(r, 74, '0'));
            const pos = (hj || vj) && DXF.idx(r, 11) >= 0 ? DXF.pt(r, 11) : DXF.pt(r, 10);
            out.push(DXF.mkText(doc, pos, DXF.getNum(r, 40, 2.5), DXF.get(r, 1, ''), DXF.getNum(r, 50, 0), a.layer, a.color, hj, vj, DXF.get(r, 7)));
          }
        }
        if (e.type === 'DIMENSION' && !P.some((q) => q.k === 'insert')) continue;
      } else if (e.type === 'LWPOLYLINE' || e.type === 'POLYLINE') {
        const q = v.prims(e)[0]; if (!q) continue;
        const N = q.pts.length;
        for (let i = 0; i < (q.closed ? N : N - 1); i++) {
          const a = q.pts[i], b = q.pts[(i + 1) % N];
          if (q.bul && q.bul[i]) { const arc = G.bulgeArc(a, b, q.bul[i]); out.push(DXF.mkArc(doc, arc.c, arc.r, arc.a0 * 180 / Math.PI, arc.a1 * 180 / Math.PI, e.layer, e.color)); }
          else out.push(DXF.mkLine(doc, a, b, e.layer, e.color));
        }
      } else continue;
      for (const c of out) { const lt = DXF.get(e.raw, 6); if (lt && !DXF.get(c.raw, 6)) DXF.set(c.raw, 6, lt, 8); app.add(c); }
      app.del(e); n++;
    }
    app.commit();
    app.log(n ? n + '개 풀었어요' : '풀 수 있는 것이 없어요 (블록·치수·폴리선만 돼요)');
  } });
Cmds.add({ name: 'UNDO', alias: ['U'], cat: '편집', title: '되돌리기', desc: '방금 한 일을 순서대로 하나씩 되돌려요. 고른 것(선택)도 하나씩 취소돼요.', steps: ['Ctrl+Z (또는 U 입력 후 Enter)'], tip: '예) 회전 → 4번 클릭해서 고름 → Ctrl+Z 하면 마지막에 고른 것만 빠지고, 선택이 다 풀린 다음에 회전이 되돌아가요. Ctrl+Y 는 되돌린 걸 다시 살려요. Shift+클릭으로 고른 것 하나만 뺄 수도 있어요.', key: 'Ctrl+Z', instant: true, fn: (app) => app.undo() });
Cmds.add({ name: 'REDO', cat: '편집', title: '다시 하기', desc: '되돌린 것을 다시 해요.', steps: ['Ctrl+Y'], tip: '', key: 'Ctrl+Y', instant: true, fn: (app) => app.redo() });
Cmds.add({ name: 'SELALL', cat: '편집', title: '모두 선택', desc: '보이는 객체를 전부 골라요.', steps: ['Ctrl+A'], tip: '꺼진 레이어의 객체는 안 골라져요.', key: 'Ctrl+A', instant: true, fn: (app) => app.userSel(app.doc.ents.filter((e) => !e.paper && app.viewer.visible(e))) });
Cmds.add({ name: 'COPYCLIP', cat: '편집', title: '클립보드로 복사', desc: '고른 것을 복사해서 다른 도면 창에도 붙여넣을 수 있게 해요.', steps: ['고르고 Ctrl+C', '같은 창이나 다른 DWG 뷰어 창에서 Ctrl+V'], tip: '새 창은 파일 → 새 창 (Ctrl+N) 으로 열어요.', key: 'Ctrl+C',
  fn: async (app) => { const list = await app.getSel(); if (!list.length) return; Clip.copy(app, list); app.log(list.length + '개 복사했어요 (Ctrl+V 로 붙여넣기)'); }, noRepeat: true });
Cmds.add({ name: 'CUTCLIP', cat: '편집', title: '잘라내기', desc: '고른 것을 클립보드로 옮기고 지워요.', steps: ['고르고 Ctrl+X'], tip: '', key: 'Ctrl+X',
  fn: async (app) => { const list = await app.getSel(); if (!list.length) return; Clip.copy(app, list); app.begin('잘라내기'); list.forEach((e) => app.del(e)); app.commit(); }, noRepeat: true });
Cmds.add({ name: 'PASTECLIP', cat: '편집', title: '붙여넣기', desc: '복사한 것을 원하는 위치에 붙여요.', steps: ['Ctrl+V', '놓을 위치 클릭'], tip: '복사한 묶음의 왼쪽 아래 구석이 기준점이에요.', key: 'Ctrl+V', fn: async (app) => Clip.paste(app), noRepeat: true });

// ===== 그리기 =====
Cmds.add({ name: 'LINE', alias: ['L'], cat: '그리기', title: '선', desc: '두 점을 이어 선을 그려요.', steps: ['L 입력 후 Enter', '시작점 클릭', '마우스로 방향 잡고 길이 입력 (예: 50) 후 Enter → 그 방향으로 50만큼', 'Enter 로 끝 (C 닫기, U 한 칸 되돌리기)'], tip: 'F8 로 직교를 켜면 수평·수직으로만 그려져요. 방향은 마우스, 길이는 숫자!',
  fn: async (app) => {
    let p = await pickPt(app, '첫 번째 점 지정:'); if (!p || typeof p === 'string') return;
    const first = p; const made = [];
    app.begin('선');
    for (;;) {
      const kws = made.length >= 2 ? [KW('C', '닫기'), KW('U', '되돌리기')] : made.length ? [KW('U', '되돌리기')] : [];
      const q = await pickPt(app, '다음 점 지정' + (kws.length ? ' 또는 [' + kws.map((k) => k.label + '(' + k.key + ')').join('/') + ']' : '') + ':', { base: p, keywords: kws, preview: (c) => [{ seg: [p, c] }] });
      if (!q) break;
      if (q === 'U') { const e = made.pop(); if (e) { app.del(e); p = e._from; } app.viewer.redraw(); continue; }
      const to = q === 'C' ? first : q;
      if (G.dist(p, to) < 1e-12) continue;
      const e = DXF.mkLine(app.doc, p, to, Make.layer(app)); e._from = p;
      app.add(e); made.push(e); app.viewer.redraw();
      if (q === 'C') break;
      p = to;
    }
    app.commit();
  } });
Cmds.add({ name: 'XLINE', alias: ['XL'], cat: '그리기', title: '구성선 (무한선)', desc: '양쪽으로 끝없이 뻗는 선을 그려요. 위치 맞추기·기준 잡을 때 써요.', steps: ['XL 입력 후 Enter', 'H 수평 / V 수직 / A 각도 / O 간격 중 고르기 (그냥 두 점 찍어도 돼요)', '지나갈 점 클릭 (여러 개 계속 가능)', 'Enter 로 끝'], tip: '지금 고른 레이어에 그려져요. 구성선에도 교차·근처점 스냅이 붙어서, 복사·이동할 때 줄에 맞춰 놓기 편해요.',
  fn: async (app) => {
    const doc = app.doc;
    const r = await pickPt(app, '점 지정 또는 [수평(H)/수직(V)/각도(A)/간격띄우기(O)]:', { keywords: [KW('H', '수평'), KW('V', '수직'), KW('A', '각도'), KW('O', '간격')] });
    if (!r) return;
    app.begin('구성선');
    const put = (p, d) => { const e = DXF.mkXline(doc, p, G.unit(d), Make.layer(app)); app.add(e); app.viewer.redraw(); };
    const loopDir = async (d) => { for (;;) { const p = await pickPt(app, '지나갈 점 지정 (끝내려면 Enter):', { preview: (c) => [{ seg: [G.add(c, G.mul(d, -1e5 * app.viewer.px)), G.add(c, G.mul(d, 1e5 * app.viewer.px))] }] }); if (!p) break; put(p, d); } };
    if (r === 'H') await loopDir([1, 0]);
    else if (r === 'V') await loopDir([0, 1]);
    else if (r === 'A') { const a = await app.getNumber('각도', 45); await loopDir([Math.cos(a * D2R_), Math.sin(a * D2R_)]); }
    else if (r === 'O') {
      const kk = app.dimK(app.mouse && app.mouse.w);
      const dIn = await app.getNumber('간격 거리' + (Math.abs(kk - 1) > 1e-9 ? ` (치수 숫자 기준, 축척 ×${fmtK(kk)})` : ''), app._xlOff || 10); app._xlOff = dIn;
      const dist = dIn / kk;
      for (;;) {
        const e = await app.getEnt('기준 선 선택 (끝내려면 Enter):', { filter: (x) => x.type === 'LINE' || x.type === 'XLINE' });
        if (!e) break;
        const a = DXF.pt(e.raw, 10); const d = e.type === 'LINE' ? G.unit(G.sub(DXF.pt(e.raw, 11), a)) : G.unit(DXF.pt(e.raw, 11));
        const side = await pickPt(app, '띄울 쪽 클릭:');
        if (!side) break;
        const n = G.perp(d); const s = G.cross(d, G.sub(side, a)) >= 0 ? 1 : -1;
        put(G.add(a, G.mul(n, dist * s)), d);
      }
    } else {
      const p1 = r;
      for (;;) {
        const p2 = await pickPt(app, '지나갈 점 지정 (끝내려면 Enter):', { base: p1, preview: (c) => (G.dist(c, p1) > 1e-9 ? [{ seg: [G.add(p1, G.mul(G.unit(G.sub(c, p1)), -1e5 * app.viewer.px)), G.add(p1, G.mul(G.unit(G.sub(c, p1)), 1e5 * app.viewer.px))] }] : null) });
        if (!p2) break;
        if (G.dist(p1, p2) > 1e-12) put(p1, G.sub(p2, p1));
      }
    }
    app.commit();
  } });
Cmds.add({ name: 'CIRCLE', alias: ['C'], cat: '그리기', title: '원', desc: '중심과 반지름으로 원을 그려요.', steps: ['C 입력 후 Enter', '중심 클릭', '반지름 입력 (또는 클릭)'], tip: '반지름 대신 D 를 누르면 지름으로 입력해요.',
  fn: async (app) => {
    const c = await pickPt(app, '원의 중심점 지정:'); if (!c || typeof c === 'string') return;
    const r = await pickPt(app, '반지름 지정 또는 [지름(D)]' + (app._lastR ? ` <${fmtN(app._lastR)}>` : '') + ':', { base: c, keywords: [KW('D', '지름')], allowText: true, preview: (q) => [{ circle: [c, G.dist(c, q)] }] });
    let rad;
    if (r === null) rad = app._lastR;
    else if (r === 'D') { const d = await pickPt(app, '지름 지정:', { base: c, allowText: true, preview: (q) => [{ circle: [c, G.dist(c, q) / 2] }] }); if (!d) return; rad = d.text !== undefined ? parseFloat(d.text) / 2 / app.dimK(c) : G.dist(c, d) / 2; }
    else if (r.text !== undefined) rad = parseFloat(r.text) / app.dimK(c);
    else rad = G.dist(c, r);
    if (!rad || !isFinite(rad) || rad <= 0) return;
    app._lastR = rad;
    app.begin('원'); app.add(DXF.mkCircle(app.doc, c, rad, Make.layer(app))); app.commit();
  } });
Cmds.add({ name: 'RECTANG', alias: ['REC'], cat: '그리기', title: '사각형', desc: '두 구석을 찍어 사각형을 그려요.', steps: ['REC 입력 후 Enter', '첫 구석 클릭', '반대 구석 클릭 (또는 @가로,세로 입력)'], tip: '@100,50 처럼 넣으면 가로 100, 세로 50 사각형이에요.',
  fn: async (app) => {
    const a = await pickPt(app, '첫 번째 구석점 지정:'); if (!a || typeof a === 'string') return;
    const b = await pickPt(app, '다른 구석점 지정:', { base: a, rubber: false, preview: (p) => [{ poly: [a, [p[0], a[1]], p, [a[0], p[1]]], closed: true }] });
    if (!b) return;
    app.begin('사각형'); app.add(DXF.mkLwpoly(app.doc, [a, [b[0], a[1]], b, [a[0], b[1]]], null, true, Make.layer(app))); app.commit();
  } });
Cmds.add({ name: 'PLINE', alias: ['PL'], cat: '그리기', title: '폴리선', desc: '이어진 선을 한 객체로 그려요.', steps: ['PL 입력 후 Enter', '점을 차례로 클릭 (거리 입력도 돼요)', 'C 닫기 / U 한 칸 되돌리기 / Enter 끝'], tip: '사각형·외곽선을 한 덩어리로 그릴 때 좋아요.',
  fn: async (app) => {
    const pts = [];
    const p0 = await pickPt(app, '시작점 지정:'); if (!p0 || typeof p0 === 'string') return;
    pts.push(p0);
    let closed = false;
    for (;;) {
      const last = pts[pts.length - 1];
      const kws = pts.length >= 3 ? [KW('C', '닫기'), KW('U', '되돌리기')] : pts.length > 1 ? [KW('U', '되돌리기')] : [];
      const q = await pickPt(app, '다음 점 지정:', { base: last, keywords: kws, preview: (c) => [{ poly: pts.concat([c]) }] });
      if (!q) break;
      if (q === 'U') { if (pts.length > 1) pts.pop(); continue; }
      if (q === 'C') { closed = true; break; }
      pts.push(q);
    }
    if (pts.length < 2) return;
    app.begin('폴리선'); app.add(DXF.mkLwpoly(app.doc, pts, null, closed, Make.layer(app))); app.commit();
  } });
Cmds.add({ name: 'OFFSET', alias: ['O'], cat: '그리기', title: '간격 띄우기', desc: '선·원·호·폴리선을 정한 거리만큼 평행하게 하나 더 만들어요.', steps: ['O 입력 후 Enter', '거리 입력 (예: 10) 후 Enter', '띄울 객체 클릭', '띄울 쪽에 마우스 두고 클릭 (계속 반복, Enter 로 끝)'], tip: '거리는 기억돼서, 다음엔 Enter 만 치면 같은 거리로 이어서 띄워요.',
  fn: async (app) => {
    const kk = app.dimK(app.mouse && app.mouse.w);
    const dIn = await app.getNumber('간격 띄우기 거리' + (Math.abs(kk - 1) > 1e-9 ? ` (치수 숫자 기준, 축척 ×${fmtK(kk)})` : ''), app._offD || 10); app._offD = dIn;
    if (!(dIn > 0)) return;
    const d = dIn / kk;
    app.begin('간격 띄우기');
    for (;;) {
      const e = await app.getEnt('띄울 객체 선택 (끝내려면 Enter):', { filter: (x) => ['LINE', 'CIRCLE', 'ARC', 'LWPOLYLINE', 'XLINE'].includes(x.type) });
      if (!e) break;
      app.setSel([e]);
      const side = await pickPt(app, '띄울 쪽 지정:', { noSnap: true, preview: (p) => Offset.preview(app, e, d, p) });
      app.clearSel();
      if (!side) break;
      const n = Offset.make(app, e, d, side);
      if (n) { app.add(n); app.viewer.redraw(); } else app.log('이 객체는 그 거리로 띄울 수 없어요', 'err');
    }
    app.commit();
  } });
Cmds.add({ name: 'DTEXT', alias: ['DT', 'TEXT'], cat: '번호·글자', title: '한 줄 글자', desc: '도면에 짧은 글자를 써요.', steps: ['DT 입력 후 Enter', '위치 클릭', '크기·각도 입력 (Enter 는 그대로)', '글자 쓰고 Enter (다음 줄로), 빈 줄에서 Enter 로 끝'], tip: '더블클릭하면 다시 고칠 수 있어요. 한글도 돼요.',
  fn: async (app) => {
    let p = await pickPt(app, '글자 시작점 지정:'); if (!p || typeof p === 'string') return;
    const h = await app.getNumber('글자 높이', app.settings.text.h); app.settings.text.h = h; app.saveSettings();
    const rot = await app.getNumber('글자 각도', 0);
    app.begin('글자');
    for (;;) {
      app.setPrompt('글자 입력 (빈 줄에서 Enter 하면 끝):');
      const s = await UI.inlineText(app, p, h, rot);
      if (!s) break;
      const style = Make.hasKorean(s) ? Make.kStyle(app.doc) : null;
      app.add(DXF.mkText(app.doc, p, h, s, rot, Make.layer(app), undefined, 0, 0, style));
      app.viewer.redraw();
      p = G.add(p, G.mul([Math.sin(rot * D2R_), -Math.cos(rot * D2R_)], h * 5 / 3));
    }
    app.commit();
  } });
Cmds.add({ name: 'MTEXT', alias: ['T', 'MT'], cat: '번호·글자', title: '여러 줄 글자', desc: '상자를 그리고 여러 줄 글자를 넣어요.', steps: ['T 입력 후 Enter', '상자 첫 구석 클릭', '반대 구석 클릭', '창에서 글자 쓰고 [넣기]'], tip: '상자 폭에 맞춰 자동 줄바꿈 돼요.',
  fn: async (app) => {
    const a = await pickPt(app, '첫 번째 구석 지정:'); if (!a || typeof a === 'string') return;
    const b = await pickPt(app, '반대 구석 지정:', { base: a, rubber: false, preview: (p) => [{ poly: [a, [p[0], a[1]], p, [a[0], p[1]]], closed: true, dash: true }] });
    if (!b) return;
    const res = await UI.mtextDialog(app, '', app.settings.text.h);
    if (!res || !res.text.trim()) return;
    app.settings.text.h = res.h; app.saveSettings();
    const tl = [Math.min(a[0], b[0]), Math.max(a[1], b[1])];
    const style = Make.hasKorean(res.text) ? Make.kStyle(app.doc) : null;
    app.begin('여러 줄 글자');
    const e = DXF.mkMText(app.doc, tl, res.h, res.text.replace(/\r?\n/g, '\\P'), Math.abs(b[0] - a[0]), 1, 0, Make.layer(app), undefined, style);
    (Array.isArray(e) ? e : [e]).forEach((x) => app.add(x));
    app.commit();
  } });

// ===== 치수 =====
const pickDimPts = async (app, first) => {
  const p1 = await pickPt(app, first || '첫 번째 보조선 원점 지정 또는 <객체 선택은 Enter>:');
  if (p1 === null) {
    const e = await app.getEnt('치수 넣을 선 선택:', { filter: (x) => x.type === 'LINE' || x.type === 'LWPOLYLINE' || x.type === 'ARC' });
    if (!e) return null;
    if (e.type === 'LINE') return [DXF.pt(e.raw, 10), DXF.pt(e.raw, 11)];
    if (e.type === 'ARC') { const c = DXF.pt(e.raw, 10), r = DXF.getNum(e.raw, 40, 0); return [G.polar(c, DXF.getNum(e.raw, 50, 0) * D2R_, r), G.polar(c, DXF.getNum(e.raw, 51, 0) * D2R_, r)]; }
    // 폴리선: 가장 가까운 구간
    const pts = DXF.pts(e.raw, 10); let best = null, bd = Infinity;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; const dd = G.segDist(app.mouse.w, a, b); if (dd < bd) { bd = dd; best = [a, b]; } }
    return best;
  }
  if (typeof p1 === 'string') return null;
  const p2 = await pickPt(app, '두 번째 보조선 원점 지정:', { base: p1 });
  if (!p2 || typeof p2 === 'string') return null;
  return [p1, p2];
};
const linearDir = (p1, p2, c, forced) => {
  if (forced === 'H') return 0; if (forced === 'V') return 90;
  const x0 = Math.min(p1[0], p2[0]), x1 = Math.max(p1[0], p2[0]), y0 = Math.min(p1[1], p2[1]), y1 = Math.max(p1[1], p2[1]);
  const outX = c[0] < x0 ? x0 - c[0] : c[0] > x1 ? c[0] - x1 : 0;
  const outY = c[1] < y0 ? y0 - c[1] : c[1] > y1 ? c[1] - y1 : 0;
  if (outX === 0 && outY === 0) return Math.abs(p2[0] - p1[0]) >= Math.abs(p2[1] - p1[1]) ? 0 : 90;
  return outY >= outX ? 0 : 90;
};
Cmds.add({ name: 'DIMLINEAR', alias: ['DLI'], cat: '치수', title: '수평·수직 치수', desc: '두 점 사이의 가로 또는 세로 거리를 치수선으로 그려요.', steps: ['DLI 입력 후 Enter', '첫 번째 점 클릭 (끝점·중심에 자석처럼 붙어요)', '두 번째 점 클릭', '치수선 놓을 위치 클릭 (위아래로 끌면 가로, 옆으로 끌면 세로)'], tip: '첫 점에서 그냥 Enter 하면 선을 골라 바로 치수를 넣어요. H/V 로 방향 고정도 돼요.',
  fn: async (app) => {
    app.dimSizeHint();
    const pp = await pickDimPts(app); if (!pp) return;
    const [p1, p2] = pp;
    let forced = null; const st = app.dimStyle(p1);
    for (;;) {
      const loc = await pickPt(app, '치수선 위치 지정 또는 [수평(H)/수직(V)]:', { keywords: [KW('H', '수평'), KW('V', '수직')], rubber: false,
        preview: (c) => { const th = linearDir(p1, p2, c, forced); return dimPreview(DimGeo.linear(p1, p2, c, th, st, false), app); } });
      if (!loc) return;
      if (loc === 'H' || loc === 'V') { forced = loc; continue; }
      app.begin('치수');
      const r = Make.dim(app, 'rot', { p1, p2, loc, theta: linearDir(p1, p2, loc, forced) });
      app.commit();
      app._lastDim = { doc: app.doc, p1, p2, loc, theta: linearDir(p1, p2, loc, forced) };
      app.log('치수 = ' + DimGeo.fmtNum(r.g.value * st.lfac, st.dec) + lfacNote(st));
      return;
    }
  } });
const lfacNote = (st) => (Math.abs(st.lfac - 1) > 1e-9 ? `   (치수 축척 ×${fmtK(st.lfac)} 적용 — ${st.lfacFrom})` : '');
const fmtK = (k) => String(+k.toPrecision(6));
window.fmtK = fmtK;
const dimPreview = (g, app) => g.prims.map((q) => (q.k === 'line' ? { seg: [q.a, q.b], color: dimCol(app) } : q.k === 'fill' ? { fill: q.pts, color: dimCol(app) } : { text: { p: q.p, h: q.h, rot: q.rot, str: q.str }, color: dimCol(app) }));
const dimCol = (app) => { const c = app.settings.dim.color; return c === 7 || c === 256 ? (app.viewer.dark ? '#fff' : '#000') : c === 5 && app.viewer.dark ? '#3d6dff' : ACI[c]; };
Cmds.add({ name: 'DIMALIGNED', alias: ['DAL'], cat: '치수', title: '정렬 치수', desc: '비스듬한 두 점 사이 거리를 기울어진 치수선으로 그려요.', steps: ['DAL 입력 후 Enter', '첫 번째 점 클릭', '두 번째 점 클릭', '치수선 위치 클릭'], tip: '사선 길이를 잴 때 써요.',
  fn: async (app) => {
    app.dimSizeHint();
    const pp = await pickDimPts(app); if (!pp) return;
    const [p1, p2] = pp; const st = app.dimStyle(p1);
    const loc = await pickPt(app, '치수선 위치 지정:', { rubber: false, preview: (c) => dimPreview(DimGeo.linear(p1, p2, c, G.ang(p1, p2) * 180 / Math.PI, st, true), app) });
    if (!loc) return;
    app.begin('치수'); const r = Make.dim(app, 'aligned', { p1, p2, loc }); app.commit();
    app._lastDim = { doc: app.doc, p1, p2, loc, theta: G.ang(p1, p2) * 180 / Math.PI };
    app.log('치수 = ' + DimGeo.fmtNum(r.g.value * st.lfac, st.dec) + lfacNote(st));
  } });
Cmds.add({ name: 'DIST', alias: ['DI'], cat: '치수', title: '거리 재기', desc: '치수선은 안 남기고 두 점 거리만 보여줘요.', steps: ['DI 입력 후 Enter', '두 점 클릭', '아래 명령줄에 거리·각도 표시'], tip: '확인만 하고 도면은 깨끗하게 둘 때 좋아요.',
  fn: async (app) => {
    const a = await pickPt(app, '첫 번째 점 지정:'); if (!a || typeof a === 'string') return;
    const b = await pickPt(app, '두 번째 점 지정:', { base: a }); if (!b) return;
    const k = app.dimK(a); const kk = Math.abs(k - 1) > 1e-9;
    const msg = `거리 = ${fmtN(G.dist(a, b) * k)}${kk ? ` (치수 기준·축척 ×${fmtK(k)} / 그림 길이 ${fmtN(G.dist(a, b))})` : ''},  각도 = ${fmtN(G.ang(a, b) * 180 / Math.PI)}°,  X 차이 = ${fmtN((b[0] - a[0]) * k)},  Y 차이 = ${fmtN((b[1] - a[1]) * k)}`;
    app.log(msg, 'ok'); UI.toast(msg);
  } });
const pickArc = async (app, prompt) => {
  const e = await app.getEnt(prompt, { filter: (x) => x.type === 'CIRCLE' || x.type === 'ARC' || (x.type === 'LWPOLYLINE' && x.raw.some((p) => p[0] === 42 && Math.abs(DXF.num(p[1])) > 1e-9)) });
  if (!e) return null;
  if (e.type === 'LWPOLYLINE') {
    const q = app.viewer.prims(e)[0]; let best = null, bd = Infinity;
    for (let i = 0; i < q.pts.length; i++) if (q.bul[i]) { const a = G.bulgeArc(q.pts[i], q.pts[(i + 1) % q.pts.length], q.bul[i]); const dd = Math.abs(G.dist(app.mouse.w, a.c) - a.r); if (dd < bd) { bd = dd; best = a; } }
    return best ? { c: best.c, r: best.r } : null;
  }
  return { c: DXF.pt(e.raw, 10), r: DXF.getNum(e.raw, 40, 0) };
};
Cmds.add({ name: 'DIMRADIUS', alias: ['DRA'], cat: '치수', title: '반지름 치수', desc: '원·호의 반지름을 R 치수로 넣어요.', steps: ['DRA 입력 후 Enter', '원 또는 호 클릭', '글자 놓을 위치 클릭'], tip: '지름은 DDI 예요.',
  fn: async (app) => {
    app.dimSizeHint();
    const a = await pickArc(app, '호 또는 원 선택:'); if (!a) return;
    const st = app.dimStyle(a.c);
    const loc = await pickPt(app, '치수선 위치 지정:', { rubber: false, noSnap: true, preview: (c) => dimPreview(DimGeo.radial(a.c, a.r, c, st, false), app) });
    if (!loc) return;
    app.begin('치수'); Make.dim(app, 'rad', { c: a.c, r: a.r, loc }); app.commit();
    app.log('반지름 = ' + DimGeo.fmtNum(a.r * st.lfac, st.dec) + lfacNote(st));
  } });
Cmds.add({ name: 'DIMDIAMETER', alias: ['DDI'], cat: '치수', title: '지름 치수', desc: '원·호의 지름을 Ø 치수로 넣어요.', steps: ['DDI 입력 후 Enter', '원 또는 호 클릭', '글자 놓을 위치 클릭'], tip: '반지름은 DRA 예요.',
  fn: async (app) => {
    app.dimSizeHint();
    const a = await pickArc(app, '호 또는 원 선택:'); if (!a) return;
    const st = app.dimStyle(a.c);
    const loc = await pickPt(app, '치수선 위치 지정:', { rubber: false, noSnap: true, preview: (c) => dimPreview(DimGeo.radial(a.c, a.r, c, st, true), app) });
    if (!loc) return;
    app.begin('치수'); Make.dim(app, 'dia', { c: a.c, r: a.r, loc }); app.commit();
    app.log('지름 = ' + DimGeo.fmtNum(a.r * 2 * st.lfac, st.dec) + lfacNote(st));
  } });
Cmds.add({ name: 'DIMANGULAR', alias: ['DAN'], cat: '치수', title: '각도 치수', desc: '두 선 사이 각도를 치수로 넣어요.', steps: ['DAN 입력 후 Enter', '첫 번째 선 클릭', '두 번째 선 클릭', '호 놓을 위치 클릭'], tip: '놓는 위치에 따라 재는 각도(예각·둔각)가 바뀌어요.',
  fn: async (app) => {
    app.dimSizeHint();
    const lineOf = (e) => (e.type === 'LINE' ? [DXF.pt(e.raw, 10), DXF.pt(e.raw, 11)] : null);
    const e1 = await app.getEnt('첫 번째 선 선택:', { filter: (x) => x.type === 'LINE' }); if (!e1) return;
    app.setSel([e1]);
    const e2 = await app.getEnt('두 번째 선 선택:', { filter: (x) => x.type === 'LINE' && x !== e1 }); app.clearSel(); if (!e2) return;
    const l1 = lineOf(e1), l2 = lineOf(e2);
    const O = G.lineLine(l1[0], l1[1], l2[0], l2[1], false);
    if (!O) { app.log('두 선이 평행해서 각도를 잴 수 없어요', 'err'); return; }
    const st = app.dimStyle();
    const geo = (c) => { const f = DimHelp.angSector(O, l1[0], l1[1], l2[0], l2[1], c); return { f, g: DimGeo.angular(O, f.a1, f.a2, Math.max(G.dist(O, c), 1e-9), st, f.e1, f.e2) }; };
    const loc = await pickPt(app, '치수 호 위치 지정:', { rubber: false, noSnap: true, preview: (c) => dimPreview(geo(c).g, app) });
    if (!loc) return;
    const { f } = geo(loc);
    // 선 방향을 각도 범위에 맞게
    const orient = (l, ang) => { const far = G.dist(O, l[0]) > G.dist(O, l[1]) ? l[0] : l[1]; const near = far === l[0] ? l[1] : l[0]; const dir = [Math.cos(ang), Math.sin(ang)]; return G.dot(G.sub(far, O), dir) >= 0 ? [near, far] : [far, near]; };
    const A = orient(l1, f.a1), B = orient(l2, f.a2);
    let first = A, second = B;
    if (Math.abs(G.normA(G.ang(O, B[1]) - f.a1)) < 1e-6) { first = B; second = A; }
    app.begin('치수');
    const r = Make.dim(app, 'ang', { O, a1: f.a1, a2: f.a2, rad: G.dist(O, loc), e1: f.e1, e2: f.e2, l1: first, l2: second, arcP: loc });
    app.commit();
    app.log('각도 = ' + DimGeo.fmtAng(r.g.value * 180 / Math.PI, st).replace('%%d', '°'));
  } });
Cmds.add({ name: 'DCOL', alias: ['DIMCOLOR'], cat: '치수', title: '치수 색 바꾸기', desc: '고른 치수의 치수선·보조선·글자 색을 따로 또는 한꺼번에 바꿔요.', steps: ['DCOL 입력 후 Enter', '창에서 바꿀 치수 범위 고르기 (선택한 것 / 전부 / 원래 도면 / 내가 넣은 것)', '부분별 색 고르고 [적용]'], tip: '"원래 도면 치수 전부 빨강" 같은 일괄 변경도 돼요.', instant: true, fn: (app) => UI.openDcol(app) });
Cmds.add({ name: 'DIMSET', alias: ['DST'], cat: '치수', title: '치수 설정', desc: '새로 그리는 치수의 글자 크기·화살표·소수점·색을 정해요.', steps: ['DST 입력 후 Enter', '창에서 값 바꾸기 (바로 적용)'], tip: '"도면 스타일 따르기"를 켜면 그 도면의 원래 치수 크기에 맞춰 그려요.', instant: true, fn: (app) => UI.openDimSet(app) });
Cmds.add({ name: 'DIMLFAC', alias: ['DLF'], cat: '치수', title: '치수 축척', desc: '도면이 실제 크기와 다르게(예: 2배, 1/2) 그려져 있을 때, 새로 뽑는 치수에 배율을 곱해 도면 치수와 똑같은 숫자가 나오게 해요.', steps: ['DLF 입력 후 Enter', '배율 입력 (예: 2, 0.5) — 또는 P 로 기존 치수 하나 클릭해서 맞추기, A 는 자동'], tip: '보통은 자동이라 신경 안 써도 돼요. 자동은 새 치수 근처에 있는 기존 치수들을 보고 배율을 정해요 (상세도처럼 부분마다 축척이 달라도 맞춰줘요).',
  fn: async (app) => {
    const cur = app.dimLfac(app.mouse && app.mouse.w);
    const now = app.lfacManual() != null ? `직접 ×${fmtK(cur.k)}` : `자동 — 지금 마우스 근처 ×${fmtK(cur.k)}`;
    const r = await app.getText(`치수 축척 입력 (지금: ${now}) 또는 [치수 클릭해서 맞추기(P)/자동(A)]:`, { keywords: [KW('P', '치수 클릭'), KW('A', '자동')] });
    if (r === null || r === undefined || r === '') return;
    if (r === 'A') { app.setLfac(null); app.log('치수 축척: 자동 (주변 기존 치수를 따라가요)', 'ok'); return; }
    if (r === 'P') return lfacPick(app);
    let val = parseFloat(r);
    const m = /^\s*(\d+(?:\.\d+)?)\s*[:\/]\s*(\d+(?:\.\d+)?)\s*$/.exec(r);
    if (m) val = (+m[1]) / (+m[2]);
    if (!(val > 0) || !isFinite(val)) { app.log('배율이 올바르지 않아요 (예: 2, 0.5, 1/2)', 'err'); return; }
    app.setLfac(val); app.log(`치수 축척 ×${fmtK(val)} — 이 도면에서 새로 뽑는 치수에 곱해져요`, 'ok');
  } });
Cmds.add({ name: 'MYBTN', alias: ['MB'], cat: '도구', title: '내 버튼', desc: '자주 쓰는 명령만 모아두는 내 버튼 칸을 열고 닫아요. [+ 추가]에서 DLI·치수처럼 검색해서 버튼을 넣어요.', steps: ['툴바 [내 버튼] 클릭 (또는 MB)', '칸의 [+ 추가] → 검색해서 클릭', '칸 제목을 끌면 옮겨지고, 버튼을 끌면 순서가 바뀌어요'], tip: '버튼에 마우스를 올리면 ✕ 가 나와요 — 누르면 칸에서 빠져요. 칸 위치·버튼은 기억돼요.', instant: true, noRepeat: true,
  fn: () => UI.togglePal() });
Cmds.add({ name: 'SCALEBOX', alias: ['SCB'], cat: '치수', title: '축척 (고른 부분 크기 바꾸기)', desc: '드래그로 고른 부분을 입력한 배율로 줄이거나 키워요. 도면엔 50 인데 DLI 로 재면 100 이 나올 때, 0.5 를 넣으면 그다음부터 DLI 로 50 이 나와요.', steps: ['원하는 부분 드래그로 고르기', '툴바 오른쪽 [축척] 버튼 (또는 SCB)', '배율 입력 (예: 0.5 → 절반, 2 → 두 배, 1/2 도 돼요) 후 Enter'], tip: '고른 부분의 가운데를 기준으로 바뀌어요. 잘못되면 Ctrl+Z. 안 고르고 누르면 고르라고 물어봐요.',
  fn: async (app) => {
    let list = [...app.sel];
    if (!list.length) { list = await app.getSel('축척할 부분을 드래그로 고르세요 (다 고르면 Enter):'); if (!list || !list.length) return; }
    app.setSel(list);
    const b0 = app.viewer.extents(list); if (!b0) return;
    const c0 = [(b0[0] + b0[2]) / 2, (b0[1] + b0[3]) / 2];
    let k = null;
    for (;;) {
      const r = await app.getText(`축척 배율 입력 (예: 0.5 → 절반, 2 → 두 배) <${fmtK(app._scbK || 0.5)}>:`, { previewNum: (v) => (v > 1e-9 ? [{ ents: list, M: DXF.Xf.scale(v, c0[0], c0[1]) }] : null) });
      const t = (r === null || r === undefined ? '' : String(r)).trim();
      if (!t) { k = app._scbK || 0.5; break; }
      const m = /^(\d*\.?\d+)\s*[:\/]\s*(\d*\.?\d+)$/.exec(t);
      k = m ? (+m[1]) / (+m[2]) : parseFloat(t);
      if (k > 0 && isFinite(k)) break;
      app.log('배율을 숫자로 넣어 주세요 (예: 0.5, 2, 1/2)', 'err');
    }
    app._scbK = k;
    if (Math.abs(k - 1) < 1e-12) { app.log('배율 1 이라 바뀌는 게 없어요'); return; }
    const b = app.viewer.extents(list); if (!b) return;
    const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    // 고른 치수는 오토캐드에서 다시 계산돼도 지금 숫자 그대로 나오게 치수 축척(DIMLFAC) 보정
    const dimK0 = new Map();
    for (const e of list) if (e.type === 'DIMENSION') {
      let q = null; try { q = app.dimSample(e); } catch (err) { q = null; }
      const ov0 = DXF.getDimOverrides(e.raw);
      dimK0.set(e, q ? q.k : (ov0[144] ? DXF.num(ov0[144][1]) : (app.viewer.dimvars[144] || 1)));
    }
    app.begin('축척');
    const out = Cmds.xform(app, list, DXF.Xf.scale(k, cx, cy), false);
    for (const e of out || []) if (e.type === 'DIMENSION' && dimK0.has(e)) { const ov = DXF.getDimOverrides(e.raw); ov[144] = [1040, dimK0.get(e) / k]; DXF.setDimOverrides(e.raw, ov); app.viewer.invalidate(e); }
    const tx = app.tx;
    let note = '';
    const man0 = app.lfacManual();
    if (man0 != null) { tx.lfac = { before: man0, after: null }; note = ' (DLF 로 넣어둔 치수 축척은 겹치지 않게 풀었어요 · Ctrl+Z 하면 같이 돌아와요)'; }
    app.commit();
    if (man0 != null) app.setLfac(null);
    app.clearSel();
    app.log(`고른 ${list.length.toLocaleString()}개를 ×${fmtK(k)} 로 ${k < 1 ? '줄였어요' : '키웠어요'} — 이제 DLI 로 재면 ${k < 1 ? '그만큼 작은' : '그만큼 큰'} 숫자가 나와요${note}`, 'ok');
    UI.toast(`×${fmtK(k)} 축척 적용!`);
  } });
Cmds.add({ name: 'REALSIZE', alias: ['RS', 'REAL'], cat: '치수', title: '치수에 맞게 실제 크기로', desc: '치수 숫자는 그대로 두고, 그림 크기를 치수에 적힌 숫자에 맞게 키우거나 줄여요. 그다음부터 DLI 로 뽑는 치수가 도면 숫자와 똑같이 나와요.', steps: ['원하는 부위만 드래그로 고르기 (안 고르면 도면 전체)', '[실제 크기로] 버튼 (또는 RS)', '확인 창에서 [맞추기]'], tip: '고른 부분의 가운데를 기준으로 키우거나 줄여요. 고른 부분 안 치수 축척이 서로 다르면 기준 치수를 하나 클릭하라고 물어봐요. 잘못됐으면 Ctrl+Z.',
  fn: async (app) => {
    if (!app.doc) return;
    const pre = [...app.sel];
    const part = pre.length > 0;
    const list = part ? pre : app.doc.ents.filter((e) => !e.paper);
    const dims = list.filter((e) => e.type === 'DIMENSION');
    const smp = dims.map((e) => { try { return app.dimSample(e); } catch (err) { return null; } }).filter(Boolean);
    const ks = [...new Set(smp.map((q) => q.k))];
    let k = null, from = '';
    // 고른 부분 안의 치수만 보고 정해요 (DLF 로 기억된 값은 안 씀 — 엉뚱하게 줄어드는 것 방지)
    let use = smp;
    if (ks.length === 1) { k = ks[0]; from = `치수 ${smp.length}개 기준`; }
    else if (ks.length > 1 && smp.length >= 3) {
      // 대부분(70% 이상)이 같은 축척이면 그걸로 (참고 치수 한두 개가 달라도 괜찮게)
      const cnt = new Map(); for (const q of smp) cnt.set(q.k, (cnt.get(q.k) || 0) + 1);
      const [bk, bc] = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0];
      if (bc / smp.length >= 0.7) { k = bk; use = smp.filter((q) => q.k === bk); from = `치수 ${smp.length}개 중 ${bc}개 기준`; }
    }
    if (k == null) {
      app.log(ks.length ? `고른 부분 치수 축척이 서로 달라요 (${ks.slice(0, 4).map((q) => '×' + fmtK(q)).join(', ')})` : '고른 부분에서 숫자를 읽을 수 있는 치수를 못 찾았어요', 'err');
      const e = await app.getEnt('기준이 될 치수를 하나 클릭하세요:', { filter: (x) => x.type === 'DIMENSION' });
      if (!e) return;
      const q = app.dimSample(e);
      if (!q) { app.log('이 치수에서는 숫자를 읽지 못했어요. SC → R 로 직접 맞춰 주세요.', 'err'); return; }
      k = q.k; from = `클릭한 치수 ${q.n} 기준`; use = [q];
      if (part) app.setSel(pre);
    }
    if (Math.abs(k - 1) < 1e-9) {
      const nums = use.slice(0, 6).map((q) => q.n).join(', ') + (use.length > 6 ? ' …' : '');
      app.log(`치수와 실제 크기가 같아요 (${from}: ${nums}) — 그대로 둘게요`, 'ok');
      await UI.alert(`✔ 치수와 실제 크기가 같아요\n\n확인한 치수: ${nums}\n(${from} — 도면에 적힌 숫자 = 실제 길이)\n\n크기는 그대로 둘게요.` + (app.lfacManual() != null ? `\n\n참고: 이 파일엔 DLF 치수 축척 ×${fmtK(app.lfacManual())} 이 걸려 있어서 DLI 숫자에는 곱해져요. (맨 아래 상태줄에서 풀 수 있어요)` : ''));
      return;
    }
    const what = part ? `고른 ${list.length.toLocaleString()}개` : '도면 전체';
    const b0 = app.viewer.extents(list);
    if (b0) { const c0 = part ? [(b0[0] + b0[2]) / 2, (b0[1] + b0[3]) / 2] : [0, 0]; app.tempPreview = [{ ents: list, M: DXF.Xf.scale(k, c0[0], c0[1]), dash: true, color: app.viewer.dark ? '#ffd23f' : '#d97706' }]; app.requestFrame(); }
    let ok;
    try { ok = await UI.ask(`(점선이 바뀔 크기예요)\n\n${what}를 치수에 맞게 ${k > 1 ? '키울까요' : '줄일까요'}?\n\n배율 ×${fmtK(k)} (${from})\n치수 숫자는 그대로 두고 그림 크기만 바뀌어요. 잘못되면 Ctrl+Z 로 되돌릴 수 있어요.`, [['ok', '맞추기', true], ['cancel', '취소']]); } finally { app.tempPreview = null; app.requestFrame(); }
    if (ok !== 'ok') return;
    const b = app.viewer.extents(list); if (!b) return;
    const cx = part ? (b[0] + b[2]) / 2 : 0, cy = part ? (b[1] + b[3]) / 2 : 0;
    app.begin('실제 크기로');
    const out = Cmds.xform(app, list, DXF.Xf.scale(k, cx, cy), false);
    // 오토캐드에서 치수를 다시 계산해도 숫자가 그대로 나오게 치수 축척(DIMLFAC)을 1로
    for (const e of out) if (e.type === 'DIMENSION') { const ov = DXF.getDimOverrides(e.raw); ov[144] = [1040, 1]; DXF.setDimOverrides(e.raw, ov); app.viewer.invalidate(e); }
    const man0 = app.lfacManual();
    if (man0 != null) app.tx.lfac = { before: man0, after: null };
    app.commit();
    if (man0 != null) app.setLfac(null);
    app.clearSel();
    if (!part) app.viewer.zoomExtents();
    app.log(`실제 크기로 맞췄어요: ${what} ×${fmtK(k)} (${from}) — 이제 DLI 치수가 도면 숫자와 똑같이 나와요`, 'ok');
    UI.toast('치수에 맞게 실제 크기로 바꿨어요!');
  } });
const lfacPick = async (app) => {
  const e = await app.getEnt('본보기 치수 클릭 (이 치수와 같은 축척으로 그려요):', { filter: (x) => x.type === 'DIMENSION' }); if (!e) return;
  const smp = app.dimSample(e);
  if (!smp) { app.log('이 치수에서는 숫자를 읽지 못했어요. DLF 로 배율을 직접 넣어 주세요.', 'err'); return; }
  app.setLfac(smp.k); app.log(`치수 축척 ×${fmtK(smp.k)} 로 맞췄어요 (실제 길이 ${fmtN(smp.v)} → 적힌 숫자 ${smp.n})`, 'ok');
};
Cmds.add({ name: 'DIMLFAC_P', hidden: true, title: '치수 클릭해서 축척 맞추기', fn: (app) => lfacPick(app) });

// ===== 번호 =====
Cmds.add({ name: 'BN', alias: ['BALLOON'], cat: '번호·글자', title: '번호 풍선', desc: '①②③ 동그라미 번호를 클릭할 때마다 자동으로 올라가며 찍어요.', steps: ['BN 입력 (또는 F5, 도구줄 ① 버튼)', '창에서 크기·색 고르기', '도면을 클릭클릭 (지시선을 켰으면 가리킬 곳 → 번호 자리 순서)', 'Esc 또는 창의 [멈춤]으로 끝'], tip: '찍는 도중에 색을 바꾸면 다음 번호부터 바로 그 색으로 찍혀요. 번호를 더블클릭하면 고칠 수 있어요.', key: 'F5',
  fn: async (app) => {
    UI.openBN(app);
    UI.bnRunning(true);
    app.begin('번호 풍선');
    try {
      for (;;) {
        const cfg = app.settings.bn;
        let tip = null;
        if (cfg.leader) {
          tip = await pickPt(app, `${cfg.next}번 화살표 끝 (가리킬 곳) 클릭 [끝: Enter/Esc]:`);
          if (!tip || typeof tip === 'string') break;
        }
        const c = await pickPt(app, `${cfg.next}번 놓을 위치 클릭 [설정은 창에서 / 끝: Enter/Esc]:`, { base: tip || undefined, preview: (p) => bnPreview(app, p, tip) });
        if (!c || typeof c === 'string') break;
        const ents = Make.balloon(app, c, cfg.next, cfg, tip);
        ents.forEach((e) => app.add(e));
        cfg.next = (parseInt(cfg.next, 10) || 0) + 1;
        UI.bnRefresh(app); app.saveSettings();
        app.viewer.redraw();
      }
    } finally {
      UI.bnRunning(false);
      app.commit();
    }
  } });
const bnPreview = (app, p, tip) => {
  const cfg = app.settings.bn; const col = cfg.color === 7 ? (app.viewer.dark ? '#fff' : '#000') : ACI[cfg.color];
  const out = [];
  const dia = +cfg.dia || 10;
  if (cfg.shape === 'circle') out.push({ circle: [p, dia / 2], color: col });
  else if (cfg.shape === 'square') out.push({ poly: [[p[0] - dia / 2, p[1] - dia / 2], [p[0] + dia / 2, p[1] - dia / 2], [p[0] + dia / 2, p[1] + dia / 2], [p[0] - dia / 2, p[1] + dia / 2]], closed: true, color: col });
  out.push({ text: { p, h: +cfg.txt || 5, str: String(cfg.next) }, color: col });
  if (tip) out.push({ seg: [tip, p], color: col });
  return out;
};
Cmds.add({ name: 'BR', alias: ['RENUM'], cat: '번호·글자', title: '번호 다시 매기기', desc: '중간 번호를 지웠을 때 빈 번호 없이 다시 매기거나, 클릭한 순서대로 번호를 새로 매겨요.', steps: ['BR 입력 후 Enter', 'F (빈 번호 채우기) 또는 C (클릭 순서대로) 고르기', 'C 는 시작 번호 넣고 풍선을 순서대로 클릭, Enter 로 끝'], tip: '번호 풍선 창의 [번호 다시 매기기] 버튼은 F 와 같아요.',
  fn: async (app) => {
    const r = await app.getText('다시 매기는 방법 [빈 번호 채우기(F)/클릭 순서(C)] <F>:', { keywords: [KW('F', '빈 번호 채우기'), KW('C', '클릭 순서')] });
    if (r === 'C') {
      let n = await app.getNumber('시작 번호', 1);
      app.begin('번호 다시 매기기');
      for (;;) {
        const e = await app.getEnt(`${n}번으로 바꿀 풍선 클릭 (끝: Enter):`, { filter: Make.isBalloon });
        if (!e) break;
        Make.setBalloonNum(app, e, n); n++; app.viewer.redraw();
      }
      app.commit();
      app.settings.bn.next = n; UI.bnRefresh(app);
      return;
    }
    Renum.fill(app);
  } });
const Renum = {
  fill(app) {
    const list = app.doc.ents.filter(Make.isBalloon);
    if (!list.length) { app.log('도면에 번호 풍선이 없어요'); return; }
    const withN = list.map((e, i) => ({ e, n: parseInt(Make.balloonNum(e), 10), i })).sort((a, b) => (isFinite(a.n) ? a.n : 1e9) - (isFinite(b.n) ? b.n : 1e9) || a.i - b.i);
    app.begin('번호 다시 매기기');
    const start = Math.max(1, Math.min(...withN.map((x) => (isFinite(x.n) ? x.n : 1))));
    let k = start;
    for (const x of withN) { if (String(k) !== Make.balloonNum(x.e)) Make.setBalloonNum(app, x.e, k); k++; }
    app.commit();
    app.settings.bn.next = k; UI.bnRefresh(app); app.saveSettings();
    app.log(`번호를 ${start}~${k - 1} 으로 다시 매겼어요`);
  },
};
window.Renum = Renum;

// ===== 파일·인쇄 =====
Cmds.add({ name: 'OPEN', cat: '파일·인쇄', title: '열기', desc: 'DWG·DXF 도면을 열어요.', steps: ['Ctrl+O', '파일 고르기 → 새 탭으로 열려요'], tip: '파일을 창에 끌어다 놓아도 열려요.', key: 'Ctrl+O', instant: true, fn: (app) => app.openDialog() });
Cmds.add({ name: 'RECENT', cat: '파일·인쇄', title: '최근에 연 도면', desc: '최근에 연 도면 목록을 보여줘요. 누르면 바로 열려요 (이미 열린 도면은 그 탭으로 이동).', steps: ['툴바 [열기] 옆 ▾ (또는 Ctrl+Shift+O, 파일 → 최근 파일)', '목록에서 도면 클릭'], tip: '처음 켰을 때 첫 화면에도 최근 목록이 나와요. ☆ 누르면 맨 위에 고정, ✕ 는 목록에서만 빼요(파일은 그대로).', key: 'Ctrl+Shift+O', instant: true, noRepeat: true, fn: () => UI.toggleRecentPop() });
Cmds.add({ name: 'NEWTAB', cat: '파일·인쇄', title: '새 탭으로 열기', desc: '다른 도면을 새 탭으로 열어요. 위 탭을 눌러 도면 사이를 왔다 갔다 해요.', steps: ['Ctrl+N (또는 Ctrl+O, 탭 줄의 +)', '도면 고르기 → 새 탭으로 열림', 'Ctrl+Tab 다음 탭, Ctrl+Shift+Tab 앞 탭, Ctrl+W 탭 닫기'], tip: '탭끼리 Ctrl+C / Ctrl+V 로 복사·붙여넣기 돼요. 탭을 휠로 누르면 닫혀요.', key: 'Ctrl+N', instant: true, fn: (app) => app.openDialog() });
Cmds.add({ name: 'COPYIMG', alias: ['CI'], cat: '파일·인쇄', title: '그림으로 복사 (카톡용)', desc: '고른 범위를 크고 선명한 그림으로 복사해요. 카톡·메신저·워드에 Ctrl+V 로 바로 붙여넣어요.', steps: ['Ctrl+Shift+C (또는 CI)', '복사할 범위의 두 구석 클릭 — Enter 만 누르면 지금 화면 그대로, A 는 도면 전체', '카톡 대화창에서 Ctrl+V'], tip: '화면을 찍는 게 아니라 크게 다시 그려서, 확대해도 글씨가 안 깨져요. 배경·크기·흑백은 파일 → 그림 복사 설정. 카톡에서 사진 화질을 "원본"으로 해두면 더 선명해요.', key: 'Ctrl+Shift+C',
  fn: async (app) => {
    const rect = await pickImgRect(app, '복사할'); if (!rect) return;
    await UI.copyImage(rect);
  } });
Cmds.add({ name: 'SAVEIMG', alias: ['PNG'], cat: '파일·인쇄', title: '그림으로 저장 (PNG)', desc: '고른 범위를 크고 선명한 PNG 그림 파일로 저장해요. 메일 첨부·보고서·한글/워드에 넣을 때 좋아요.', steps: ['파일 → 그림으로 저장 (또는 PNG 입력)', '저장할 범위의 두 구석 클릭 — Enter 는 지금 화면, A 는 도면 전체', '저장할 곳과 이름 정하기'], tip: '배경·크기·흑백·선 굵기는 그림 복사와 같은 설정(파일 → 그림 복사·저장 설정)을 써요.', key: '없음',
  fn: async (app) => {
    const rect = await pickImgRect(app, '저장할'); if (!rect) return;
    await UI.saveImage(rect);
  } });
const pickImgRect = async (app, what) => {
    const r = await app.getPoint(what + ' 범위 첫 구석 클릭 [지금 화면(Enter)/도면 전체(A)]:', { keywords: [KW('A', '도면 전체')], noSnap: true });
    let rect;
    if (r === null) rect = app.viewer.viewRect();
    else if (r === 'A') rect = app.viewer.extents();
    else {
      const b = await app.getPoint('반대 구석 클릭:', { base: r, noSnap: true, rubber: false, preview: (p) => [{ poly: [r, [p[0], r[1]], p, [r[0], p[1]]], closed: true, dash: true, color: '#3ddc84' }] });
      if (!b || typeof b === 'string') return;
      rect = [Math.min(r[0], b[0]), Math.min(r[1], b[1]), Math.max(r[0], b[0]), Math.max(r[1], b[1])];
      if (rect[2] - rect[0] < 1e-9 || rect[3] - rect[1] < 1e-9) { app.log('범위가 너무 작아요', 'err'); return null; }
    }
    return rect || null;
};
Cmds.add({ name: 'CLOSETAB', cat: '파일·인쇄', title: '탭 닫기', desc: '지금 보고 있는 도면 탭을 닫아요. 바뀐 게 있으면 저장할지 물어봐요.', steps: ['Ctrl+W (또는 탭의 ✕)'], tip: '', key: 'Ctrl+W', instant: true, fn: (app) => app.closeTab() });
Cmds.add({ name: 'NEWWIN', cat: '파일·인쇄', title: '새 창', desc: 'DWG 뷰어 창을 하나 더 따로 열어요 (모니터 두 대에 띄울 때).', steps: ['파일 → 새 창'], tip: '보통은 탭이 편해요.', key: '없음', instant: true, fn: () => Bridge.call('goNewWindow', '') });
Cmds.add({ name: 'SAVE', alias: ['QSAVE'], cat: '파일·인쇄', title: '저장 (DXF)', desc: '원본은 그대로 두고 새 이름 DXF로 저장해요.', steps: ['Ctrl+S', '이름 확인 (원본이름_치수.dxf)', '저장'], tip: '오토캐드에서 열어 DWG로 다시 저장할 수 있어요. 한 번 저장한 뒤 Ctrl+S 는 같은 파일에 덮어써요.', key: 'Ctrl+S', instant: true, fn: (app) => app.save(false) });
Cmds.add({ name: 'SAVEAS', cat: '파일·인쇄', title: '다른 이름으로 저장', desc: '새 이름으로 DXF 저장해요.', steps: ['Ctrl+Shift+S'], tip: '', key: 'Ctrl+Shift+S', instant: true, fn: (app) => app.save(true) });
Cmds.add({ name: 'PRINT', alias: ['PLOT'], cat: '파일·인쇄', title: '인쇄 · PDF', desc: '전체 또는 창으로 고른 범위를 인쇄하거나 PDF로 저장해요.', steps: ['Ctrl+P', '용지(A4·A3)·방향·축척 고르기', '흑백 / 색 그대로 고르기', '미리보기 확인 후 [인쇄 / PDF 저장]'], tip: '"용지에 맞추기"를 켜면 크기 걱정 없어요.', key: 'Ctrl+P', instant: true, fn: (app) => UI.openPrint(app) });
Cmds.add({ name: 'HELP', cat: '파일·인쇄', title: '명령어 도움말', desc: '명령어마다 하는 일과 쓰는 방법을 보여줘요.', steps: ['F1'], tip: '도움말 창에서 [이 명령 바로 실행]을 눌러도 돼요.', key: 'F1', instant: true, fn: (app) => UI.openHelp(app) });
// 내부 전환
Cmds.add({ name: 'T_OSNAP', hidden: true, instant: true, fn: (app) => app.toggle('osnap') });
Cmds.add({ name: 'T_ORTHO', hidden: true, instant: true, fn: (app) => app.toggle('ortho') });
Cmds.add({ name: 'T_OTRACK', hidden: true, instant: true, fn: (app) => app.toggle('otrack') });
Cmds.add({ name: 'T_HIST', hidden: true, instant: true, fn: () => { const h = $('cmdHist'); h.style.height = h.style.height === '220px' ? '58px' : '220px'; h.scrollTop = h.scrollHeight; setTimeout(() => window.app.viewer.resize(), 0); } });
Cmds.add({ name: 'COLOR', alias: ['COL'], cat: '편집', title: '객체 색 바꾸기', desc: '고른 객체의 색을 바꿔요.', steps: ['고르고 COL 입력 후 Enter (또는 오른쪽 [색 바꾸기…])', '색 고르기'], tip: '"레이어 따라감"을 고르면 레이어 색으로 돌아가요.',
  fn: async (app) => {
    const list = await app.getSel(); if (!list.length) return;
    const c = await UI.pickColor(null, list[0].color);
    if (c === null) return;
    app.begin('색 바꾸기'); for (const e of list) { app.mod(e); DXF.setColor(e, c); app.viewer.invalidate(e); } app.commit();
  } });

Cmds.add({ name: 'COLORPAINT', alias: ['CP'], cat: '편집', title: '색 칠하기', desc: '지금 색으로, 클릭하는 객체마다 바로 색을 넣어요. 끌어서 여러 개도 한 번에 돼요.', steps: ['CP 입력 (또는 도구줄 [색 칠하기])', '선·글자·치수 등을 클릭하면 바로 그 색으로 바뀜 (끌어서 상자 선택도 돼요)', '하는 중에 Alt+숫자나 빠른 색 네모로 색 바꾸기', 'Enter 또는 Esc 로 끝'], tip: '미리 골라두고 칠하려면 고른 다음 Alt+숫자 (또는 F6) 만 누르면 돼요.',
  fn: async (app) => {
    app.clearSel();
    const nm = () => { const c = app.settings.quickColor || 1; return c === 256 ? '레이어 따라감' : colorName(c); };
    for (;;) {
      const list = await app.getSel(`색 칠할 객체 클릭 (지금 색: ${nm()} · Alt+숫자로 바꾸기 · 끝: Enter)`, { noPre: true, instant: true });
      if (!list || !list.length) break;
      const c = app.settings.quickColor || 1;
      app.begin('색 칠하기');
      for (const e of list) { app.mod(e); DXF.setColor(e, c); app.viewer.invalidate(e); }
      app.commit();
      app.sel.clear(); app.viewer.redraw();
    }
  } });

// ----- 간격 띄우기 계산 -----
const Offset = {
  side(app, e, p) {
    const r = e.raw;
    if (e.type === 'LINE' || e.type === 'XLINE') { const a = DXF.pt(r, 10); const d = e.type === 'LINE' ? G.sub(DXF.pt(r, 11), a) : DXF.pt(r, 11); return G.cross(d, G.sub(p, a)) >= 0 ? 1 : -1; }
    if (e.type === 'CIRCLE' || e.type === 'ARC') return G.dist(p, DXF.pt(r, 10)) > DXF.getNum(r, 40, 0) ? 1 : -1;
    return 1;
  },
  make(app, e, d, p) {
    const r = e.raw, doc = app.doc;
    const color = DXF.get(r, 62) !== undefined ? e.color : undefined;
    const cl = (n) => { const lt = DXF.get(r, 6); if (lt) DXF.set(n.raw, 6, lt, 8); return DXF.parseEnt(n); };
    if (e.type === 'LINE') {
      const a = DXF.pt(r, 10), b = DXF.pt(r, 11); const n = G.perp(G.unit(G.sub(b, a))); const s = Offset.side(app, e, p) * d;
      return cl(DXF.mkLine(doc, G.add(a, G.mul(n, s)), G.add(b, G.mul(n, s)), e.layer, color));
    }
    if (e.type === 'XLINE') { const a = DXF.pt(r, 10), dir = DXF.pt(r, 11); const n = G.perp(G.unit(dir)); return cl(DXF.mkXline(doc, G.add(a, G.mul(n, Offset.side(app, e, p) * d)), dir, e.layer, color)); }
    if (e.type === 'CIRCLE' || e.type === 'ARC') {
      const c = DXF.pt(r, 10), rad = DXF.getNum(r, 40, 0) + Offset.side(app, e, p) * d;
      if (rad <= 1e-9) return null;
      return cl(e.type === 'CIRCLE' ? DXF.mkCircle(doc, c, rad, e.layer, color) : DXF.mkArc(doc, c, rad, DXF.getNum(r, 50, 0), DXF.getNum(r, 51, 0), e.layer, color));
    }
    if (e.type === 'LWPOLYLINE') {
      const q = app.viewer.prims(e)[0]; const pts = q.pts, bul = q.bul, closed = q.closed, N = pts.length;
      if (N < 2) return null;
      // 클릭한 쪽: 가장 가까운 구간 기준
      let bi = 0, bd = Infinity;
      for (let i = 0; i < (closed ? N : N - 1); i++) { const dd = G.segDist(p, pts[i], pts[(i + 1) % N]); if (dd < bd) { bd = dd; bi = i; } }
      const s = G.cross(G.sub(pts[(bi + 1) % N], pts[bi]), G.sub(p, pts[bi])) >= 0 ? 1 : -1;
      const segs = [];
      for (let i = 0; i < (closed ? N : N - 1); i++) {
        const a = pts[i], b = pts[(i + 1) % N];
        if (bul[i]) {
          const arc = G.bulgeArc(a, b, bul[i]);
          const ccw = bul[i] > 0;
          // 왼쪽(+)으로 띄우면 반시계 호는 안쪽(반지름 감소)
          const dr = (ccw ? -1 : 1) * s * d;
          const nr = arc.r + dr; if (nr <= 1e-9) return null;
          const A = G.add(arc.c, G.mul(G.unit(G.sub(a, arc.c)), nr)), B = G.add(arc.c, G.mul(G.unit(G.sub(b, arc.c)), nr));
          segs.push({ a: A, b: B, bul: bul[i], arc: true });
        } else {
          const n = G.perp(G.unit(G.sub(b, a)));
          segs.push({ a: G.add(a, G.mul(n, s * d)), b: G.add(b, G.mul(n, s * d)), bul: 0 });
        }
      }
      const outP = [], outB = [];
      for (let i = 0; i < segs.length; i++) {
        const cur = segs[i];
        let start = cur.a;
        const prev = i > 0 ? segs[i - 1] : closed ? segs[segs.length - 1] : null;
        if (prev && !prev.arc && !cur.arc) { const x = G.lineLine(prev.a, prev.b, cur.a, cur.b, false); if (x) start = x; }
        else if (prev) start = G.mid(prev.b, cur.a);
        outP.push(start); outB.push(cur.bul);
      }
      if (!closed) { outP.push(segs[segs.length - 1].b); outB.push(0); }
      const n = DXF.mkLwpoly(doc, outP, outB, closed, e.layer, color);
      return cl(n);
    }
    return null;
  },
  preview(app, e, d, p) {
    const n = Offset.make(app, e, d, p); if (!n) return null;
    // 미리보기용 임시 객체 (문서에 안 넣음)
    return [{ ents: [n], color: '#9fd0ff' }];
  },
};

// ----- 클립보드 -----
const Clip = {
  copy(app, list) {
    const doc = app.doc;
    const blocks = {};
    const need = (name) => {
      if (!name) return; const up = name.toUpperCase(); if (blocks[up]) return;
      const b = doc.blocks.get(up); if (!b) return;
      blocks[up] = { name: b.name, base: b.base, ents: b.ents.map((e) => ({ raw: e.raw, kids: e.kids && e.kids.map((k) => k.raw), seqend: e.seqend })) };
      for (const e of b.ents) if (e.type === 'INSERT' || e.type === 'DIMENSION') need(DXF.get(e.raw, 2));
    };
    let bb = null;
    for (const e of list) {
      if (e.type === 'INSERT' || e.type === 'DIMENSION') need(DXF.get(e.raw, 2));
      const b = app.viewer.bbox(e); if (b) bb = bb ? [Math.min(bb[0], b[0]), Math.min(bb[1], b[1]), Math.max(bb[2], b[2]), Math.max(bb[3], b[3])] : b.slice();
    }
    const layers = {};
    for (const e of list) { const L = app.viewer.layer(e.layer); layers[L.name] = L.color; }
    const data = { v: 1, base: bb ? [bb[0], bb[1]] : [0, 0], ents: list.map((e) => ({ raw: e.raw, kids: e.kids && e.kids.map((k) => k.raw), seqend: e.seqend })), blocks, layers };
    const json = JSON.stringify(data);
    app.clipInternal = json;
    Bridge.call('goClipSet', 'DWGVIEWER-CLIP:' + json);
  },
  async paste(app) {
    let txt = await Bridge.call('goClipGet');
    let json = null;
    if (txt && txt.startsWith('DWGVIEWER-CLIP:')) json = txt.slice(15);
    else json = app.clipInternal;
    if (!json) { app.log('붙여넣을 게 없어요 (먼저 Ctrl+C)', 'err'); return; }
    const data = JSON.parse(json);
    const doc = app.doc;
    // 임시 객체 만들기 (미리보기용)
    const temp = data.ents.map((x) => DXF.parseEnt({ type: x.raw[0][1], raw: DXF.cloneRaw(x.raw), kids: x.kids ? x.kids.map((k) => ({ type: k[0][1], raw: DXF.cloneRaw(k) })) : null, seqend: x.seqend ? DXF.cloneRaw(x.seqend) : null }));
    const base = data.base;
    // 블록 먼저 맞추기
    app.begin('붙여넣기');
    const rename = {};
    const ensureBlock = (up) => {
      if (rename[up] !== undefined) return rename[up];
      const src = data.blocks[up]; if (!src) { rename[up] = up; return up; }
      const anon = src.name.startsWith('*');
      if (!anon && doc.blocks.has(up)) { rename[up] = src.name; return src.name; }
      const nm = anon ? DXF.anonName(doc, src.name.slice(0, 2).toUpperCase() === '*D' ? '*D' : '*U') : src.name;
      rename[up] = nm;
      const nb = DXF.newBlock(doc, nm, anon);
      nb.base = src.base; DXF.setPt(nb.head, 10, src.base);
      for (const x of src.ents) {
        const e = { type: x.raw[0][1], raw: DXF.cloneRaw(x.raw), kids: x.kids ? x.kids.map((k) => ({ type: k[0][1], raw: DXF.cloneRaw(k) })) : null, seqend: x.seqend ? DXF.cloneRaw(x.seqend) : null };
        Clip.fixRefs(app, e, ensureBlock);
        const c = DXF.cloneEnt(doc, Object.assign(e, { type: e.type === 'DIMENSION' ? 'DIMENSION_' : e.type }), nb.brHandle);
        c.type = x.raw[0][1]; DXF.parseEnt(c);
        nb.ents.push(c);
      }
      return nm;
    };
    for (const up of Object.keys(data.blocks)) ensureBlock(up);
    for (const [name, color] of Object.entries(data.layers || {})) DXF.ensureLayer(doc, name, color);
    app.viewer.loadTables();
    for (const t of temp) { Clip.fixRefs(app, t, ensureBlock); DXF.parseEnt(t); app.viewer.invalidate(t); }
    let p;
    try {
      p = await app.getPoint('붙여넣을 위치 지정:', { preview: (q) => [{ ents: temp, M: DXF.Xf.move(q[0] - base[0], q[1] - base[1]) }] });
    } catch (e) { app.commit(); throw e; }
    if (!p) { app.commit(); return; }
    const M = DXF.Xf.move(p[0] - base[0], p[1] - base[1]);
    const made = [];
    for (const t of temp) {
      const c = DXF.cloneEnt(doc, Object.assign(t, { type: t.type === 'DIMENSION' ? 'DIMENSION_' : t.type }));
      c.type = t.raw[0][1]; t.type = c.type; DXF.parseEnt(c);
      DXF.transform(doc, c, M, Cmds.measure(app));
      app.add(c); made.push(c);
    }
    app.commit();
    app.setSel(made);
    app.log(made.length + '개 붙여넣었어요');
  },
  fixRefs(app, e, ensureBlock) {
    const doc = app.doc; const r = e.raw;
    if (e.type === 'INSERT' || e.type === 'DIMENSION') { const n = DXF.get(r, 2); if (n) DXF.set(r, 2, ensureBlock(n.toUpperCase())); }
    const lt = DXF.get(r, 6); if (lt && !['BYLAYER', 'BYBLOCK', 'CONTINUOUS'].includes(lt.toUpperCase()) && !DXF.tableEntry(doc, 'LTYPE', lt)) DXF.del(r, 6);
    const st = DXF.get(r, 7); if (st && !DXF.tableEntry(doc, 'STYLE', st)) DXF.del(r, 7);
    if (e.type === 'DIMENSION') { const ds = DXF.get(r, 3); if (ds && !DXF.tableEntry(doc, 'DIMSTYLE', ds)) DXF.set(r, 3, DXF.dimStyleName(doc)); }
    // 다른 도면의 핸들 참조 지우기 (340 등)
    for (let i = r.length - 1; i >= 0; i--) if (r[i][0] === 340 || r[i][0] === 347 || r[i][0] === 348 || r[i][0] === 390) r.splice(i, 1);
  },
};
window.Clip = Clip;
