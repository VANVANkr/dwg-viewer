// ===== 화면 그리기 / 스냅 / 선택 =====
'use strict';

// ---------- AutoCAD 색 번호표 ----------
const ACI = (() => {
  const t = new Array(256);
  const fixed = ['#000000', '#FF0000', '#FFFF00', '#00FF00', '#00FFFF', '#0000FF', '#FF00FF', '#FFFFFF', '#808080', '#C0C0C0'];
  for (let i = 0; i < 10; i++) t[i] = fixed[i];
  const vals = [1, 1, 0.8, 0.8, 0.6, 0.6, 0.5, 0.5, 0.3, 0.3];
  for (let i = 10; i < 250; i++) {
    const hue = Math.floor((i - 10) / 10) * 15;
    const j = (i - 10) % 10;
    const v = vals[j], s = j % 2 === 0 ? 1 : 0.5;
    const c = v * s, x = c * (1 - Math.abs(((hue / 60) % 2) - 1)), m = v - c;
    let r, g, b;
    if (hue < 60) [r, g, b] = [c, x, 0]; else if (hue < 120) [r, g, b] = [x, c, 0]; else if (hue < 180) [r, g, b] = [0, c, x];
    else if (hue < 240) [r, g, b] = [0, x, c]; else if (hue < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x];
    const h2 = (n) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
    t[i] = '#' + h2(r) + h2(g) + h2(b);
  }
  const grays = [0x33, 0x5b, 0x84, 0xad, 0xd6, 0xff];
  for (let i = 0; i < 6; i++) { const g = grays[i].toString(16).padStart(2, '0'); t[250 + i] = '#' + g + g + g; }
  return t;
})();
const COLOR_NAMES = { 1: '빨강', 2: '노랑', 3: '초록', 4: '하늘', 5: '파랑', 6: '자홍', 7: '흰색/검정', 8: '회색', 9: '연회색', 0: '블록 따라감', 256: '레이어 따라감' };
const colorName = (c) => COLOR_NAMES[c] || ('색 ' + c);
const hexOfTrue = (v) => '#' + (v & 0xffffff).toString(16).padStart(6, '0');

// ---------- 기하 도우미 ----------
const G = {
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]),
  sub: (a, b) => [a[0] - b[0], a[1] - b[1]],
  add: (a, b) => [a[0] + b[0], a[1] + b[1]],
  mul: (a, k) => [a[0] * k, a[1] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1],
  cross: (a, b) => a[0] * b[1] - a[1] * b[0],
  len: (a) => Math.hypot(a[0], a[1]),
  unit: (a) => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; },
  perp: (a) => [-a[1], a[0]],
  mid: (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
  ang: (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]),
  polar: (p, ang, d) => [p[0] + Math.cos(ang) * d, p[1] + Math.sin(ang) * d],
  normA: (a) => { a %= Math.PI * 2; if (a < 0) a += Math.PI * 2; return a; },
  // 점이 각도 범위(반시계 a0→a1) 안?
  inArc: (a, a0, a1) => { const span = G.normA(a1 - a0) || Math.PI * 2; return G.normA(a - a0) <= span + 1e-9; },
  segDist: (p, a, b) => {
    const d = G.sub(b, a); const L = G.dot(d, d);
    let t = L ? G.dot(G.sub(p, a), d) / L : 0; t = Math.max(0, Math.min(1, t));
    return G.dist(p, [a[0] + d[0] * t, a[1] + d[1] * t]);
  },
  segNear: (p, a, b) => {
    const d = G.sub(b, a); const L = G.dot(d, d);
    let t = L ? G.dot(G.sub(p, a), d) / L : 0; t = Math.max(0, Math.min(1, t));
    return [a[0] + d[0] * t, a[1] + d[1] * t];
  },
  lineLine: (a, b, c, d, segs) => {
    const r = G.sub(b, a), s = G.sub(d, c); const den = G.cross(r, s);
    if (Math.abs(den) < 1e-12) return null;
    const t = G.cross(G.sub(c, a), s) / den, u = G.cross(G.sub(c, a), r) / den;
    if (segs && (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9)) return null;
    return [a[0] + r[0] * t, a[1] + r[1] * t];
  },
  lineCircle: (a, b, c, rad) => {
    const d = G.sub(b, a); const f = G.sub(a, c);
    const A = G.dot(d, d), B = 2 * G.dot(f, d), C = G.dot(f, f) - rad * rad;
    let disc = B * B - 4 * A * C; if (disc < 0 || !A) return [];
    disc = Math.sqrt(disc);
    const out = [];
    for (const t of [(-B - disc) / (2 * A), (-B + disc) / (2 * A)]) if (t >= -1e-9 && t <= 1 + 1e-9) out.push([a[0] + d[0] * t, a[1] + d[1] * t]);
    return out;
  },
  circleCircle: (c1, r1, c2, r2) => {
    const d = G.dist(c1, c2); if (d > r1 + r2 + 1e-9 || d < Math.abs(r1 - r2) - 1e-9 || d === 0) return [];
    const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d); const h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
    const p = [c1[0] + (c2[0] - c1[0]) * a / d, c1[1] + (c2[1] - c1[1]) * a / d];
    return [[p[0] + h * (c2[1] - c1[1]) / d, p[1] - h * (c2[0] - c1[0]) / d], [p[0] - h * (c2[1] - c1[1]) / d, p[1] + h * (c2[0] - c1[0]) / d]];
  },
  // 볼록(bulge) 호 → 중심/반지름/각도
  bulgeArc: (a, b, bulge) => {
    const th = 4 * Math.atan(bulge);
    const d = G.dist(a, b); const r = d / (2 * Math.sin(th / 2));
    const m = G.mid(a, b); const h = r * Math.cos(th / 2);
    const u = G.unit(G.sub(b, a)); const n = G.perp(u);
    const c = [m[0] + n[0] * h, m[1] + n[1] * h];
    let a0 = G.ang(c, a), a1 = G.ang(c, b);
    if (bulge < 0) [a0, a1] = [a1, a0];
    return { c, r: Math.abs(r), a0, a1 };
  },
  ptInPoly: (p, pts) => {
    let ins = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if (((yi > p[1]) !== (yj > p[1])) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) ins = !ins;
    }
    return ins;
  },
  segRect: (a, b, r) => { // r = [x0,y0,x1,y1]
    const inside = (p) => p[0] >= r[0] && p[0] <= r[2] && p[1] >= r[1] && p[1] <= r[3];
    if (inside(a) || inside(b)) return true;
    const c = [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]];
    for (let i = 0; i < 4; i++) if (G.lineLine(a, b, c[i], c[(i + 1) % 4], true)) return true;
    return false;
  },
};
window.G = G;

// ---------- 글자 ----------
const FONT_FAMILY = "'Malgun Gothic','맑은 고딕','Apple SD Gothic Neo',sans-serif";
const EM_PER_H = 1 / 0.74; // 글자 높이 → 글꼴 크기
const measureCtx = document.createElement('canvas').getContext('2d');
measureCtx.font = '100px ' + FONT_FAMILY;
const measureCache = new Map();
const textWidth = (str, h, wf) => {
  let w = measureCache.get(str);
  if (w === undefined) { w = measureCtx.measureText(str).width / 100; if (measureCache.size < 50000) measureCache.set(str, w); }
  return w * h * EM_PER_H * (wf || 1);
};
// %%c 같은 특수 코드
const cadText = (s) => DXF.unescapeU(s || '')
  .replace(/%%[cC]/g, 'Ø').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±').replace(/%%%/g, '%')
  .replace(/%%[uUoOkK]/g, '').replace(/%%(\d{3})/g, (m, n) => String.fromCharCode(+n));
// MTEXT 서식 → 줄/조각
const parseMText = (s, baseH) => {
  s = DXF.unescapeU(s || '');
  const lines = [[]];
  let h = baseH; let color = null; let buf = '';
  const stack = [];
  const flush = () => { if (buf) { lines[lines.length - 1].push({ t: cadText(buf), h, color }); buf = ''; } };
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\\') {
      const n = s[i + 1];
      if (n === 'P' || n === 'n') { flush(); lines.push([]); i++; continue; }
      if (n === '~') { buf += ' '; i++; continue; }
      if (n === '\\' || n === '{' || n === '}') { buf += n; i++; continue; }
      if (n === 'S') { // 쌓기 a^b; a/b; a#b;
        const end = s.indexOf(';', i);
        const body = s.slice(i + 2, end < 0 ? s.length : end);
        const parts = body.split(/[\^/#]/);
        buf += parts[0] + (parts[1] !== undefined ? '/' + parts[1] : '');
        i = end < 0 ? s.length : end; continue;
      }
      if (n === 'H') {
        const end = s.indexOf(';', i); const v = s.slice(i + 2, end);
        flush();
        if (v.endsWith('x') || v.endsWith('X')) h = h * (parseFloat(v) || 1); else h = parseFloat(v) || h;
        i = end < 0 ? s.length : end; continue;
      }
      if (n === 'C') { const end = s.indexOf(';', i); flush(); color = parseInt(s.slice(i + 2, end), 10); i = end; continue; }
      if ('fFAQWTpcl'.indexOf(n) >= 0 && n !== 'l') { const end = s.indexOf(';', i); i = end < 0 ? s.length : end; continue; }
      if ('LlOoKk'.indexOf(n) >= 0) { i++; continue; }
      buf += n || ''; i++; continue;
    }
    if (ch === '{') { flush(); stack.push([h, color]); continue; }
    if (ch === '}') { flush(); const t = stack.pop(); if (t) { h = t[0]; color = t[1]; } continue; }
    buf += ch;
  }
  flush();
  return lines;
};

