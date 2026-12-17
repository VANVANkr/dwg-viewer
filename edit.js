// ===== 고치기 명령 (v2.8): 자르기·연장·모깎기·모따기·잇기·끊기·늘이기·배열·길이 / 호·타원·해치 / 면적·좌표·연속치수·지시선 =====
'use strict';
(() => {
const TAU = Math.PI * 2;
const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;
const KW = (key, label) => ({ key, label });
const pickPt = (app, p, o) => app.getPoint(p, o);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const kOf = (app) => app.dimK(app.mouse && app.mouse.w);
const kTxt = (k) => (Math.abs(k - 1) > 1e-9 ? ` (치수 숫자 기준, 축척 ×${fmtK(k)})` : '');
const RED = '#ff5a5a', GREEN = '#3fd16b', BLUE = '#59a8ff';

// ---------- 조각(선·호) ----------
const Pc = {
  fromBulge(a, b, bul) {
    if (!bul || Math.abs(bul) < 1e-12) return { t: 'L', a, b };
    const arc = G.bulgeArc(a, b, bul);
    return { t: 'A', c: arc.c, r: arc.r, s: G.ang(arc.c, a), sw: 4 * Math.atan(bul) };
  },
  pt: (q, u) => (q.t === 'L' ? [q.a[0] + (q.b[0] - q.a[0]) * u, q.a[1] + (q.b[1] - q.a[1]) * u] : G.polar(q.c, q.s + q.sw * u, q.r)),
  start: (q) => Pc.pt(q, 0),
  end: (q) => Pc.pt(q, 1),
  len: (q) => (q.t === 'L' ? G.dist(q.a, q.b) : q.r * Math.abs(q.sw)),
  dir(q, u) { if (q.t === 'L') return G.unit(G.sub(q.b, q.a)); const th = q.s + q.sw * u, sg = q.sw >= 0 ? 1 : -1; return [-Math.sin(th) * sg, Math.cos(th) * sg]; },
  // 점 → 조각 위치 (선은 무한, 호는 0 ~ 2π/|sw|)
  uOf(q, p) {
    if (q.t === 'L') { const d = G.sub(q.b, q.a); const L = G.dot(d, d); return L ? G.dot(G.sub(p, q.a), d) / L : 0; }
    const a = G.ang(q.c, p); const d = q.sw >= 0 ? G.normA(a - q.s) : G.normA(q.s - a);
    let u = d / Math.abs(q.sw);
    if ((TAU - d) * q.r < 1e-9) u = 0;
    return u;
  },
  sub: (q, u0, u1) => (q.t === 'L' ? { t: 'L', a: Pc.pt(q, u0), b: Pc.pt(q, u1) } : { t: 'A', c: q.c, r: q.r, s: q.s + q.sw * u0, sw: q.sw * (u1 - u0) }),
  rev: (q) => (q.t === 'L' ? { t: 'L', a: q.b, b: q.a } : { t: 'A', c: q.c, r: q.r, s: q.s + q.sw, sw: -q.sw }),
  bulge: (q) => (q.t === 'L' ? 0 : Math.tan(q.sw / 4)),
  pts(q) { if (q.t === 'L') return [q.a, q.b]; return tessArc(q.c, q.r, q.s, q.s + q.sw, q.sw < 0); },
};

// ---------- 경로 (객체 하나 = 조각 목록) ----------
const Path = {
  ok: (e) => ['LINE', 'ARC', 'CIRCLE', 'LWPOLYLINE'].includes(e.type) || (e.type === 'POLYLINE' && !(DXF.int(DXF.get(e.raw, 70, '0')) & 80)),
  of(app, e) {
    const r = e.raw;
    if (e.type === 'LINE') return { closed: false, pcs: [{ t: 'L', a: DXF.pt(r, 10), b: DXF.pt(r, 11) }] };
    if (e.type === 'ARC') { const a0 = DXF.getNum(r, 50, 0) * D2R, a1 = DXF.getNum(r, 51, 0) * D2R; let sw = G.normA(a1 - a0); if (sw < 1e-12) sw = TAU; return { closed: false, pcs: [{ t: 'A', c: DXF.pt(r, 10), r: DXF.getNum(r, 40, 0), s: a0, sw }] }; }
    if (e.type === 'CIRCLE') return { closed: true, pcs: [{ t: 'A', c: DXF.pt(r, 10), r: DXF.getNum(r, 40, 0), s: 0, sw: TAU }] };
    if (Path.ok(e)) {
      const q = app.viewer.prims(e)[0]; if (!q || !q.pts || q.pts.length < 2) return null;
      let pts = q.pts.slice(), bul = (q.bul || []).slice(); let closed = !!q.closed;
      if (pts.length > 2 && G.dist(pts[0], pts[pts.length - 1]) < 1e-9) { pts.pop(); bul.pop(); closed = true; }
      const N = pts.length; const pcs = [];
      for (let i = 0; i < (closed ? N : N - 1); i++) { const a = pts[i], b = pts[(i + 1) % N]; if (G.dist(a, b) < 1e-12) continue; pcs.push(Pc.fromBulge(a, b, bul[i] || 0)); }
      if (!pcs.length) return null;
      return { closed, pcs, poly: true };
    }
    return null;
  },
  at(P, s) { const n = P.pcs.length; const i = clamp(Math.floor(s), 0, n - 1); return Pc.pt(P.pcs[i], s - i); },
  nearest(P, p) {
    let best = { s: 0, d: Infinity };
    P.pcs.forEach((q, i) => {
      let u = Pc.uOf(q, p);
      if (q.t === 'A' && u > 1) u = G.dist(p, Pc.start(q)) < G.dist(p, Pc.end(q)) ? 0 : 1;
      u = clamp(u, 0, 1);
      const d = G.dist(p, Pc.pt(q, u));
      if (d < best.d) best = { s: i + u, d };
    });
    return best;
  },
  sub(P, s0, s1) {
    const n = P.pcs.length; const out = [];
    if (P.closed && s1 < s0 - 1e-12) s1 += n;
    for (let k = Math.floor(s0); k < s1 - 1e-12; k++) {
      const u0 = Math.max(s0 - k, 0), u1 = Math.min(s1 - k, 1);
      if (u1 - u0 > 1e-12) out.push(Pc.sub(P.pcs[((k % n) + n) % n], u0, u1));
    }
    return out.filter((q) => Pc.len(q) > 1e-10);
  },
  len: (pcs) => pcs.reduce((s, q) => s + Pc.len(q), 0),
  pts(pcs) { const out = []; for (const q of pcs) { const p = Pc.pts(q); if (out.length) p.shift(); out.push(...p); } return out; },
};

// ---------- 주변 객체의 선·호 (경계) ----------
const boxOverlap = (a, b) => !(a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3]);
const Geo = {
  near(app, box, exclude, test) {
    const v = app.viewer; const segs = [], arcs = [];
    for (const e of app.doc.ents) {
      if (e.paper || !v.visible(e) || (exclude && exclude.has(e))) continue;
      if (e.type === 'TEXT' || e.type === 'MTEXT' || e.type === 'ATTDEF') continue;
      const bb = v.bbox(e);
      if (e.type !== 'XLINE' && e.type !== 'RAY') {
        if (!bb) continue;
        if (box && !boxOverlap(bb, box)) continue;
        if (test && !test(bb)) continue;
      }
      const g = v.snapGeo(e);
      for (const s of g.segs) segs.push(s);
      for (const a of g.arcs) arcs.push(a);
      if (segs.length > 60000) break;
    }
    return { segs, arcs };
  },
  onArc: (a, p) => a.full || G.inArc(G.ang(a.c, p), a.a0, a.a1),
  // 조각과 경계가 만나는 곳 (조각 쪽은 늘린 선/원 전체, 경계 쪽은 실제 범위)
  hits(q, g) {
    const out = [];
    if (q.t === 'L') {
      const a = q.a, d = G.sub(q.b, q.a); const A = G.dot(d, d); if (!A) return out;
      for (const [c, e] of g.segs) {
        const s = G.sub(e, c); const den = G.cross(d, s); if (Math.abs(den) < 1e-14 * Math.sqrt(A * G.dot(s, s))) continue;
        const ca = G.sub(c, a); const t = G.cross(ca, s) / den, w = G.cross(ca, d) / den;
        if (w >= -1e-9 && w <= 1 + 1e-9) out.push({ u: t, p: [a[0] + d[0] * t, a[1] + d[1] * t] });
      }
      for (const arc of g.arcs) {
        const f = G.sub(a, arc.c); const B = 2 * G.dot(f, d), C = G.dot(f, f) - arc.r * arc.r;
        let disc = B * B - 4 * A * C; if (disc < 0) continue; disc = Math.sqrt(disc);
        for (const t of disc < 1e-12 ? [-B / (2 * A)] : [(-B - disc) / (2 * A), (-B + disc) / (2 * A)]) { const p = [a[0] + d[0] * t, a[1] + d[1] * t]; if (Geo.onArc(arc, p)) out.push({ u: t, p }); }
      }
    } else {
      for (const [c, e] of g.segs) for (const p of G.lineCircle(c, e, q.c, q.r)) out.push({ u: Pc.uOf(q, p), p });
      for (const arc of g.arcs) {
        if (G.dist(arc.c, q.c) < 1e-9 && Math.abs(arc.r - q.r) < 1e-9) continue;
        for (const p of G.circleCircle(q.c, q.r, arc.c, arc.r)) if (Geo.onArc(arc, p)) out.push({ u: Pc.uOf(q, p), p });
      }
    }
    return out;
  },
};

// ---------- 객체 다시 쓰기 ----------
const W = {
  setPt(raw, code, p) { DXF.set(raw, code, DXF.fmt(p[0])); DXF.set(raw, code + 10, DXF.fmt(p[1]), code); },
  copyProps(src, dst) {
    DXF.setLayer(dst, src.layer || DXF.get(src.raw, 8, '0'));
    for (const c of [62, 420, 6, 48, 370]) { const v = DXF.get(src.raw, c); if (v !== undefined) DXF.set(dst.raw, c, v, 8); }
    DXF.parseEnt(dst);
    return dst;
  },
  arcDeg(q) { const a0 = q.sw >= 0 ? q.s : q.s + q.sw; const a1 = q.sw >= 0 ? q.s + q.sw : q.s; return [G.normA(a0) * R2D, G.normA(a1) * R2D]; },
  polyData(pcs, closed) {
    const pts = pcs.map(Pc.start), bul = pcs.map(Pc.bulge);
    if (!closed) { pts.push(Pc.end(pcs[pcs.length - 1])); bul.push(0); }
    return { pts, bul };
  },
  setLw(e, pts, bul, closed) {
    const raw = e.raw;
    const i90 = DXF.idx(raw, 90);
    let pos = -1;
    for (let i = raw.length - 1; i > i90; i--) if ([10, 20, 42, 40, 41, 91].includes(raw[i][0])) { raw.splice(i, 1); pos = i; }
    if (pos < 0) { const x = DXF.idx(raw, 210); pos = x >= 0 ? x : (DXF.idx(raw, 1001) >= 0 ? DXF.idx(raw, 1001) : raw.length); }
    const ins = [];
    pts.forEach((p, k) => { ins.push([10, DXF.fmt(p[0])], [20, DXF.fmt(p[1])]); if (bul[k]) ins.push([42, DXF.fmt(bul[k])]); });
    raw.splice(pos, 0, ...ins);
    DXF.set(raw, 90, String(pts.length));
    const fl = DXF.int(DXF.get(raw, 70, '0'));
    DXF.set(raw, 70, String((fl & ~1) | (closed ? 1 : 0)), 90);
    DXF.parseEnt(e);
  },
  kind(o) { if (o.pcs.length === 1 && o.pcs[0].t === 'L') return 'LINE'; if (o.pcs.length === 1 && o.pcs[0].t === 'A') return o.closed && Math.abs(Math.abs(o.pcs[0].sw) - TAU) < 1e-9 ? 'CIRCLE' : 'ARC'; return 'LWPOLYLINE'; },
  make(app, src, o) {
    const doc = app.doc, k = W.kind(o), q = o.pcs[0], L = src.layer;
    let n;
    if (k === 'LINE') n = DXF.mkLine(doc, q.a, q.b, L);
    else if (k === 'CIRCLE') n = DXF.mkCircle(doc, q.c, q.r, L);
    else if (k === 'ARC') { const [a0, a1] = W.arcDeg(q); n = DXF.mkArc(doc, q.c, q.r, a0, a1, L); }
    else { const d = W.polyData(o.pcs, o.closed); n = DXF.mkLwpoly(doc, d.pts, d.bul, o.closed, L); }
    return src ? W.copyProps(src, n) : n;
  },
  write(e, o) { // 같은 종류면 그 자리에서 고치기
    const k = W.kind(o), q = o.pcs[0], raw = e.raw;
    if (k !== e.type) return false;
    if (k === 'LINE') { W.setPt(raw, 10, q.a); W.setPt(raw, 11, q.b); }
    else if (k === 'ARC') { const [a0, a1] = W.arcDeg(q); W.setPt(raw, 10, q.c); DXF.set(raw, 40, DXF.fmt(q.r)); DXF.set(raw, 50, DXF.fmt(a0)); DXF.set(raw, 51, DXF.fmt(a1)); }
    else if (k === 'CIRCLE') { W.setPt(raw, 10, q.c); DXF.set(raw, 40, DXF.fmt(q.r)); }
    else { const d = W.polyData(o.pcs, o.closed); W.setLw(e, d.pts, d.bul, o.closed); }
    DXF.parseEnt(e);
    return true;
  },
  // 원래 객체를 결과 목록으로 바꾸기 (없으면 지움)
  replace(app, e, outs) {
    outs = outs.filter((o) => o.pcs.length);
    if (!outs.length) { app.del(e); return []; }
    const made = [];
    let used = false;
    for (const o of outs) {
      if (!used && W.kind(o) === e.type) { app.mod(e); W.write(e, o); app.viewer.invalidate(e); used = true; made.push(e); continue; }
      const n = W.make(app, e, o); app.add(n); made.push(n);
    }
    if (!used) app.del(e);
    return made;
  },
};

const prevPcs = (pcs, color, w) => (pcs && pcs.length ? [{ poly: Path.pts(pcs), color, dash: true, w: w || 3 }] : null);
const hitObj = (app, p, filter) => app.viewer.hitTest(p, 6 / app.viewer.scale, filter);

// ---------- 자르기 / 연장 ----------
const TE = {
  cache: null,
  docBox(app) {
    const ver = app.undoStack.length + ':' + app.redoStack.length;
    if (TE._db && TE._db.doc === app.doc && TE._db.ver === ver) return TE._db.b;
    let b = null; const v = app.viewer;
    for (const x of app.doc.ents) { if (x.paper || x.type === 'XLINE' || x.type === 'RAY') continue; const bb = v.bbox(x); if (!bb) continue; b = b ? [Math.min(b[0], bb[0]), Math.min(b[1], bb[1]), Math.max(b[2], bb[2]), Math.max(b[3], bb[3])] : bb.slice(); }
    TE._db = { doc: app.doc, ver, b }; return b;
  },
  hitsOf(app, e, P) {
    const ver = app.undoStack.length + ':' + app.redoStack.length;
    if (TE.cache && TE.cache.e === e && TE.cache.ver === ver) return TE.cache.list;
    const bb = app.viewer.bbox(e); const pad = 1e-6 * Math.max(1, Math.abs(bb[2] - bb[0]), Math.abs(bb[3] - bb[1]));
    const g = Geo.near(app, [bb[0] - pad, bb[1] - pad, bb[2] + pad, bb[3] + pad], new Set([e]));
    const n = P.pcs.length; const list = [];
    P.pcs.forEach((q, i) => {
      for (const h of Geo.hits(q, g)) if (h.u >= -1e-9 && h.u <= 1 + 1e-9) list.push(i + clamp(h.u, 0, 1));
    });
    list.sort((a, b) => a - b);
    const out = [];
    for (const s of list) { const v = P.closed ? s % n : s; if (!out.some((x) => Math.abs(x - v) < 1e-9 || (P.closed && Math.abs(Math.abs(x - v) - n) < 1e-9))) out.push(v); }
    out.sort((a, b) => a - b);
    TE.cache = { e, ver, list: out };
    return out;
  },
  trimPlan(app, e, p) {
    const P = Path.of(app, e); if (!P) return null;
    const hs = TE.hitsOf(app, e, P); const n = P.pcs.length;
    const sc = Path.nearest(P, p).s;
    if (!P.closed) {
      let lo = 0, hi = n;
      for (const s of hs) { if (s < sc - 1e-12 && s > lo) lo = s; if (s > sc + 1e-12 && s < hi) hi = s; }
      const keep = [];
      if (lo > 1e-9) keep.push({ pcs: Path.sub(P, 0, lo), closed: false });
      if (hi < n - 1e-9) keep.push({ pcs: Path.sub(P, hi, n), closed: false });
      return { e, keep, gone: Path.sub(P, lo, hi) };
    }
    if (hs.length === 0) return { e, keep: [], gone: P.pcs };
    if (hs.length === 1) {
      if (!P.poly) return { e, err: '한 곳만 만나서 자를 수 없어요' };
      return { e, err: '닫힌 폴리선은 두 곳 이상 만나야 잘려요' };
    }
    let lo = null, hi = null;
    for (const s of hs) { if (s < sc) lo = s; if (s > sc && hi === null) hi = s; }
    if (lo === null) lo = hs[hs.length - 1]; if (hi === null) hi = hs[0];
    return { e, keep: [{ pcs: Path.sub(P, hi, lo), closed: false }], gone: Path.sub(P, lo, hi) };
  },
  extendPlan(app, e, p) {
    const P = Path.of(app, e); if (!P) return null;
    if (P.closed) return { e, err: '닫힌 도형은 늘릴 끝이 없어요' };
    const n = P.pcs.length; const sc = Path.nearest(P, p).s;
    const atEnd = sc > n / 2;
    const idx = atEnd ? n - 1 : 0; const q = P.pcs[idx];
    const v = app.viewer;
    let best = null;
    if (q.t === 'L') {
      const from = atEnd ? q.b : q.a; const d = G.unit(atEnd ? G.sub(q.b, q.a) : G.sub(q.a, q.b));
      const bbD = TE.docBox(app);
      const far = G.add(from, G.mul(d, bbD ? 2 * Math.hypot(bbD[2] - bbD[0], bbD[3] - bbD[1]) + G.dist(from, [bbD[0], bbD[1]]) : 1e7));
      const g = Geo.near(app, null, new Set([e]), (bb) => G.segRect(from, far, bb));
      for (const h of Geo.hits(q, g)) {
        if (atEnd && h.u > 1 + 1e-9 && (!best || h.u < best.u)) best = h;
        if (!atEnd && h.u < -1e-9 && (!best || h.u > best.u)) best = h;
      }
      if (!best) return { e, err: '늘려서 닿을 선이 없어요' };
      const nq = atEnd ? { t: 'L', a: q.a, b: best.p } : { t: 'L', a: best.p, b: q.b };
      const pcs = P.pcs.slice(); pcs[idx] = nq;
      return { e, out: { pcs, closed: false }, add: [{ t: 'L', a: from, b: best.p }] };
    }
    const g = Geo.near(app, [q.c[0] - q.r, q.c[1] - q.r, q.c[0] + q.r, q.c[1] + q.r], new Set([e]));
    const sg = q.sw >= 0 ? 1 : -1; const endA = q.s + q.sw;
    let bt = Infinity;
    for (const h of Geo.hits(q, g)) {
      const a = G.ang(q.c, h.p);
      const t = atEnd ? (sg > 0 ? G.normA(a - endA) : G.normA(endA - a)) : (sg > 0 ? G.normA(q.s - a) : G.normA(a - q.s));
      if (t > 1e-9 && t < TAU - Math.abs(q.sw) - 1e-9 && t < bt) bt = t;
    }
    if (!isFinite(bt)) return { e, err: '늘려서 닿을 선이 없어요' };
    const nq = atEnd ? { t: 'A', c: q.c, r: q.r, s: q.s, sw: q.sw + sg * bt } : { t: 'A', c: q.c, r: q.r, s: q.s - sg * bt, sw: q.sw + sg * bt };
    const pcs = P.pcs.slice(); pcs[idx] = nq;
    const addPc = atEnd ? { t: 'A', c: q.c, r: q.r, s: endA, sw: sg * bt } : { t: 'A', c: q.c, r: q.r, s: q.s - sg * bt, sw: sg * bt };
    return { e, out: { pcs, closed: false }, add: [addPc] };
  },
  async run(app, mode) {
    app.clearSel(); TE.cache = null;
    const isTrim = (sh) => (mode === 'trim') !== !!sh;
    const filter = (x) => Path.ok(x);
    let count = 0;
    for (;;) {
      const r = await pickPt(app, (mode === 'trim' ? '자를 부분 클릭' : '늘릴 끝 쪽 클릭') + ' (Shift+클릭은 ' + (mode === 'trim' ? '연장' : '자르기') + ', 끝내려면 Enter) 또는 [되돌리기(U)]:', {
        pick: true, noSnap: true, keywords: [KW('U', '되돌리기')],
        preview: (q) => {
          const e = hitObj(app, q, filter); if (!e) return null;
          try {
            if (isTrim(app.shiftHeld)) { const pl = TE.trimPlan(app, e, q); return pl && !pl.err ? prevPcs(pl.gone, RED) : null; }
            const pl = TE.extendPlan(app, e, q); return pl && !pl.err ? prevPcs(pl.add, GREEN) : null;
          } catch (err) { return null; }
        } });
      if (!r) break;
      if (r === 'U') { if (count > 0) { app.undo(); count--; TE.cache = null; } else app.log('되돌릴 게 없어요', 'err'); continue; }
      const e = hitObj(app, r, filter);
      if (!e) { app.log('거기엔 선·호·원·폴리선이 없어요', 'err'); continue; }
      const trim = isTrim(app.lastShift);
      const pl = trim ? TE.trimPlan(app, e, r) : TE.extendPlan(app, e, r);
      if (!pl) { app.log('이 객체는 ' + (trim ? '자를' : '늘릴') + ' 수 없어요', 'err'); continue; }
      if (pl.err) { app.log(pl.err, 'err'); continue; }
      app.begin(trim ? '자르기' : '연장');
      if (trim) { W.replace(app, e, pl.keep); if (!pl.keep.length) app.log('경계가 없어서 객체를 통째로 지웠어요 (Ctrl+Z 로 되돌리기)'); }
      else W.replace(app, e, [pl.out]);
      app.commit(); count++; TE.cache = null;
    }
  },
};

// ---------- 모깎기 / 모따기 ----------
const FC = {
  // 고른 곳의 직선 구간
  segOf(app, pick) {
    const e = pick.e;
    if (e.type === 'LINE') return { e, a: DXF.pt(e.raw, 10), b: DXF.pt(e.raw, 11) };
    const P = Path.of(app, e); if (!P || !P.poly) return null;
    const s = Path.nearest(P, pick.p).s; const i = Math.min(Math.floor(s), P.pcs.length - 1);
    const q = P.pcs[i]; if (q.t !== 'L') return { err: '폴리선의 곡선 구간은 고를 수 없어요' };
    return { e, poly: P, i, a: q.a, b: q.b };
  },
  plan(app, A, B, opt) {
    const sa = FC.segOf(app, A), sb = FC.segOf(app, B);
    if (!sa || !sb) return { err: '선이나 폴리선의 곧은 변을 골라 주세요' };
    if (sa.err || sb.err) return { err: sa.err || sb.err };
    const cornerCase = sa.poly && sa.e === sb.e;
    if (sa.poly && !cornerCase) return { err: '폴리선은 같은 폴리선의 이웃한 두 변끼리만 돼요' };
    if (sb.poly && !cornerCase) return { err: '폴리선은 같은 폴리선의 이웃한 두 변끼리만 돼요' };
    if (!cornerCase && sa.e === sb.e) return { err: '서로 다른 두 선을 골라 주세요' };
    let X, keepA, keepB, k = null;
    if (cornerCase) {
      const P = sa.poly, n = P.pcs.length;
      let i = sa.i, j = sb.i;
      if ((i + 1) % n === j && (P.closed || i + 1 === j)) k = j;
      else if ((j + 1) % n === i && (P.closed || j + 1 === i)) { k = i; [i, j] = [j, i]; }
      else return { err: '폴리선의 이웃한 두 변을 골라 주세요' };
      X = P.pcs[i].b; keepA = P.pcs[i].a; keepB = P.pcs[j].b;
    } else {
      X = G.lineLine(sa.a, sa.b, sb.a, sb.b, false);
      if (!X) return { err: '두 선이 나란해서 만나지 않아요' };
      const side = (s, p) => { const d = G.sub(s.b, s.a); const L = G.dot(d, d) || 1; const tp = G.dot(G.sub(p, s.a), d) / L, tx = G.dot(G.sub(X, s.a), d) / L; return tp < tx ? s.a : s.b; };
      keepA = side(sa, A.p); keepB = side(sb, B.p);
    }
    const LA = G.dist(keepA, X), LB = G.dist(keepB, X);
    if (LA < 1e-12 || LB < 1e-12) return { err: '선이 너무 짧아요' };
    const u1 = G.unit(G.sub(keepA, X)), u2 = G.unit(G.sub(keepB, X));
    const cosT = clamp(G.dot(u1, u2), -1, 1); const th = Math.acos(cosT);
    let T1, T2, extra = null;
    if (opt.cham) {
      const d1 = opt.d1, d2 = opt.d2;
      if (d1 > LA + 1e-9 || d2 > LB + 1e-9) return { err: '모따기 거리가 선보다 길어요' };
      T1 = G.add(X, G.mul(u1, d1)); T2 = G.add(X, G.mul(u2, d2));
      if (G.dist(T1, T2) > 1e-9) extra = { t: 'L', a: T1, b: T2 };
    } else if (opt.r > 1e-12) {
      if (th < 1e-6 || th > Math.PI - 1e-6) return { err: '두 선이 일직선이라 둥글게 할 수 없어요' };
      const d = opt.r / Math.tan(th / 2);
      if (d > LA + 1e-9 || d > LB + 1e-9) return { err: '반지름이 너무 커요 (선이 모자라요)' };
      T1 = G.add(X, G.mul(u1, d)); T2 = G.add(X, G.mul(u2, d));
      const c = G.add(X, G.mul(G.unit(G.add(u1, u2)), opt.r / Math.sin(th / 2)));
      const a1 = G.ang(c, T1), a2 = G.ang(c, T2);
      const sw0 = G.normA(a2 - a1);
      extra = sw0 <= Math.PI ? { t: 'A', c, r: opt.r, s: a1, sw: sw0 } : { t: 'A', c, r: opt.r, s: a1, sw: sw0 - TAU };
    } else { T1 = X; T2 = X; }
    if (cornerCase) {
      const P = sa.poly; const pcs = P.pcs.slice(); const n = pcs.length;
      const i = (k - 1 + n) % n, j = k;
      const nA = { t: 'L', a: keepA, b: T1 }, nB = { t: 'L', a: T2, b: keepB };
      let newPcs = [];
      for (let m = 0; m < n; m++) {
        if (m === i) { if (Pc.len(nA) > 1e-10) newPcs.push(nA); if (extra) newPcs.push(extra); }
        else if (m === j) { if (Pc.len(nB) > 1e-10) newPcs.push(nB); }
        else newPcs.push(pcs[m]);
      }
      return { corner: true, e: sa.e, out: { pcs: newPcs, closed: P.closed }, show: newPcs };
    }
    const nA = { t: 'L', a: keepA, b: T1 }, nB = { t: 'L', a: keepB, b: T2 };
    return { ea: sa.e, eb: sb.e, nA, nB, extra, show: [nA, nB].concat(extra ? [extra] : []) };
  },
  apply(app, pl, name) {
    app.begin(name);
    if (pl.corner) W.replace(app, pl.e, [pl.out]);
    else {
      const fix = (e, q) => { if (Pc.len(q) < 1e-10) { app.del(e); return; } app.mod(e); const a = DXF.pt(e.raw, 10), b = DXF.pt(e.raw, 11); const keepIsA = G.dist(a, q.a) < G.dist(b, q.a); W.write(e, { pcs: [keepIsA ? q : Pc.rev(q)], closed: false }); app.viewer.invalidate(e); };
      fix(pl.ea, pl.nA); fix(pl.eb, pl.nB);
      if (pl.extra) app.add(W.make(app, pl.ea, { pcs: [pl.extra], closed: false }));
    }
    app.commit();
  },
  async pick(app, prompt, kws, preview) {
    for (;;) {
      const r = await pickPt(app, prompt, { pick: true, noSnap: true, keywords: kws, preview });
      if (!r || typeof r === 'string') return r;
      const e = hitObj(app, r, (x) => x.type === 'LINE' || x.type === 'LWPOLYLINE' || (x.type === 'POLYLINE' && Path.ok(x)));
      if (e) return { e, p: r };
      app.log('거기엔 선이 없어요', 'err');
    }
  },
  async run(app, cham) {
    app.clearSel();
    const k = kOf(app);
    for (;;) {
      const opt = cham ? { cham: true, d1: (app._chaD1 != null ? app._chaD1 : 5) / k, d2: (app._chaD2 != null ? app._chaD2 : 5) / k } : { r: (app._filR || 0) / k };
      const cur = cham ? `(지금 거리 ${fmtN(app._chaD1 != null ? app._chaD1 : 5)}, ${fmtN(app._chaD2 != null ? app._chaD2 : 5)})` : `(지금 반지름 ${fmtN(app._filR || 0)})`;
      const A = await FC.pick(app, `첫 번째 선 선택 또는 [${cham ? '거리(D)' : '반지름(R)'}] ${cur}:`, [cham ? KW('D', '거리') : KW('R', '반지름')]);
      if (!A) return;
      if (A === 'R') { const v = await app.getNumber('모깎기 반지름' + kTxt(k), app._filR || 0); if (v >= 0) app._filR = v; continue; }
      if (A === 'D') { const v1 = await app.getNumber('첫 번째 모따기 거리' + kTxt(k), app._chaD1 != null ? app._chaD1 : 5); const v2 = await app.getNumber('두 번째 모따기 거리', v1); app._chaD1 = v1; app._chaD2 = v2; continue; }
      app.setSel([A.e]);
      const B = await FC.pick(app, '두 번째 선 선택 (Shift+클릭은 반지름 0 으로 딱 맞추기):', [], (q) => {
        const e = hitObj(app, q, (x) => x.type === 'LINE' || x.type === 'LWPOLYLINE' || x.type === 'POLYLINE'); if (!e) return null;
        try { const pl = FC.plan(app, A, { e, p: q }, app.shiftHeld && !cham ? { r: 0 } : opt); return pl.err ? null : prevPcs(pl.show, BLUE, 2); } catch (err) { return null; }
      });
      app.clearSel();
      if (!B || typeof B === 'string') return;
      const pl = FC.plan(app, A, B, app.lastShift && !cham ? { r: 0 } : opt);
      if (pl.err) { app.log(pl.err, 'err'); continue; }
      FC.apply(app, pl, cham ? '모따기' : '모깎기');
      return;
    }
  },
};

// ---------- 잇기 ----------
const Join = {
  run(app, list) {
    const items = list.filter((e) => Path.ok(e)).map((e) => ({ e, P: Path.of(app, e) })).filter((x) => x.P && !x.P.closed);
    if (items.length < 2) { app.log('이을 선·호·폴리선을 2개 이상 골라 주세요 (닫힌 도형은 안 돼요)', 'err'); return; }
    let bb = null; for (const x of items) { const b = app.viewer.bbox(x.e); if (b) bb = bb ? [Math.min(bb[0], b[0]), Math.min(bb[1], b[1]), Math.max(bb[2], b[2]), Math.max(bb[3], b[3])] : b.slice(); }
    const tol = Math.max(1e-6, 1e-7 * Math.hypot(bb[2] - bb[0], bb[3] - bb[1]));
    app.begin('잇기');
    let made = 0, used = 0;
    // 1) 모두 한 줄 위의 선 → 선 하나로
    if (items.every((x) => x.e.type === 'LINE')) {
      const a = DXF.pt(items[0].e.raw, 10), b = DXF.pt(items[0].e.raw, 11); const d = G.unit(G.sub(b, a));
      const col = items.every((x) => [DXF.pt(x.e.raw, 10), DXF.pt(x.e.raw, 11)].every((p) => Math.abs(G.cross(d, G.sub(p, a))) < tol * 10));
      if (col) {
        let t0 = Infinity, t1 = -Infinity;
        for (const x of items) for (const p of [DXF.pt(x.e.raw, 10), DXF.pt(x.e.raw, 11)]) { const t = G.dot(G.sub(p, a), d); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
        W.replace(app, items[0].e, [{ pcs: [{ t: 'L', a: G.add(a, G.mul(d, t0)), b: G.add(a, G.mul(d, t1)) }], closed: false }]);
        for (const x of items.slice(1)) app.del(x.e);
        app.commit(); app.log(`선 ${items.length}개를 한 줄로 이었어요`, 'ok'); return;
      }
    }
    // 2) 끝이 붙은 것끼리 폴리선으로
    const left = items.slice();
    const same = (p, q) => G.dist(p, q) <= tol;
    while (left.length) {
      const first = left.shift();
      let chain = first.P.pcs.slice(); const src = [first];
      let grew = true;
      while (grew) {
        grew = false;
        for (let i = 0; i < left.length; i++) {
          const x = left[i]; const pc = x.P.pcs; const s = Pc.start(pc[0]), en = Pc.end(pc[pc.length - 1]);
          const cs = Pc.start(chain[0]), ce = Pc.end(chain[chain.length - 1]);
          const revAll = (arr) => arr.slice().reverse().map(Pc.rev);
          if (same(ce, s)) chain = chain.concat(pc);
          else if (same(ce, en)) chain = chain.concat(revAll(pc));
          else if (same(cs, en)) chain = pc.concat(chain);
          else if (same(cs, s)) chain = revAll(pc).concat(chain);
          else continue;
          src.push(x); left.splice(i, 1); grew = true; break;
        }
      }
      if (src.length < 2) continue;
      // 이음매 맞추기
      for (let i = 1; i < chain.length; i++) { const p = Pc.end(chain[i - 1]); if (chain[i].t === 'L') chain[i] = { t: 'L', a: p, b: chain[i].b }; }
      const closed = chain.length > 2 && same(Pc.start(chain[0]), Pc.end(chain[chain.length - 1]));
      // 같은 원 위의 호 두 개뿐 → 호 하나
      let out = { pcs: chain, closed };
      if (chain.every((q) => q.t === 'A') && chain.every((q) => G.dist(q.c, chain[0].c) < tol && Math.abs(q.r - chain[0].r) < tol)) {
        const sw = chain.reduce((s, q) => s + q.sw, 0);
        if (Math.abs(Math.abs(sw) - TAU) < 1e-6) out = { pcs: [{ t: 'A', c: chain[0].c, r: chain[0].r, s: 0, sw: TAU }], closed: true };
        else if (chain.every((q) => Math.sign(q.sw) === Math.sign(sw))) out = { pcs: [{ t: 'A', c: chain[0].c, r: chain[0].r, s: chain[0].s, sw }], closed: false };
      }
      const host = src.find((x) => x.e.type === W.kind(out)) || src[0];
      W.replace(app, host.e, [out]);
      for (const x of src) if (x !== host) app.del(x.e);
      made++; used += src.length;
    }
    app.commit();
    if (made) app.log(`${used}개를 ${made}개로 이었어요` + (used < items.length ? ` (끝이 안 붙은 ${items.length - used}개는 그대로)` : ''), 'ok');
    else app.log('끝이 서로 붙은 것이 없어서 잇지 못했어요', 'err');
  },
};

// ---------- 끊기 ----------
const Brk = {
  plan(app, e, p1, p2) {
    const P = Path.of(app, e); if (!P) return null;
    const n = P.pcs.length;
    const s1 = Path.nearest(P, p1).s; const s2 = p2 ? Path.nearest(P, p2).s : s1;
    if (Math.abs(s1 - s2) < 1e-9) {
      if (!P.closed) { if (s1 < 1e-9 || s1 > n - 1e-9) return { err: '끝점에서는 나눌 수 없어요' }; return { keep: [{ pcs: Path.sub(P, 0, s1), closed: false }, { pcs: Path.sub(P, s1, n), closed: false }], gone: [] }; }
      if (!P.poly) return { err: '원은 한 점에서 나눌 수 없어요 — 두 번째 점을 찍어 주세요' };
      return { keep: [{ pcs: Path.sub(P, s1, s1 + n), closed: false }], gone: [] };
    }
    if (!P.closed) { const lo = Math.min(s1, s2), hi = Math.max(s1, s2); return { keep: [{ pcs: Path.sub(P, 0, lo), closed: false }, { pcs: Path.sub(P, hi, n), closed: false }], gone: Path.sub(P, lo, hi) }; }
    // 닫힌 것: 첫 점 → 두 번째 점 (반시계·그리는 방향) 부분을 없앰
    return { keep: [{ pcs: Path.sub(P, s2, s1), closed: false }], gone: Path.sub(P, s1, s2) };
  },
};

// ---------- 닫힌 영역 찾기 (해치·면적) ----------
const Bnd = {
  find(app, p) {
    const v = app.viewer;
    const cs = [[0, 0], [v.W, 0], [v.W, v.H], [0, v.H]].map((q) => v.s2w(q));
    const box = [Math.min(...cs.map((q) => q[0])), Math.min(...cs.map((q) => q[1])), Math.max(...cs.map((q) => q[0])), Math.max(...cs.map((q) => q[1]))];
    // 치수·지시선은 경계로 안 씀 (치수를 넣은 뒤 면적·해치를 해도 영역이 안 쪼개지게)
    const skip = new Set(app.doc.ents.filter((e) => e.type === 'DIMENSION' || e.type === 'LEADER' || e.type === 'MULTILEADER' || e.type === 'MLEADER'));
    const g = Geo.near(app, box, skip);
    if (g.segs.length + g.arcs.length > 30000) return { err: '화면에 선이 너무 많아요 — 확대해서 다시 해 보세요' };
    // 모서리 목록 (선: bul 0 / 호: bulge)
    const raw = [];
    for (const [a, b] of g.segs) if (G.dist(a, b) > 1e-12) raw.push({ t: 'L', a, b });
    for (const a of g.arcs) raw.push(a.full ? { t: 'A', c: a.c, r: a.r, s: 0, sw: TAU } : { t: 'A', c: a.c, r: a.r, s: a.a0, sw: G.normA(a.a1 - a.a0) || TAU });
    const bbOf = (q) => (q.t === 'L' ? [Math.min(q.a[0], q.b[0]), Math.min(q.a[1], q.b[1]), Math.max(q.a[0], q.b[0]), Math.max(q.a[1], q.b[1])] : [q.c[0] - q.r, q.c[1] - q.r, q.c[0] + q.r, q.c[1] + q.r]);
    const bbs = raw.map(bbOf);
    const cut = raw.map(() => [0, 1]);
    // 서로 만나는 곳에서 나누기 (x 정렬 훑기)
    const ord = raw.map((_, i) => i).sort((i, j) => bbs[i][0] - bbs[j][0]);
    const eps = 1e-9;
    for (let oi = 0; oi < ord.length; oi++) {
      const i = ord[oi]; const bi = bbs[i];
      for (let oj = oi + 1; oj < ord.length; oj++) {
        const j = ord[oj]; const bj = bbs[j];
        if (bj[0] > bi[2] + eps) break;
        if (bj[1] > bi[3] + eps || bj[3] < bi[1] - eps) continue;
        const qi = raw[i], qj = raw[j];
        const gj = qj.t === 'L' ? { segs: [[qj.a, qj.b]], arcs: [] } : { segs: [], arcs: [Bnd.arcG(qj)] };
        for (const h of Geo.hits(qi, gj)) {
          if (h.u < -1e-9 || h.u > 1 + 1e-9) continue;
          const uj = Pc.uOf(qj, h.p); if (uj < -1e-9 || uj > 1 + 1e-9) continue;
          cut[i].push(clamp(h.u, 0, 1)); cut[j].push(clamp(uj, 0, 1));
        }
      }
    }
    // 점 묶기
    const tol = Math.max(1e-7, v.px * 0.05);
    const nodes = []; const grid = new Map();
    const key = (x, y) => Math.round(x / (tol * 4)) + ',' + Math.round(y / (tol * 4));
    const nodeOf = (p) => {
      const gx = Math.round(p[0] / (tol * 4)), gy = Math.round(p[1] / (tol * 4));
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const l = grid.get((gx + dx) + ',' + (gy + dy)); if (l) for (const k of l) if (G.dist(nodes[k].p, p) <= tol) return k; }
      const k = nodes.length; nodes.push({ p, adj: [] }); const kk = key(p[0], p[1]); if (!grid.has(kk)) grid.set(kk, []); grid.get(kk).push(k); return k;
    };
    const edges = [];
    raw.forEach((q, i) => {
      const us = [...new Set(cut[i].map((u) => Math.round(u * 1e9) / 1e9))].sort((a, b) => a - b);
      for (let k = 0; k + 1 < us.length; k++) {
        const sq = Pc.sub(q, us[k], us[k + 1]); if (Pc.len(sq) < tol) continue;
        const a = nodeOf(Pc.start(sq)), b = nodeOf(Pc.end(sq)); if (a === b && sq.t === 'L') continue;
        if (a === b) { // 닫힌 호 → 반으로
          const h1 = Pc.sub(sq, 0, 0.5), h2 = Pc.sub(sq, 0.5, 1); const m = nodeOf(Pc.end(h1));
          edges.push({ a, b: m, q: h1 }, { a: m, b, q: h2 }); continue;
        }
        edges.push({ a, b, q: sq });
      }
    });
    edges.forEach((ed, k) => { nodes[ed.a].adj.push(k); nodes[ed.b].adj.push(k); });
    // 막다른 선 걷어내기
    const alive = edges.map(() => true);
    const deg = nodes.map((n) => n.adj.length);
    const stack = []; deg.forEach((d, k) => { if (d === 1) stack.push(k); });
    while (stack.length) { const nk = stack.pop(); for (const ek of nodes[nk].adj) if (alive[ek]) { alive[ek] = false; const o = edges[ek].a === nk ? edges[ek].b : edges[ek].a; deg[nk]--; deg[o]--; if (deg[o] === 1) stack.push(o); } }
    // 점에서 오른쪽으로 광선 → 처음 만나는 모서리
    let best = null;
    edges.forEach((ed, k) => {
      if (!alive[k]) return;
      const q = ed.q;
      const ray = { segs: [], arcs: [] };
      const hs = q.t === 'L' ? (() => { const r = G.lineLine(p, [p[0] + 1, p[1]], q.a, q.b, false); if (!r) return []; const w = Pc.uOf(q, r); return w >= -1e-9 && w <= 1 + 1e-9 ? [r] : []; })() : (() => { const dy = p[1] - q.c[1]; if (Math.abs(dy) > q.r) return []; const dx = Math.sqrt(q.r * q.r - dy * dy); return [[q.c[0] - dx, p[1]], [q.c[0] + dx, p[1]]].filter((x) => Pc.uOf(q, x) <= 1 + 1e-9); })();
      void ray;
      for (const x of hs) if (x[0] > p[0] + 1e-12 && (!best || x[0] < best.x)) best = { x: x[0], k, pt: x };
    });
    if (!best) return { err: '클릭한 곳을 둘러싼 닫힌 영역이 없어요' };
    // 진행 방향: 점이 왼쪽에 오게
    const e0 = edges[best.k];
    const u = Pc.uOf(e0.q, best.pt); const tg = Pc.dir(e0.q, clamp(u, 0, 1));
    const fwd = G.cross(tg, G.sub(p, best.pt)) > 0;
    const outDir = (k, from) => { const ed = edges[k]; return from === ed.a ? Pc.dir(ed.q, 0) : G.mul(Pc.dir(ed.q, 1), -1); };
    let cur = fwd ? { k: best.k, from: e0.a, to: e0.b } : { k: best.k, from: e0.b, to: e0.a };
    const start = cur; const loop = [];
    for (let step = 0; step < 20000; step++) {
      const ed = edges[cur.k];
      loop.push(cur.from === ed.a ? ed.q : Pc.rev(ed.q));
      const vtx = cur.to;
      const inD = G.mul(outDir(cur.k, cur.to), 1); // 이 점에서 왔던 쪽으로
      const aIn = Math.atan2(inD[1], inD[0]);
      let pick = null, pa = Infinity;
      for (const k of nodes[vtx].adj) {
        if (!alive[k]) continue;
        if (k === cur.k && nodes[vtx].adj.filter((x) => alive[x]).length > 1) continue;
        const d = outDir(k, vtx); const a = Math.atan2(d[1], d[0]);
        let cw = G.normA(aIn - a); if (cw < 1e-9) cw = TAU;
        if (cw < pa) { pa = cw; pick = k; }
      }
      if (pick === null) return { err: '닫힌 영역을 찾지 못했어요' };
      const ne = edges[pick];
      cur = { k: pick, from: vtx, to: ne.a === vtx ? ne.b : ne.a };
      if (cur.k === start.k && cur.from === start.from) break;
      if (step === 19999) return { err: '영역이 너무 복잡해요' };
    }
    const area = Bnd.area(loop);
    if (area <= 0) return { err: '클릭한 곳을 둘러싼 닫힌 영역이 없어요' };
    // 안에 있는 구멍 (원·닫힌 폴리선)
    const holes = [];
    const poly = Path.pts(loop);
    const inLoop = (q) => G.ptInPoly(q, poly);
    for (const e of app.doc.ents) {
      if (e.paper || !v.visible(e) || !(e.type === 'CIRCLE' || Path.ok(e))) continue;
      const bb = v.bbox(e); if (!bb || !boxOverlap(bb, box)) continue;
      const P = Path.of(app, e); if (!P || !P.closed) continue;
      const pp = Path.pts(P.pcs);
      if (!pp.every(inLoop)) continue;
      if (G.ptInPoly(p, pp)) continue;
      // 경계에 닿아 있으면 구멍 아님
      if (pp.some((q) => poly.some((b) => G.dist(b, q) < tol))) continue;
      holes.push(P.pcs);
    }
    return { loop, area, holes };
  },
  arcG: (q) => (Math.abs(Math.abs(q.sw) - TAU) < 1e-12 ? { c: q.c, r: q.r, full: true } : q.sw >= 0 ? { c: q.c, r: q.r, a0: q.s, a1: q.s + q.sw } : { c: q.c, r: q.r, a0: q.s + q.sw, a1: q.s }),
  // 조각 고리 넓이 (반시계면 +)
  area(pcs) {
    let s = 0;
    for (const q of pcs) {
      const a = Pc.start(q), b = Pc.end(q);
      s += (a[0] * b[1] - b[0] * a[1]) / 2;
      if (q.t === 'A') s += q.r * q.r / 2 * (q.sw - Math.sin(q.sw));
    }
    return s;
  },
};

// ---------- 해치 만들기 ----------
const PATS = {
  ANSI31: { label: '사선', lines: [[45, 0, 0, 3.175]] },
  ANSI37: { label: '격자 사선', lines: [[45, 0, 0, 3.175], [135, 0, 0, 3.175]] },
  NET: { label: '격자', lines: [[0, 0, 0, 3.175], [90, 0, 0, 3.175]] },
  SOLID: { label: '꽉 채움', lines: [] },
};
const mkHatch = (app, loops, pat, scale, seed) => {
  const doc = app.doc;
  const r = DXF.entHead(doc, 'HATCH', Make.layer(app), undefined, 'AcDbHatch');
  DXF.P(r, 10, [0, 0]);
  r.push([210, '0.0'], [220, '0.0'], [230, '1.0']);
  const solid = pat === 'SOLID';
  r.push([2, pat], [70, solid ? '1' : '0'], [71, '0'], [91, String(loops.length)]);
  loops.forEach((pcs, li) => {
    const d = W.polyData(pcs, true);
    const hasB = d.bul.some((b) => Math.abs(b) > 1e-12);
    r.push([92, li === 0 ? '3' : '2'], [72, hasB ? '1' : '0'], [73, '1'], [93, String(d.pts.length)]);
    d.pts.forEach((p, k) => { r.push([10, DXF.fmt(p[0])], [20, DXF.fmt(p[1])]); if (hasB) r.push([42, DXF.fmt(d.bul[k])]); });
    r.push([97, '0']);
  });
  r.push([75, '0'], [76, '1']);
  if (!solid) {
    const def = PATS[pat].lines;
    r.push([52, '0.0'], [41, DXF.fmt(scale)], [77, '0'], [78, String(def.length)]);
    for (const [ang, bx, by, sp] of def) {
      const a = ang * D2R; const off = [-Math.sin(a) * sp * scale, Math.cos(a) * sp * scale];
      r.push([53, DXF.fmt(ang)], [43, DXF.fmt(bx)], [44, DXF.fmt(by)], [45, DXF.fmt(off[0])], [46, DXF.fmt(off[1])], [79, '0']);
    }
  }
  r.push([98, '1'], [10, DXF.fmt(seed[0])], [20, DXF.fmt(seed[1])]);
  return DXF.parseEnt({ type: 'HATCH', raw: r, kids: null, seqend: null });
};

// ---------- 타원 ----------
const mkEllipse = (app, c, mj, ratio) => {
  const doc = app.doc;
  if (!doc.modern) { const pts = tessEll(c, mj, ratio, 0, TAU); pts.pop(); return DXF.mkLwpoly(doc, pts, null, true, Make.layer(app)); }
  const r = DXF.entHead(doc, 'ELLIPSE', Make.layer(app), undefined, 'AcDbEllipse');
  DXF.P(r, 10, c);
  r.push([11, DXF.fmt(mj[0])], [21, DXF.fmt(mj[1])], [31, '0.0'], [210, '0.0'], [220, '0.0'], [230, '1.0'], [40, DXF.fmt(ratio)], [41, '0.0'], [42, DXF.fmt(TAU)]);
  return DXF.parseEnt({ type: 'ELLIPSE', raw: r, kids: null, seqend: null });
};
const ellFrom = (c, ax, other) => { // 중심, 한 축 끝, 다른 축 반지름
  let mj = G.sub(ax, c); const a = G.len(mj); let b = Math.abs(other);
  if (a < 1e-12 || b < 1e-12) return null;
  if (b > a) { mj = G.mul(G.unit(G.perp(mj)), b); return { mj, ratio: a / b }; }
  return { mj, ratio: b / a };
};

// ---------- 3점 호 ----------
const arc3 = (p1, p2, p3) => {
  const d = 2 * (p1[0] * (p2[1] - p3[1]) + p2[0] * (p3[1] - p1[1]) + p3[0] * (p1[1] - p2[1]));
  if (Math.abs(d) < 1e-14) return null;
  const s1 = p1[0] * p1[0] + p1[1] * p1[1], s2 = p2[0] * p2[0] + p2[1] * p2[1], s3 = p3[0] * p3[0] + p3[1] * p3[1];
  const c = [(s1 * (p2[1] - p3[1]) + s2 * (p3[1] - p1[1]) + s3 * (p1[1] - p2[1])) / d, (s1 * (p3[0] - p2[0]) + s2 * (p1[0] - p3[0]) + s3 * (p2[0] - p1[0])) / d];
  const r = G.dist(c, p1);
  const ccw = G.cross(G.sub(p2, p1), G.sub(p3, p2)) > 0;
  const a1 = G.ang(c, p1), a3 = G.ang(c, p3);
  return ccw ? { c, r, s: a1, sw: G.normA(a3 - a1) } : { c, r, s: a1, sw: -G.normA(a1 - a3) };
};

// ---------- 직선 치수 정보 ----------
const linDimOf = (e) => {
  if (!e || e.type !== 'DIMENSION') return null;
  const t = DXF.int(DXF.get(e.raw, 70, '0')) & 7; if (t !== 0 && t !== 1) return null;
  const p1 = DXF.pt(e.raw, 13), p2 = DXF.pt(e.raw, 14), loc = DXF.pt(e.raw, 10);
  const theta = t === 1 ? G.ang(p1, p2) * R2D : DXF.getNum(e.raw, 50, 0);
  return { p1, p2, loc, theta };
};

// ---------- 늘이기 ----------
const Str = {
  plan(app, rect) {
    const inR = (p) => p[0] >= rect[0] && p[0] <= rect[2] && p[1] >= rect[1] && p[1] <= rect[3];
    const v = app.viewer; const out = [];
    for (const e of app.doc.ents) {
      if (e.paper || !v.visible(e)) continue;
      const bb = v.bbox(e); if (!bb || !boxOverlap(bb, rect)) continue;
      if (bb[0] >= rect[0] && bb[2] <= rect[2] && bb[1] >= rect[1] && bb[3] <= rect[3]) { if (DXF.canTransform(e)) out.push({ e, all: true }); continue; }
      if (e.type === 'LINE') { const m = [inR(DXF.pt(e.raw, 10)), inR(DXF.pt(e.raw, 11))]; if (m[0] || m[1]) out.push({ e, line: m }); continue; }
      if (e.type === 'LWPOLYLINE' || (e.type === 'POLYLINE' && Path.ok(e))) { const q = v.prims(e)[0]; if (!q) continue; const m = q.pts.map(inR); if (m.some(Boolean)) out.push({ e, poly: m, q }); continue; }
      if (e.type === 'ARC') { const P = Path.of(app, e); const m = [inR(Pc.start(P.pcs[0])), inR(Pc.end(P.pcs[0]))]; if (m[0] || m[1]) out.push({ e, arc: m, P }); continue; }
      if (e.type === 'DIMENSION') { const d = linDimOf(e); if (!d) continue; const m = [inR(d.p1), inR(d.p2)]; if (m[0] || m[1]) out.push({ e, dim: m, d }); continue; }
    }
    return out;
  },
  // 미리보기·적용용 결과 (임시 객체)
  shape(app, it, dv) {
    const mv = (p, on) => (on ? G.add(p, dv) : p);
    const doc = app.doc;
    if (it.line) return DXF.mkLine(doc, mv(DXF.pt(it.e.raw, 10), it.line[0]), mv(DXF.pt(it.e.raw, 11), it.line[1]), it.e.layer);
    if (it.poly) return DXF.mkLwpoly(doc, it.q.pts.map((p, k) => mv(p, it.poly[k])), it.q.bul, it.q.closed, it.e.layer);
    if (it.arc) { // 끝점을 옮기고 가운데를 지나는 3점 호로
      const q = it.P.pcs[0]; const a = mv(Pc.start(q), it.arc[0]), b = mv(Pc.end(q), it.arc[1]); const m = Pc.pt(q, 0.5);
      const mm = it.arc[0] && it.arc[1] ? G.add(m, dv) : m;
      const A = arc3(a, mm, b); if (!A) return DXF.mkLine(doc, a, b, it.e.layer);
      const [a0, a1] = W.arcDeg(A); return DXF.mkArc(doc, A.c, A.r, a0, a1, it.e.layer);
    }
    return null;
  },
};

// ===================== 명령 등록 =====================
const sel1 = (app) => app.clearSel();

Cmds.add({ name: 'TRIM', alias: ['TR'], cat: '고치기', title: '자르기', desc: '선이 다른 선을 넘어간 부분을 클릭하면 그 부분만 잘라내요. 만나는 선이 모두 기준선이 돼요 (오토캐드 빠른 자르기와 같아요).', steps: ['TR 입력 후 Enter', '잘라낼 부분에 마우스를 올리면 빨간 점선으로 미리 보여요', '클릭하면 잘림 (계속 클릭, Enter 로 끝)'], tip: 'Shift 를 누른 채 클릭하면 반대로 늘려요(연장). 아무 데도 안 만나는 선을 클릭하면 통째로 지워져요. U 는 방금 자른 것 되돌리기.',
  fn: (app) => TE.run(app, 'trim') });
Cmds.add({ name: 'EXTEND', alias: ['EX'], cat: '고치기', title: '연장', desc: '선·호를 가장 가까운 다른 선까지 쭉 늘려요.', steps: ['EX 입력 후 Enter', '늘릴 선의 끝 쪽 근처에 마우스 → 초록 점선으로 미리 보여요', '클릭하면 늘어남 (계속 클릭, Enter 로 끝)'], tip: 'Shift 를 누른 채 클릭하면 반대로 잘라요. 선의 가운데보다 늘릴 끝에 가깝게 클릭하세요.',
  fn: (app) => TE.run(app, 'extend') });
Cmds.add({ name: 'FILLET', alias: ['F'], cat: '고치기', title: '모깎기 (모서리 둥글게 · 두 선 연결)', desc: '두 선의 모서리를 둥글게 이어요. 반지름 0 이면 두 선을 딱 만나게 연결해요 (모자라면 늘리고 넘치면 잘라요).', steps: ['F 입력 후 Enter', 'R 로 반지름 정하기 (처음엔 0)', '첫 번째 선 클릭', '두 번째 선에 마우스 → 결과 미리보기 → 클릭'], tip: '남길 쪽을 클릭하세요. Shift+클릭하면 반지름 상관없이 0 으로 딱 붙여요. 사각형(폴리선)은 이웃한 두 변을 고르면 그 모서리만 둥글게 돼요.',
  fn: (app) => FC.run(app, false) });
Cmds.add({ name: 'CHAMFER', alias: ['CHA'], cat: '고치기', title: '모따기', desc: '두 선의 모서리를 비스듬히 깎아요 (C 모따기).', steps: ['CHA 입력 후 Enter', 'D 로 거리 정하기 (처음엔 5, 5)', '첫 번째 선 클릭', '두 번째 선 클릭'], tip: '거리는 치수 숫자 기준이에요. 두 거리를 다르게 하면 비대칭 모따기가 돼요.',
  fn: (app) => FC.run(app, true) });
Cmds.add({ name: 'JOIN', alias: ['J'], cat: '고치기', title: '잇기', desc: '끝이 붙어 있는 선·호·폴리선을 한 덩어리(폴리선)로 합쳐요. 한 줄 위의 선들은 선 하나로 이어요.', steps: ['J 입력 후 Enter', '이을 것들 고르기', 'Enter'], tip: '끝점이 정확히 붙어 있어야 이어져요. 잇고 나서 면적(AA → O)·해치를 쓰기 좋아요.',
  fn: async (app) => { const list = await app.getSel('이을 객체 선택 (끝나면 Enter):'); if (!list || !list.length) return; app.clearSel(); Join.run(app, list); } });
Cmds.add({ name: 'BREAK', alias: ['BRK'], cat: '고치기', title: '끊기', desc: '선·원·호를 두 점 사이만큼 끊어내요. 한 점에서 둘로 나눌 수도 있어요.', steps: ['BRK 입력 후 Enter', '끊을 객체 위 첫 번째 점 클릭', '두 번째 점 클릭 (한 점에서 나누려면 Enter)'], tip: 'BR 은 번호 풍선 "번호 다시 매기기"라서 끊기는 BRK 예요. 원은 첫 점에서 두 번째 점까지 반시계 방향 부분이 없어져요.',
  fn: async (app) => {
    sel1(app);
    let e, p1;
    for (;;) {
      const r = await pickPt(app, '끊을 객체 위 첫 번째 점 클릭:', { pick: true, noSnap: true });
      if (!r || typeof r === 'string') return;
      e = hitObj(app, r, Path.ok); if (e) { const P = Path.of(app, e); p1 = Path.at(P, Path.nearest(P, r).s); break; }
      app.log('거기엔 선·호·원·폴리선이 없어요', 'err');
    }
    app.setSel([e]);
    const p2 = await pickPt(app, '두 번째 점 지정 (한 점에서 나누려면 Enter):', { preview: (q) => { try { const pl = Brk.plan(app, e, p1, q); return pl && !pl.err ? prevPcs(pl.gone, RED) : null; } catch (err) { return null; } } });
    app.clearSel();
    const pl = Brk.plan(app, e, p1, Array.isArray(p2) ? p2 : null);
    if (!pl || pl.err) { app.log(pl ? pl.err : '이 객체는 끊을 수 없어요', 'err'); return; }
    app.begin('끊기'); const made = W.replace(app, e, pl.keep); app.commit();
    app.log(Array.isArray(p2) ? '끊었어요' : `${made.length}개로 나눴어요`, 'ok');
  } });
Cmds.add({ name: 'STRETCH', alias: ['S'], cat: '고치기', title: '늘이기', desc: '걸침 상자에 걸린 부분만 쭉 잡아 늘리거나 줄여요. 상자 안에 다 들어간 건 통째로 옮겨지고, 걸친 선은 안쪽 끝만 움직여요.', steps: ['S 입력 후 Enter', '늘일 부분을 상자로 걸치기 (두 구석 클릭)', '기준점 클릭', '옮길 위치 클릭 (거리 숫자 입력도 돼요)'], tip: '직선 치수도 같이 늘어나서 숫자가 바뀌어요. 폴리선은 상자 안 꼭짓점만 움직여요.',
  fn: async (app) => {
    sel1(app);
    const a = await pickPt(app, '걸침 상자 첫 번째 구석:', { noSnap: true }); if (!a || typeof a === 'string') return;
    const b = await pickPt(app, '반대 구석:', { base: a, rubber: false, noSnap: true, preview: (p) => [{ poly: [a, [p[0], a[1]], p, [a[0], p[1]]], closed: true, dash: true, color: GREEN }] });
    if (!b || typeof b === 'string') return;
    const rect = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
    const plan = Str.plan(app, rect);
    if (!plan.length) { app.log('상자에 걸린 게 없어요', 'err'); return; }
    app.setSel(plan.map((x) => x.e));
    const base = await pickPt(app, `${plan.length}개 걸림 — 기준점 지정:`); if (!base || typeof base === 'string') { app.clearSel(); return; }
    const prev = (q) => { const dv = G.sub(q, base); const ents = []; const out = []; for (const it of plan) { if (it.all) out.push({ ents: [it.e], M: DXF.Xf.move(dv[0], dv[1]) }); else { const s = Str.shape(app, it, dv); if (s) ents.push(s); } } if (ents.length) out.push({ ents, color: BLUE }); return out; };
    const p = await pickPt(app, '두 번째 점 지정:', { base, preview: prev, exclude: new Set(plan.map((x) => x.e)) });
    app.clearSel();
    if (!p || typeof p === 'string') return;
    const dv = G.sub(p, base);
    app.begin('늘이기');
    for (const it of plan) {
      if (it.all) { Cmds.xform(app, [it.e], DXF.Xf.move(dv[0], dv[1]), false); continue; }
      if (it.dim) {
        const d = it.d; const p1 = it.dim[0] ? G.add(d.p1, dv) : d.p1, p2 = it.dim[1] ? G.add(d.p2, dv) : d.p2;
        const parts = Dims.partColors(app, it.e); const txt = DXF.get(it.e.raw, 1, '');
        const type = DXF.int(DXF.get(it.e.raw, 70, '0')) & 7;
        const loc = type === 1 && it.dim[0] && it.dim[1] ? G.add(d.loc, dv) : d.loc;
        const r = Make.dim(app, type === 1 ? 'aligned' : 'rot', { p1, p2, loc, theta: d.theta });
        W.copyProps(it.e, r.e); Dims.recolor(app, [r.e], parts);
        if (txt && txt !== '<>') { DXF.set(r.e.raw, 1, txt, 71); DXF.parseEnt(r.e); }
        app.del(it.e); continue;
      }
      const s = Str.shape(app, it, dv); if (!s) continue;
      const P = Path.of(app, s);
      W.replace(app, it.e, [{ pcs: P.pcs, closed: P.closed }]);
    }
    app.commit();
    app.log(`${plan.length}개를 늘였어요`, 'ok');
  } });
Cmds.add({ name: 'ARRAY', alias: ['AR'], cat: '고치기', title: '배열 (여러 개 복사)', desc: '고른 것을 가로·세로 줄(직사각형)이나 원 둘레(원형)로 여러 개 복사해요. 볼트 구멍 같은 걸 한 번에 만들 때 좋아요.', steps: ['AR 입력 후 Enter', '복사할 것 고르고 Enter', 'R (가로·세로) 또는 P (원형) 고르기', '개수·간격 입력 (원형은 중심 클릭 → 개수 → 각도)'], tip: '간격에 - 를 넣으면 반대쪽(왼쪽·아래)으로 복사돼요. 간격은 치수 숫자 기준이에요.',
  fn: async (app) => {
    const list = await app.getSel(); if (!list || !list.length) return;
    app.clearSel();
    const t = await app.getText('배열 종류 [가로·세로(R)/원형(P)] <R>:', { keywords: [KW('R', '가로·세로'), KW('P', '원형')] });
    const k = kOf(app);
    if ((t || 'R').toUpperCase() === 'P') {
      const c = await pickPt(app, '원형 배열 중심점:'); if (!c || typeof c === 'string') return;
      const n = Math.round(await app.getNumber('전체 개수 (원본 포함)', app._arN || 6)); if (!(n >= 2)) return; app._arN = n;
      const fill = await app.getNumber('채울 각도 (반시계, - 는 시계 방향)', 360);
      const step = Math.abs(Math.abs(fill) - 360) < 1e-9 ? fill / n : fill / (n - 1);
      app.begin('원형 배열');
      for (let i = 1; i < n; i++) Cmds.xform(app, list, DXF.Xf.rot(step * i * D2R, c[0], c[1]), true);
      app.commit(); app.log(`원형으로 ${n}개 만들었어요`, 'ok');
      return;
    }
    const rows = Math.round(await app.getNumber('행 수 (세로 줄)', app._arR || 1)); const cols = Math.round(await app.getNumber('열 수 (가로 줄)', app._arC || 3));
    if (!(rows >= 1 && cols >= 1) || rows * cols < 2) { app.log('2개 이상이 되게 넣어 주세요', 'err'); return; }
    if (rows * cols > 5000) { app.log('너무 많아요 (5000개까지)', 'err'); return; }
    app._arR = rows; app._arC = cols;
    let dy = 0, dx = 0;
    if (rows > 1) { dy = await app.getNumber('행 간격 (위로 +)' + kTxt(k), app._arDy || 10); app._arDy = dy; }
    if (cols > 1) { dx = await app.getNumber('열 간격 (오른쪽 +)' + kTxt(k), app._arDx || 10); app._arDx = dx; }
    app.begin('배열');
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { if (!r && !c) continue; Cmds.xform(app, list, DXF.Xf.move(c * dx / k, r * dy / k), true); }
    app.commit(); app.log(`${rows}행 × ${cols}열 = ${rows * cols}개로 만들었어요`, 'ok');
  } });
Cmds.add({ name: 'LENGTHEN', alias: ['LEN'], cat: '고치기', title: '길이 바꾸기', desc: '선·호의 클릭한 쪽 끝을 정한 만큼 늘리거나 줄여요. 전체 길이나 % 로도 맞출 수 있어요.', steps: ['LEN 입력 후 Enter', '늘릴 길이 입력 (줄이려면 -5 처럼) — T 는 전체 길이, P 는 퍼센트', '바꿀 쪽 끝 근처를 클릭 (계속 클릭, Enter 로 끝)'], tip: '길이는 치수 숫자 기준이에요. 클릭 안 하고 객체를 고르기만 하려면 Enter.',
  fn: async (app) => {
    sel1(app);
    const k = kOf(app);
    let mode = 'DE';
    let val = await app.getNumber('늘릴 길이 (줄이려면 -) 또는 [전체 길이(T)/퍼센트(P)]' + kTxt(k), app._lenD != null ? app._lenD : 10, { keywords: [KW('T', '전체 길이'), KW('P', '퍼센트')] });
    if (val === 'T') { mode = 'T'; val = await app.getNumber('전체 길이' + kTxt(k), app._lenT || 100); app._lenT = val; }
    else if (val === 'P') { mode = 'P'; val = await app.getNumber('퍼센트 (예: 150 은 1.5배)', app._lenP || 100); app._lenP = val; }
    else app._lenD = val;
    const plan = (e, p) => {
      const P = Path.of(app, e); if (!P || P.closed) return { err: '닫힌 도형은 길이를 바꿀 수 없어요' };
      const n = P.pcs.length; const atEnd = Path.nearest(P, p).s > n / 2; const idx = atEnd ? n - 1 : 0; const q = P.pcs[idx];
      const L = Path.len(P.pcs); let dL;
      if (mode === 'DE') dL = val / k; else if (mode === 'T') dL = val / k - L; else dL = L * (val / 100 - 1);
      const nl = Pc.len(q) + dL; if (nl <= 1e-9) return { err: '너무 짧아져요' };
      let nq;
      if (q.t === 'L') { const d = G.unit(G.sub(q.b, q.a)); nq = atEnd ? { t: 'L', a: q.a, b: G.add(q.a, G.mul(d, nl)) } : { t: 'L', a: G.sub(q.b, G.mul(d, nl)), b: q.b }; }
      else { const sw = Math.sign(q.sw) * nl / q.r; if (Math.abs(sw) >= TAU) return { err: '호가 한 바퀴를 넘어가요' }; nq = atEnd ? { t: 'A', c: q.c, r: q.r, s: q.s, sw } : { t: 'A', c: q.c, r: q.r, s: q.s + q.sw - sw, sw }; }
      const pcs = P.pcs.slice(); pcs[idx] = nq; return { out: { pcs, closed: false }, show: [nq] };
    };
    for (;;) {
      const r = await pickPt(app, '바꿀 쪽 끝 근처 클릭 (끝내려면 Enter):', { pick: true, noSnap: true, preview: (q) => { const e = hitObj(app, q, Path.ok); if (!e) return null; try { const pl = plan(e, q); return pl.err ? null : prevPcs(pl.show, BLUE, 2); } catch (err) { return null; } } });
      if (!r || typeof r === 'string') break;
      const e = hitObj(app, r, Path.ok); if (!e) { app.log('거기엔 선·호가 없어요', 'err'); continue; }
      const pl = plan(e, r); if (pl.err) { app.log(pl.err, 'err'); continue; }
      app.begin('길이 바꾸기'); W.replace(app, e, [pl.out]); app.commit();
      app.log('길이 = ' + fmtN(Path.len(pl.out.pcs) * k), 'ok');
    }
  } });

// ----- 그리기 -----
Cmds.add({ name: 'ARC', alias: ['A'], cat: '그리기', title: '호', desc: '세 점을 지나는 호를 그려요. C 를 누르면 중심 → 시작점 → 끝점 순서로 그려요.', steps: ['A 입력 후 Enter', '시작점 클릭 (또는 C 로 중심부터)', '지나갈 점 클릭', '끝점 클릭'], tip: '중심으로 그릴 때는 시작점에서 반시계 방향으로 그려져요.',
  fn: async (app) => {
    const r1 = await pickPt(app, '호의 시작점 지정 또는 [중심(C)]:', { keywords: [KW('C', '중심')] }); if (!r1) return;
    const mk = (A) => { const [a0, a1] = W.arcDeg(A); return DXF.mkArc(app.doc, A.c, A.r, a0, a1, Make.layer(app)); };
    if (r1 === 'C') {
      const c = await pickPt(app, '호의 중심점:'); if (!c || typeof c === 'string') return;
      const s = await pickPt(app, '시작점:', { base: c, preview: (q) => [{ circle: [c, G.dist(c, q)], dash: true }] }); if (!s || typeof s === 'string') return;
      const R = G.dist(c, s); const a0 = G.ang(c, s);
      const e = await pickPt(app, '끝점 (또는 각도 입력):', { base: c, allowText: true, numText: true, preview: (q) => prevPcs([{ t: 'A', c, r: R, s: a0, sw: G.normA(G.ang(c, q) - a0) || TAU }], null, 1) }); if (!e) return;
      let sw; if (e.text !== undefined) { const v = parseFloat(e.text); if (!isFinite(v)) return; sw = v * D2R; } else sw = G.normA(G.ang(c, e) - a0) || TAU;
      app.begin('호'); app.add(mk({ c, r: R, s: a0, sw })); app.commit(); return;
    }
    if (typeof r1 === 'string') return;
    const p2 = await pickPt(app, '두 번째 점 (지나갈 점):', { base: r1 }); if (!p2 || typeof p2 === 'string') return;
    const p3 = await pickPt(app, '끝점:', { base: p2, rubber: false, preview: (q) => { const A = arc3(r1, p2, q); return A ? [{ poly: Pc.pts({ t: 'A', ...A }) }] : null; } }); if (!p3 || typeof p3 === 'string') return;
    const A = arc3(r1, p2, p3); if (!A) { app.log('세 점이 한 줄 위에 있어서 호를 그릴 수 없어요', 'err'); return; }
    app.begin('호'); app.add(mk(A)); app.commit();
    app.log(`반지름 = ${fmtN(A.r * app.dimK(A.c))}`);
  } });
Cmds.add({ name: 'ELLIPSE', alias: ['EL'], cat: '그리기', title: '타원', desc: '축의 두 끝점과 다른 축 길이로 타원을 그려요. C 를 누르면 중심부터 그려요.', steps: ['EL 입력 후 Enter', '축 끝점 클릭 → 반대쪽 끝점 클릭 (또는 C → 중심 → 축 끝점)', '다른 축 반지름 (클릭 또는 숫자)'], tip: '숫자는 치수 숫자 기준 반지름(절반 길이)이에요.',
  fn: async (app) => {
    const r1 = await pickPt(app, '타원 축의 끝점 지정 또는 [중심(C)]:', { keywords: [KW('C', '중심')] }); if (!r1) return;
    let c, ax;
    if (r1 === 'C') { c = await pickPt(app, '타원 중심:'); if (!c || typeof c === 'string') return; ax = await pickPt(app, '축 끝점:', { base: c }); if (!ax || typeof ax === 'string') return; }
    else { if (typeof r1 === 'string') return; const p2 = await pickPt(app, '축의 다른 끝점:', { base: r1 }); if (!p2 || typeof p2 === 'string') return; c = G.mid(r1, p2); ax = p2; }
    const axisD = G.unit(G.sub(ax, c));
    const otherOf = (q) => Math.abs(G.cross(axisD, G.sub(q, c)));
    const r = await pickPt(app, '다른 축 반지름 (클릭 또는 숫자):', { base: c, allowText: true, numText: true, preview: (q) => { const f = ellFrom(c, ax, otherOf(q)); return f ? [{ poly: tessEll(c, f.mj, f.ratio, 0, TAU), closed: true }] : null; } });
    if (!r) return;
    const b = r.text !== undefined ? parseFloat(r.text) / app.dimK(c) : otherOf(r);
    const f = ellFrom(c, ax, b); if (!f) { app.log('크기가 0 이에요', 'err'); return; }
    app.begin('타원'); app.add(mkEllipse(app, c, f.mj, f.ratio)); app.commit();
  } });
Cmds.add({ name: 'HATCH', alias: ['H', 'BH'], cat: '그리기', title: '해치 (빗금·채우기)', desc: '닫힌 영역 안쪽을 클릭하면 빗금(사선)이나 꽉 채움으로 칠해요. 선 4개로 된 사각형처럼 따로 떨어진 선으로 둘러싸여 있어도 찾아줘요.', steps: ['H 입력 후 Enter', 'P 로 무늬 고르기 (사선 / 격자 사선 / 격자 / 꽉 채움) — 처음엔 사선', 'S 로 간격(배율) 바꾸기', '칠할 곳 안쪽 클릭 (여러 곳 계속, Enter 로 끝)'], tip: '영역은 지금 화면에 보이는 선으로 찾아요 — 너무 크면 화면에 다 보이게 하고 하세요. 안에 있는 원·닫힌 폴리선(구멍)은 빼고 칠해요.',
  fn: async (app) => {
    sel1(app);
    if (!app.doc.modern) { app.log('이 도면(R12 형식)에는 해치를 넣을 수 없어요', 'err'); return; }
    const hs = app.settings.hatch || (app.settings.hatch = { pat: 'ANSI31', scale: 0 });
    app.begin('해치'); let n = 0;
    for (;;) {
      const lab = PATS[hs.pat] ? PATS[hs.pat].label : hs.pat;
      const r = await pickPt(app, `칠할 곳 안쪽 클릭 또는 [무늬(P)/간격(S)]  (지금: ${lab}, 간격 ${hs.scale ? '×' + fmtK(hs.scale) : '자동'}):`, { pick: true, noSnap: true, keywords: [KW('P', '무늬'), KW('S', '간격')] });
      if (!r) break;
      if (r === 'P') { const t = await app.getText('무늬 [사선(1)/격자 사선(2)/격자(3)/꽉 채움(4)]:', { keywords: [KW('1', '사선'), KW('2', '격자 사선'), KW('3', '격자'), KW('4', '꽉 채움')] }); const m = { 1: 'ANSI31', 2: 'ANSI37', 3: 'NET', 4: 'SOLID' }[String(t).trim()]; if (m) { hs.pat = m; app.saveSettings(); } continue; }
      if (r === 'S') { const v = await app.getNumber('간격 배율 (1 = 3.175 간격, 0 = 자동)', hs.scale || 0); if (v >= 0) { hs.scale = v; app.saveSettings(); } continue; }
      if (typeof r === 'string') continue;
      const B = Bnd.find(app, r);
      if (B.err) { app.log(B.err, 'err'); continue; }
      let sc = hs.scale;
      if (!sc) { const pp = Path.pts(B.loop); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of pp) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); } const target = Math.min(x1 - x0, y1 - y0) / 12; sc = Math.max(1e-6, target / 3.175); const e10 = Math.pow(10, Math.floor(Math.log10(sc))); sc = [1, 2, 5, 10].map((m) => m * e10).reduce((a, b) => (Math.abs(b - sc) < Math.abs(a - sc) ? b : a)); }
      app.add(mkHatch(app, [B.loop].concat(B.holes), hs.pat, sc, r)); app.viewer.redraw(); n++;
      app.log(`칠했어요${B.holes.length ? ` (구멍 ${B.holes.length}개 빼고)` : ''}`, 'ok');
    }
    app.commit();
  } });

