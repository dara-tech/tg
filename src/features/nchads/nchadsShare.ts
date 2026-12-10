export interface ShareableContact {
  name: string;
  position: string;
  province?: string;
  siteCode?: string;
  phone: string;
  otherPhone: string;
  email: string;
  telegramUsername?: string;
  inactive?: boolean;
}

export interface ShareScope {
  query: string;
  filter: string;
  province: string;
  site: string;
}

export function scopeLabel(scope: Pick<ShareScope, 'province' | 'site'>): string {
  return [scope.province !== 'all' ? scope.province : '', scope.site !== 'all' ? `Site ${scope.site}` : '']
    .filter(Boolean)
    .join(' · ');
}

export function contactsAsText(contacts: ShareableContact[], scope?: string): string {
  const header = `NCHADS Contacts${scope ? ` — ${scope}` : ''} (${contacts.length})`;
  const entries = contacts.map((c, i) => {
    const meta = [c.position, c.province, c.siteCode ? `Site ${c.siteCode}` : '']
      .filter(Boolean)
      .join(' · ');
    const phones = [c.phone, c.otherPhone]
      .filter(Boolean)
      .map((p) => `   Tel: ${p}`);
    const lines = [
      `${i + 1}. ${c.name || 'Unnamed'}${c.inactive ? ' (inactive)' : ''}`,
      meta ? `   ${meta}` : '',
      ...phones,
      c.email ? `   Email: ${c.email}` : '',
    ].filter(Boolean);
    return lines.join('\n');
  });
  return [header, ...entries].join('\n\n');
}

const vcardEscape = (value: string) =>
  value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');

export function contactsToVCard(contacts: ShareableContact[]): string {
  const cards = contacts.map((c) => {
    const org = ['NCHADS', c.province || ''].filter(Boolean).join(';');
    const note = [c.siteCode ? `Site ${c.siteCode}` : '', c.inactive ? 'Inactive' : '']
      .filter(Boolean)
      .join(' · ');
    const lines = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `N:${vcardEscape(c.name || 'Unnamed')};;;;`,
      `FN:${vcardEscape(c.name || 'Unnamed')}`,
      `ORG:${vcardEscape(org)}`,
      c.position ? `TITLE:${vcardEscape(c.position)}` : '',
      c.phone ? `TEL;TYPE=CELL:${vcardEscape(c.phone.replace(/\s+/g, ''))}` : '',
      c.otherPhone ? `TEL;TYPE=VOICE:${vcardEscape(c.otherPhone.replace(/\s+/g, ''))}` : '',
      c.email ? `EMAIL:${vcardEscape(c.email)}` : '',
      note ? `NOTE:${vcardEscape(note)}` : '',
      'END:VCARD',
    ].filter(Boolean);
    return lines.join('\r\n');
  });
  return `${cards.join('\r\n')}\r\n`;
}

export function buildContactsShareUrl(scope: ShareScope): string {
  const params = new URLSearchParams();
  if (scope.query.trim()) params.set('q', scope.query.trim());
  if (scope.filter !== 'all') params.set('filter', scope.filter);
  if (scope.province !== 'all') params.set('province', scope.province);
  if (scope.site !== 'all') params.set('site', scope.site);
  const qs = params.toString();
  return `${window.location.origin}${window.location.pathname}${qs ? `?${qs}` : ''}`;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export type ShareLinkResult = 'telegram' | 'shared' | 'opened' | 'cancelled';

export async function shareLink(url: string, text: string): Promise<ShareLinkResult> {
  const webApp = (window as unknown as {
    Telegram?: { WebApp?: { openTelegramLink?: (url: string) => void } };
  }).Telegram?.WebApp;
  const telegramShare = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;

  if (webApp?.openTelegramLink) {
    webApp.openTelegramLink(telegramShare);
    return 'telegram';
  }

  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({ title: 'NCHADS contacts', text, url });
      return 'shared';
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return 'cancelled';
    }
  }

  window.open(telegramShare, '_blank', 'noopener,noreferrer');
  return 'opened';
}

export type ShareFileResult = 'shared' | 'downloaded' | 'cancelled' | 'failed';

