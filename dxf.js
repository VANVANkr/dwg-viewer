// ===== DXF 읽기 / 쓰기 / 객체 편집 =====
'use strict';

const DXF = {};

// ---------- 기본 도우미 ----------
DXF.num = (v) => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
DXF.int = (v) => { const n = parseInt(v, 10); return isFinite(n) ? n : 0; };
DXF.fmt = (n) => {
  if (!isFinite(n)) n = 0;
  if (Math.abs(n) < 1e-12) return '0.0';
  let s = (+n.toFixed(10)).toString();
  if (s.indexOf('e') >= 0) s = n.toFixed(12);
  if (s.indexOf('.') < 0) s += '.0';
  return s;
};
DXF.isStrCode = (c) => (c >= 0 && c <= 9) || (c >= 100 && c <= 109) || (c >= 300 && c <= 369 && !(c >= 330 && c <= 369 && false)) || (c >= 390 && c <= 399) || (c >= 410 && c <= 419) || (c >= 430 && c <= 439) || (c >= 470 && c <= 481) || c === 999 || (c >= 1000 && c <= 1009);

// raw: [[code, value], ...]
DXF.get = (raw, code, def, nth) => {
  let k = 0;
  for (let i = 0; i < raw.length; i++) if (raw[i][0] === code) { if (!nth || k === nth) return raw[i][1]; k++; }
  return def;
};
DXF.getNum = (raw, code, def) => { const v = DXF.get(raw, code); return v === undefined ? def : DXF.num(v); };
DXF.idx = (raw, code, from) => { for (let i = from || 0; i < raw.length; i++) if (raw[i][0] === code) return i; return -1; };
// 첫 번째 code 값을 바꾸고, 없으면 afterCodes 다음(또는 끝/XDATA 앞)에 넣기
DXF.set = (raw, code, value, afterCode) => {
  const s = typeof value === 'number' ? DXF.fmtCode(code, value) : String(value);
  const i = DXF.idx(raw, code);
  if (i >= 0) { raw[i][1] = s; return; }
  DXF.insertBefore(raw, code, s, afterCode);
};
DXF.fmtCode = (code, v) => {
  if ((code >= 60 && code <= 99) || (code >= 170 && code <= 179) || (code >= 270 && code <= 289) || (code >= 370 && code <= 389) || (code >= 400 && code <= 409) || (code >= 420 && code <= 429) || (code >= 440 && code <= 459) || (code >= 1060 && code <= 1071)) return String(Math.round(v));
  return DXF.fmt(v);
};
DXF.insertBefore = (raw, code, s, afterCode) => {
  let pos = -1;
  if (afterCode !== undefined) {
    const j = DXF.idx(raw, afterCode);
    if (j >= 0) {
      pos = j + 1;
      // 좌표(10/20/30)는 한 묶음이라 그 뒤로
      while (pos < raw.length && (raw[pos][0] === afterCode + 10 || raw[pos][0] === afterCode + 20)) pos++;
    }
  }
  if (pos < 0) { const x = DXF.idx(raw, 1001); pos = x >= 0 ? x : raw.length; }
  raw.splice(pos, 0, [code, s]);
};
DXF.del = (raw, code) => { for (let i = raw.length - 1; i >= 0; i--) if (raw[i][0] === code) raw.splice(i, 1); };
DXF.cloneRaw = (raw) => raw.map((p) => [p[0], p[1]]);

// ---------- 글자 코드(한글) ----------
DXF.codepageName = (cp) => {
  cp = (cp || '').toUpperCase();
  const m = { ANSI_949: 'euc-kr', ANSI_1361: 'euc-kr', ANSI_932: 'shift_jis', ANSI_936: 'gbk', ANSI_950: 'big5', ANSI_1250: 'windows-1250', ANSI_1251: 'windows-1251', ANSI_1252: 'windows-1252', ANSI_1253: 'windows-1253', ANSI_1254: 'windows-1254', ANSI_1255: 'windows-1255', ANSI_1256: 'windows-1256', ANSI_1257: 'windows-1257', ANSI_874: 'windows-874' };
  return m[cp] || 'windows-1252';
};
DXF.decodeBytes = (bytes) => {
  // 머리말에서 버전/코드페이지 찾기
  const headTxt = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 20000)));
  const ver = (headTxt.match(/\$ACADVER\s*\r?\n\s*1\s*\r?\n\s*(AC\d+)/) || [])[1] || 'AC1009';
  const cp = (headTxt.match(/\$DWGCODEPAGE\s*\r?\n\s*3\s*\r?\n\s*(\S+)/) || [])[1] || 'ANSI_949';
  let enc = 'utf-8';
  let utf8 = true;
  if (ver < 'AC1021') {
    // 예전 형식이라도 utf-8로 문제없이 읽히면 utf-8로
    try { new TextDecoder('utf-8', { fatal: true }).decode(bytes); enc = 'utf-8'; utf8 = true; }
    catch (e) { enc = DXF.codepageName(cp); utf8 = false; }
    if (utf8) {
      // ASCII만 있는 파일이면 원래 코드페이지 유지
      let ascii = true; for (let i = 0; i < bytes.length; i++) if (bytes[i] > 127) { ascii = false; break; }
      if (ascii) { utf8 = false; enc = DXF.codepageName(cp); }
    }
  }
  let text = new TextDecoder(enc).decode(bytes);
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  return { text, ver, cp, enc, utf8 };
};
// 옛 코드페이지로 다시 쓰기 (그 코드페이지에 없는 글자는 \U+XXXX)
DXF.encoderCache = {};
DXF.encodeText = (text, enc) => {
  if (enc === 'utf-8') return new TextEncoder().encode(text);
  let map = DXF.encoderCache[enc];
  if (!map) {
    map = new Map();
    const dec = new TextDecoder(enc);
    const one = new Uint8Array(1);
    for (let b = 128; b < 256; b++) { one[0] = b; const s = dec.decode(one); if (s.length === 1 && s !== '�') map.set(s.charCodeAt(0), [b]); }
    if (enc === 'euc-kr' || enc === 'gbk' || enc === 'big5' || enc === 'shift_jis') {
      const two = new Uint8Array(2);
      for (let a = 0x81; a <= 0xfe; a++) for (let b = 0x40; b <= 0xfe; b++) {
        two[0] = a; two[1] = b; const s = dec.decode(two);
        if (s.length === 1 && s !== '�' && !map.has(s.charCodeAt(0))) map.set(s.charCodeAt(0), [a, b]);
      }
    }
    DXF.encoderCache[enc] = map;
  }
  const out = [];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 128) { out.push(c); continue; }
    const m = map.get(c);
    if (m) { out.push(...m); continue; }
    const esc = '\\U+' + c.toString(16).toUpperCase().padStart(4, '0');
    for (let k = 0; k < esc.length; k++) out.push(esc.charCodeAt(k));
  }
  return new Uint8Array(out);
};
DXF.unescapeU = (s) => s.replace(/\\U\+([0-9A-Fa-f]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\M\+[0-9A-Fa-f](([0-9A-Fa-f]{4}))/g, (m, h) => {
  try { const v = parseInt(h, 16); return new TextDecoder('euc-kr').decode(new Uint8Array([v >> 8, v & 255])); } catch (e) { return '?'; }
});

// ---------- 읽기 ----------
DXF.parsePairs = (text) => {
  const lines = text.split(/\r\n|\n|\r/);
  const pairs = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const c = parseInt(lines[i], 10);
    if (isNaN(c)) { i--; continue; }
    let v = lines[i + 1];
    if (!DXF.isStrCode(c)) v = v.trim();
    pairs.push([c, v]);
  }
  return pairs;
};