// ----- 재기·치수 -----
const areaOfEnt = (app, e) => {
  if (e.type === 'ELLIPSE') { const q = app.viewer.prims(e)[0]; if (!q || !q.ell) return null; const a = G.len(q.ell.mj); const full = Math.abs(DXF.getNum(e.raw, 42, TAU) - DXF.getNum(e.raw, 41, 0)) >= TAU - 1e-6; if (!full) return null; const b = a * q.ell.ratio; return { area: Math.PI * a * b, per: Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b))) }; }
  if (e.type === 'HATCH') { const q = app.viewer.prims(e)[0]; if (!q) return null; let s = 0; for (const l of q.loops) { let a = 0; for (let i = 0; i < l.length; i++) { const p = l[i], n = l[(i + 1) % l.length]; a += p[0] * n[1] - n[0] * p[1]; } s += a / 2; } return { area: Math.abs(s), per: null }; }
  const P = Path.of(app, e); if (!P) return null;
  if (!P.closed) { const a = P.pcs; const st = Pc.start(a[0]), en = Pc.end(a[a.length - 1]); if (G.dist(st, en) > 1e-9) return { area: Math.abs(Bnd.area(a.concat([{ t: 'L', a: en, b: st }]))), per: Path.len(a), open: true }; }
  return { area: Math.abs(Bnd.area(P.pcs)), per: Path.len(P.pcs) };
};
Cmds.add({ name: 'AREA', alias: ['AA'], cat: '치수', title: '면적 재기', desc: '점을 차례로 찍어 둘러싼 면적과 둘레를 보여줘요. O 는 원·닫힌 폴리선을 골라서, I 는 영역 안쪽을 클릭해서 바로 재요.', steps: ['AA 입력 후 Enter', '꼭짓점을 차례로 클릭 → Enter (또는 O 객체 / I 안쪽 클릭)', '아래 명령줄에 면적·둘레 표시'], tip: '치수 축척이 있으면 치수 숫자 기준으로 바꿔서 보여줘요. I(안쪽 클릭)는 안에 있는 구멍(원 등)을 뺀 면적도 같이 알려줘요.',
  fn: async (app) => {
    sel1(app);
    const k = app.dimK(app.mouse && app.mouse.w); const kk = Math.abs(k - 1) > 1e-9;
    const show = (area, per, extra) => { const msg = `면적 = ${fmtN(area * k * k)}${per != null ? `,  둘레 = ${fmtN(per * k)}` : ''}${extra || ''}${kk ? `   (치수 축척 ×${fmtK(k)} 반영)` : ''}`; app.log(msg, 'ok'); UI.toast(msg); };
    const r = await pickPt(app, '첫 번째 꼭짓점 지정 또는 [객체(O)/안쪽 클릭(I)]:', { keywords: [KW('O', '객체'), KW('I', '안쪽 클릭')] });
    if (!r) return;
    if (r === 'O') {
      let e = await app.getEnt('원·닫힌 폴리선·타원·해치 선택:', { filter: (x) => Path.ok(x) || x.type === 'ELLIPSE' || x.type === 'HATCH' }); if (!e) return;
      // 해치와 원(선)이 겹쳐 있으면 정확한 원·선 쪽을 씀 (해치는 곡선을 잘게 나눈 근삿값이라 조금 작게 나옴)
      if (e.type === 'HATCH') { const e2 = app.viewer.hitTest(app.mouse.w, 5 * App.TOL / app.viewer.scale, (x) => Path.ok(x) || x.type === 'ELLIPSE'); if (e2) e = e2; }
      const a = areaOfEnt(app, e); if (!a) { app.log('이 객체는 면적을 잴 수 없어요', 'err'); return; }
      show(a.area, a.per, a.open ? '  (열린 선이라 끝끼리 이은 것으로 계산)' : ''); return;
    }
    if (r === 'I') {
      const p = await pickPt(app, '잴 영역 안쪽 클릭:', { pick: true, noSnap: true }); if (!p || typeof p === 'string') return;
      const B = Bnd.find(app, p); if (B.err) { app.log(B.err, 'err'); return; }
      const hA = B.holes.reduce((s, h) => s + Math.abs(Bnd.area(h)), 0);
      show(B.area, Path.len(B.loop), B.holes.length ? `   / 구멍 ${B.holes.length}개 뺀 면적 = ${fmtN((B.area - hA) * k * k)}` : '');
      app.viewer.redraw(); return;
    }
    if (typeof r === 'string') return;
    const pts = [r];
    for (;;) {
      const q = await pickPt(app, '다음 점 (끝내려면 Enter):', { base: pts[pts.length - 1], preview: (c) => [{ poly: pts.concat([c]), closed: true, dash: true, color: GREEN }] });
      if (!q || typeof q === 'string') break;
      pts.push(q);
    }
    if (pts.length < 3) { app.log('점을 3개 이상 찍어 주세요', 'err'); return; }
    let a = 0, per = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], n = pts[(i + 1) % pts.length]; a += p[0] * n[1] - n[0] * p[1]; per += G.dist(p, n); }
    show(Math.abs(a / 2), per);
  } });
