import {
  TIMESHEET_YEAR,
  MONTH_NAMES,
  entryOf,
  excelSerial,
  monthDays,
  monthSheetName,
  parseMonth,
  timesheetNo,
  type TimesheetEntry,
} from './timesheetData';

export type ExportStatus = 'shared' | 'downloaded' | 'cancelled' | 'failed';

export interface ExportResult {
  status: ExportStatus;
  fileName: string;
}

export function exportFileName(monthKey: string, ext: 'xlsx' | 'pdf'): string {
  const { y, m } = parseMonth(monthKey);
  return `Timesheet_${MONTH_NAMES[m - 1]}_${y}.${ext}`;
}

export async function deliverFile(blob: Blob, fileName: string, title: string): Promise<ExportStatus> {
  try {
    const file = new File([blob], fileName, { type: blob.type });
    const preferShare =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    const canShareFiles =
      preferShare &&
      typeof navigator !== 'undefined' &&
      typeof navigator.canShare === 'function' &&
      typeof navigator.share === 'function' &&
      navigator.canShare({ files: [file] });

    if (canShareFiles) {
      try {
        await navigator.share({ files: [file], title });
        return 'shared';
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return 'cancelled';
      }
    }

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}

/* ------------------------------------------------------------------ */
/* Minimal ZIP reader / writer (stored + deflate) built on pako         */
/* ------------------------------------------------------------------ */

interface ZipEntry {
  name: string;
  data: Uint8Array;
  method?: number;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function readZip(bytes: Uint8Array): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 66_000); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Invalid zip: end of central directory not found');
  const total = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  const entries: ZipEntry[] = [];
  for (let i = 0; i < total; i++) {
    if (view.getUint32(offset, true) !== 0x02014b50) throw new Error('Invalid zip: bad central directory');
    const method = view.getUint16(offset + 10, true);
    const compSize = view.getUint32(offset + 20, true);
    const nameLen = view.getUint16(offset + 28, true);
    const extraLen = view.getUint16(offset + 30, true);
    const commentLen = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLen));
    offset += 46 + nameLen + extraLen + commentLen;

    if (view.getUint32(localOffset, true) !== 0x04034b50) throw new Error('Invalid zip: bad local header');
    const lNameLen = view.getUint16(localOffset + 26, true);
    const lExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const raw = bytes.subarray(dataStart, dataStart + compSize);
    entries.push({ name, data: raw, method });
  }
  return entries;
}

function inflateEntries(entries: ZipEntry[], pako: typeof import('pako')): Map<string, Uint8Array> {
  const map = new Map<string, Uint8Array>();
  for (const e of entries) {
    const method = e.method ?? 0;
    if (method === 0) map.set(e.name, e.data);
    else if (method === 8) map.set(e.name, pako.inflateRaw(e.data));
    else throw new Error(`Unsupported zip compression method ${method}`);
  }
  return map;
}

function writeZip(files: Array<{ name: string; data: Uint8Array }>, pako: typeof import('pako')): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const crc = crc32(file.data);
    const deflated = pako.deflateRaw(file.data, { level: 6 });
    const useDeflate = deflated.length < file.data.length;
    const payload = useDeflate ? deflated : file.data;
    const method = useDeflate ? 8 : 0;

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, method, true);
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, payload.length, true);
    lv.setUint32(22, file.data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);

    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, method, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, payload.length, true);
    cv.setUint32(24, file.data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);

    chunks.push(local, payload);
    central.push(cd);
    offset += local.length + payload.length;
  }

  const centralSize = central.reduce((sum, c) => sum + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const total = offset + centralSize + end.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const chunk of [...chunks, ...central, end]) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Workbook in-place editing                                            */
/* ------------------------------------------------------------------ */

function escapeXml(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function resolveSheetPaths(files: Map<string, Uint8Array>, decoder: TextDecoder) {
  const wbXml = decoder.decode(files.get('xl/workbook.xml'));
  const relsXml = decoder.decode(files.get('xl/_rels/workbook.xml.rels'));
  const rels = new Map<string, string>();
  for (const match of relsXml.matchAll(/<Relationship\b[^>]*>/g)) {
    const tag = match[0];
    const id = /Id="([^"]+)"/.exec(tag)?.[1];
    const target = /Target="([^"]+)"/.exec(tag)?.[1];
    if (id && target && tag.includes('/worksheet"')) rels.set(id, target);
  }
  const sheets = new Map<string, string>();
  for (const match of wbXml.matchAll(/<sheet\b[^>]*>/g)) {
    const tag = match[0];
    const name = /name="([^"]+)"/.exec(tag)?.[1];
    const rid = /r:id="([^"]+)"/.exec(tag)?.[1];
    if (!name || !rid) continue;
    const target = rels.get(rid);
    if (!target) continue;
    const path = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
    sheets.set(decodeXmlAttr(name), path);
  }
  return { wbXml, sheets };
}