class DxfDoc {
  constructor() {
    this.sections = []; // {name, pairs} (그대로 쓰는 영역)
    this.header = [];   // HEADER pairs
    this.tables = [];   // {name, head:[], entries:[{raw}], end:[]}
    this.blocks = new Map(); // NAME(대문자) -> block
    this.blockList = [];
    this.ents = [];
    this.ver = 'AC1015';
    this.enc = 'utf-8';
    this.modern = true;
    this.hasHandles = true;
    this.order = [];
  }
}
DXF.Doc = DxfDoc;

// 0 코드 기준으로 묶기
DXF.splitObjects = (pairs) => {
  const out = [];
  let cur = null;
  for (const p of pairs) {
    if (p[0] === 0) { cur = [p]; out.push(cur); } else if (cur) cur.push(p);
  }
  return out;
};

DXF.parse = (text, info) => {
  const doc = new DxfDoc();
  info = info || {};
  doc.ver = info.ver || 'AC1015';
  doc.enc = info.enc || 'utf-8';
  doc.cp = info.cp || 'ANSI_949';
  const pairs = DXF.parsePairs(text);
  // 섹션 나누기
  let i = 0;
  while (i < pairs.length) {
    const p = pairs[i];
    if (p[0] === 0 && p[1] === 'SECTION') {
      const nm = (pairs[i + 1] && pairs[i + 1][0] === 2) ? pairs[i + 1][1].trim().toUpperCase() : '';
      let j = i + 2;
      const body = [];
      while (j < pairs.length && !(pairs[j][0] === 0 && pairs[j][1] === 'ENDSEC')) { body.push(pairs[j]); j++; }
      doc.sections.push({ name: nm, pairs: body });
      i = j + 1;
    } else if (p[0] === 0 && p[1] === 'EOF') break;
    else i++;
  }
  for (const s of doc.sections) {
    if (s.name === 'HEADER') doc.header = s.pairs;
    else if (s.name === 'TABLES') DXF.parseTables(doc, s.pairs);
    else if (s.name === 'BLOCKS') DXF.parseBlocks(doc, s.pairs);
    else if (s.name === 'ENTITIES') doc.ents = DXF.groupEntities(DXF.splitObjects(s.pairs));
  }
  const v = DXF.hget(doc, '$ACADVER');
  if (v) doc.ver = v.trim();
  doc.modern = doc.ver >= 'AC1012';
  doc.hasHandles = doc.modern || doc.ents.some((e) => DXF.get(e.raw, 5) !== undefined);
  for (const e of doc.ents) DXF.prepEnt(doc, e);
  for (const b of doc.blockList) for (const e of b.ents) DXF.prepEnt(doc, e);
  DXF.indexHandles(doc);
  return doc;
};

DXF.hget = (doc, name, code) => {
  const h = doc.header;
  for (let i = 0; i < h.length; i++) if (h[i][0] === 9 && h[i][1].trim() === name) {
    if (code === undefined) return h[i + 1] ? h[i + 1][1] : undefined;
    for (let j = i + 1; j < h.length && h[j][0] !== 9; j++) if (h[j][0] === code) return h[j][1];
    return undefined;
  }
  return undefined;
};
DXF.hset = (doc, name, code, value) => {
  const h = doc.header;
  for (let i = 0; i < h.length; i++) if (h[i][0] === 9 && h[i][1].trim() === name) {
    for (let j = i + 1; j < h.length && h[j][0] !== 9; j++) if (h[j][0] === code) { h[j][1] = String(value); return; }
    h.splice(i + 1, 0, [code, String(value)]);
    return;
  }
  h.push([9, name], [code, String(value)]);
};

DXF.parseTables = (doc, pairs) => {
  const objs = DXF.splitObjects(pairs);
  let cur = null;
  for (const o of objs) {
    if (o[0][1] === 'TABLE') {
      cur = { name: (DXF.get(o, 2) || '').trim().toUpperCase(), head: o, entries: [], end: null };
      doc.tables.push(cur);
    } else if (o[0][1] === 'ENDTAB') { if (cur) cur.end = o; cur = null; }
    else if (cur) cur.entries.push({ raw: o, type: o[0][1] });
  }
};
DXF.table = (doc, name) => doc.tables.find((t) => t.name === name);
DXF.tableEntry = (doc, tname, name) => {
  const t = DXF.table(doc, tname); if (!t) return null;
  const up = name.toUpperCase();
  return t.entries.find((e) => (DXF.get(e.raw, 2) || '').toUpperCase() === up) || null;
};

DXF.parseBlocks = (doc, pairs) => {
  const objs = DXF.splitObjects(pairs);
  let cur = null;
  let list = [];
  for (const o of objs) {
    const t = o[0][1];
    if (t === 'BLOCK') {
      cur = { head: o, ents: [], end: null, name: DXF.get(o, 2) || '', flags: DXF.int(DXF.get(o, 70, '0')) };
      cur.base = [DXF.getNum(o, 10, 0), DXF.getNum(o, 20, 0)];
      list = [];
      cur._objs = list;
    } else if (t === 'ENDBLK') {
      if (cur) {
        cur.end = o; cur.ents = DXF.groupEntities(cur._objs); delete cur._objs;
        doc.blocks.set(cur.name.toUpperCase(), cur); doc.blockList.push(cur);
      }
      cur = null;
    } else if (cur) list.push(o);
  }
};

// POLYLINE+VERTEX+SEQEND, INSERT+ATTRIB+SEQEND 를 하나로
DXF.groupEntities = (objs) => {
  const out = [];
  for (let i = 0; i < objs.length; i++) {
    const o = objs[i];
    const e = { type: o[0][1], raw: o, kids: null, seqend: null };
    if (e.type === 'POLYLINE' || (e.type === 'INSERT' && DXF.get(o, 66) && DXF.int(DXF.get(o, 66)) === 1)) {
      e.kids = [];
      let j = i + 1;
      while (j < objs.length && (objs[j][0][1] === 'VERTEX' || objs[j][0][1] === 'ATTRIB')) { e.kids.push({ type: objs[j][0][1], raw: objs[j] }); j++; }
      if (j < objs.length && objs[j][0][1] === 'SEQEND') { e.seqend = objs[j]; j++; }
      i = j - 1;
    }
    out.push(e);
  }
  return out;
};