Cmds.add({ name: 'ID', cat: '치수', title: '좌표 보기', desc: '클릭한 점의 X, Y 좌표를 보여줘요.', steps: ['ID 입력 후 Enter', '점 클릭 (끝점·중심에 자석처럼 붙어요)'], tip: '도면 원래 좌표(원점 기준)예요.',
  fn: async (app) => { const p = await pickPt(app, '점 지정:'); if (!p || typeof p === 'string') return; const msg = `X = ${fmtN(p[0])},  Y = ${fmtN(p[1])}`; app.log(msg, 'ok'); UI.toast(msg); } });

const contDim = async (app, base) => {
  const st0 = app.dimStyle(app._lastDim && app._lastDim.p2);
  let last = app._lastDim && app._lastDim.doc === app.doc ? app._lastDim : null;
  for (;;) {
    if (!last) {
      const e = await app.getEnt('이어 갈 직선 치수 선택:', { filter: (x) => !!linDimOf(x) }); if (!e) return;
      const d = linDimOf(e); const m = app.mouse.w;
      last = G.dist(m, d.p1) < G.dist(m, d.p2) ? { p1: d.p2, p2: d.p1, loc: d.loc, theta: d.theta } : { p1: d.p1, p2: d.p2, loc: d.loc, theta: d.theta };
      last.doc = app.doc;
    }
    const st = app.dimStyle(last.p2) || st0;
    const t = last.theta * D2R; const nrm = [-Math.sin(t), Math.cos(t)];
    const sideS = Math.sign(G.dot(G.sub(last.loc, last.p1), nrm)) || 1;
    const gap = Math.max(st.txt * 2.2, st.asz * 3);
    const mk = (p) => {
      if (base) { const n = (last.n || 0) + 1; return { p1: last.base || last.p1, p2: p, loc: G.add(last.locBase || last.loc, G.mul(nrm, sideS * gap * n)), theta: last.theta, n, base: last.base || last.p1, locBase: last.locBase || last.loc }; }
      return { p1: last.p2, p2: p, loc: last.loc, theta: last.theta };
    };
    const p = await pickPt(app, (base ? '다음 점 (기준선에서 재기)' : '다음 점 (이어서 재기)') + ' 또는 [치수 다시 고르기(S)] (끝내려면 Enter):', { keywords: [KW('S', '치수 고르기')], rubber: false, preview: (c) => { const d = mk(c); return G.dist(d.p1, c) > 1e-9 ? dimPreview2(app, DimGeo.linear(d.p1, d.p2, d.loc, d.theta, st, false)) : null; } });
    if (!p) return;
    if (p === 'S') { last = null; continue; }
    if (typeof p === 'string') return;
    const d = mk(p);
    app.begin('치수');
    const r = Make.dim(app, 'rot', { p1: d.p1, p2: d.p2, loc: d.loc, theta: d.theta });
    app.commit();
    app.log('치수 = ' + DimGeo.fmtNum(r.g.value * st.lfac, st.dec));
    last = Object.assign(d, { doc: app.doc });
    app._lastDim = last;
  }
};
const dimPreview2 = (app, g) => { const c = app.settings.dim.color; const col = c === 7 || c === 256 ? (app.viewer.dark ? '#fff' : '#000') : c === 5 && app.viewer.dark ? '#3d6dff' : ACI[c]; return g.prims.map((q) => (q.k === 'line' ? { seg: [q.a, q.b], color: col } : q.k === 'fill' ? { fill: q.pts, color: col } : { text: { p: q.p, h: q.h, rot: q.rot, str: q.str }, color: col })); };
Cmds.add({ name: 'DIMCONTINUE', alias: ['DCO'], cat: '치수', title: '연속 치수', desc: '방금 넣은 직선 치수(DLI·DAL) 끝에서 이어서, 같은 줄에 치수를 줄줄이 넣어요.', steps: ['DLI 로 치수 하나 넣기', 'DCO 입력 후 Enter', '다음 점들을 차례로 클릭 (Enter 로 끝)'], tip: '방금 넣은 치수가 없으면 이어 갈 치수를 클릭하라고 물어봐요 (클릭한 쪽 반대 끝에서 이어져요). S 로 다른 치수를 다시 골라요.',
  fn: (app) => { app.dimSizeHint && app.dimSizeHint(); return contDim(app, false); } });