// ---------- 해치 경계 읽기 ----------
const parseHatch = (raw) => {
  const out = { loops: [], solid: false, pat: [], scale: 1, angle: 0 };
  out.solid = DXF.int(DXF.get(raw, 70, '0')) === 1;
  let i = DXF.idx(raw, 91);
  if (i < 0) return out;
  const nPaths = DXF.int(raw[i][1]); i++;
  const next = (code) => { while (i < raw.length && raw[i][0] !== code) i++; return i; };
  const num = (k) => DXF.num(raw[k][1]);
  for (let p = 0; p < nPaths && i < raw.length; p++) {
    next(92); const flag = DXF.int(raw[i][1]); i++;
    const loop = [];
    if (flag & 2) {
      next(72); const hasB = DXF.int(raw[i][1]); i++;
      next(73); const closed = DXF.int(raw[i][1]); i++;
      next(93); const nv = DXF.int(raw[i][1]); i++;
      const vs = []; const bs = [];
      for (let v = 0; v < nv; v++) { next(10); vs.push([num(i), num(i + 1)]); i += 2; let b = 0; if (raw[i] && raw[i][0] === 42) { b = num(i); i++; } bs.push(hasB ? b : 0); }
      for (let v = 0; v < vs.length; v++) {
        const a = vs[v], b = vs[(v + 1) % vs.length];
        loop.push(a);
        if (v === vs.length - 1 && !closed && false) break;
        if (bs[v]) { const arc = G.bulgeArc(a, b, bs[v]); tessArc(arc.c, arc.r, arc.a0, arc.a1, bs[v] < 0).slice(1, -1).forEach((q) => loop.push(q)); }
      }
    } else {
      next(93); const ne = DXF.int(raw[i][1]); i++;
      for (let e = 0; e < ne; e++) {
        next(72); const et = DXF.int(raw[i][1]); i++;
        if (et === 1) { next(10); const a = [num(i), num(i + 1)]; i += 2; next(11); const b = [num(i), num(i + 1)]; i += 2; loop.push(a, b); }
        else if (et === 2) {
          next(10); const c = [num(i), num(i + 1)]; i += 2; next(40); const r = num(i); i++;
          next(50); let s = num(i) * Math.PI / 180, en = num(i + 1) * Math.PI / 180; i += 2;
          let ccw = 1; if (raw[i] && raw[i][0] === 73) { ccw = DXF.int(raw[i][1]); i++; }
          if (!ccw) { const pts = tessArc(c, r, -en, -s, false); pts.reverse().forEach((q) => loop.push(q)); }
          else tessArc(c, r, s, en, false).forEach((q) => loop.push(q));
        } else if (et === 3) {
          next(10); const c = [num(i), num(i + 1)]; i += 2; next(11); const mj = [num(i), num(i + 1)]; i += 2;
          next(40); const ratio = num(i); i++; next(50); let s = num(i) * Math.PI / 180, en = num(i + 1) * Math.PI / 180; i += 2;
          let ccw = 1; if (raw[i] && raw[i][0] === 73) { ccw = DXF.int(raw[i][1]); i++; }
          const pts = tessEll(c, mj, ratio, ccw ? s : -en, ccw ? en : -s);
          if (!ccw) pts.reverse();
          pts.forEach((q) => loop.push(q));
        } else if (et === 4) {
          next(94); const deg = DXF.int(raw[i][1]); i++;
          next(95); const nk = DXF.int(raw[i][1]); i++;
          const nc = DXF.int(raw[i][1]); i++;
          const knots = []; for (let k = 0; k < nk; k++) { next(40); knots.push(num(i)); i++; }
          const cps = []; const ws = [];
          for (let k = 0; k < nc; k++) { next(10); cps.push([num(i), num(i + 1)]); i += 2; if (raw[i] && raw[i][0] === 42) { ws.push(num(i)); i++; } }
          bspline(deg, knots, cps, ws.length === cps.length ? ws : null).forEach((q) => loop.push(q));
        }
      }
    }
    if (loop.length > 1) out.loops.push(loop);
  }
  // 무늬선
  const pi = DXF.idx(raw, 78, i);
  if (pi >= 0) {
    i = pi; const nl = DXF.int(raw[i][1]); i++;
    for (let l = 0; l < nl; l++) {
      next(53); const ang = num(i) * Math.PI / 180; i++;
      next(43); const base = [num(i), num(i + 1)]; i += 2;
      next(45); const off = [num(i), num(i + 1)]; i += 2;
      next(79); const nd = DXF.int(raw[i][1]); i++;
      const dashes = []; for (let d = 0; d < nd; d++) { next(49); dashes.push(num(i)); i++; }
      out.pat.push({ ang, base, off, dashes });
    }
  }
  return out;
};

// ---------- 곡선 나누기 ----------
const tessArc = (c, r, a0, a1, cw) => {
  let span = cw ? -(G.normA(a0 - a1) || Math.PI * 2) : (G.normA(a1 - a0) || Math.PI * 2);
  const n = Math.max(4, Math.min(256, Math.ceil(Math.abs(span) / (Math.PI / 36))));
  const out = [];
  for (let i = 0; i <= n; i++) { const a = a0 + span * i / n; out.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); }
  return out;
};
const tessEll = (c, mj, ratio, t0, t1) => {
  let span = G.normA(t1 - t0); if (span < 1e-9) span = Math.PI * 2;
  const mn = [-mj[1] * ratio, mj[0] * ratio];
  const n = Math.max(8, Math.min(256, Math.ceil(span / (Math.PI / 36))));
  const out = [];
  for (let i = 0; i <= n; i++) { const t = t0 + span * i / n; out.push([c[0] + mj[0] * Math.cos(t) + mn[0] * Math.sin(t), c[1] + mj[1] * Math.cos(t) + mn[1] * Math.sin(t)]); }
  return out;
};
const bspline = (deg, knots, cps, ws) => {
  const n = cps.length;
  if (n < 2) return cps.slice();
  if (!knots || knots.length !== n + deg + 1) return cps.slice();
  const out = [];
  const t0 = knots[deg], t1 = knots[n];
  const steps = Math.min(400, Math.max(16, n * 8));
  for (let s = 0; s <= steps; s++) {
    let t = t0 + (t1 - t0) * s / steps; if (s === steps) t = t1 - 1e-10 * (t1 - t0 || 1);
    let k = deg; while (k < n - 1 && t >= knots[k + 1]) k++;
    const d = [];
    for (let j = 0; j <= deg; j++) { const p = cps[k - deg + j]; const w = ws ? ws[k - deg + j] : 1; d.push([p[0] * w, p[1] * w, w]); }
    for (let r = 1; r <= deg; r++) for (let j = deg; j >= r; j--) {
      const i = k - deg + j; const den = knots[i + deg - r + 1] - knots[i]; const a = den ? (t - knots[i]) / den : 0;
      d[j] = [(1 - a) * d[j - 1][0] + a * d[j][0], (1 - a) * d[j - 1][1] + a * d[j][1], (1 - a) * d[j - 1][2] + a * d[j][2]];
    }
    out.push([d[deg][0] / d[deg][2], d[deg][1] / d[deg][2]]);
  }
  return out;
};