DXF.indexHandles = (doc) => {
  let max = 0;
  const scan = (raw) => { const h = DXF.get(raw, 5) || DXF.get(raw, 105); if (h) { const v = parseInt(h, 16); if (v > max) max = v; } };
  const all = (e) => { scan(e.raw); if (e.kids) e.kids.forEach((k) => scan(k.raw)); if (e.seqend) scan(e.seqend); };
  doc.ents.forEach(all);
  doc.blockList.forEach((b) => { scan(b.head); if (b.end) scan(b.end); b.ents.forEach(all); });
  doc.tables.forEach((t) => { scan(t.head); t.entries.forEach((en) => scan(en.raw)); });
  for (const s of doc.sections) if (s.name === 'OBJECTS' || s.name === 'CLASSES') for (const p of s.pairs) if (p[0] === 5) { const v = parseInt(p[1], 16); if (v > max) max = v; }
  const seed = parseInt(DXF.hget(doc, '$HANDSEED') || '0', 16) || 0;
  doc.nextHandle = Math.max(max + 1, seed);
  // 모형 공간 블록 레코드
  const br = DXF.table(doc, 'BLOCK_RECORD');
  doc.msHandle = null;
  if (br) {
    for (const en of br.entries) { if ((DXF.get(en.raw, 2) || '').toUpperCase() === '*MODEL_SPACE') doc.msHandle = DXF.get(en.raw, 5); }
  }
  if (!doc.msHandle) { const ms = doc.blocks.get('*MODEL_SPACE'); if (ms) doc.msHandle = DXF.get(ms.head, 330); }
};
DXF.newHandle = (doc) => { const h = doc.nextHandle.toString(16).toUpperCase(); doc.nextHandle++; return h; };

// ---------- 객체 정보 정리 (OCS 정리 포함) ----------
DXF.prepEnt = (doc, e) => {
  const r = e.raw;
  // 뒤집힌(-Z) 좌표계 객체를 일반 좌표계로 바꿔둠 (편집을 쉽게)
  const nz = DXF.getNum(r, 230, 1);
  if (nz < -0.5 && (e.type === 'ARC' || e.type === 'CIRCLE' || e.type === 'LWPOLYLINE' || e.type === 'INSERT')) {
    DXF.flipOCS(e);
  }
  DXF.parseEnt(e);
};
DXF.flipOCS = (e) => {
  const r = e.raw;
  const neg = (code) => { for (const p of r) if (p[0] === code) p[1] = DXF.fmt(-DXF.num(p[1])); };
  if (e.type === 'ARC') {
    neg(10);
    const s = DXF.getNum(r, 50, 0), en = DXF.getNum(r, 51, 0);
    DXF.set(r, 50, 180 - en); DXF.set(r, 51, 180 - s);
  } else if (e.type === 'CIRCLE') neg(10);
  else if (e.type === 'LWPOLYLINE') { neg(10); neg(42); }
  else if (e.type === 'INSERT') {
    neg(10);
    DXF.set(r, 50, -DXF.getNum(r, 50, 0));
    DXF.set(r, 41, -DXF.getNum(r, 41, 1));
  }
  for (const p of r) if (p[0] === 230) p[1] = '1.0';
  for (const p of r) if (p[0] === 210 || p[0] === 220) p[1] = '0.0';
};

// 숫자 좌표 모으기
DXF.pts = (raw, xc) => {
  const out = [];
  for (let i = 0; i < raw.length; i++) if (raw[i][0] === xc) {
    const x = DXF.num(raw[i][1]);
    let y = 0;
    if (raw[i + 1] && raw[i + 1][0] === xc + 10) y = DXF.num(raw[i + 1][1]);
    out.push([x, y]);
  }
  return out;
};
DXF.pt = (raw, xc, def) => {
  const i = DXF.idx(raw, xc);
  if (i < 0) return def || [0, 0];
  const j = DXF.idx(raw, xc + 10, i);
  return [DXF.num(raw[i][1]), j >= 0 ? DXF.num(raw[j][1]) : 0];
};
DXF.setPt = (raw, xc, p, nth) => {
  let k = 0;
  for (let i = 0; i < raw.length; i++) if (raw[i][0] === xc) {
    if ((nth || 0) === k) {
      raw[i][1] = DXF.fmt(p[0]);
      for (let j = i + 1; j < raw.length && j < i + 4; j++) if (raw[j][0] === xc + 10) { raw[j][1] = DXF.fmt(p[1]); break; }
      return true;
    }
    k++;
  }
  return false;
};

DXF.parseEnt = (e) => {
  const r = e.raw;
  e.type = r[0][1];
  e.handle = DXF.get(r, 5);
  e.layer = DXF.get(r, 8, '0');
  const c = DXF.get(r, 62);
  e.color = c === undefined ? 256 : DXF.int(c);
  const tc = DXF.get(r, 420);
  e.tcolor = tc === undefined ? null : DXF.int(tc);
  e.ltype = DXF.get(r, 6, 'BYLAYER');
  e.ltscale = DXF.getNum(r, 48, 1);
  e.paper = DXF.int(DXF.get(r, 67, '0')) === 1;
  e.invisible = DXF.int(DXF.get(r, 60, '0')) === 1;
  e.prims = null; e.bbox = null; e.snapGeo = null;
  if (e.kids) for (const k of e.kids) DXF.parseEnt(k);
  // 내 프로그램이 만든 치수 표시
  e.mine = r.some((p) => p[0] === 1001 && p[1] === 'DWGVIEWER');
  return e;
};

// ---------- 쓰기 ----------
DXF.writePairs = (out, pairs) => {
  for (const p of pairs) {
    const c = p[0];
    const cs = c < 10 ? '  ' + c : c < 100 ? ' ' + c : String(c);
    out.push(cs, p[1]);
  }
};
DXF.writeEnt = (out, e) => {
  DXF.writePairs(out, e.raw);
  if (e.kids) for (const k of e.kids) DXF.writePairs(out, k.raw);
  if (e.seqend) DXF.writePairs(out, e.seqend);
};
DXF.serialize = (doc) => {
  // 머리말 값 갱신
  if (doc.hasHandles) DXF.hset(doc, '$HANDSEED', 5, doc.nextHandle.toString(16).toUpperCase());
  const out = [];
  out.push('999', 'DWG Viewer v2.8');
  const done = new Set();
  for (const s of doc.sections) {
    out.push('  0', 'SECTION', '  2', s.name);
    if (s.name === 'HEADER') DXF.writePairs(out, doc.header);
    else if (s.name === 'TABLES') {
      for (const t of doc.tables) {
        DXF.writePairs(out, t.head);
        for (const en of t.entries) DXF.writePairs(out, en.raw);
        DXF.writePairs(out, t.end || [[0, 'ENDTAB']]);
      }
    } else if (s.name === 'BLOCKS') {
      for (const b of doc.blockList) {
        DXF.writePairs(out, b.head);
        for (const e of b.ents) DXF.writeEnt(out, e);
        DXF.writePairs(out, b.end || [[0, 'ENDBLK']]);
      }
    } else if (s.name === 'ENTITIES') {
      for (const e of doc.ents) DXF.writeEnt(out, e);
    } else DXF.writePairs(out, s.pairs);
    out.push('  0', 'ENDSEC');
    done.add(s.name);
  }
  out.push('  0', 'EOF');
  return out.join('\r\n') + '\r\n';
};

