import {
  MONTH_NAMES,
  entryOf,
  monthDays,
  monthStats,
  parseMonth,
  STAFF,
  timesheetNo,
  type DayInfo,
  type TimesheetEntry,
} from './timesheetData';
import { assetUrl, deliverFile, exportFileName, type ExportResult } from './timesheetExport';

const PAGE_W = 595.28;
const PAGE_H = 841.89;

const COL_X = [16.8, 73.6, 115.4, 206.5, 246.2, 458.6, 576.0];
const COL_W = COL_X.slice(1).map((x, i) => x - COL_X[i]);
const TABLE_TOP = 124.8;
const HEAD_TOP_H = 19.3;
const HEAD_BOT_H = 32.2;
const TABLE_HEAD_BOTTOM = TABLE_TOP + HEAD_TOP_H + HEAD_BOT_H;
const BODY_FONT = 6.8;
const BODY_LINE = 8.8;
const ROW_BASE_H = 10.6;
const TABLE_FULL_LIMIT = 800;
const TABLE_FINAL_LIMIT = 594;
const FOOTER_HEIGHT = 126;
const FOOT_Y = 728;
const FOOT_LINES = [734, 745.5, 756];

const ROW_YELLOW = '1 1 0 rg';
const ROW_GREY = '0.749 0.749 0.749 rg';

const HELV = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667,
  611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
  667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500,
  222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const HELV_BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667,
  611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
  667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556,
  278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 556, 389, 280, 389, 584,
];

function measure(text: string, size: number, bold = false): number {
  const table = bold ? HELV_BOLD : HELV;
  let units = 0;
  for (let i = 0; i < text.length; i++) {
    const idx = text.charCodeAt(i) - 32;
    units += idx >= 0 && idx < table.length ? table[idx] : 556;
  }
  return (units / 1000) * size;
}

function n(value: number): string {
  return String(Math.round(value * 100) / 100);
}

const ASCII_MAP: Record<string, string> = {
  '\u2018': "'",
  '\u2019': "'",
  '\u201C': '"',
  '\u201D': '"',
  '\u2013': '-',
  '\u2014': '-',
  '\u2026': '...',
  '\u00A0': ' ',
  '\u2022': '-',
};

function ascii(text: string): string {
  return Array.from(text || '')
    .map((ch) => {
      if (ASCII_MAP[ch]) return ASCII_MAP[ch];
      const code = ch.charCodeAt(0);
      return code >= 32 && code <= 126 ? ch : '';
    })
    .join('');
}

function literal(text: string): string {
  return `(${ascii(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')})`;
}