function decodeXmlAttr(value: string): string {
  return value.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
}

function extractStyle(tag: string): string | null {
  const m = /\bs="(\d+)"/.exec(tag);
  return m ? m[1] : null;
}

interface CellWrite {
  text?: string;
  value?: number;
}

function writeCell(rowXml: string, ref: string, write: CellWrite, fallbackStyle: string | null): string {
  const re = new RegExp(`<c r="${ref}"(?:\\s[^>]*?)?(?:/>|>[\\s\\S]*?</c>)`);
  const found = re.exec(rowXml);
  const style = (found && extractStyle(found[0])) ?? fallbackStyle;
  const sAttr = style != null ? ` s="${style}"` : '';
  let cell: string;
  if (write.value != null) {
    cell = `<c r="${ref}"${sAttr}><v>${write.value}</v></c>`;
  } else if (write.text) {
    cell = `<c r="${ref}"${sAttr} t="inlineStr"><is><t xml:space="preserve">${escapeXml(write.text)}</t></is></c>`;
  } else {
    cell = `<c r="${ref}"${sAttr}/>`;
  }
  if (found) return rowXml.replace(found[0], () => cell);
  // Cell missing: insert before the first cell whose column is alphabetically greater.
  const col = ref.replace(/\d+/g, '');
  const cellRe = /<c r="([A-Z]+)\d+"[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g;
  let insertAt = -1;
  for (const m of rowXml.matchAll(cellRe)) {
    const c = m[1];
    if (c.length > col.length || (c.length === col.length && c > col)) {
      insertAt = m.index ?? -1;
      break;
    }
  }
  if (insertAt < 0) return rowXml.replace('</row>', `${cell}</row>`);
  return rowXml.slice(0, insertAt) + cell + rowXml.slice(insertAt);
}

function setRowHeight(rowXml: string, ht: number): string {
  const openMatch = /<row\b[^>]*>/.exec(rowXml);
  if (!openMatch) return rowXml;
  let open = openMatch[0];
  const value = String(Math.round(ht * 100) / 100);
  if (/\bht="[^"]*"/.test(open)) open = open.replace(/\bht="[^"]*"/, `ht="${value}"`);
  else open = open.replace('<row ', `<row ht="${value}" `);
  if (!/\bcustomHeight=/.test(open)) open = open.replace('<row ', '<row customHeight="1" ');
  return open + rowXml.slice(openMatch[0].length);
}

function wrapLines(text: string, maxChars: number): number {
  const trimmed = text.trim();
  if (!trimmed) return 1;
  let lines = 0;
  for (const rawLine of trimmed.split('\n')) {
    const words = rawLine.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines += 1;
      continue;
    }
    let lineLen = 0;
    let count = 1;
    for (const word of words) {
      const wl = word.length;
      if (lineLen === 0) {
        lineLen = wl;
        while (lineLen > maxChars) {
          count++;
          lineLen -= maxChars;
        }
      } else if (lineLen + 1 + wl <= maxChars) {
        lineLen += 1 + wl;
      } else {
        count++;
        lineLen = wl;
        while (lineLen > maxChars) {
          count++;
          lineLen -= maxChars;
        }
      }
    }
    lines += count;
  }
  return Math.max(1, lines);
}

const COL_CHARS = { D: 19, F: 45, G: 25 };