// ---------- 새 객체 만들기 ----------
DXF.entHead = (doc, type, layer, color, subclass, owner) => {
  const r = [[0, type]];
  if (doc.hasHandles) r.push([5, DXF.newHandle(doc)]);
  if (doc.modern) {
    r.push([330, owner || doc.msHandle || '1F']);
    r.push([100, 'AcDbEntity']);
  }
  r.push([8, layer || '0']);
  if (color !== undefined && color !== null && color !== 256) r.push([62, String(color)]);
  if (doc.modern && subclass) r.push([100, subclass]);
  return r;
};
DXF.P = (r, xc, p) => { r.push([xc, DXF.fmt(p[0])], [xc + 10, DXF.fmt(p[1])], [xc + 20, '0.0']); };
DXF.mkLine = (doc, a, b, layer, color, owner) => {
  const r = DXF.entHead(doc, 'LINE', layer, color, 'AcDbLine', owner);
  DXF.P(r, 10, a); DXF.P(r, 11, b);
  return DXF.parseEnt({ type: 'LINE', raw: r, kids: null, seqend: null });
};
DXF.mkCircle = (doc, c, rad, layer, color, owner) => {
  const r = DXF.entHead(doc, 'CIRCLE', layer, color, 'AcDbCircle', owner);
  DXF.P(r, 10, c); r.push([40, DXF.fmt(rad)]);
  return DXF.parseEnt({ type: 'CIRCLE', raw: r, kids: null, seqend: null });
};
DXF.mkArc = (doc, c, rad, a0, a1, layer, color, owner) => {
  const r = DXF.entHead(doc, 'ARC', layer, color, 'AcDbCircle', owner);
  DXF.P(r, 10, c); r.push([40, DXF.fmt(rad)]);
  if (doc.modern) r.push([100, 'AcDbArc']);
  r.push([50, DXF.fmt(a0)], [51, DXF.fmt(a1)]);
  return DXF.parseEnt({ type: 'ARC', raw: r, kids: null, seqend: null });
};
DXF.mkXline = (doc, p, dir, layer, color) => {
  if (!doc.modern) {
    // R12 에는 구성선이 없어서 아주 긴 선으로
    const L = 1e6;
    return DXF.mkLine(doc, [p[0] - dir[0] * L, p[1] - dir[1] * L], [p[0] + dir[0] * L, p[1] + dir[1] * L], layer, color);
  }
  const r = DXF.entHead(doc, 'XLINE', layer, color, 'AcDbXline');
  DXF.P(r, 10, p);
  r.push([11, DXF.fmt(dir[0])], [21, DXF.fmt(dir[1])], [31, '0.0']);
  return DXF.parseEnt({ type: 'XLINE', raw: r, kids: null, seqend: null });
};
DXF.mkLwpoly = (doc, pts, bulges, closed, layer, color) => {
  if (!doc.modern) {
    const r = DXF.entHead(doc, 'POLYLINE', layer, color);
    r.push([66, '1'], [10, '0.0'], [20, '0.0'], [30, '0.0'], [70, closed ? '1' : '0']);
    const e = { type: 'POLYLINE', raw: r, kids: [], seqend: DXF.entHead(doc, 'SEQEND', layer) };
    pts.forEach((p, i) => {
      const v = DXF.entHead(doc, 'VERTEX', layer, color);
      DXF.P(v, 10, p);
      if (bulges && bulges[i]) v.push([42, DXF.fmt(bulges[i])]);
      e.kids.push({ type: 'VERTEX', raw: v });
    });
    return DXF.parseEnt(e);
  }
  const r = DXF.entHead(doc, 'LWPOLYLINE', layer, color, 'AcDbPolyline');
  r.push([90, String(pts.length)], [70, closed ? '1' : '0'], [43, '0.0']);
  pts.forEach((p, i) => { r.push([10, DXF.fmt(p[0])], [20, DXF.fmt(p[1])]); if (bulges && bulges[i]) r.push([42, DXF.fmt(bulges[i])]); });
  return DXF.parseEnt({ type: 'LWPOLYLINE', raw: r, kids: null, seqend: null });
};
DXF.mkSolid = (doc, pts, layer, color, owner) => {
  const r = DXF.entHead(doc, 'SOLID', layer, color, 'AcDbTrace', owner);
  const p = pts.length === 3 ? [pts[0], pts[1], pts[2], pts[2]] : pts;
  DXF.P(r, 10, p[0]); DXF.P(r, 11, p[1]); DXF.P(r, 12, p[3]); DXF.P(r, 13, p[2]);
  return DXF.parseEnt({ type: 'SOLID', raw: r, kids: null, seqend: null });
};
// 한 줄 글자. hj: 0왼 1가운데 2오른, vj: 0기준선 1아래 2중간 3위
DXF.mkText = (doc, p, h, str, rot, layer, color, hj, vj, style, owner) => {
  const r = DXF.entHead(doc, 'TEXT', layer, color, 'AcDbText', owner);
  DXF.P(r, 10, p);
  r.push([40, DXF.fmt(h)], [1, str]);
  if (rot) r.push([50, DXF.fmt(rot)]);
  if (style) r.push([7, style]);
  if (hj) r.push([72, String(hj)]);
  if (hj || vj) DXF.P(r, 11, p);
  if (doc.modern) r.push([100, 'AcDbText']);
  if (vj) r.push([73, String(vj)]);
  return DXF.parseEnt({ type: 'TEXT', raw: r, kids: null, seqend: null });
};
DXF.mkMText = (doc, p, h, str, width, attach, rotDeg, layer, color, style, owner) => {
  if (!doc.modern) {
    // R12 에는 MTEXT가 없어서 줄마다 TEXT로
    const lines = str.split('\\P');
    return lines.map((ln, i) => DXF.mkText(doc, [p[0] + Math.sin(rotDeg * Math.PI / 180) * h * 1.6667 * i, p[1] - Math.cos(rotDeg * Math.PI / 180) * h * 1.6667 * i - h], h, ln, rotDeg, layer, color, 0, 0, style, owner));
  }
  const r = DXF.entHead(doc, 'MTEXT', layer, color, 'AcDbMText', owner);
  DXF.P(r, 10, p);
  r.push([40, DXF.fmt(h)], [41, DXF.fmt(width || 0)], [71, String(attach || 1)], [72, '1']);
  // 긴 글자는 250자씩 3 코드로
  let s = str;
  while (s.length > 250) { r.push([3, s.slice(0, 250)]); s = s.slice(250); }
  r.push([1, s]);
  if (style) r.push([7, style]);
  const a = (rotDeg || 0) * Math.PI / 180;
  r.push([11, DXF.fmt(Math.cos(a))], [21, DXF.fmt(Math.sin(a))], [31, '0.0']);
  return DXF.parseEnt({ type: 'MTEXT', raw: r, kids: null, seqend: null });
};

// 표(TABLE) 항목 추가
DXF.addTableEntry = (doc, tname, raw) => {
  const t = DXF.table(doc, tname);
  if (!t) return null;
  const en = { raw, type: raw[0][1] };
  t.entries.push(en);
  const ci = DXF.idx(t.head, 70);
  if (ci >= 0) t.head[ci][1] = String(t.entries.length);
  return en;
};
DXF.tableHandle = (doc, tname) => { const t = DXF.table(doc, tname); return t ? DXF.get(t.head, 5) : '0'; };

