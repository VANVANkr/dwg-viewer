// DWG → DXF 변환 (LibreDWG wasm, 폰 안에서만 처리)
import { WASI, File, OpenFile, ConsoleStdout, PreopenDirectory } from './shim/index.js';
let modP = null;
const getMod = () => (modP = modP || WebAssembly.compileStreaming(fetch('dwg2dxf.wasm')).catch(async () => WebAssembly.compile(await (await fetch('dwg2dxf.wasm')).arrayBuffer())));
self.onmessage = async (ev) => {
  const { id, bytes } = ev.data;
  try {
    const mod = await getMod();
    const dir = new PreopenDirectory('/w', new Map([['in.dwg', new File(new Uint8Array(bytes))]]));
    const log = [];
    const fds = [new OpenFile(new File([])), ConsoleStdout.lineBuffered((m) => log.push(m)), ConsoleStdout.lineBuffered((m) => log.push(m)), dir];
    const wasi = new WASI(['dwg2dxf', '-y', '-o', '/w/out.dxf', '/w/in.dwg'], [], fds);
    const inst = await WebAssembly.instantiate(mod, { wasi_snapshot_preview1: wasi.wasiImport });
    try { wasi.start(inst); } catch (e) { if (!(e && e.code !== undefined)) log.push(String(e && e.message || e)); }
    const f = dir.dir.contents.get('out.dxf');
    if (!f || !f.data || !f.data.length) throw new Error('변환하지 못했어요. ' + log.filter((l) => !/^Warning/.test(l)).slice(-3).join(' / '));
    const out = f.data.buffer.slice(f.data.byteOffset, f.data.byteOffset + f.data.length);
    self.postMessage({ id, ok: true, dxf: out }, [out]);
  } catch (e) {
    self.postMessage({ id, ok: false, err: String(e && e.message || e) });
  }
};
