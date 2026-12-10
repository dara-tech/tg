export interface ShareableContact {
  name: string;
  position: string;
  province?: string;
  siteCode?: string;
  phone: string;
  otherPhone: string;
  email: string;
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

export async function shareVCard(
  contacts: ShareableContact[],
  fileName: string
): Promise<ShareFileResult> {
  try {
    const vcf = contactsToVCard(contacts);
    const file = new File([vcf], fileName, { type: 'text/vcard' });
    const canShareFiles =
      typeof navigator !== 'undefined' &&
      typeof navigator.canShare === 'function' &&
      typeof navigator.share === 'function' &&
      navigator.canShare({ files: [file] });

    if (canShareFiles) {
      try {
        await navigator.share({ files: [file], title: 'NCHADS contacts' });
        return 'shared';
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return 'cancelled';
      }
    }

    const url = URL.createObjectURL(file);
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