DXF.ensureLayer = (doc, name, color) => {
  if (DXF.tableEntry(doc, 'LAYER', name)) return;
  const r = [[0, 'LAYER']];
  if (doc.hasHandles) r.push([5, DXF.newHandle(doc)]);
  if (doc.modern) r.push([330, DXF.tableHandle(doc, 'LAYER')], [100, 'AcDbSymbolTableRecord'], [100, 'AcDbLayerTableRecord']);
  r.push([2, name], [70, '0'], [62, String(color || 7)], [6, 'Continuous']);
  if (doc.modern) r.push([370, '-3'], [390, DXF.plotStyleHandle(doc)]);
  DXF.addTableEntry(doc, 'LAYER', r);
};
DXF.plotStyleHandle = (doc) => {
  const l0 = DXF.tableEntry(doc, 'LAYER', '0');
  return (l0 && DXF.get(l0.raw, 390)) || '0';
};
DXF.ensureAppId = (doc, name) => {
  if (DXF.tableEntry(doc, 'APPID', name)) return;
  const r = [[0, 'APPID']];
  if (doc.hasHandles) r.push([5, DXF.newHandle(doc)]);
  if (doc.modern) r.push([330, DXF.tableHandle(doc, 'APPID')], [100, 'AcDbSymbolTableRecord'], [100, 'AcDbRegAppTableRecord']);
  r.push([2, name], [70, '0']);
  if (!DXF.table(doc, 'APPID')) {
    const head = [[0, 'TABLE'], [2, 'APPID']];
    if (doc.hasHandles) head.push([5, DXF.newHandle(doc)]);
    if (doc.modern) head.push([330, '0'], [100, 'AcDbSymbolTable']);
    head.push([70, '0']);
    doc.tables.push({ name: 'APPID', head, entries: [], end: [[0, 'ENDTAB']] });
  }
  DXF.addTableEntry(doc, 'APPID', r);
};
DXF.ensureStyle = (doc, name, font) => {
  if (DXF.tableEntry(doc, 'STYLE', name)) return name;
  const r = [[0, 'STYLE']];
  if (doc.hasHandles) r.push([5, DXF.newHandle(doc)]);
  if (doc.modern) r.push([330, DXF.tableHandle(doc, 'STYLE')], [100, 'AcDbSymbolTableRecord'], [100, 'AcDbTextStyleTableRecord']);
  r.push([2, name], [70, '0'], [40, '0.0'], [41, '1.0'], [50, '0.0'], [71, '0'], [42, '2.5'], [3, font], [4, '']);
  if (!DXF.table(doc, 'STYLE')) return null;
  DXF.addTableEntry(doc, 'STYLE', r);
  return name;
};

// 새 블록 정의 만들기 (빈 블록 반환, ents 에 넣으면 됨)
DXF.newBlock = (doc, name, anonymous) => {
  let brHandle = null;
  if (doc.modern) {
    const br = DXF.table(doc, 'BLOCK_RECORD');
    brHandle = DXF.newHandle(doc);
    if (br) {
      DXF.addTableEntry(doc, 'BLOCK_RECORD', [[0, 'BLOCK_RECORD'], [5, brHandle], [330, DXF.get(br.head, 5) || '0'], [100, 'AcDbSymbolTableRecord'], [100, 'AcDbBlockTableRecord'], [2, name], [340, '0']]);
    }
  }
  const head = [[0, 'BLOCK']];
  if (doc.hasHandles) head.push([5, DXF.newHandle(doc)]);
  if (doc.modern) head.push([330, brHandle], [100, 'AcDbEntity']);
  head.push([8, '0']);
  if (doc.modern) head.push([100, 'AcDbBlockBegin']);
  head.push([2, name], [70, anonymous ? '1' : '2'], [10, '0.0'], [20, '0.0'], [30, '0.0'], [3, name], [1, '']);
  // 70: 1 이름없는 블록, 2 속성 있는 블록
  const end = [[0, 'ENDBLK']];
  if (doc.hasHandles) end.push([5, DXF.newHandle(doc)]);
  if (doc.modern) end.push([330, brHandle], [100, 'AcDbEntity'], [8, '0'], [100, 'AcDbBlockEnd']);
  const b = { head, ents: [], end, name, flags: anonymous ? 1 : 2, base: [0, 0], brHandle };
  doc.blocks.set(name.toUpperCase(), b);
  // *Model_Space/*Paper_Space 다음에 넣어도 되고 끝에 넣어도 됨
  doc.blockList.push(b);
  if (!doc.sections.find((s) => s.name === 'BLOCKS')) {
    const idx = doc.sections.findIndex((s) => s.name === 'ENTITIES');
    doc.sections.splice(idx < 0 ? doc.sections.length : idx, 0, { name: 'BLOCKS', pairs: [] });
  }
  return b;
};
DXF.anonName = (doc, prefix) => {
  let n = 1;
  for (const k of doc.blocks.keys()) {
    if (k.startsWith(prefix.toUpperCase())) { const v = parseInt(k.slice(prefix.length), 10); if (v >= n) n = v + 1; }
  }
  return prefix + n;
};

// 표준 치수 스타일 이름
DXF.dimStyleName = (doc) => {
  const cur = (DXF.hget(doc, '$DIMSTYLE') || '').trim();
  if (cur && DXF.tableEntry(doc, 'DIMSTYLE', cur)) return cur;
  const t = DXF.table(doc, 'DIMSTYLE');
  if (t && t.entries.length) return DXF.get(t.entries[0].raw, 2) || 'Standard';
  return 'STANDARD';
};

// 객체 복제 (새 핸들)
DXF.cloneEnt = (doc, e, owner) => {
  const fix = (raw, own) => {
    const r = [];
    let skip = 0;
    for (let i = 0; i < raw.length; i++) {
      const p = raw[i];
      if (p[0] === 102) { if (p[1].startsWith('{')) { skip++; continue; } if (p[1] === '}') { skip = Math.max(0, skip - 1); continue; } }
      if (skip) continue;
      if (p[0] === 360) continue;
      r.push([p[0], p[1]]);
    }
    if (doc.hasHandles) { const i = DXF.idx(r, 5); if (i >= 0) r[i][1] = DXF.newHandle(doc); else r.splice(1, 0, [5, DXF.newHandle(doc)]); }
    if (doc.modern && own) { const i = DXF.idx(r, 330); if (i >= 0) r[i][1] = own; }
    return r;
  };
  const n = { type: e.type, raw: fix(e.raw, owner || doc.msHandle), kids: null, seqend: null };
  const nh = DXF.get(n.raw, 5);
  if (e.kids) n.kids = e.kids.map((k) => ({ type: k.type, raw: fix(k.raw, nh) }));
  if (e.seqend) n.seqend = fix(e.seqend, nh);
  // 치수는 그림 블록도 따로 복사
  if (e.type === 'DIMENSION') {
    const bn = DXF.get(e.raw, 2);
    const b = bn && doc.blocks.get(bn.toUpperCase());
    if (b) {
      const nb = DXF.newBlock(doc, DXF.anonName(doc, '*D'), true);
      nb.ents = b.ents.map((be) => DXF.cloneEnt(doc, be, nb.brHandle));
      DXF.set(n.raw, 2, nb.name);
    }
  }
  return DXF.parseEnt(n);
};