async function deliverFile(
  blob: Blob,
  fileName: string,
  title: string
): Promise<ShareFileResult> {
  try {
    const file = new File([blob], fileName, { type: blob.type });
    const canShareFiles =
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

export async function shareVCard(
  contacts: ShareableContact[],
  fileName: string
): Promise<ShareFileResult> {
  try {
    const vcf = contactsToVCard(contacts);
    const blob = new Blob([vcf], { type: 'text/vcard' });
    return await deliverFile(blob, fileName, 'NCHADS contacts');
  } catch {
    return 'failed';
  }
}

const XLSX_HEADERS = [
  'No.',
  'Name',
  'Position',
  'Province',
  'Site Code',
  'Phone',
  'Other Phone',
  'Email',
  'Telegram',
  'Status',
];

const XLSX_WIDTHS = [6, 30, 32, 24, 12, 16, 16, 30, 20, 10];

const xlsxBorder = {
  top: { style: 'thin', color: { rgb: 'FFD9D9D9' } },
  bottom: { style: 'thin', color: { rgb: 'FFD9D9D9' } },
  left: { style: 'thin', color: { rgb: 'FFD9D9D9' } },
  right: { style: 'thin', color: { rgb: 'FFD9D9D9' } },
};

export async function exportContactsExcel(
  contacts: ShareableContact[],
  fileName: string,
  scope?: string
): Promise<ShareFileResult> {
  try {
    const XLSX = await import('xlsx-js-style');
    const generated = new Date();
    const subtitle = [
      scope || '',
      `${contacts.length} contacts`,
      `Generated ${generated.toLocaleString()}`,
    ]
      .filter(Boolean)
      .join(' · ');

    const rows = contacts.map((c, i) => [
      i + 1,
      c.name || 'Unnamed',
      c.position || '',
      c.province || '',
      c.siteCode || '',
      c.phone || '',
      c.otherPhone || '',
      c.email || '',
      c.telegramUsername ? `@${c.telegramUsername}` : '',
      c.inactive ? 'Inactive' : 'Active',
    ]);

    const ws = XLSX.utils.aoa_to_sheet([
      ['NCHADS Contact Directory'],
      [subtitle],
      [],
      XLSX_HEADERS,
      ...rows,
    ]);

    const lastCol = XLSX_HEADERS.length - 1;
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: lastCol } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: lastCol } },
    ];
    ws['!cols'] = XLSX_WIDTHS.map((wch) => ({ wch }));
    ws['!rows'] = [{ hpt: 26 }, { hpt: 15 }, {}, { hpt: 22 }];
    ws['!autofilter'] = {
      ref: XLSX.utils.encode_range({
        s: { r: 3, c: 0 },
        e: { r: 3 + contacts.length, c: lastCol },
      }),
    };

    const styleCell = (r: number, c: number, style: Record<string, unknown>) => {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      if (cell) cell.s = style;
    };

    styleCell(0, 0, {
      font: { bold: true, sz: 16, color: { rgb: 'FF111827' } },
      alignment: { vertical: 'center' },
    });
    styleCell(1, 0, {
      font: { sz: 10, color: { rgb: 'FF6B7280' } },
      alignment: { vertical: 'center' },
    });

    XLSX_HEADERS.forEach((_, c) => {
      styleCell(3, c, {
        font: { bold: true, sz: 10.5, color: { rgb: 'FFFFFFFF' } },
        fill: { patternType: 'solid', fgColor: { rgb: 'FF1F2937' } },
        alignment: { vertical: 'center', horizontal: c === 0 ? 'center' : 'left' },
        border: xlsxBorder,
      });
    });

    rows.forEach((row, ri) => {
      const r = 4 + ri;
      const banded = ri % 2 === 1;
      row.forEach((_, c) => {
        styleCell(r, c, {
          font: {
            sz: 10,
            color:
              c === 9 && row[9] === 'Inactive' ? { rgb: 'FFB91C1C' } : { rgb: 'FF111827' },
          },
          fill: banded ? { patternType: 'solid', fgColor: { rgb: 'FFF9FAFB' } } : undefined,
          alignment: {
            vertical: 'top',
            horizontal: c === 0 || c === 9 ? 'center' : 'left',
            wrapText: c === 1 || c === 2 || c === 7,
          },
          border: xlsxBorder,
        });
      });
    });

    const provinceCounts = new Map<string, number>();
    contacts.forEach((c) => {
      const key = c.province || 'Unassigned';
      provinceCounts.set(key, (provinceCounts.get(key) || 0) + 1);
    });
    const summaryRows = Array.from(provinceCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([province, count], i) => [i + 1, province, count]);
    const wsSummary = XLSX.utils.aoa_to_sheet([
      ['Contacts by Province'],
      [],
      ['No.', 'Province', 'Contacts'],
      ...summaryRows,
      ['', 'Total', contacts.length],
    ]);
    wsSummary['!cols'] = [{ wch: 6 }, { wch: 30 }, { wch: 10 }];
    wsSummary['!autofilter'] = {
      ref: XLSX.utils.encode_range({
        s: { r: 2, c: 0 },
        e: { r: 2 + summaryRows.length, c: 2 },
      }),
    };
    const summaryStyle = (r: number, c: number, style: Record<string, unknown>) => {
      const cell = wsSummary[XLSX.utils.encode_cell({ r, c })];
      if (cell) cell.s = style;
    };
    summaryStyle(0, 0, {
      font: { bold: true, sz: 16, color: { rgb: 'FF111827' } },
    });
    ['No.', 'Province', 'Contacts'].forEach((_, c) => {
      summaryStyle(2, c, {
        font: { bold: true, sz: 10.5, color: { rgb: 'FFFFFFFF' } },
        fill: { patternType: 'solid', fgColor: { rgb: 'FF1F2937' } },
        border: xlsxBorder,
      });
    });
    summaryRows.forEach((row, ri) => {
      const r = 3 + ri;
      row.forEach((_, c) => {
        summaryStyle(r, c, {
          font: { sz: 10, color: { rgb: 'FF111827' } },
          fill: ri % 2 === 1 ? { patternType: 'solid', fgColor: { rgb: 'FFF9FAFB' } } : undefined,
          border: xlsxBorder,
          alignment: { horizontal: c === 0 ? 'center' : 'left' },
        });
      });
    });
    const totalRow = 3 + summaryRows.length;
    [0, 1, 2].forEach((c) => {
      summaryStyle(totalRow, c, {
        font: { bold: true, sz: 10.5, color: { rgb: 'FF111827' } },
        fill: { patternType: 'solid', fgColor: { rgb: 'FFE5E7EB' } },
        border: xlsxBorder,
        alignment: { horizontal: c === 0 ? 'center' : 'left' },
      });
    });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Contacts');
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

    const array = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([array], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    return await deliverFile(blob, fileName, 'NCHADS contacts');
  } catch {
    return 'failed';
  }
}