// ---------- 치수 그림 계산 (새 치수 + 블록 없는 치수) ----------
// 반환: [{k:'line',a,b,part}, {k:'fill',pts,part}, {k:'arc',...,part}, {k:'text', p, h, rot, str, part}]
const DimGeo = {
  // 각도 글자: 소수(1.111°) 또는 도분초(1°6'40")
  fmtAng: (deg, st) => {
    if (st.aunit !== 'dms') return DimGeo.fmtNum(deg, st.adec) + '%%d';
    let t = Math.round(Math.abs(deg) * 3600);
    const d = Math.floor(t / 3600); t -= d * 3600;
    const m = Math.floor(t / 60); const s = t - m * 60;
    return (deg < 0 ? '-' : '') + d + '%%d' + m + "'" + s + '"';
  },
  fmtNum: (v, dec) => {
    const s = v.toFixed(Math.max(0, dec));
    return s;
  },
  arrow: (out, tip, dir, asz) => {
    // 닫힌 채움 화살표: tip 에서 dir 쪽으로 길이 asz
    const n = G.perp(dir); const w = asz / 6;
    const b = [tip[0] + dir[0] * asz, tip[1] + dir[1] * asz];
    out.push({ k: 'fill', pts: [tip, [b[0] + n[0] * w, b[1] + n[1] * w], [b[0] - n[0] * w, b[1] - n[1] * w]], part: 'dim' });
  },
  readable: (deg) => { let a = ((deg % 360) + 360) % 360; if (a > 90.0001 && a <= 270.0001) a -= 180; return a; },
  linear: (p1, p2, loc, thetaDeg, st, aligned) => {
    const out = [];
    const th = thetaDeg * Math.PI / 180;
    const d = [Math.cos(th), Math.sin(th)], n = [-d[1], d[0]];
    const q1 = G.add(p1, G.mul(n, G.dot(G.sub(loc, p1), n)));
    const q2 = G.add(p2, G.mul(n, G.dot(G.sub(loc, p2), n)));
    const ext = (p, q) => {
      const v = G.sub(q, p); const L = G.len(v);
      if (L < st.exo + 1e-9) return;
      const u = G.mul(v, 1 / L);
      out.push({ k: 'line', a: G.add(p, G.mul(u, st.exo)), b: G.add(q, G.mul(u, st.exe)), part: 'ext' });
    };
    ext(p1, q1); ext(p2, q2);
    const value = aligned ? G.dist(p1, p2) : Math.abs(G.dot(G.sub(p2, p1), d));
    const dl = G.dist(q1, q2);
    const u = dl > 1e-12 ? G.unit(G.sub(q2, q1)) : d;
    const str = st.prefix + DimGeo.fmtNum(value * (st.lfac || 1), st.dec) + st.suffix;
    const tw = textWidth(cadText(str), st.txt, 1);
    if (dl >= 2 * st.asz + 0.5 * st.asz) {
      out.push({ k: 'line', a: q1, b: q2, part: 'dim' });
      DimGeo.arrow(out, q1, u, st.asz); DimGeo.arrow(out, q2, G.mul(u, -1), st.asz);
    } else {
      out.push({ k: 'line', a: G.add(q1, G.mul(u, -st.asz * 2)), b: G.add(q2, G.mul(u, st.asz * 2)), part: 'dim' });
      DimGeo.arrow(out, q1, G.mul(u, -1), st.asz); DimGeo.arrow(out, q2, u, st.asz);
    }
    const rot = DimGeo.readable(Math.atan2(u[1], u[0]) * 180 / Math.PI);
    const rr = rot * Math.PI / 180; const up = [-Math.sin(rr), Math.cos(rr)];
    let tp;
    if (st.textPos) tp = st.textPos;
    else {
      const m = G.mid(q1, q2);
      tp = G.add(m, G.mul(up, st.gap + st.txt / 2));
      if (dl < tw + 2 * st.asz && dl < 2.5 * st.asz) tp = G.add(tp, G.mul([Math.cos(rr), Math.sin(rr)], (dl / 2 + st.asz * 2 + tw / 2 + st.gap)));
    }
    out.push({ k: 'text', p: tp, h: st.txt, rot, str, part: 'text' });
    return { prims: out, value, textMid: tp };
  },
  radial: (c, r, P, st, dia) => {
    const out = [];
    let u = G.sub(P, c); if (G.len(u) < 1e-9) u = [1, 0]; u = G.unit(u);
    const q = G.add(c, G.mul(u, r));
    const value = dia ? 2 * r : r;
    const str = (dia ? '%%c' : 'R') + DimGeo.fmtNum(value * (st.lfac || 1), st.dec) + st.suffix;
    const tw = textWidth(cadText(str), st.txt, 1);
    const outside = G.dist(P, c) > r;
    let far = null;
    if (dia) far = G.sub(c, G.mul(u, r));
    if (outside) {
      out.push({ k: 'line', a: dia ? far : q, b: P, part: 'dim' });
      DimGeo.arrow(out, q, u, st.asz);
      if (dia) DimGeo.arrow(out, far, G.mul(u, -1), st.asz);
      // 수평 받침선 + 글자
      const right = u[0] >= 0;
      const land = G.add(P, [right ? st.asz : -st.asz, 0]);
      out.push({ k: 'line', a: P, b: land, part: 'dim' });
      out.push({ k: 'text', p: G.add(land, [right ? (tw / 2 + st.gap) : -(tw / 2 + st.gap), 0]), h: st.txt, rot: 0, str, part: 'text' });
    } else {
      out.push({ k: 'line', a: dia ? far : c, b: q, part: 'dim' });
      DimGeo.arrow(out, q, G.mul(u, -1), st.asz);
      if (dia) DimGeo.arrow(out, far, u, st.asz);
      const rot = DimGeo.readable(Math.atan2(u[1], u[0]) * 180 / Math.PI);
      const rr = rot * Math.PI / 180;
      const base = dia ? c : G.mid(c, q);
      out.push({ k: 'text', p: G.add(base, G.mul([-Math.sin(rr), Math.cos(rr)], st.gap + st.txt / 2)), h: st.txt, rot, str, part: 'text' });
    }
    return { prims: out, value, chord: q, far };
  },
  angular: (O, a1, a2, rad, st, ext1, ext2) => {
    // a1→a2 반시계 호
    const out = [];
    const span = G.normA(a2 - a1);
    const pts = tessArc(O, rad, a1, a2, false);
    for (let i = 0; i + 1 < pts.length; i++) out.push({ k: 'line', a: pts[i], b: pts[i + 1], part: 'dim', arcPiece: true });
    const p1 = G.polar(O, a1, rad), p2 = G.polar(O, a2, rad);
    const t1 = [-Math.sin(a1), Math.cos(a1)], t2 = [Math.sin(a2), -Math.cos(a2)];
    if (span * rad > 2.5 * st.asz) { DimGeo.arrow(out, p1, t1, st.asz); DimGeo.arrow(out, p2, t2, st.asz); }
    else { DimGeo.arrow(out, p1, G.mul(t1, -1), st.asz); DimGeo.arrow(out, p2, G.mul(t2, -1), st.asz); }
    // 보조선 (선 끝에서 호까지)
    const extTo = (e, ang) => {
      if (!e) return;
      const dE = G.dist(O, e);
      if (dE + 1e-9 < rad) out.push({ k: 'line', a: G.polar(O, ang, dE + st.exo), b: G.polar(O, ang, rad + st.exe), part: 'ext' });
      else if (dE - st.exo > rad) out.push({ k: 'line', a: G.polar(O, ang, dE - st.exo), b: G.polar(O, ang, rad - st.exe), part: 'ext' });
    };
    extTo(ext1, a1); extTo(ext2, a2);
    const am = a1 + span / 2;
    const deg = span * 180 / Math.PI;
    const str = DimGeo.fmtAng(deg, st);
    const rot = DimGeo.readable(am * 180 / Math.PI - 90);
    out.push({ k: 'text', p: G.polar(O, am, rad + st.gap + st.txt / 2), h: st.txt, rot, str, part: 'text' });
    return { prims: out, value: span };
  },
};
window.DimGeo = DimGeo;

// ---------- 화면 ----------
class Viewer {
  constructor(base, over, app) {
    this.base = base; this.over = over; this.app = app;
    this.bctx = base.getContext('2d'); this.octx = over.getContext('2d');
    this.scale = 1; this.cx = 0; this.cy = 0; this.rot = 0;
    this.doc = null;
    this.dark = true;
    this.layers = new Map();
    this.dirty = true;
    this.snapshot = null;
    this.blockCache = new Map();
    this.ltypes = new Map();
    this.styles = new Map();
    this.dimvars = {};
    this.hl = new Set();
    this.dpr = window.devicePixelRatio || 1;
  }
  resize() {
    const r = this.base.parentElement.getBoundingClientRect();
    this.dpr = window.devicePixelRatio || 1;
    for (const c of [this.base, this.over]) {
      c.width = Math.max(1, Math.round(r.width * this.dpr)); c.height = Math.max(1, Math.round(r.height * this.dpr));
      c.style.width = r.width + 'px'; c.style.height = r.height + 'px';
    }
    this.W = r.width; this.H = r.height;
    this.redraw();
  }
  // 화면 행렬 (월드 → 화면 px)
  matrix() {
    const c = Math.cos(this.rot), s = Math.sin(this.rot), k = this.scale;
    const a = k * c, b = k * s, cc = k * s, d = -k * c;
    return [a, b, cc, d, this.W / 2 - (a * this.cx + cc * this.cy), this.H / 2 - (b * this.cx + d * this.cy)];
  }
  w2s(p) { const M = this.matrix(); return [M[0] * p[0] + M[2] * p[1] + M[4], M[1] * p[0] + M[3] * p[1] + M[5]]; }
  s2w(p) { const M = DXF.Xf.inv(this.matrix()); return [M[0] * p[0] + M[2] * p[1] + M[4], M[1] * p[0] + M[3] * p[1] + M[5]]; }
  viewRect() {
    const pts = [[0, 0], [this.W, 0], [this.W, this.H], [0, this.H]].map((p) => this.s2w(p));
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }

  setDoc(doc) {
    this.doc = doc;
    this.blockCache.clear();
    this.loadTables();
    for (const e of doc.ents) { e.prims = null; e.bbox = null; e.snapGeo = null; }
    this.zoomExtents();
  }
  loadTables() {
    const doc = this.doc;
    this.layers = new Map();
    const lt = DXF.table(doc, 'LAYER');
    if (lt) for (const en of lt.entries) {
      const name = DXF.get(en.raw, 2, '0');
      const c = DXF.int(DXF.get(en.raw, 62, '7'));
      const tc = DXF.get(en.raw, 420);
      const flags = DXF.int(DXF.get(en.raw, 70, '0'));
      const plot = DXF.get(en.raw, 290);
      this.layers.set(name.toUpperCase(), { name, color: Math.abs(c) || 7, tcolor: tc !== undefined ? DXF.int(tc) : null, on: c >= 0, frozen: (flags & 1) !== 0, locked: (flags & 4) !== 0, ltype: DXF.get(en.raw, 6, 'CONTINUOUS'), entry: en, plot: plot === undefined || DXF.int(plot) !== 0 });
    }
    if (!this.layers.has('0')) this.layers.set('0', { name: '0', color: 7, on: true, frozen: false, ltype: 'CONTINUOUS' });
    this.ltypes = new Map();
    const ltt = DXF.table(doc, 'LTYPE');
    if (ltt) for (const en of ltt.entries) {
      const name = (DXF.get(en.raw, 2, '') || '').toUpperCase();
      const pat = []; for (const p of en.raw) if (p[0] === 49) pat.push(DXF.num(p[1]));
      this.ltypes.set(name, pat);
    }
    this.styles = new Map();
    const stt = DXF.table(doc, 'STYLE');
    if (stt) for (const en of stt.entries) {
      const name = (DXF.get(en.raw, 2, '') || '').toUpperCase();
      this.styles.set(name, { wf: DXF.getNum(en.raw, 41, 1) || 1, obl: DXF.getNum(en.raw, 50, 0), font: DXF.get(en.raw, 3, ''), h: DXF.getNum(en.raw, 40, 0) });
    }
    this.ltscale = DXF.num(DXF.hget(doc, '$LTSCALE') || '1') || 1;
    // 현재 치수 스타일 값
    const dv = { 40: 1, 140: 2.5, 41: 2.5, 42: 0.625, 44: 1.25, 147: 0.625, 271: 2, 179: 0, 144: 1 };
    const hv = (name, code, def) => { const v = DXF.hget(doc, name); return v === undefined ? def : DXF.num(v); };
    dv[40] = hv('$DIMSCALE', 40, 1) || 1; dv[140] = hv('$DIMTXT', 40, 2.5); dv[41] = hv('$DIMASZ', 40, 2.5); dv[42] = hv('$DIMEXO', 40, 0.625); dv[44] = hv('$DIMEXE', 40, 1.25); dv[147] = hv('$DIMGAP', 40, 0.625); dv[271] = hv('$DIMDEC', 70, 2); dv[144] = hv('$DIMLFAC', 40, 1);
    const ds = DXF.tableEntry(doc, 'DIMSTYLE', DXF.dimStyleName(doc));
    if (ds) for (const code of [40, 140, 41, 42, 44, 147, 271, 179, 144]) { const v = DXF.get(ds.raw, code); if (v !== undefined) dv[code] = DXF.num(v); }
    this.dimvars = dv;
  }
  layer(name) { return this.layers.get((name || '0').toUpperCase()) || { name, color: 7, on: true, frozen: false, ltype: 'CONTINUOUS' }; }