// ---------- 변환(이동/회전/대칭/크기) ----------
// M = [a,b,c,d,e,f] : x' = a x + c y + e ; y' = b x + d y + f
const Xf = {
  apply: (M, p) => [M[0] * p[0] + M[2] * p[1] + M[4], M[1] * p[0] + M[3] * p[1] + M[5]],
  vec: (M, v) => [M[0] * v[0] + M[2] * v[1], M[1] * v[0] + M[3] * v[1]],
  mul: (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]],
  inv: (M) => { const det = M[0] * M[3] - M[1] * M[2]; const a = M[3] / det, b = -M[1] / det, c = -M[2] / det, d = M[0] / det; return [a, b, c, d, -(a * M[4] + c * M[5]), -(b * M[4] + d * M[5])]; },
  move: (dx, dy) => [1, 0, 0, 1, dx, dy],
  rot: (ang, cx, cy) => { const c = Math.cos(ang), s = Math.sin(ang); return [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy]; },
  scale: (k, cx, cy) => [k, 0, 0, k, cx - k * cx, cy - k * cy],
  mirror: (p1, p2) => {
    const th = Math.atan2(p2[1] - p1[1], p2[0] - p1[0]);
    const c = Math.cos(2 * th), s = Math.sin(2 * th);
    const M = [c, s, s, -c, 0, 0];
    const q = Xf.apply(M, p1);
    M[4] = p1[0] - q[0]; M[5] = p1[1] - q[1];
    return M;
  },
  det: (M) => M[0] * M[3] - M[1] * M[2],
  scaleOf: (M) => Math.sqrt(Math.abs(M[0] * M[3] - M[1] * M[2])),
  angOf: (M) => Math.atan2(M[1], M[0]),
};
DXF.Xf = Xf;

const D2R = Math.PI / 180, R2D = 180 / Math.PI;
// 각도(도) 변환
DXF.mapAng = (M, deg) => {
  const phi = Xf.angOf(M) * R2D;
  return Xf.det(M) < 0 ? phi - deg : deg + phi;
};
DXF.mapArc = (M, s, e) => {
  if (Xf.det(M) < 0) { const phi = Xf.angOf(M) * R2D; return [phi - e, phi - s]; }
  const th = Xf.angOf(M) * R2D; return [s + th, e + th];
};
const normDeg = (a) => { a %= 360; if (a < 0) a += 360; return a; };

DXF.xfPt = (raw, xc, M, nth) => {
  let k = 0;
  for (let i = 0; i < raw.length; i++) if (raw[i][0] === xc) {
    if (nth === undefined || nth === k) {
      let j = -1;
      for (let t = i + 1; t < raw.length && t < i + 4; t++) if (raw[t][0] === xc + 10) { j = t; break; }
      const p = [DXF.num(raw[i][1]), j >= 0 ? DXF.num(raw[j][1]) : 0];
      const q = Xf.apply(M, p);
      raw[i][1] = DXF.fmt(q[0]);
      if (j >= 0) raw[j][1] = DXF.fmt(q[1]);
      if (nth !== undefined) return;
    }
    k++;
  }
};
DXF.xfVec = (raw, xc, M) => {
  for (let i = 0; i < raw.length; i++) if (raw[i][0] === xc) {
    const j = DXF.idx(raw, xc + 10, i);
    const v = [DXF.num(raw[i][1]), j >= 0 ? DXF.num(raw[j][1]) : 0];
    const q = Xf.vec(M, v);
    raw[i][1] = DXF.fmt(q[0]); if (j >= 0) raw[j][1] = DXF.fmt(q[1]);
  }
};
DXF.xfLen = (raw, code, k) => { for (const p of raw) if (p[0] === code) p[1] = DXF.fmt(DXF.num(p[1]) * k); };
DXF.xfAngDeg = (raw, code, M) => { const i = DXF.idx(raw, code); if (i >= 0) raw[i][1] = DXF.fmt(normDeg(DXF.mapAng(M, DXF.num(raw[i][1])))); };

// 글자 대칭 시 읽을 수 있게 유지 (MIRRTEXT=0 처럼)
DXF.xfText = (doc, raw, M, kind, measure) => {
  const k = Xf.scaleOf(M);
  const mir = Xf.det(M) < 0;
  const rotCode = 50;
  let rot = DXF.getNum(raw, rotCode, 0);
  if (kind === 'MTEXT') {
    const xi = DXF.idx(raw, 11);
    if (xi >= 0) rot = Math.atan2(DXF.getNum(raw, 21, 0), DXF.getNum(raw, 11, 1)) * R2D;
    else rot = DXF.getNum(raw, 50, 0) * R2D;
  }
  const h = DXF.getNum(raw, 40, 1);
  if (!mir) {
    DXF.xfPt(raw, 10, M);
    if (kind !== 'MTEXT') DXF.xfPt(raw, 11, M);
    DXF.xfLen(raw, 40, k);
    if (kind === 'MTEXT') { DXF.xfLen(raw, 41, k); DXF.xfVec(raw, 11, M); if (DXF.idx(raw, 11) < 0) { const i = DXF.idx(raw, 50); if (i >= 0) raw[i][1] = DXF.fmt((rot + Xf.angOf(M) * R2D) * D2R); } }
    else DXF.xfAngDeg(raw, 50, M);
    return;
  }
  const d = [Math.cos(rot * D2R), Math.sin(rot * D2R)];
  const up = [-d[1], d[0]];
  const Md = Xf.vec(M, d), Mup = Xf.vec(M, up);
  const len = Math.hypot(Md[0], Md[1]) || 1;
  let nd = [Md[0] / len, Md[1] / len], nup = [Mup[0] / len, Mup[1] / len];
  let flippedDir = false;
  if (nd[0] * d[0] + nd[1] * d[1] < 0) { nd = [-nd[0], -nd[1]]; flippedDir = true; } else { nup = [-nup[0], -nup[1]]; }
  const w = (measure || 0) * k;
  const hh = h * k;
  // 정렬 비율
  let f = 0, g = 0;
  if (kind === 'MTEXT') {
    const at = DXF.int(DXF.get(raw, 71, '1'));
    f = [0, 0, 0.5, 1, 0, 0.5, 1, 0, 0.5, 1][at] || 0;
    g = [0, 1, 1, 1, 0.5, 0.5, 0.5, 0, 0, 0][at] || 0;
  } else {
    const hj = DXF.int(DXF.get(raw, 72, '0'));
    const vj = DXF.int(DXF.get(raw, kind === 'ATTRIB' ? 74 : 73, '0'));
    f = hj === 1 || hj === 4 ? 0.5 : hj === 2 ? 1 : 0;
    g = vj === 2 || hj === 4 ? 0.5 : vj === 3 ? 1 : 0;
  }
  const shift = (p) => {
    let q = Xf.apply(M, p);
    if (flippedDir) q = [q[0] - nd[0] * (1 - 2 * f) * w, q[1] - nd[1] * (1 - 2 * f) * w];
    else q = [q[0] - nup[0] * (1 - 2 * g) * hh, q[1] - nup[1] * (1 - 2 * g) * hh];
    return q;
  };
  const p10 = DXF.pt(raw, 10);
  DXF.setPt(raw, 10, shift(p10));
  if (kind !== 'MTEXT' && DXF.idx(raw, 11) >= 0) DXF.setPt(raw, 11, shift(DXF.pt(raw, 11)));
  DXF.xfLen(raw, 40, k);
  const nrot = Math.atan2(nd[1], nd[0]) * R2D;
  if (kind === 'MTEXT') {
    DXF.xfLen(raw, 41, k);
    if (DXF.idx(raw, 11) >= 0) { DXF.set(raw, 11, nd[0]); DXF.set(raw, 21, nd[1]); }
    else DXF.set(raw, 50, nrot * D2R);
  } else {
    if (Math.abs(nrot) > 1e-9 || DXF.idx(raw, 50) >= 0) DXF.set(raw, 50, normDeg(nrot), 40);
  }
};