function patchMonthSheet(
  sheetXml: string,
  monthKey: string,
  entries: Record<string, TimesheetEntry>,
  options: { selectTab: boolean }
): string {
  let xml = sheetXml;
  const { y, m } = parseMonth(monthKey);
  const days = monthDays(monthKey);

  for (const day of days) {
    const rowNumber = 7 + day.d;
    const rowRe = new RegExp(`<row r="${rowNumber}"(?:\\s[^>]*?)?(?:/>|>[\\s\\S]*?</row>)`);
    const rowMatch = rowRe.exec(xml);
    if (!rowMatch) continue;
    let rowXml = rowMatch[0];
    const e = entryOf(entries, day.iso);
    const loc = (e.loc || '').trim();
    const act = (e.act || '').trim() || day.holiday || '';
    const just = (e.just || '').trim();
    const pd = e.pd === 'Y' ? 'Y' : '';

    const fallback = (col: string): string | null => {
      const m2 = new RegExp(`<c r="${col}${rowNumber}"(?:\\s[^>]*?)?(?:/>|>)`).exec(rowXml);
      return m2 ? extractStyle(m2[0]) : null;
    };

    rowXml = writeCell(rowXml, `C${rowNumber}`, { value: excelSerial(y, m, day.d) }, fallback('C'));
    rowXml = writeCell(rowXml, `D${rowNumber}`, { text: loc }, fallback('D'));
    rowXml = writeCell(rowXml, `E${rowNumber}`, { text: pd }, fallback('E'));
    rowXml = writeCell(rowXml, `F${rowNumber}`, { text: act }, fallback('F'));
    rowXml = writeCell(rowXml, `G${rowNumber}`, { text: just }, fallback('G'));

    const lines = Math.max(
      wrapLines(loc, COL_CHARS.D),
      wrapLines(act, COL_CHARS.F),
      wrapLines(just, COL_CHARS.G)
    );
    const ht = lines <= 1 ? 12.75 : Math.round((lines * 12.75 + 3) * 100) / 100;
    rowXml = setRowHeight(rowXml, ht);

    xml = xml.slice(0, rowMatch.index) + rowXml + xml.slice(rowMatch.index + rowMatch[0].length);
  }

  // Make the exported month the active sheet tab.
  xml = xml.replace(/(<sheetView\b[^>]*?)\s+tabSelected="1"/, '$1');
  if (options.selectTab && !/<sheetView\b[^>]*\btabSelected="1"/.test(xml)) {
    xml = xml.replace(/<sheetView\b/, '<sheetView tabSelected="1"');
  }
  return xml;
}

export async function fillTimesheetWorkbook(
  template: Uint8Array,
  monthKey: string,
  entries: Record<string, TimesheetEntry>
): Promise<Uint8Array> {
  const pako = await import('pako');
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();

  const rawEntries = readZip(template);
  const originalOrder = rawEntries.map((e) => e.name);
  const files = inflateEntries(rawEntries, pako);
  const { wbXml, sheets } = resolveSheetPaths(files, decoder);

  const { y, m } = parseMonth(monthKey);
  if (y !== TIMESHEET_YEAR) throw new Error(`Timesheet template only covers ${TIMESHEET_YEAR}`);
  const targetName = monthSheetName(m);
  const targetPath = sheets.get(targetName);
  if (!targetPath || !files.has(targetPath)) throw new Error(`Sheet "${targetName}" not found in template`);

  const sheetPaths = new Set(sheets.values());
  for (const path of sheetPaths) {
    const data = files.get(path);
    if (!data) continue;
    let xml = decoder.decode(data);
    if (path === targetPath) {
      xml = patchMonthSheet(xml, monthKey, entries, { selectTab: true });
    } else {
      xml = xml.replace(/(<sheetView\b[^>]*?)\s+tabSelected="1"/, '$1');
    }
    files.set(path, encoder.encode(xml));
  }

  const updatedWb = wbXml.replace(/(<workbookView\b[^>]*?)\bactiveTab="\d+"/, `$1activeTab="${m - 1}"`);
  files.set('xl/workbook.xml', encoder.encode(updatedWb));

  return writeZip(
    originalOrder.map((name) => ({ name, data: files.get(name) as Uint8Array })),
    pako
  );
}

export function assetUrl(path: string): string {
  return `/${path.replace(/^\//, '')}`;
}

export async function exportTimesheetXlsx(
  monthKey: string,
  entries: Record<string, TimesheetEntry>
): Promise<ExportResult> {
  const fileName = exportFileName(monthKey, 'xlsx');
  try {
    const res = await fetch(assetUrl('timesheet/template-2026.xlsx'));
    if (!res.ok) throw new Error(`Template fetch failed (${res.status})`);
    const template = new Uint8Array(await res.arrayBuffer());
    const filled = await fillTimesheetWorkbook(template, monthKey, entries);
    const blob = new Blob([filled as unknown as BlobPart], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const { m } = parseMonth(monthKey);
    const status = await deliverFile(blob, fileName, `Timesheet ${MONTH_NAMES[m - 1]} ${TIMESHEET_YEAR} · ${timesheetNo(m)}`);
    return { status, fileName };
  } catch {
    return { status: 'failed', fileName };
  }
}