  // ----- 화면 맞추기 -----
  extents(ents) {
    let b = null;
    for (const e of ents || this.doc.ents) {
      if (e.paper && !ents) continue;
      if (!ents && !this.visible(e)) continue;
      const bb = this.bbox(e); if (!bb) continue;
      if (e.type === 'XLINE' || e.type === 'RAY') continue;
      if (!b) b = bb.slice(); else { b[0] = Math.min(b[0], bb[0]); b[1] = Math.min(b[1], bb[1]); b[2] = Math.max(b[2], bb[2]); b[3] = Math.max(b[3], bb[3]); }
    }
    return b;
  }
  zoomExtents() {
    if (!this.doc) return;
    const b = this.extents();
    if (!b) { this.scale = 1; this.cx = 0; this.cy = 0; this.redraw(); return; }
    this.zoomRect(b, 0.06);
  }
  zoomRect(b, margin) {
    const w = Math.max(b[2] - b[0], 1e-6), h = Math.max(b[3] - b[1], 1e-6);
    // 회전을 고려한 크기
    const c = Math.abs(Math.cos(this.rot)), s = Math.abs(Math.sin(this.rot));
    const ww = w * c + h * s, hh = w * s + h * c;
    this.scale = Math.min(this.W / ww, this.H / hh) * (1 - (margin || 0) * 2);
    if (!isFinite(this.scale) || this.scale <= 0) this.scale = 1;
    this.cx = (b[0] + b[2]) / 2; this.cy = (b[1] + b[3]) / 2;
    this.redraw();
  }
  zoomAt(sp, f) {
    const w = this.s2w(sp);
    this.scale *= f;
    const w2 = this.s2w(sp);
    this.cx += w[0] - w2[0]; this.cy += w[1] - w2[1];
    this.viewChanged();
  }
  panPx(dx, dy) {
    const a = this.s2w([0, 0]), b = this.s2w([dx, dy]);
    this.cx -= b[0] - a[0]; this.cy -= b[1] - a[1];
  }

  // ----- 보이기 판단 -----
  visible(e, parentLayer) {
    if (e.invisible) return false;
    let ln = e.layer;
    if (parentLayer && ln === '0') ln = parentLayer;
    const L = this.layer(ln);
    return L.on && !L.frozen;
  }
  colorOf(e, parentColor, parentLayer) {
    let ci = e.color;
    if (e.tcolor !== null && e.tcolor !== undefined && ci !== 0 && ci !== 256) return hexOfTrue(e.tcolor);
    if (e.tcolor !== null && e.tcolor !== undefined && DXF.get(e.raw, 62) === undefined) return hexOfTrue(e.tcolor);
    if (ci === 0) return parentColor || this.c7();
    if (ci === 256) {
      let ln = e.layer; if (parentLayer && ln === '0') ln = parentLayer;
      const L = this.layer(ln);
      if (L.tcolor !== null && L.tcolor !== undefined) return hexOfTrue(L.tcolor);
      ci = L.color;
    }
    if (ci === 7) return this.c7();
    // 검정 배경에서 파랑이 잘 안 보여서 화면에서만 조금 밝게 (인쇄·저장은 그대로)
    if (ci === 5 && this.dark && !this.printMode) return '#3d6dff';
    return ACI[ci] || this.c7();
  }
  c7() { return this.printMode ? (this.printDark ? '#FFFFFF' : '#000000') : (this.dark ? '#FFFFFF' : '#000000'); }

