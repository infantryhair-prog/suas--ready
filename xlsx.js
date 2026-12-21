// Minimal .xlsx reader: unzips the workbook and returns each sheet as rows of cell values.
// No libraries. In the browser it inflates with DecompressionStream; Node tests pass zlib in.
(function (root) {
  const dec = new TextDecoder('utf-8');

  async function browserInflate(bytes) {
    const ds = new DecompressionStream('deflate-raw');
    const out = new Response(new Blob([bytes]).stream().pipeThrough(ds));
    return new Uint8Array(await out.arrayBuffer());
  }

  // Read the zip central directory and return { name: async () => Uint8Array }.
  function zipEntries(buf) {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    let eocd = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('Not an .xlsx file');
    const count = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const entries = {};
    for (let n = 0; n < count; n++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Damaged .xlsx file');
      const method = dv.getUint16(p + 10, true);
      const csize = dv.getUint32(p + 20, true);
      const nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true), commLen = dv.getUint16(p + 32, true);
      const local = dv.getUint32(p + 42, true);
      const name = dec.decode(buf.subarray(p + 46, p + 46 + nameLen));
      entries[name] = { method, csize, local };
      p += 46 + nameLen + extraLen + commLen;
    }
    return entries;
  }

  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  function unescapeXml(s) {
    return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
      e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m);
  }
  function textOf(xml) {
    let s = ''; const re = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g; let m;
    while ((m = re.exec(xml))) s += m[1];
    return unescapeXml(s);
  }
  function attr(tag, name) {
    const m = new RegExp('\\s' + name + '="([^"]*)"').exec(tag);
    return m ? unescapeXml(m[1]) : null;
  }
  function colIndex(ref) {
    let n = 0; for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + (ch.charCodeAt(0) - 64);
    return n - 1;
  }

  // Returns { sheetName: [[cell, ...], ...] }. Numbers stay numbers (dates are Excel serials).
  async function readXlsx(bytes, inflateRaw) {
    const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const inflate = inflateRaw || browserInflate;
    const entries = zipEntries(buf);
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    async function file(name) {
      const e = entries[name]; if (!e) return null;
      const start = e.local + 30 + dv.getUint16(e.local + 26, true) + dv.getUint16(e.local + 28, true);
      const raw = buf.subarray(start, start + e.csize);
      if (e.method === 0) return dec.decode(raw);
      if (e.method === 8) return dec.decode(await inflate(raw));
      throw new Error('Unsupported .xlsx compression');
    }

    const wb = await file('xl/workbook.xml');
    if (!wb) throw new Error('Not an Excel workbook');
    const rels = (await file('xl/_rels/workbook.xml.rels')) || '';
    const target = {};
    for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) target[attr(m[0], 'Id')] = attr(m[0], 'Target');

    const shared = [];
    const ss = await file('xl/sharedStrings.xml');
    if (ss) for (const m of ss.matchAll(/<si>([\s\S]*?)<\/si>/g)) shared.push(textOf(m[1]));

    const out = {};
    for (const m of wb.matchAll(/<sheet\b[^>]*>/g)) {
      const name = attr(m[0], 'name');
      let t = target[attr(m[0], 'r:id')] || '';
      t = t.startsWith('/') ? t.slice(1) : 'xl/' + t.replace(/^\.\//, '');
      const xml = await file(t);
      if (!xml) continue;
      const rows = [];
      for (const rm of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
        const r = +attr(rm[0], 'r') - 1;
        const row = [];
        for (const cm of (rm[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const head = '<c' + cm[1] + '>';
          const ref = attr(head, 'r'); const type = attr(head, 't'); const body = cm[2] || '';
          const v = /<v>([\s\S]*?)<\/v>/.exec(body);
          let val = null;
          if (type === 's') val = v ? shared[+v[1]] ?? null : null;
          else if (type === 'inlineStr') val = textOf(body);
          else if (type === 'str' || type === 'e') val = v ? unescapeXml(v[1]) : null;
          else if (type === 'b') val = v ? v[1] === '1' : null;
          else if (v && v[1] !== '') val = Number(v[1]);
          if (val !== null && val !== '') row[ref ? colIndex(ref) : row.length] = val;
        }
        rows[r >= 0 ? r : rows.length] = row;
      }
      for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
      out[name] = rows;
    }
    return out;
  }

  const api = { readXlsx };
  if (typeof module !== 'undefined') module.exports = api; else root.Xlsx = api;
})(this);