// 해치 경계 좌표 변환
DXF.xfHatch = (raw, M) => {
  const k = Xf.scaleOf(M), mir = Xf.det(M) < 0;
  let i = DXF.idx(raw, 91);
  if (i < 0) return;
  const nPaths = DXF.int(raw[i][1]);
  i++;
  const P = (ix) => { // raw[ix] 가 x, 다음이 y
    const q = Xf.apply(M, [DXF.num(raw[ix][1]), DXF.num(raw[ix + 1][1])]);
    raw[ix][1] = DXF.fmt(q[0]); raw[ix + 1][1] = DXF.fmt(q[1]);
  };
  const V = (ix) => { const q = Xf.vec(M, [DXF.num(raw[ix][1]), DXF.num(raw[ix + 1][1])]); raw[ix][1] = DXF.fmt(q[0]); raw[ix + 1][1] = DXF.fmt(q[1]); };
  const next = (code) => { while (i < raw.length && raw[i][0] !== code) i++; return i; };
  for (let pth = 0; pth < nPaths && i < raw.length; pth++) {
    next(92); const flag = DXF.int(raw[i][1]); i++;
    if (flag & 2) {
      next(93); const nv = DXF.int(raw[i][1]); i++;
      for (let v = 0; v < nv; v++) {
        next(10); P(i); i += 2;
        if (raw[i] && raw[i][0] === 42 && mir) raw[i][1] = DXF.fmt(-DXF.num(raw[i][1]));
      }
    } else {
      next(93); const ne = DXF.int(raw[i][1]); i++;
      for (let ed = 0; ed < ne; ed++) {
        next(72); const et = DXF.int(raw[i][1]); i++;
        if (et === 1) { next(10); P(i); i += 2; next(11); P(i); i += 2; }
        else if (et === 2) {
          next(10); P(i); i += 2; next(40); raw[i][1] = DXF.fmt(DXF.num(raw[i][1]) * k); i++;
          next(50); const s = DXF.num(raw[i][1]); const e = DXF.num(raw[i + 1][1]);
          const ccw = raw[i + 2] && raw[i + 2][0] === 73 ? DXF.int(raw[i + 2][1]) : 1;
          let ss = s, ee = e;
          if (!ccw) { ss = 360 - s; ee = 360 - e; [ss, ee] = [ee, ss]; }
          const [a, b] = DXF.mapArc(M, ss, ee);
          if (!ccw) { raw[i][1] = DXF.fmt(normDeg(360 - b)); raw[i + 1][1] = DXF.fmt(normDeg(360 - a)); }
          else { raw[i][1] = DXF.fmt(normDeg(a)); raw[i + 1][1] = DXF.fmt(normDeg(b)); }
          if (Math.abs(raw[i + 1][1] - raw[i][1]) < 1e-9 && Math.abs(e - s) >= 359.99) raw[i + 1][1] = DXF.fmt(DXF.num(raw[i][1]) + 360);
          i += 2;
        } else if (et === 3) {
          next(10); P(i); i += 2; next(11); V(i); i += 2;
          if (mir) { next(50); const s = DXF.num(raw[i][1]), e = DXF.num(raw[i + 1][1]); raw[i][1] = DXF.fmt(normDeg(-e)); raw[i + 1][1] = DXF.fmt(normDeg(-s)); i += 2; }
        } else if (et === 4) {
          next(95); const nk = DXF.int(raw[i][1]); i++;
          const nc = DXF.int(raw[i] && raw[i][0] === 96 ? raw[i][1] : '0'); i++;
          for (let c = 0; c < nc; c++) { next(10); P(i); i += 2; }
          while (i < raw.length && (raw[i][0] === 42 || raw[i][0] === 40)) i++;
          if (raw[i] && raw[i][0] === 97) { const nf = DXF.int(raw[i][1]); i++; for (let f = 0; f < nf; f++) { next(11); P(i); i += 2; } }
          if (raw[i] && raw[i][0] === 12) { V(i); i += 2; }
          if (raw[i] && raw[i][0] === 13) { V(i); i += 2; }
        }
      }
    }
    // 97 원본 객체 수 & 330
  }
  // 무늬
  for (; i < raw.length; i++) {
    const c = raw[i][0];
    if (c === 52) raw[i][1] = DXF.fmt(normDeg(DXF.mapAng(M, DXF.num(raw[i][1]))));
    else if (c === 41) raw[i][1] = DXF.fmt(DXF.num(raw[i][1]) * k);
    else if (c === 53) raw[i][1] = DXF.fmt(normDeg(DXF.mapAng(M, DXF.num(raw[i][1]))));
    else if (c === 43 && raw[i + 1] && raw[i + 1][0] === 44) { P(i); i++; }
    else if (c === 45 && raw[i + 1] && raw[i + 1][0] === 46) { V(i); i++; }
    else if (c === 49) raw[i][1] = DXF.fmt(DXF.num(raw[i][1]) * k);
    else if (c === 10 && raw[i + 1] && raw[i + 1][0] === 20) { P(i); i++; }
    else if (c === 1001) break;
  }
};