  // ----- 객체 → 그리기 조각 -----
  prims(e) {
    if (e.prims) return e.prims;
    const r = e.raw; const P = [];
    try {
      switch (e.type) {
        case 'LINE': P.push({ k: 'seg', a: DXF.pt(r, 10), b: DXF.pt(r, 11) }); break;
        case 'XLINE': case 'RAY': P.push({ k: 'xline', p: DXF.pt(r, 10), d: G.unit(DXF.pt(r, 11)), ray: e.type === 'RAY' }); break;
        case 'POINT': P.push({ k: 'point', p: DXF.pt(r, 10) }); break;
        case 'CIRCLE': P.push({ k: 'circle', c: DXF.pt(r, 10), r: DXF.getNum(r, 40, 0) }); break;
        case 'ARC': P.push({ k: 'arc', c: DXF.pt(r, 10), r: DXF.getNum(r, 40, 0), a0: DXF.getNum(r, 50, 0) * Math.PI / 180, a1: DXF.getNum(r, 51, 0) * Math.PI / 180 }); break;
        case 'ELLIPSE': {
          const c = DXF.pt(r, 10), mj = DXF.pt(r, 11), ratio = DXF.getNum(r, 40, 1);
          P.push({ k: 'poly', pts: tessEll(c, mj, ratio, DXF.getNum(r, 41, 0), DXF.getNum(r, 42, Math.PI * 2)), closed: false, ell: { c, mj, ratio } });
          break;
        }
        case 'LWPOLYLINE': {
          const pts = [], bul = [];
          let cw = DXF.getNum(r, 43, 0);
          for (let i = 0; i < r.length; i++) {
            if (r[i][0] === 10) { pts.push([DXF.num(r[i][1]), r[i + 1] && r[i + 1][0] === 20 ? DXF.num(r[i + 1][1]) : 0]); bul.push(0); }
            else if (r[i][0] === 42 && bul.length) bul[bul.length - 1] = DXF.num(r[i][1]);
            else if (r[i][0] === 40 && pts.length && !cw) cw = DXF.num(r[i][1]);
          }
          const closed = (DXF.int(DXF.get(r, 70, '0')) & 1) === 1;
          P.push({ k: 'poly', pts, bul, closed, w: cw });
          break;
        }
        case 'POLYLINE': {
          const fl = DXF.int(DXF.get(r, 70, '0'));
          if (fl & 16 || fl & 64) { // 3D 메쉬/면: 꼭짓점만 이어서
            const pts = (e.kids || []).filter((v) => !(DXF.int(DXF.get(v.raw, 70, '0')) & 128)).map((v) => DXF.pt(v.raw, 10));
            P.push({ k: 'poly', pts, closed: false });
            break;
          }
          const pts = [], bul = [];
          for (const v of e.kids || []) {
            const vf = DXF.int(DXF.get(v.raw, 70, '0'));
            if (vf & 16) continue; // 스플라인 조정점
            pts.push(DXF.pt(v.raw, 10)); bul.push(DXF.getNum(v.raw, 42, 0));
          }
          P.push({ k: 'poly', pts, bul, closed: (fl & 1) === 1, w: DXF.getNum(r, 40, 0) });
          break;
        }
        case 'SPLINE': {
          const deg = DXF.int(DXF.get(r, 71, '3'));
          const knots = []; for (const p of r) if (p[0] === 40) knots.push(DXF.num(p[1]));
          const ws = []; for (const p of r) if (p[0] === 41) ws.push(DXF.num(p[1]));
          const cps = DXF.pts(r, 10);
          let pts = cps.length ? bspline(deg, knots, cps, ws.length === cps.length ? ws : null) : DXF.pts(r, 11);
          P.push({ k: 'poly', pts, closed: (DXF.int(DXF.get(r, 70, '0')) & 1) === 1 && false, spline: true });
          break;
        }
        case 'SOLID': case 'TRACE': {
          const a = DXF.pt(r, 10), b = DXF.pt(r, 11), c = DXF.pt(r, 12), d = DXF.pt(r, 13, c);
          let pts = [a, b, d, c];
          if (DXF.getNum(r, 230, 1) < 0) pts = pts.map((p) => [-p[0], p[1]]);
          P.push({ k: 'fill', pts });
          break;
        }
        case '3DFACE': P.push({ k: 'poly', pts: [DXF.pt(r, 10), DXF.pt(r, 11), DXF.pt(r, 12), DXF.pt(r, 13)], closed: true }); break;
        case 'TEXT': case 'ATTRIB': case 'ATTDEF': {
          if (e.type === 'ATTRIB' && (DXF.int(DXF.get(r, 70, '0')) & 1)) break; // 숨긴 속성
          const hj = DXF.int(DXF.get(r, 72, '0'));
          const vj = DXF.int(DXF.get(r, e.type === 'TEXT' ? 73 : 74, '0'));
          const p10 = DXF.pt(r, 10);
          const p = (hj || vj) && DXF.idx(r, 11) >= 0 ? DXF.pt(r, 11) : p10;
          const st = this.styles.get((DXF.get(r, 7, 'STANDARD') || '').toUpperCase()) || { wf: 1, obl: 0 };
          let h = DXF.getNum(r, 40, 0) || st.h || 2.5;
          let wf = DXF.getNum(r, 41, st.wf || 1) || 1;
          let rot = DXF.getNum(r, 50, 0);
          const gen = DXF.int(DXF.get(r, 71, '0'));
          let str = cadText(e.type === 'ATTDEF' ? (DXF.get(r, 2, '') || '') : (DXF.get(r, 1, '') || ''));
          const mir = DXF.getNum(r, 230, 1) < 0;
          let pp = p, p1 = p10;
          if (mir) { pp = [-p[0], p[1]]; p1 = [-p10[0], p10[1]]; }
          if (hj === 3 || hj === 5) { // 맞춤/채움: 두 점 사이
            const p2 = DXF.pt(r, 11);
            const L = G.dist(p10, p2); rot = G.ang(p10, p2) * 180 / Math.PI;
            const w = textWidth(str, h, wf) || 1;
            if (hj === 3) h = h * L / w; else wf = wf * L / w;
            P.push({ k: 'text', p: p10, h, rot, wf, str, hj: 0, vj: 0, mirX: (gen & 2), mirY: (gen & 4) });
          } else P.push({ k: 'text', p: pp, h, rot: mir ? -rot : rot, wf, str, hj: hj === 4 ? 1 : hj, vj: hj === 4 ? 2 : vj, mirX: !!(gen & 2) !== mir, mirY: !!(gen & 4) });
          break;
        }
        case 'MTEXT': {
          const p = DXF.pt(r, 10);
          let txt = ''; for (const q of r) if (q[0] === 3) txt += q[1]; txt += DXF.get(r, 1, '') || '';
          const h = DXF.getNum(r, 40, 2.5);
          let rot = 0;
          if (DXF.idx(r, 11) >= 0) { const v = DXF.pt(r, 11); rot = Math.atan2(v[1], v[0]) * 180 / Math.PI; }
          else rot = DXF.getNum(r, 50, 0) * 180 / Math.PI;
          const st = this.styles.get((DXF.get(r, 7, 'STANDARD') || '').toUpperCase()) || { wf: 1 };
          P.push({ k: 'mtext', p, h, rot, width: DXF.getNum(r, 41, 0), attach: DXF.int(DXF.get(r, 71, '1')), lines: parseMText(txt, h), spacing: DXF.getNum(r, 44, 1) || 1, wf: st.wf || 1 });
          break;
        }
        case 'INSERT': {
          const name = DXF.get(r, 2, '');
          const p = DXF.pt(r, 10);
          const sx = DXF.getNum(r, 41, 1), sy = DXF.getNum(r, 42, 1);
          const rot = DXF.getNum(r, 50, 0) * Math.PI / 180;
          const cols = Math.max(1, DXF.int(DXF.get(r, 70, '1'))), rows = Math.max(1, DXF.int(DXF.get(r, 71, '1')));
          const cs = DXF.getNum(r, 44, 0), rs = DXF.getNum(r, 45, 0);
          const blk = this.doc.blocks.get(name.toUpperCase());
          if (blk) {
            for (let ri = 0; ri < rows; ri++) for (let ci = 0; ci < cols; ci++) {
              const c = Math.cos(rot), s = Math.sin(rot);
              const off = [ci * cs, ri * rs];
              const tp = [p[0] + c * off[0] - s * off[1], p[1] + s * off[0] + c * off[1]];
              // M = T(p) R S T(-base)
              const M = [c * sx, s * sx, -s * sy, c * sy, 0, 0];
              const bb = DXF.Xf.vec(M, blk.base);
              M[4] = tp[0] - bb[0]; M[5] = tp[1] - bb[1];
              P.push({ k: 'insert', blk, M });
            }
          }
          if (e.kids) for (const a of e.kids) if (a.type === 'ATTRIB') P.push({ k: 'ent', ent: a });
          break;
        }
        case 'DIMENSION': {
          const name = DXF.get(r, 2, '');
          const blk = name && this.doc.blocks.get(name.toUpperCase());
          if (blk && blk.ents.length) {
            const ip = DXF.pt(r, 12, [0, 0]);
            P.push({ k: 'insert', blk, M: [1, 0, 0, 1, ip[0] - blk.base[0], ip[1] - blk.base[1]] });
          } else {
            const g = this.dimGeoOf(e);
            if (g) for (const q of g.prims) {
              if (q.k === 'line') P.push({ k: 'seg', a: q.a, b: q.b });
              else if (q.k === 'fill') P.push({ k: 'fill', pts: q.pts });
              else if (q.k === 'text') P.push({ k: 'mtext', p: q.p, h: q.h, rot: q.rot, width: 0, attach: 5, lines: parseMText(q.str, q.h), spacing: 1, wf: 1 });
            }
          }
          break;
        }
        case 'LEADER': {
          const pts = DXF.pts(r, 10);
          P.push({ k: 'poly', pts, closed: false });
          if (DXF.int(DXF.get(r, 71, '1')) && pts.length > 1) {
            const asz = (this.dimvars[41] || 2.5) * (this.dimvars[40] || 1);
            const out = []; DimGeo.arrow(out, pts[0], G.unit(G.sub(pts[1], pts[0])), asz);
            P.push({ k: 'fill', pts: out[0].pts });
          }
          break;
        }
        case 'HATCH': {
          const h = parseHatch(r);
          let loops = h.loops;
          if (DXF.getNum(r, 230, 1) < 0) loops = loops.map((l) => l.map((p) => [-p[0], p[1]]));
          const pat = DXF.get(r, 2, '');
          P.push({ k: 'hatch', loops, solid: h.solid || (pat || '').toUpperCase() === 'SOLID', pat: h.pat });
          break;
        }
        case 'IMAGE': case 'WIPEOUT': {
          const p = DXF.pt(r, 10), u = DXF.pt(r, 11), v = DXF.pt(r, 12), sz = DXF.pt(r, 13, [1, 1]);
          const U = G.mul(u, sz[0]), V = G.mul(v, sz[1]);
          if (e.type === 'IMAGE') P.push({ k: 'poly', pts: [p, G.add(p, U), G.add(G.add(p, U), V), G.add(p, V)], closed: true });
          break;
        }
        case 'MLINE': {
          const pts = DXF.pts(r, 11);
          P.push({ k: 'poly', pts, closed: false });
          break;
        }
        default: break;
      }
    } catch (err) { console.warn('그리기 오류', e.type, err); }
    e.prims = P;
    return P;
  }
  dimStyleOf(e) {
    const dv = Object.assign({}, this.dimvars);
    const dsName = DXF.get(e.raw, 3);
    if (dsName) {
      const ds = DXF.tableEntry(this.doc, 'DIMSTYLE', dsName);
      if (ds) for (const code of [40, 140, 41, 42, 44, 147, 271, 179, 144]) { const v = DXF.get(ds.raw, code); if (v !== undefined) dv[code] = DXF.num(v); }
    }
    const ov = DXF.getDimOverrides(e.raw);
    for (const k of Object.keys(ov)) dv[k] = DXF.num(ov[k][1]);
    const sc = dv[40] || 1;
    return { txt: dv[140] * sc, asz: dv[41] * sc, exo: dv[42] * sc, exe: dv[44] * sc, gap: Math.abs(dv[147]) * sc, dec: Math.round(dv[271]), adec: Math.round(dv[179] || 0), prefix: '', suffix: '', lfac: dv[144] || 1 };
  }
  dimGeoOf(e) {
    const r = e.raw;
    const type = DXF.int(DXF.get(r, 70, '0')) & 7;
    const st = this.dimStyleOf(e);
    const tp = DXF.pt(r, 11);
    const userText = DXF.get(r, 1, '');
    let g = null;
    try {
      if (type === 0 || type === 1) {
        const p1 = DXF.pt(r, 13), p2 = DXF.pt(r, 14), loc = DXF.pt(r, 10);
        const th = type === 1 ? G.ang(p1, p2) * 180 / Math.PI : DXF.getNum(r, 50, 0);
        g = DimGeo.linear(p1, p2, loc, th, Object.assign({}, st, { textPos: tp }), type === 1);
      } else if (type === 4) {
        const c = DXF.pt(r, 10), q = DXF.pt(r, 15);
        g = DimGeo.radial(c, G.dist(c, q), tp, st, false);
      } else if (type === 3) {
        const f = DXF.pt(r, 10), q = DXF.pt(r, 15);
        const c = G.mid(f, q);
        g = DimGeo.radial(c, G.dist(c, q), tp, st, true);
      } else if (type === 2) {
        const a = DXF.pt(r, 13), b = DXF.pt(r, 14), c = DXF.pt(r, 15), d = DXF.pt(r, 10), arcP = DXF.pt(r, 16);
        const O = G.lineLine(a, b, c, d, false);
        if (O) {
          const fit = DimHelp.angSector(O, a, b, c, d, arcP);
          g = DimGeo.angular(O, fit.a1, fit.a2, G.dist(O, arcP), st, fit.e1, fit.e2);
        }
      }
    } catch (err) { g = null; }
    if (g && userText && userText !== '<>' && g.prims) {
      for (const q of g.prims) if (q.k === 'text') q.str = userText.replace('<>', q.str);
    }
    return g;
  }

