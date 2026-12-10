import { type ReactNode } from 'react';
import { Check } from 'lucide-react';

const INLINE_PATTERN =
  /(\*\*[^*]+\*\*|__[^_]+__|\*[^*\n]+\*|`[^`\n]+`|\[[^\]]+\]\((?:https?:\/\/|mailto:)[^\s)]+\))/g;

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  INLINE_PATTERN.lastIndex = 0;
  while ((match = INLINE_PATTERN.exec(text))) {
    const token = match[0];
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const key = `${keyPrefix}-${i}`;
    if (token.startsWith('**') || token.startsWith('__')) {
      nodes.push(
        <strong key={key} className="font-semibold">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`')) {
      nodes.push(
        <code key={key} className="rounded-md bg-tg-bg-secondary px-1.5 py-0.5 font-mono text-[0.86em]">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('[')) {
      const link = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      nodes.push(
        <a
          key={key}
          href={link?.[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-tg-blue underline underline-offset-2"
        >
          {link?.[1]}
        </a>
      );
    } else {
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    last = match.index + token.length;
    i += 1;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function isTableSeparator(line: string): boolean {
  return /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
}

function splitRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isSpecialStart(line: string, next?: string): boolean {
  const t = line.trim();
  if (!t) return true;
  if (/^```/.test(t)) return true;
  if (/^#{1,6}\s+/.test(t)) return true;
  if (/^>\s?/.test(t)) return true;
  if (/^([-*])\s+/.test(t)) return true;
  if (/^\d+[.)]\s+/.test(t)) return true;
  if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) return true;
  if (t.startsWith('|') && next && isTableSeparator(next)) return true;
  return false;
}

export function NoteMarkdown({ content, className = '' }: { content: string; className?: string }) {
  if (!content.trim()) {
    return (
      <p className={`text-[14px] text-tg-text-hint ${className}`}>
        Nothing to preview yet. Switch back to edit and start writing.
      </p>
    );
  }

  const blocks: ReactNode[] = [];
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (/^```/.test(trimmed)) {
      const code: string[] = [];
      i += 1;
      while (i < lines.length && !/^```/.test(lines[i].trim())) {
        code.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push(
        <pre
          key={`b${key++}`}
          className="overflow-x-auto rounded-xl border border-tg-border/15 bg-tg-bg-secondary p-3 font-mono text-[12.5px] leading-relaxed"
        >
          <code>{code.join('\n')}</code>
        </pre>
      );
      continue;
    }

    if (trimmed.startsWith('|') && isTableSeparator(lines[i + 1] ?? '')) {
      const header = splitRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(splitRow(lines[i]));
        i += 1;
      }
      blocks.push(
        <div
          key={`b${key++}`}
          className="overflow-x-auto rounded-xl border border-tg-border/20"
        >
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="bg-tg-bg-secondary">
                {header.map((cell, ci) => (
                  <th
                    key={ci}
                    className="border-b border-tg-border/20 px-3 py-2 align-top font-semibold text-tg-text"
                  >
                    {renderInline(cell, `th${key}-${ci}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, ri) => (
                <tr key={ri} className="border-b border-tg-border/10 last:border-b-0">
                  {row.map((cell, ci) => (
                    <td
                      key={ci}
                      className="px-3 py-2 align-top text-tg-text-secondary"
                    >
                      {renderInline(cell, `td${key}-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    const heading = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      const cls =
        level === 1
          ? 'text-[22px] font-bold tracking-tight'
          : level === 2
          ? 'text-[19px] font-bold tracking-tight'
          : 'text-[16px] font-semibold';
      blocks.push(
        <div key={`b${key++}`} className={`${cls} text-tg-text`}>
          {renderInline(heading[2], `h${key}`)}
        </div>
      );
      i += 1;
      continue;
    }

    if (/^>\s?/.test(trimmed)) {
      const quote: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quote.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`b${key++}`}
          className="border-l-2 border-tg-blue/40 pl-3 text-[14px] italic text-tg-text-secondary"
        >
          {quote.map((q, qi) => (
            <p key={qi}>{renderInline(q, `q${key}-${qi}`)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: { text: string; task: boolean; done: boolean }[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        let text = lines[i].trim().replace(/^[-*]\s+/, '');
        let task = false;
        let done = false;
        const taskMatch = text.match(/^\[([ xX])\]\s+(.*)$/);
        if (taskMatch) {
          task = true;
          done = taskMatch[1].toLowerCase() === 'x';
          text = taskMatch[2];
        }
        items.push({ text, task, done });
        i += 1;
      }
      blocks.push(
        <ul key={`b${key++}`} className="space-y-1">
          {items.map((item, ii) => (
            <li key={ii} className="flex items-start gap-2 text-[15px] leading-snug">
              {item.task ? (
                <span
                  className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-2 ${
                    item.done ? 'border-tg-blue bg-tg-blue' : 'border-tg-border/50'
                  }`}
                >
                  {item.done && <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} />}
                </span>
              ) : (
                <span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-tg-text-hint" />
              )}
              <span className={item.done ? 'text-tg-text-hint line-through' : 'text-tg-text'}>
                {renderInline(item.text, `li${key}-${ii}`)}
              </span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`b${key++}`} className="list-decimal space-y-1 pl-5">
          {items.map((item, ii) => (
            <li key={ii} className="text-[15px] leading-snug">
              {renderInline(item, `ol${key}-${ii}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(<hr key={`b${key++}`} className="border-tg-border/20" />);
      i += 1;
      continue;
    }

    const paragraph: string[] = [];
    while (i < lines.length && !isSpecialStart(lines[i], lines[i + 1])) {
      paragraph.push(lines[i]);
      i += 1;
    }
    if (paragraph.length === 0) {
      paragraph.push(line);
      i += 1;
    }
    blocks.push(
      <p
        key={`b${key++}`}
        className="whitespace-pre-line text-[16px] leading-[1.75] text-tg-text"
      >
        {renderInline(paragraph.join('\n'), `p${key}`)}
      </p>
    );
  }

  return <div className={`space-y-3 ${className}`}>{blocks}</div>;
}

export const TABLE_SNIPPET = `| Column 1 | Column 2 | Column 3 |
| --- | --- | --- |
| Value | Value | Value |
| Value | Value | Value |`;