// 객체 변환 (doc: 치수 블록 같이 바꿀 때 필요)
DXF.transform = (doc, e, M, measureFn) => {
  const r = e.raw;
  const k = Xf.scaleOf(M), mir = Xf.det(M) < 0;
  switch (e.type) {
    case 'LINE': DXF.xfPt(r, 10, M); DXF.xfPt(r, 11, M); break;
    case 'XLINE': case 'RAY': DXF.xfPt(r, 10, M); { const v = DXF.pt(r, 11); const q = Xf.vec(M, v); const L = Math.hypot(q[0], q[1]) || 1; DXF.setPt(r, 11, [q[0] / L, q[1] / L]); } break;
    case 'POINT': DXF.xfPt(r, 10, M); break;
    case 'CIRCLE': DXF.xfPt(r, 10, M); DXF.xfLen(r, 40, k); break;
    case 'ARC': {
      DXF.xfPt(r, 10, M); DXF.xfLen(r, 40, k);
      const s = DXF.getNum(r, 50, 0), en = DXF.getNum(r, 51, 0);
      const [a, b] = DXF.mapArc(M, s, en);
      DXF.set(r, 50, normDeg(a)); DXF.set(r, 51, normDeg(b));
      break;
    }
    case 'ELLIPSE': {
      DXF.xfPt(r, 10, M); DXF.xfVec(r, 11, M);
      if (mir) { const s = DXF.getNum(r, 41, 0), en = DXF.getNum(r, 42, Math.PI * 2); DXF.set(r, 41, -en); DXF.set(r, 42, -s); }
      break;
    }
    case 'LWPOLYLINE':
      DXF.xfPt(r, 10, M);
      if (mir) for (const p of r) if (p[0] === 42) p[1] = DXF.fmt(-DXF.num(p[1]));
      DXF.xfLen(r, 43, k); DXF.xfLen(r, 40, k); DXF.xfLen(r, 41, k);
      break;
    case 'POLYLINE':
      if (e.kids) for (const v of e.kids) {
        DXF.xfPt(v.raw, 10, M);
        if (mir) for (const p of v.raw) if (p[0] === 42) p[1] = DXF.fmt(-DXF.num(p[1]));
        DXF.xfLen(v.raw, 40, k); DXF.xfLen(v.raw, 41, k);
      }
      break;
    case 'SPLINE': DXF.xfPt(r, 10, M); DXF.xfPt(r, 11, M); DXF.xfVec(r, 12, M); DXF.xfVec(r, 13, M); break;
    case 'SOLID': case 'TRACE': case '3DFACE': DXF.xfPt(r, 10, M); DXF.xfPt(r, 11, M); DXF.xfPt(r, 12, M); DXF.xfPt(r, 13, M); break;
    case 'TEXT': case 'ATTDEF': DXF.xfText(doc, r, M, 'TEXT', measureFn ? measureFn(e) : 0); break;
    case 'MTEXT': DXF.xfText(doc, r, M, 'MTEXT', measureFn ? measureFn(e) : 0); break;
    case 'INSERT': {
      DXF.xfPt(r, 10, M);
      const rot = DXF.getNum(r, 50, 0);
      const sx = DXF.getNum(r, 41, 1), sy = DXF.getNum(r, 42, 1);
      if (mir) { DXF.set(r, 50, normDeg(Xf.angOf(M) * R2D - rot), 10); DXF.set(r, 42, -sy * k); DXF.set(r, 41, sx * k); }
      else { DXF.set(r, 50, normDeg(rot + Xf.angOf(M) * R2D), 10); if (k !== 1) { DXF.set(r, 41, sx * k); DXF.set(r, 42, sy * k); DXF.set(r, 43, DXF.getNum(r, 43, 1) * k); } }
      if (e.kids) for (const a of e.kids) DXF.xfText(doc, a.raw, M, 'ATTRIB', measureFn ? measureFn(a) : 0);
      break;
    }
    case 'DIMENSION': {
      for (const c of [10, 11, 12, 13, 14, 15, 16]) if (c !== 12) DXF.xfPt(r, c, M);
      const i50 = DXF.idx(r, 50);
      if (i50 >= 0) r[i50][1] = DXF.fmt(normDeg(DXF.mapAng(M, DXF.num(r[i50][1]))));
      const i53 = DXF.idx(r, 53);
      if (i53 >= 0 && !mir) r[i53][1] = DXF.fmt(DXF.num(r[i53][1]) + Xf.angOf(M) * R2D);
      DXF.xfLen(r, 40, k);
      const bn = DXF.get(r, 2);
      const b = bn && doc.blocks.get(bn.toUpperCase());
      if (b) for (const be of b.ents) { DXF.transform(doc, be, M, measureFn); }
      if (k !== 1) DXF.scaleDimXdata(r, k);
      break;
    }
    case 'LEADER':
      DXF.xfPt(r, 10, M); DXF.xfVec(r, 211, M); DXF.xfVec(r, 212, M); DXF.xfVec(r, 213, M);
      break;
    case 'HATCH': DXF.xfHatch(r, M); break;
    case 'IMAGE': case 'WIPEOUT': DXF.xfPt(r, 10, M); DXF.xfVec(r, 11, M); DXF.xfVec(r, 12, M); break;
    case 'MLINE': DXF.xfPt(r, 10, M); DXF.xfPt(r, 11, M); break;
    default: break;
  }
  DXF.parseEnt(e);
};
DXF.scaleDimXdata = (r, k) => {
  // DSTYLE 안의 DIMSCALE 은 그대로, 길이 값은 측정값이 바뀌므로 그대로 둠
};
DXF.canTransform = (e) => ['LINE', 'XLINE', 'RAY', 'POINT', 'CIRCLE', 'ARC', 'ELLIPSE', 'LWPOLYLINE', 'POLYLINE', 'SPLINE', 'SOLID', 'TRACE', '3DFACE', 'TEXT', 'MTEXT', 'INSERT', 'DIMENSION', 'LEADER', 'HATCH', 'IMAGE', 'WIPEOUT', 'ATTDEF', 'MLINE'].includes(e.type);

// 색 설정 (62 + 420 진짜색 지움)
DXF.setColor = (e, aci) => {
  DXF.del(e.raw, 420); DXF.del(e.raw, 430);
  if (aci === 256) DXF.del(e.raw, 62);
  else DXF.set(e.raw, 62, String(aci), 8);
  if (e.kids) for (const k of e.kids) if (k.type === 'ATTRIB') { DXF.del(k.raw, 420); if (aci === 256) DXF.del(k.raw, 62); else DXF.set(k.raw, 62, String(aci), 8); }
  DXF.parseEnt(e);
};
DXF.setLayer = (e, name) => { DXF.set(e.raw, 8, name); if (e.kids) for (const k of e.kids) DXF.set(k.raw, 8, name); if (e.seqend) DXF.set(e.seqend, 8, name); DXF.parseEnt(e); };

// XDATA 처리
DXF.getXdata = (raw, app) => {
  const s = raw.findIndex((p) => p[0] === 1001 && p[1] === app);
  if (s < 0) return null;
  let e = s + 1;
  while (e < raw.length && raw[e][0] !== 1001) e++;
  return { start: s, end: e, pairs: raw.slice(s + 1, e) };
};
DXF.setXdata = (raw, app, pairs) => {
  const x = DXF.getXdata(raw, app);
  if (x) raw.splice(x.start, x.end - x.start, [1001, app], ...pairs);
  else raw.push([1001, app], ...pairs);
};
// 치수 DSTYLE 덮어쓰기 값 읽기/쓰기 {code: [type, value]}
DXF.getDimOverrides = (raw) => {
  const x = DXF.getXdata(raw, 'ACAD');
  const out = {};
  if (!x) return out;
  const p = x.pairs;
  const i = p.findIndex((q) => q[0] === 1000 && q[1] === 'DSTYLE');
  if (i < 0) return out;
  for (let j = i + 2; j + 1 < p.length; j += 2) {
    if (p[j][0] === 1002) break;
    if (p[j][0] === 1070) out[DXF.int(p[j][1])] = [p[j + 1][0], p[j + 1][1]];
  }
  return out;
};
DXF.setDimOverrides = (raw, ov) => {
  const x = DXF.getXdata(raw, 'ACAD');
  let other = [];
  if (x) {
    // DSTYLE 외 다른 ACAD xdata 보존
    const p = x.pairs;
    const i = p.findIndex((q) => q[0] === 1000 && q[1] === 'DSTYLE');
    if (i < 0) other = p;
    else {
      let j = i + 1; let depth = 0;
      for (; j < p.length; j++) { if (p[j][0] === 1002 && p[j][1] === '{') depth++; else if (p[j][0] === 1002 && p[j][1] === '}') { depth--; if (depth <= 0) { j++; break; } } }
      other = p.slice(0, i).concat(p.slice(j));
    }
  }
  const pairs = [[1000, 'DSTYLE'], [1002, '{']];
  for (const code of Object.keys(ov).map(Number).sort((a, b) => a - b)) pairs.push([1070, String(code)], [ov[code][0], String(ov[code][1])]);
  pairs.push([1002, '}']);
  // ACAD xdata 는 맨 앞에 두기
  if (x) raw.splice(x.start, x.end - x.start);
  const firstX = raw.findIndex((p) => p[0] === 1001);
  const ins = [[1001, 'ACAD'], ...other, ...pairs];
  if (firstX >= 0) raw.splice(firstX, 0, ...ins); else raw.push(...ins);
};

window.DXF = DXF;