  // ----- 블록 경계 -----
  blockBox(blk) {
    if (blk._bbox !== undefined) return blk._bbox;
    blk._bbox = null; // 재귀 방지
    let b = null;
    for (const e of blk.ents) {
      if (e.type === 'ATTDEF') continue;
      const bb = this.bbox(e, true); if (!bb) continue;
      if (!b) b = bb.slice(); else { b[0] = Math.min(b[0], bb[0]); b[1] = Math.min(b[1], bb[1]); b[2] = Math.max(b[2], bb[2]); b[3] = Math.max(b[3], bb[3]); }
    }
    blk._bbox = b;
    return b;
  }
  bbox(e) {
    if (e.bbox !== undefined && e.bbox !== null) return e.bbox;
    const P = this.prims(e);
    let b = null;
    const add = (p) => { if (!isFinite(p[0]) || !isFinite(p[1])) return; if (!b) b = [p[0], p[1], p[0], p[1]]; else { if (p[0] < b[0]) b[0] = p[0]; if (p[1] < b[1]) b[1] = p[1]; if (p[0] > b[2]) b[2] = p[0]; if (p[1] > b[3]) b[3] = p[1]; } };
    for (const q of P) {
      switch (q.k) {
        case 'seg': add(q.a); add(q.b); break;
        case 'xline': add(q.p); break;
        case 'point': add(q.p); break;
        case 'circle': add([q.c[0] - q.r, q.c[1] - q.r]); add([q.c[0] + q.r, q.c[1] + q.r]); break;
        case 'arc': tessArc(q.c, q.r, q.a0, q.a1, false).forEach(add); break;
        case 'poly': q.pts.forEach(add); if (q.bul) for (let i = 0; i < q.pts.length; i++) if (q.bul[i]) { const nb = q.pts[(i + 1) % q.pts.length]; const a = G.bulgeArc(q.pts[i], nb, q.bul[i]); tessArc(a.c, a.r, a.a0, a.a1, false).forEach(add); } break;
        case 'fill': q.pts.forEach(add); break;
        case 'hatch': q.loops.forEach((l) => l.forEach(add)); break;
        case 'text': case 'mtext': this.textBox(q).forEach(add); break;
        case 'insert': { const bb = this.blockBox(q.blk); if (bb) [[bb[0], bb[1]], [bb[2], bb[1]], [bb[2], bb[3]], [bb[0], bb[3]]].forEach((p) => add(DXF.Xf.apply(q.M, p))); break; }
        case 'ent': { const bb = this.bbox(q.ent); if (bb) { add([bb[0], bb[1]]); add([bb[2], bb[3]]); } break; }
      }
    }
    e.bbox = b;
    return b;
  }
  // 글자 네 모서리 (월드)
  textBox(q) {
    if (q.k === 'text') {
      const w = textWidth(q.str, q.h, q.wf);
      const f = q.hj === 1 ? 0.5 : q.hj === 2 ? 1 : 0;
      const g = q.vj === 2 ? 0.5 : q.vj === 3 ? 1 : 0;
      const x0 = -f * w;
      const y0 = q.vj >= 2 ? -g * q.h - q.h * 0.1 : -q.h * 0.25;
      const y1 = y0 + q.h * 1.35;
      const a = q.rot * Math.PI / 180;
      const sx = q.mirX ? -1 : 1, sy = q.mirY ? -1 : 1;
      const dx = [Math.cos(a) * sx, Math.sin(a) * sx], up = [-Math.sin(a) * sy, Math.cos(a) * sy];
      return [[x0, y0], [x0 + w, y0], [x0 + w, y1], [x0, y1]].map((p) => [q.p[0] + dx[0] * p[0] + up[0] * p[1], q.p[1] + dx[1] * p[0] + up[1] * p[1]]);
    }
    const L = this.layoutMText(q);
    const a = q.rot * Math.PI / 180; const c = Math.cos(a), s = Math.sin(a);
    return [[L.x0, L.y0], [L.x1, L.y0], [L.x1, L.y1], [L.x0, L.y1]].map((p) => [q.p[0] + c * p[0] - s * p[1], q.p[1] + s * p[0] + c * p[1]]);
  }
  layoutMText(q) {
    if (q._lay) return q._lay;
    // 줄바꿈 (폭이 있으면)
    let lines = q.lines;
    if (q.width > 0) {
      const out = [];
      for (const ln of lines) {
        let cur = []; let curW = 0;
        for (const run of ln) {
          const words = run.t.split(/(\s+)/);
          for (const wd of words) {
            if (!wd) continue;
            const ww = textWidth(wd, run.h, q.wf);
            if (curW + ww > q.width * 1.02 && curW > 0 && wd.trim()) { out.push(cur); cur = []; curW = 0; if (!wd.trim()) continue; }
            cur.push({ t: wd, h: run.h, color: run.color }); curW += ww;
          }
        }
        out.push(cur);
      }
      lines = out;
    }
    const gap = q.h * 5 / 3 * (q.spacing || 1);
    const info = lines.map((ln) => { let w = 0, h = q.h; for (const r of ln) { w += textWidth(r.t, r.h, q.wf); h = Math.max(h, r.h); } return { runs: ln, w, h }; });
    const n = info.length;
    const totalH = (n - 1) * gap + q.h;
    const at = q.attach || 1;
    const col = (at - 1) % 3, row = Math.floor((at - 1) / 3);
    const top = row === 0 ? 0 : row === 1 ? totalH / 2 : totalH;
    let maxW = 0; info.forEach((l) => { maxW = Math.max(maxW, l.w); });
    const boxW = q.width > 0 ? Math.max(q.width, maxW) : maxW;
    const out = { lines: [], x0: 0, x1: 0, y0: top - totalH - q.h * 0.25, y1: top + q.h * 0.15 };
    info.forEach((l, i) => {
      const base = top - q.h - i * gap;
      const x = col === 0 ? 0 : col === 1 ? -l.w / 2 : -l.w;
      out.lines.push({ runs: l.runs, x, y: base, w: l.w });
    });
    out.x0 = col === 0 ? 0 : col === 1 ? -boxW / 2 : -boxW;
    out.x1 = out.x0 + boxW;
    q._lay = out;
    return out;
  }