function wrap(text: string, size: number, bold: boolean, maxWidth: number): string[] {
  const clean = ascii(text).replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const lines: string[] = [];
  let line = '';
  for (const word of clean.split(' ')) {
    const candidate = line ? `${line} ${word}` : word;
    if (measure(candidate, size, bold) <= maxWidth) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    let rest = word;
    while (measure(rest, size, bold) > maxWidth) {
      let cut = rest.length - 1;
      while (cut > 1 && measure(rest.slice(0, cut), size, bold) > maxWidth) cut--;
      lines.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    line = rest;
  }
  if (line) lines.push(line);
  return lines;
}

interface TextOp {
  x: number;
  y: number;
  size: number;
  bold?: boolean;
  text: string;
  align?: 'left' | 'center' | 'right';
}

function textOp(op: TextOp): string {
  const width = measure(ascii(op.text), op.size, op.bold);
  let x = op.x;
  if (op.align === 'center') x -= width / 2;
  else if (op.align === 'right') x -= width;
  return `0 g BT /${op.bold ? 'F2' : 'F1'} ${n(op.size)} Tf ${n(x)} ${n(PAGE_H - op.y)} Td ${literal(op.text)} Tj ET`;
}

function fillRect(x: number, yTop: number, w: number, h: number, color: string): string {
  return `q ${color} ${n(x)} ${n(PAGE_H - yTop - h)} ${n(w)} ${n(h)} re f Q`;
}

function strokeLine(x1: number, y1Top: number, x2: number, y2Top: number, width: number): string {
  return `0 G ${n(width)} w ${n(x1)} ${n(PAGE_H - y1Top)} m ${n(x2)} ${n(PAGE_H - y2Top)} l S`;
}

interface DayLayout {
  day: DayInfo;
  loc: string;
  pd: string;
  act: string;
  just: string;
  locLines: string[];
  actLines: string[];
  justLines: string[];
  height: number;
  fill: 'yellow' | 'grey' | null;
}

function layoutDays(monthKey: string, entries: Record<string, TimesheetEntry>): DayLayout[] {
  return monthDays(monthKey).map((day) => {
    const e = entryOf(entries, day.iso);
    const loc = (e.loc || '').trim();
    const act = (e.act || '').trim() || day.holiday || '';
    const just = (e.just || '').trim();
    const locLines = wrap(loc, BODY_FONT, false, COL_W[2] - 5);
    const actLines = wrap(act, BODY_FONT, false, COL_W[4] - 5);
    const justLines = wrap(just, BODY_FONT, false, COL_W[5] - 5);
    const lines = Math.max(1, locLines.length, actLines.length, justLines.length);
    return {
      day,
      loc,
      pd: e.pd === 'Y' ? 'Y' : '',
      act,
      just,
      locLines,
      actLines,
      justLines,
      height: ROW_BASE_H + (lines - 1) * BODY_LINE,
      fill: day.weekend ? 'yellow' : day.holiday ? 'grey' : null,
    };
  });
}

function tableHeader(ops: string[]): void {
  const top = TABLE_TOP;
  const mid = TABLE_TOP + HEAD_TOP_H;
  const bottom = TABLE_HEAD_BOTTOM;
  const boldSize = 7;

  // Header text
  ops.push(textOp({ x: (COL_X[0] + COL_X[1]) / 2, y: top + 28.2, size: boldSize, bold: true, text: '(1)', align: 'center' }));
  ops.push(textOp({ x: (COL_X[0] + COL_X[1]) / 2, y: top + 39.6, size: boldSize, bold: true, text: 'Day', align: 'center' }));
  ops.push(textOp({ x: (COL_X[1] + COL_X[2]) / 2, y: top + 28.2, size: boldSize, bold: true, text: '(2)', align: 'center' }));
  ops.push(textOp({ x: (COL_X[1] + COL_X[2]) / 2, y: top + 39.6, size: boldSize, bold: true, text: 'Date', align: 'center' }));
  ops.push(textOp({ x: COL_X[6] - 3, y: top + 8.0, size: 6.8, text: 'Inputs/', align: 'right' }));
  ops.push(textOp({ x: COL_X[6] - 3, y: top + 18.5, size: 6.8, text: 'Services Rendered', align: 'right' }));

  const cols: Array<[number, string, string]> = [
    [(COL_X[2] + COL_X[3]) / 2, '(3)', 'Location'],
    [(COL_X[3] + COL_X[4]) / 2, '(4)', 'Per Diem'],
    [(COL_X[4] + COL_X[5]) / 2, '(5)', 'Activity/Remarks'],
  ];
  for (const [cx, topLabel, bottomLabel] of cols) {
    ops.push(textOp({ x: cx, y: mid + 8.4, size: 6.8, bold: true, text: topLabel, align: 'center' }));
    ops.push(textOp({ x: cx, y: mid + 19.3, size: 6.8, bold: true, text: bottomLabel, align: 'center' }));
  }
  ops.push(textOp({ x: (COL_X[3] + COL_X[4]) / 2, y: mid + 28.7, size: 6.8, bold: true, text: '(Y/N)', align: 'center' }));
  const justLines: Array<[number, string]> = [
    [8.9, 'Justification for work claimed on'],
    [19.4, 'non-weekdays or official holidays'],
    [28.7, 'observed by PMU'],
  ];
  for (const [dy, line] of justLines) {
    ops.push(textOp({ x: COL_X[6] - 3, y: mid + dy, size: 6.6, bold: true, text: line, align: 'right' }));
  }

  // Border grid
  ops.push(strokeLine(COL_X[0], top, COL_X[6], top, 1.2));
  ops.push(strokeLine(COL_X[2], mid, COL_X[6], mid, 0.6));
  ops.push(strokeLine(COL_X[0], bottom, COL_X[6], bottom, 0.9));
  for (const x of [COL_X[0], COL_X[1], COL_X[2], COL_X[5], COL_X[6]]) {
    ops.push(strokeLine(x, top, x, bottom, x === COL_X[0] || x === COL_X[6] ? 1.1 : 0.6));
  }
  for (const x of [COL_X[3], COL_X[4]]) {
    ops.push(strokeLine(x, mid, x, bottom, 0.6));
  }
}

function drawDayRow(ops: string[], item: DayLayout, yTop: number): void {
  const bottom = yTop + item.height;
  if (item.fill === 'yellow') ops.push(fillRect(COL_X[0], yTop, COL_X[6] - COL_X[0], item.height, ROW_YELLOW));
  else if (item.fill === 'grey') ops.push(fillRect(COL_X[0], yTop, COL_X[6] - COL_X[0], item.height, ROW_GREY));

  const dateLabel = `${item.day.d}-${MONTH_NAMES[item.day.m - 1].slice(0, 3)}`;
  const singleBaseline = (lines: number) => yTop + (item.height - lines * BODY_LINE) / 2 + BODY_LINE * 0.72 + 0.4;

  ops.push(textOp({ x: (COL_X[0] + COL_X[1]) / 2, y: singleBaseline(1), size: BODY_FONT, text: item.day.wdLong, align: 'center' }));
  ops.push(textOp({ x: (COL_X[1] + COL_X[2]) / 2, y: singleBaseline(1), size: BODY_FONT, text: dateLabel, align: 'center' }));
  if (item.pd) {
    ops.push(textOp({ x: (COL_X[3] + COL_X[4]) / 2, y: singleBaseline(1), size: BODY_FONT, text: item.pd, align: 'center' }));
  }

  const drawLines = (lines: string[], colIndex: number, align: 'left' | 'center' = 'left') => {
    const start = singleBaseline(lines.length);
    const x = align === 'center' ? (COL_X[colIndex] + COL_X[colIndex + 1]) / 2 : COL_X[colIndex] + 2.5;
    lines.forEach((line, i) => {
      ops.push(textOp({ x, y: start + i * BODY_LINE, size: BODY_FONT, text: line, align }));
    });
  };
  if (item.locLines.length) drawLines(item.locLines, 2, 'center');
  if (item.actLines.length) drawLines(item.actLines, 4);
  if (item.justLines.length) drawLines(item.justLines, 5);

  ops.push(strokeLine(COL_X[0], bottom, COL_X[6], bottom, 0.6));
  for (const x of [COL_X[0], COL_X[1], COL_X[2], COL_X[3], COL_X[4], COL_X[5], COL_X[6]]) {
    ops.push(strokeLine(x, yTop, x, bottom, x === COL_X[0] || x === COL_X[6] ? 1.1 : 0.6));
  }
}

function drawFooter(
  ops: string[],
  tableEnd: number,
  monthKey: string,
  stats: ReturnType<typeof monthStats>
): void {
  const { y, m } = parseMonth(monthKey);
  const lastDay = stats.days[stats.total - 1].d;

  const summary = "Summary of staff's inputs as per contract";
  const summaryY = tableEnd + 19.8;
  ops.push(textOp({ x: COL_X[0], y: summaryY, size: 8.2, bold: true, text: summary }));
  ops.push(strokeLine(COL_X[0], summaryY + 2.2, COL_X[0] + measure(summary, 8.2, true), summaryY + 2.2, 0.8));

  ops.push(textOp({ x: COL_X[0], y: tableEnd + 38.7, size: 7.4, bold: true, text: 'Total inputs/days as per contract:' }));
  ops.push(textOp({ x: 247.6, y: tableEnd + 38.7, size: 7.4, text: `${stats.total} days / ${stats.weekdays} working days` }));

  const cols = [
    { x: 17.9, label: 'Approved by:', name: STAFF.approvedBy, role: STAFF.approvedRole },
    { x: 266.0, label: 'Certified by:', name: STAFF.certBy, role: STAFF.certRole },
    { x: 458.0, label: 'Submitted by:', name: STAFF.submittedBy, role: STAFF.submittedRole },
  ];
  const signedY = tableEnd + 69.8;
  const dateY = tableEnd + 83.8;
  const nameY = tableEnd + 98.6;
  const roleY = tableEnd + 119.2;

  // Highlight behind Certified + Submitted identity blocks
  ops.push(fillRect(247.3, tableEnd + 88.7, COL_X[6] - 247.3, 37, ROW_YELLOW));

  for (const col of cols) {
    ops.push(textOp({ x: col.x, y: signedY, size: 7.4, text: col.label }));
    ops.push(
      strokeLine(col.x + measure(col.label, 7.4) + 2, signedY + 1.2, col.x + measure(col.label, 7.4) + 46, signedY + 1.2, 0.6)
    );
    ops.push(textOp({ x: col.x, y: dateY, size: 7.2, text: `Date: ${String(lastDay).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}` }));
    ops.push(textOp({ x: col.x, y: nameY, size: 7.4, text: col.name }));
    const roleLines = wrap(col.role, 7.4, false, COL_X[6] - col.x - 4);
    if (roleLines.length <= 1) {
      ops.push(textOp({ x: col.x, y: roleY, size: 7.4, text: col.role }));
    } else {
      roleLines.forEach((line, i) => {
        ops.push(textOp({ x: col.x, y: roleY - (roleLines.length - 1 - i) * 10.2, size: 7.4, text: line }));
      });
    }
  }

  ops.push(strokeLine(17.9, FOOT_Y, 142.3, FOOT_Y, 0.6));
  const notes = [
    'Under Column 3, indicate location of services',
    'Under Column 4, please indicate "Yes" if Per Diem is being claimed for services in the field.',
    'Under Column 5, indicate activities/work undertaken, e.g. report preparation, meeting, field survey, workshop, etc.',
  ];
  notes.forEach((note, i) => {
    ops.push(textOp({ x: 17.9, y: FOOT_LINES[i], size: 4.6, text: `[${i + 1}]` }));
    ops.push(textOp({ x: 25.4, y: FOOT_LINES[i], size: 6.1, text: note }));
  });
}

function buildContent(
  monthKey: string,
  stats: ReturnType<typeof monthStats>,
  days: DayLayout[],
  hasLogo: boolean
): { streams: string[] } {
  const { y, m } = parseMonth(monthKey);
  const monthName = MONTH_NAMES[m - 1];
  const streams: string[] = [];
  let ops: string[] = [];
  let yTop = TABLE_TOP;

  const startPage = (withHeader: boolean) => {
    if (withHeader) tableHeader(ops);
    yTop = withHeader ? TABLE_HEAD_BOTTOM : 30;
  };

  if (hasLogo) {
    ops.push(`q ${n(64)} 0 0 ${n(57.8)} 18 ${n(PAGE_H - 56 - 57.8)} cm /Im1 Do Q`);
  }
  const titleX = (COL_X[2] + COL_X[6]) / 2;
  ops.push(textOp({ x: titleX, y: 74.5, size: 7.6, bold: true, text: 'National Center for HIV/AIDS, Dermatology & STD (NCHADS)', align: 'center' }));
  ops.push(textOp({ x: titleX, y: 85.4, size: 7.2, bold: true, text: 'The Global Fund HIV/AIDS grant (KHM-C-MEF/3599)', align: 'center' }));

  ops.push(textOp({ x: 409, y: 107.2, size: 7, text: 'Timesheet No.' }));
  ops.push(textOp({ x: COL_X[6] - 3, y: 107.2, size: 7, text: timesheetNo(m), align: 'right' }));

  ops.push(fillRect(15.4, 112.4, 57, 10.6, ROW_YELLOW));
  ops.push(textOp({ x: 17.9, y: 120.2, size: 7, bold: true, text: 'Contract No.:' }));
  ops.push(textOp({ x: 76.3, y: 120.2, size: 7, text: STAFF.contract }));
  ops.push(
    textOp({
      x: COL_X[6] - 3,
      y: 120.2,
      size: 7,
      text: `For 01 - ${String(stats.total).padStart(2, '0')} ${monthName} ${y}`,
      align: 'right',
    })
  );

  startPage(true);

  // ---------- Rows with pagination ----------
  for (let i = 0; i < days.length; i++) {
    const item = days[i];
    const limit = i === days.length - 1 ? TABLE_FINAL_LIMIT : TABLE_FULL_LIMIT;
    if (yTop + item.height > limit && yTop > TABLE_HEAD_BOTTOM + 1) {
      streams.push(ops.join('\n'));
      ops = [];
      startPage(true);
    }
    drawDayRow(ops, item, yTop);
    yTop += item.height;
  }

  if (yTop + FOOTER_HEIGHT > FOOT_Y - 2) {
    streams.push(ops.join('\n'));
    ops = [];
    yTop = 40;
  }
  drawFooter(ops, yTop, monthKey, stats);
  streams.push(ops.join('\n'));
  return { streams };
}

const LOGO_W = 238;
const LOGO_H = 215;

async function loadLogo(): Promise<Uint8Array | null> {
  try {
    const res = await fetch(assetUrl('timesheet/logo.jpg'));
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
    return bytes;
  } catch {
    return null;
  }
}

export async function buildTimesheetPdf(
  monthKey: string,
  entries: Record<string, TimesheetEntry>
): Promise<Uint8Array> {
  const stats = monthStats(monthKey, entries);
  const days = layoutDays(monthKey, entries);
  const logoBytes = await loadLogo();
  const { streams } = buildContent(monthKey, stats, days, Boolean(logoBytes));

  const objects: Array<string | Uint8Array> = [];
  const add = (obj: string | Uint8Array): number => {
    objects.push(obj);
    return objects.length; // 1-based object number
  };

  const catalogNum = add(''); // placeholder 1
  const pagesNum = add(''); // placeholder 2
  const f1Num = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2Num = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  let imageNum = 0;
  if (logoBytes) {
    const header = new TextEncoder().encode(
      `<< /Type /XObject /Subtype /Image /Width ${LOGO_W} /Height ${LOGO_H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${logoBytes.length} >>\nstream\n`
    );
    const footer = new TextEncoder().encode('\nendstream');
    const merged = new Uint8Array(header.length + logoBytes.length + footer.length);
    merged.set(header, 0);
    merged.set(logoBytes, header.length);
    merged.set(footer, header.length + logoBytes.length);
    imageNum = add(merged);
  }

  const resources =
    `<< /Font << /F1 ${f1Num} 0 R /F2 ${f2Num} 0 R >>` +
    (imageNum ? ` /XObject << /Im1 ${imageNum} 0 R >>` : '') +
    ' >>';

  const pageNums: number[] = [];
  for (const stream of streams) {
    const encoded = new TextEncoder().encode(stream);
    const head = new TextEncoder().encode(`<< /Length ${encoded.length} >>\nstream\n`);
    const tail = new TextEncoder().encode('\nendstream');
    const content = new Uint8Array(head.length + encoded.length + tail.length);
    content.set(head, 0);
    content.set(encoded, head.length);
    content.set(tail, head.length + encoded.length);
    const contentNum = add(content);
    const pageNum = add('');
    pageNums.push(pageNum);
    objects[pageNum - 1] =
      `<< /Type /Page /Parent ${pagesNum} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
      `/Resources ${resources} /Contents ${contentNum} 0 R >>`;
  }

  objects[catalogNum - 1] = `<< /Type /Catalog /Pages ${pagesNum} 0 R >>`;
  objects[pagesNum - 1] =
    `<< /Type /Pages /Kids [${pageNums.map((p) => `${p} 0 R`).join(' ')}] /Count ${pageNums.length} >>`;

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let length = 0;
  const push = (data: Uint8Array) => {
    chunks.push(data);
    length += data.length;
  };
  push(encoder.encode('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'));
  const offsets: number[] = [0];
  objects.forEach((obj, i) => {
    offsets.push(length);
    push(encoder.encode(`${i + 1} 0 obj\n`));
    push(typeof obj === 'string' ? encoder.encode(obj) : obj);
    push(encoder.encode('\nendobj\n'));
  });
  const xrefAt = length;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogNum} 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  push(encoder.encode(xref));

  const out = new Uint8Array(length);
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
}

export async function exportTimesheetPdf(
  monthKey: string,
  entries: Record<string, TimesheetEntry>
): Promise<ExportResult> {
  const fileName = exportFileName(monthKey, 'pdf');
  try {
    const bytes = await buildTimesheetPdf(monthKey, entries);
    const blob = new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' });
    const { y, m } = parseMonth(monthKey);
    const status = await deliverFile(blob, fileName, `Timesheet ${MONTH_NAMES[m - 1]} ${y} · ${timesheetNo(m)}`);
    return { status, fileName };
  } catch {
    return { status: 'failed', fileName };
  }
}