Cmds.add({ name: 'DIMBASELINE', alias: ['DBA'], cat: '치수', title: '기준선 치수', desc: '방금 넣은 직선 치수의 첫 점을 기준으로, 한 칸씩 바깥으로 쌓으며 치수를 넣어요.', steps: ['DLI 로 치수 하나 넣기', 'DBA 입력 후 Enter', '다음 점들을 차례로 클릭 (Enter 로 끝)'], tip: '모두 같은 기준점에서 잰 길이가 나와요. 칸 간격은 글자 크기에 맞춰 자동이에요.',
  fn: (app) => { app.dimSizeHint && app.dimSizeHint(); return contDim(app, true); } });
Cmds.add({ name: 'LEADER', alias: ['LE', 'QLEADER'], cat: '번호·글자', title: '지시선 (화살표 + 글자)', desc: '화살표로 가리키고 끝에 글자를 써요. 측정 위치·메모 표시할 때 좋아요.', steps: ['LE 입력 후 Enter', '화살표 끝(가리킬 곳) 클릭', '꺾이는 점·글자 놓을 곳 클릭 (Enter 로 다음)', '글자 쓰고 Enter (빈 줄에서 Enter 로 끝)'], tip: '글자 크기·화살표 크기·색은 치수 설정(DST)을 따라가요. 글자는 더블클릭으로 고칠 수 있어요.',
  fn: async (app) => {
    const tip = await pickPt(app, '화살표 끝 (가리킬 곳) 지정:'); if (!tip || typeof tip === 'string') return;
    const pts = [tip];
    for (;;) {
      const q = await pickPt(app, pts.length < 2 ? '다음 점 지정:' : '다음 점 (글자 쓰려면 Enter):', { base: pts[pts.length - 1], preview: (c) => [{ poly: pts.concat([c]) }] });
      if (!q || typeof q === 'string') break;
      pts.push(q); if (pts.length >= 3) break;
    }
    if (pts.length < 2) return;
    const st = app.dimStyle(tip); const color = app.settings.dim.color; const layer = Make.layer(app); const doc = app.doc;
    const last = pts[pts.length - 1], prev = pts[pts.length - 2];
    const right = last[0] >= prev[0];
    const land = G.add(last, [right ? st.txt : -st.txt, 0]);
    app.begin('지시선');
    for (let i = 0; i + 1 < pts.length; i++) app.add(DXF.mkLine(doc, pts[i], pts[i + 1], layer, color));
    app.add(DXF.mkLine(doc, last, land, layer, color));
    const a = []; DimGeo.arrow(a, tip, G.unit(G.sub(pts[1], tip)), st.asz); if (a[0]) app.add(DXF.mkSolid(doc, a[0].pts, layer, color));
    app.viewer.redraw();
    let tp = G.add(land, [right ? st.txt * 0.4 : -st.txt * 0.4, 0]); let lines = 0;
    for (;;) {
      app.setPrompt('글자 입력 (빈 줄에서 Enter 하면 끝):');
      const s = await UI.inlineText(app, [tp[0], tp[1] - st.txt / 2], st.txt, 0);
      if (!s) break;
      const style = Make.hasKorean(s) ? Make.kStyle(doc) : null;
      app.add(DXF.mkText(doc, tp, st.txt, s, 0, layer, color, right ? 0 : 2, 2, style)); app.viewer.redraw();
      tp = G.add(tp, [0, -st.txt * 5 / 3]); lines++;
    }
    app.commit();
  } });

window.Edit2 = { Path, Pc, Geo, W, TE, FC, Join, Brk, Bnd, mkHatch, arc3, linDimOf };
})();