  // ----- 그리기 -----
  redraw() { this.dirty = true; this.app && this.app.requestFrame(); }
  drawBase() {
    const ctx = this.bctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = this.dark ? '#1e2329' : '#ffffff';
    ctx.fillRect(0, 0, this.base.width, this.base.height);
    if (!this.doc) return;
    const M = this.matrix();
    const d = this.dpr;
    this.screenM = M;
    ctx.setTransform(M[0] * d, M[1] * d, M[2] * d, M[3] * d, M[4] * d, M[5] * d);
    this.px = 1 / this.scale; // 월드 단위 1px
    this.vr = this.viewRect();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    this.drawCount = 0;
    const t0 = performance.now();
    // 단순한 선/원/호는 색별로 모아서 한 번에 (빠르게)
    const batch = new Map();
    const minSz = this.px * 0.5;
    for (const e of this.doc.ents) {
      if (e.paper) continue;
      if (!this.visible(e)) continue;
      const bb = this.bbox(e);
      if (bb && e.type !== 'XLINE' && e.type !== 'RAY' && (bb[2] < this.vr[0] || bb[0] > this.vr[2] || bb[3] < this.vr[1] || bb[1] > this.vr[3])) continue;
      if ((e.type === 'LINE' || e.type === 'CIRCLE' || e.type === 'ARC') && this.isSolidLt(e)) {
        const col = this.colorOf(e, null, null);
        let p = batch.get(col); if (!p) { p = new Path2D(); batch.set(col, p); }
        const q = this.prims(e)[0]; if (!q) continue;
        if (q.k === 'seg') { p.moveTo(q.a[0], q.a[1]); p.lineTo(q.b[0], q.b[1]); }
        else if (bb && bb[2] - bb[0] < minSz && bb[3] - bb[1] < minSz) { p.moveTo(bb[0], bb[1]); p.lineTo(bb[0] + this.px, bb[1]); }
        else if (q.k === 'circle') { p.moveTo(q.c[0] + Math.abs(q.r), q.c[1]); p.arc(q.c[0], q.c[1], Math.abs(q.r), 0, Math.PI * 2); }
        else { const sx = q.c[0] + Math.abs(q.r) * Math.cos(q.a0), sy = q.c[1] + Math.abs(q.r) * Math.sin(q.a0); p.moveTo(sx, sy); p.arc(q.c[0], q.c[1], Math.abs(q.r), q.a0, q.a1, false); }
        continue;
      }
      this.drawEnt(ctx, e, null, null, 0);
    }
    ctx.setLineDash([]); ctx.lineWidth = (this.printMode ? this.printLW : 1) * this.px;
    for (const [col, p] of batch) { ctx.strokeStyle = col; ctx.stroke(p); }
    this.lastDrawMs = performance.now() - t0;
    this.drawnM = this.matrix();
    this.base.style.transform = '';
  }
  isSolidLt(e) {
    let lt = (e.ltype || 'BYLAYER').toUpperCase();
    if (lt === 'BYLAYER') lt = (this.layer(e.layer).ltype || 'CONTINUOUS').toUpperCase();
    if (lt === 'CONTINUOUS' || lt === 'BYBLOCK') return true;
    const pat = this.ltypes.get(lt);
    return !pat || !pat.length;
  }
  // 화면만 바뀐 경우: 그림이 무거우면 먼저 늘리거나 옮겨 보여주고 잠시 뒤 다시 그리기
  viewChanged() {
    if (this.lastDrawMs > 35 && this.drawnM && !this.dirty) {
      const A = DXF.Xf.mul(this.matrix(), DXF.Xf.inv(this.drawnM));
      this.base.style.transformOrigin = '0 0';
      this.base.style.transform = `matrix(${A.map((v) => +v.toFixed(6)).join(',')})`;
      clearTimeout(this._vt);
      this._vt = setTimeout(() => this.redraw(), 140);
      this.app && this.app.requestFrame();
    } else this.redraw();
  }
  drawEnt(ctx, e, pColor, pLayer, depth, forceColor) {
    if (depth > 12) return;
    const color = forceColor || this.colorOf(e, pColor, pLayer);
    const lname = pLayer && e.layer === '0' ? pLayer : e.layer;
    const P = this.prims(e);
    ctx.strokeStyle = color; ctx.fillStyle = color;
    const lw = this.printMode ? this.printLW : 1;
    ctx.lineWidth = lw * this.px;
    // 선 종류
    let lt = (e.ltype || 'BYLAYER').toUpperCase();
    if (lt === 'BYLAYER') lt = (this.layer(lname).ltype || 'CONTINUOUS').toUpperCase();
    if (lt === 'BYBLOCK') lt = this._blockLt || 'CONTINUOUS';
    let dash = null;
    if (lt !== 'CONTINUOUS') {
      const pat = this.ltypes.get(lt);
      if (pat && pat.length) {
        const k = this.ltscale * (e.ltscale || 1) * (this._insScale || 1);
        let total = 0; dash = pat.map((v) => { const L = Math.max(Math.abs(v) * k, 0.5 * this.px); total += L; return L; });
        if (total * this.scale < 3) dash = null;
        if (dash && dash.length % 2) dash = dash.concat(dash);
      }
    }
    if (this.hlMode) { dash = [6 * this.px, 4 * this.px]; ctx.lineWidth = 2 * this.px; }
    else if (this.hoverMode) { dash = null; ctx.lineWidth = 2.5 * this.px; }
    ctx.setLineDash(dash || []);
    for (const q of P) {
      switch (q.k) {
        case 'seg': ctx.beginPath(); ctx.moveTo(q.a[0], q.a[1]); ctx.lineTo(q.b[0], q.b[1]); ctx.stroke(); break;
        case 'xline': {
          const L = (this.vr[2] - this.vr[0] + this.vr[3] - this.vr[1]) * 4 + G.dist(q.p, [this.cx, this.cy]) * 2;
          ctx.beginPath(); ctx.moveTo(q.ray ? q.p[0] : q.p[0] - q.d[0] * L, q.ray ? q.p[1] : q.p[1] - q.d[1] * L); ctx.lineTo(q.p[0] + q.d[0] * L, q.p[1] + q.d[1] * L); ctx.stroke(); break;
        }
        case 'point': ctx.fillRect(q.p[0] - this.px, q.p[1] - this.px, 2 * this.px, 2 * this.px); break;
        case 'circle': ctx.beginPath(); ctx.arc(q.c[0], q.c[1], Math.abs(q.r), 0, Math.PI * 2); ctx.stroke(); break;
        case 'arc': ctx.beginPath(); ctx.arc(q.c[0], q.c[1], Math.abs(q.r), q.a0, q.a1, false); ctx.stroke(); break;
        case 'poly': {
          if (q.pts.length < 2) break;
          ctx.beginPath(); ctx.moveTo(q.pts[0][0], q.pts[0][1]);
          const n = q.pts.length;
          for (let i = 0; i < (q.closed ? n : n - 1); i++) {
            const a = q.pts[i], b = q.pts[(i + 1) % n];
            if (q.bul && q.bul[i]) { const arc = G.bulgeArc(a, b, q.bul[i]); ctx.arc(arc.c[0], arc.c[1], arc.r, q.bul[i] > 0 ? arc.a0 : arc.a1, q.bul[i] > 0 ? arc.a1 : arc.a0, q.bul[i] < 0); }
            else ctx.lineTo(b[0], b[1]);
          }
          if (q.closed) ctx.closePath();
          if (q.w && q.w * this.scale > 1.5 && !this.hlMode) { const ow = ctx.lineWidth; ctx.lineWidth = q.w; ctx.lineCap = 'butt'; ctx.stroke(); ctx.lineWidth = ow; ctx.lineCap = 'round'; }
          else ctx.stroke();
          break;
        }
        case 'fill': ctx.beginPath(); ctx.moveTo(q.pts[0][0], q.pts[0][1]); for (let i = 1; i < q.pts.length; i++) ctx.lineTo(q.pts[i][0], q.pts[i][1]); ctx.closePath(); ctx.fill(); ctx.stroke(); break;
        case 'hatch': this.drawHatch(ctx, q, e); break;
        case 'text': this.drawText(ctx, q); break;
        case 'mtext': this.drawMText(ctx, q, color); break;
        case 'insert': {
          const blk = q.blk;
          const bb = this.blockBox(blk);
          if (!bb) break;
          ctx.save();
          ctx.transform(q.M[0], q.M[1], q.M[2], q.M[3], q.M[4], q.M[5]);
          const oldPx = this.px, oldIns = this._insScale, oldLt = this._blockLt;
          const sc = Math.sqrt(Math.abs(q.M[0] * q.M[3] - q.M[1] * q.M[2])) || 1;
          this.px = oldPx / sc; this._insScale = (oldIns || 1) * sc; this._blockLt = lt;
          const sv = this.scale; this.scale = sv * sc;
          for (const be of blk.ents) {
            if (be.type === 'ATTDEF') continue;
            if (!this.visible(be, lname)) continue;
            this.drawEnt(ctx, be, color, lname, depth + 1, forceColor);
          }
          this.scale = sv; this.px = oldPx; this._insScale = oldIns; this._blockLt = oldLt;
          ctx.restore();
          ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = (this.hlMode ? 2 : this.hoverMode ? 2.5 : lw) * this.px; ctx.setLineDash(dash || []);
          break;
        }
        case 'ent': if (this.visible(q.ent)) this.drawEnt(ctx, q.ent, color, lname, depth + 1, forceColor); break;
      }
    }
  }
  drawText(ctx, q) {
    if (!q.str) return;
    const hpx = q.h * this.scale;
    ctx.save();
    ctx.translate(q.p[0], q.p[1]);
    ctx.rotate(q.rot * Math.PI / 180);
    const sgx = q.mirX ? -1 : 1, sgy = q.mirY ? -1 : 1;
    if (hpx < 1.5) { // 너무 작으면 막대로
      const w = textWidth(q.str, q.h, q.wf); const f = q.hj === 1 ? 0.5 : q.hj === 2 ? 1 : 0;
      const g = q.vj === 2 ? 0.5 : q.vj === 3 ? 1 : 0;
      ctx.scale(sgx, sgy);
      ctx.globalAlpha = 0.5; ctx.fillRect(-f * w, -g * q.h, w, q.h); ctx.restore(); return;
    }
    const em = q.h * EM_PER_H;
    ctx.scale(sgx * (q.wf || 1) * em / 100, -sgy * em / 100);
    ctx.font = '100px ' + FONT_FAMILY;
    ctx.textAlign = q.hj === 1 ? 'center' : q.hj === 2 ? 'right' : 'left';
    ctx.textBaseline = 'alphabetic';
    let y = 0;
    const hh = 100 / EM_PER_H;
    if (q.vj === 2) y = hh / 2; else if (q.vj === 3) y = hh; else if (q.vj === 1) y = -hh * 0.18;
    ctx.fillText(q.str, 0, y);
    ctx.restore();
  }
  drawMText(ctx, q, color) {
    const L = this.layoutMText(q);
    const hpx = q.h * this.scale;
    ctx.save();
    ctx.translate(q.p[0], q.p[1]);
    ctx.rotate(q.rot * Math.PI / 180);
    if (hpx < 1.5) {
      ctx.globalAlpha = 0.5;
      for (const ln of L.lines) ctx.fillRect(ln.x, ln.y, ln.w, q.h);
      ctx.restore(); return;
    }
    ctx.font = '100px ' + FONT_FAMILY;
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    for (const ln of L.lines) {
      let x = ln.x;
      for (const run of ln.runs) {
        const em = run.h * EM_PER_H;
        ctx.save();
        ctx.translate(x, ln.y);
        ctx.scale((q.wf || 1) * em / 100, -em / 100);
        if (run.color && run.color !== 256 && run.color !== 0) ctx.fillStyle = run.color === 7 ? this.c7() : (ACI[run.color] || color);
        ctx.fillText(run.t, 0, 0);
        ctx.restore();
        x += textWidth(run.t, run.h, q.wf);
      }
    }
    ctx.restore();
  }
  drawHatch(ctx, q, e) {
    if (!q.loops.length) return;
    const path = new Path2D();
    for (const l of q.loops) { path.moveTo(l[0][0], l[0][1]); for (let i = 1; i < l.length; i++) path.lineTo(l[i][0], l[i][1]); path.closePath(); }
    if (q.solid) { ctx.fill(path, 'evenodd'); return; }
    // 무늬
    if (!q.pat.length) { ctx.save(); ctx.globalAlpha = 0.15; ctx.fill(path, 'evenodd'); ctx.restore(); return; }
    let b = null; for (const l of q.loops) for (const p of l) { if (!b) b = [p[0], p[1], p[0], p[1]]; else { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); } }
    ctx.save();
    ctx.clip(path, 'evenodd');
    const diag = Math.hypot(b[2] - b[0], b[3] - b[1]);
    const cen = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    let budget = 4000;
    for (const pl of q.pat) {
      const d = [Math.cos(pl.ang), Math.sin(pl.ang)];
      const offLen = Math.abs(G.cross(d, pl.off));
      if (offLen < 1e-12) continue;
      const nLines = diag / offLen;
      if (nLines * this.scale * offLen < 1 || nLines > budget) { ctx.globalAlpha = 0.15; ctx.fill(path, 'evenodd'); ctx.globalAlpha = 1; continue; }
      if (offLen * this.scale < 2) { ctx.globalAlpha = 0.25; ctx.fill(path, 'evenodd'); ctx.globalAlpha = 1; continue; }
      budget -= nLines;
      // 기준선에서 중심까지 몇 번째 줄인지
      const n = G.perp(d);
      const offN = G.dot(pl.off, n); const offD = G.dot(pl.off, d);
      const k0 = Math.floor((G.dot(G.sub(cen, pl.base), n) - diag / 2) / offN);
      const k1 = Math.ceil((G.dot(G.sub(cen, pl.base), n) + diag / 2) / offN);
      let dash = null;
      if (pl.dashes.length) { dash = pl.dashes.map((v) => Math.max(Math.abs(v), this.px * 0.8)); if (dash.reduce((a, c) => a + c, 0) * this.scale < 2) dash = null; }
      ctx.setLineDash(dash || []);
      ctx.beginPath();
      for (let k = Math.min(k0, k1); k <= Math.max(k0, k1); k++) {
        const o = G.add(pl.base, [pl.off[0] * k, pl.off[1] * k]);
        // 선 위 중심에 가장 가까운 점
        const t = G.dot(G.sub(cen, o), d);
        let st = G.add(o, G.mul(d, t - diag));
        if (dash) { const per = dash.reduce((a, c) => a + c, 0); const shift = ((t - diag) % per + per) % per; st = G.add(st, G.mul(d, -shift)); }
        const en = G.add(o, G.mul(d, t + diag));
        ctx.moveTo(st[0], st[1]); ctx.lineTo(en[0], en[1]);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // ----- 스냅용 기하 (월드) -----
  snapGeo(e) {
    if (e.snapGeo) return e.snapGeo;
    const g = { segs: [], arcs: [], end: [], mid: [], cen: [], quad: [], ins: [], node: [] };
    this.collectGeo(e, null, g, 0);
    e.snapGeo = g;
    return g;
  }
  collectGeo(e, M, g, depth) {
    if (depth > 6) return;
    const P = this.prims(e);
    const T = (p) => M ? DXF.Xf.apply(M, p) : p;
    const uni = !M || Math.abs(Math.abs(M[0] * M[3] - M[1] * M[2]) - (M[0] * M[0] + M[1] * M[1])) < 1e-6 * (M[0] * M[0] + M[1] * M[1] + 1e-30);
    const sc = M ? Math.sqrt(Math.abs(M[0] * M[3] - M[1] * M[2])) : 1;
    const mirror = M && (M[0] * M[3] - M[1] * M[2]) < 0;
    const rotA = M ? Math.atan2(M[1], M[0]) : 0;
    const addArc = (c, r, a0, a1, full) => {
      if (uni) {
        let A0 = a0, A1 = a1;
        if (M) { if (mirror) { const phi = rotA; A0 = phi - a1; A1 = phi - a0; } else { A0 = a0 + rotA; A1 = a1 + rotA; } }
        const C = T(c), R = r * sc;
        g.arcs.push({ c: C, r: R, a0: A0, a1: A1, full });
        g.cen.push(C);
        for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2; if (full || G.inArc(a, A0, A1)) g.quad.push(G.polar(C, a, R)); }
        if (!full) { g.end.push(G.polar(C, A0, R), G.polar(C, A1, R)); g.mid.push(G.polar(C, A0 + G.normA(A1 - A0) / 2, R)); }
      } else {
        const pts = full ? tessArc(c, r, 0, Math.PI * 2, false) : tessArc(c, r, a0, a1, false);
        for (let i = 0; i + 1 < pts.length; i++) g.segs.push([T(pts[i]), T(pts[i + 1])]);
        g.cen.push(T(c));
      }
    };
    for (const q of P) {
      switch (q.k) {
        case 'seg': { const a = T(q.a), b = T(q.b); g.segs.push([a, b]); g.end.push(a, b); g.mid.push(G.mid(a, b)); break; }
        case 'xline': { const p = T(q.p); const d = M ? G.unit(DXF.Xf.vec(M, q.d)) : q.d; g.segs.push([G.add(p, G.mul(d, q.ray ? 0 : -1e7)), G.add(p, G.mul(d, 1e7))]); g.node.push(p); break; }
        case 'point': g.node.push(T(q.p)); break;
        case 'circle': addArc(q.c, q.r, 0, Math.PI * 2, true); break;
        case 'arc': addArc(q.c, q.r, q.a0, q.a1, false); break;
        case 'poly': {
          const n = q.pts.length;
          if (q.spline || q.ell) {
            const pts = q.pts.map(T);
            for (let i = 0; i + 1 < pts.length; i++) g.segs.push([pts[i], pts[i + 1]]);
            if (pts.length) { if (!q.ell || G.dist(pts[0], pts[pts.length - 1]) > 1e-9) g.end.push(pts[0], pts[pts.length - 1]); }
            if (q.ell) g.cen.push(T(q.ell.c));
            break;
          }
          for (let i = 0; i < n; i++) g.end.push(T(q.pts[i]));
          for (let i = 0; i < (q.closed ? n : n - 1); i++) {
            const a = q.pts[i], b = q.pts[(i + 1) % n];
            if (q.bul && q.bul[i]) { const arc = G.bulgeArc(a, b, q.bul[i]); addArc(arc.c, arc.r, arc.a0, arc.a1, false); }
            else { const A = T(a), B = T(b); g.segs.push([A, B]); g.mid.push(G.mid(A, B)); }
          }
          break;
        }
        case 'fill': { const pts = q.pts.map(T); for (let i = 0; i < pts.length; i++) { g.segs.push([pts[i], pts[(i + 1) % pts.length]]); g.end.push(pts[i]); } break; }
        case 'hatch': break;
        case 'text': case 'mtext': { g.ins.push(T(q.p)); const box = this.textBox(q).map(T); g.box = g.box || []; g.box.push(box); break; }
        case 'insert': {
          const MM = M ? DXF.Xf.mul(M, q.M) : q.M;
          if (e.type === 'INSERT') g.ins.push(DXF.Xf.apply(MM, q.blk.base));
          let cnt = 0;
          for (const be of q.blk.ents) { if (be.type === 'ATTDEF') continue; if (++cnt > 3000) break; this.collectGeo(be, MM, g, depth + 1); }
          break;
        }
        case 'ent': this.collectGeo(q.ent, M, g, depth + 1); break;
      }
    }
  }
  // 화면 px 기준 거리로 객체 찾기
  hitTest(wp, tolW, filterFn) {
    let best = null, bestD = tolW;
    const ents = this.doc ? this.doc.ents : [];
    for (let i = ents.length - 1; i >= 0; i--) {
      const e = ents[i];
      if (e.paper || !this.visible(e)) continue;
      if (filterFn && !filterFn(e)) continue;
      const bb = this.bbox(e);
      if (bb && e.type !== 'XLINE' && e.type !== 'RAY' && (wp[0] < bb[0] - tolW || wp[0] > bb[2] + tolW || wp[1] < bb[1] - tolW || wp[1] > bb[3] + tolW)) continue;
      const d = this.distTo(e, wp);
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }
  distTo(e, wp) {
    const g = this.snapGeo(e);
    let d = Infinity;
    for (const s of g.segs) { const v = G.segDist(wp, s[0], s[1]); if (v < d) d = v; }
    for (const a of g.arcs) {
      const ang = G.ang(a.c, wp);
      if (a.full || G.inArc(ang, a.a0, a.a1)) d = Math.min(d, Math.abs(G.dist(wp, a.c) - a.r));
      else d = Math.min(d, G.dist(wp, G.polar(a.c, a.a0, a.r)), G.dist(wp, G.polar(a.c, a.a1, a.r)));
    }
    if (g.box) for (const b of g.box) if (G.ptInPoly(wp, b)) d = 0;
    for (const p of g.node) d = Math.min(d, G.dist(wp, p));
    if (e.type === 'HATCH' || e.type === 'SOLID') {
      for (const q of this.prims(e)) {
        if (q.k === 'hatch') { let ins = false; for (const l of q.loops) if (G.ptInPoly(wp, l)) ins = !ins; if (ins) d = 0; for (const l of q.loops) for (let i = 0; i < l.length; i++) d = Math.min(d, G.segDist(wp, l[i], l[(i + 1) % l.length])); }
        if (q.k === 'fill' && G.ptInPoly(wp, q.pts)) d = 0;
      }
    }
    if (d === Infinity) { const bb = this.bbox(e); if (bb && wp[0] >= bb[0] && wp[0] <= bb[2] && wp[1] >= bb[1] && wp[1] <= bb[3]) d = Math.min(bb[2] - bb[0], bb[3] - bb[1]) / 2; }
    return d;
  }
  // 창/걸침 선택
  boxSelect(r, crossing) {
    const out = [];
    for (const e of this.doc.ents) {
      if (e.paper || !this.visible(e)) continue;
      const bb = this.bbox(e); if (!bb) continue;
      if (e.type === 'XLINE' || e.type === 'RAY') {
        if (!crossing) continue;
        const g = this.snapGeo(e); if (g.segs.some((s) => G.segRect(s[0], s[1], r))) out.push(e);
        continue;
      }
      const inside = bb[0] >= r[0] && bb[2] <= r[2] && bb[1] >= r[1] && bb[3] <= r[3];
      if (inside) { out.push(e); continue; }
      if (!crossing) continue;
      if (bb[2] < r[0] || bb[0] > r[2] || bb[3] < r[1] || bb[1] > r[3]) continue;
      const g = this.snapGeo(e);
      let hit = false;
      for (const s of g.segs) if (G.segRect(s[0], s[1], r)) { hit = true; break; }
      if (!hit) for (const a of g.arcs) {
        const pts = a.full ? tessArc(a.c, a.r, 0, Math.PI * 2, false) : tessArc(a.c, a.r, a.a0, a.a1, false);
        for (let i = 0; i + 1 < pts.length; i++) if (G.segRect(pts[i], pts[i + 1], r)) { hit = true; break; }
        if (hit) break;
      }
      if (!hit && g.box) for (const b of g.box) { for (let i = 0; i < 4; i++) if (G.segRect(b[i], b[(i + 1) % 4], r)) { hit = true; break; } if (hit) break; }
      if (!hit && (e.type === 'HATCH' || e.type === 'SOLID')) {
        for (const q of this.prims(e)) {
          const loops = q.k === 'hatch' ? q.loops : q.k === 'fill' ? [q.pts] : [];
          for (const l of loops) { for (let i = 0; i < l.length; i++) if (G.segRect(l[i], l[(i + 1) % l.length], r)) { hit = true; break; } if (hit) break; }
          if (!hit && loops.length && G.ptInPoly([(r[0] + r[2]) / 2, (r[1] + r[3]) / 2], loops[0])) hit = true;
        }
      }
      if (hit) out.push(e);
    }
    return out;
  }
  invalidate(e) {
    e.prims = null; e.bbox = null; e.snapGeo = null;
    if (e.type === 'DIMENSION') {
      const bn = DXF.get(e.raw, 2); const b = bn && this.doc.blocks.get(bn.toUpperCase());
      if (b) { b._bbox = undefined; for (const be of b.ents) { be.prims = null; be.bbox = null; be.snapGeo = null; } }
    }
    if (e.kids) for (const k of e.kids) { k.prims = null; k.bbox = null; k.snapGeo = null; }
  }
}
window.Viewer = Viewer;

// 각도 치수 도우미
const DimHelp = {
  // 두 선(a-b, c-d)과 호 위치점 P 로 각도 범위 고르기
  angSector: (O, a, b, c, d, P) => {
    const far = (p, q) => (G.dist(O, p) > G.dist(O, q) ? p : q);
    const near = (p, q) => (G.dist(O, p) > G.dist(O, q) ? q : p);
    const r1 = G.unit(G.sub(far(a, b), O)), r2 = G.unit(G.sub(far(c, d), O));
    const aP = G.ang(O, P);
    const cands = [];
    for (const s1 of [1, -1]) for (const s2 of [1, -1]) {
      const A = Math.atan2(r1[1] * s1, r1[0] * s1), B = Math.atan2(r2[1] * s2, r2[0] * s2);
      // A→B 또는 B→A 중 P를 포함하는 쪽
      if (G.inArc(aP, A, B) && G.normA(B - A) <= Math.PI + 1e-9) cands.push({ a1: A, a2: B, s1, s2, sw: false });
      if (G.inArc(aP, B, A) && G.normA(A - B) <= Math.PI + 1e-9) cands.push({ a1: B, a2: A, s1, s2, sw: true });
    }
    const c0 = cands[0] || { a1: Math.atan2(r1[1], r1[0]), a2: Math.atan2(r2[1], r2[0]), s1: 1, s2: 1, sw: false };
    // 보조선 기준점: 그 방향에 있는 선 끝
    const pick = (p, q, s, r) => { const pp = G.dot(G.sub(p, O), r) * s >= G.dot(G.sub(q, O), r) * s ? p : q; return G.dot(G.sub(pp, O), r) * s > 0 ? pp : null; };
    const e1 = pick(a, b, c0.s1, r1), e2 = pick(c, d, c0.s2, r2);
    return c0.sw ? { a1: c0.a1, a2: c0.a2, e1: e2, e2: e1 } : { a1: c0.a1, a2: c0.a2, e1, e2 };
  },
};
window.DimHelp = DimHelp;
window.ACI = ACI; window.colorName = colorName; window.tessArc = tessArc; window.cadText = cadText; window.textWidth = textWidth; window.parseMText = parseMText;
