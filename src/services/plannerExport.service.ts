import type { PlannerGoal, PlannerSession, PlannerTask } from '@/store/planner.store';

export type PlannerShareResult = 'shared' | 'downloaded' | 'cancelled' | 'failed';

interface PlanRow {
  status: 'Done' | 'Open';
  task: string;
  stepOf: string;
  estimate: number;
  scheduled: string;
}

function shortDate(dateKey: string): string {
  return new Date(`${dateKey}T00:00:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function endTime(time: string, minutes: number): string {
  const [h, m] = time.split(':').map(Number);
  const total = (h * 60 + m + minutes) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(
    2,
    '0'
  )}`;
}

export function buildPlannerRows(
  tasks: PlannerTask[],
  sessions: PlannerSession[]
): PlanRow[] {
  const rows: PlanRow[] = [];
  const ids = new Set(tasks.map((t) => t.id));
  const byOrder = (a: PlannerTask, b: PlannerTask) => a.order - b.order;
  const scheduledFor = (taskId: string) =>
    sessions
      .filter((s) => s.taskId === taskId)
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
      .map((s) => `${shortDate(s.date)} ${s.time}–${endTime(s.time, s.minutes)} (${s.minutes}m)`)
      .join('; ');

  const push = (task: PlannerTask, stepOf: string) => {
    rows.push({
      status: task.done ? 'Done' : 'Open',
      task: task.title,
      stepOf,
      estimate: task.estMinutes,
      scheduled: scheduledFor(task.id),
    });
  };

  tasks
    .filter((t) => !t.parentId || !ids.has(t.parentId))
    .sort(byOrder)
    .forEach((parent) => {
      push(parent, '');
      tasks
        .filter((t) => t.parentId === parent.id)
        .sort(byOrder)
        .forEach((child) => push(child, parent.title));
    });

  return rows;
}

const TSV_HEADERS = ['Status', 'Task', 'Step of', 'Estimate (min)', 'Scheduled'];

const tsvCell = (value: string | number) =>
  String(value).replace(/[\t\r\n]+/g, ' ').trim();

export function plannerAsTsv(
  tasks: PlannerTask[],
  sessions: PlannerSession[]
): string {
  const lines = buildPlannerRows(tasks, sessions).map((row) =>
    [row.status, row.task, row.stepOf, row.estimate, row.scheduled].map(tsvCell).join('\t')
  );
  return [TSV_HEADERS.join('\t'), ...lines].join('\n');
}

export async function copyPlannerTsv(
  tasks: PlannerTask[],
  sessions: PlannerSession[]
): Promise<boolean> {
  const text = plannerAsTsv(tasks, sessions);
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

async function deliverFile(
  blob: Blob,
  fileName: string,
  title: string
): Promise<PlannerShareResult> {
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

const XLSX_HEADERS = ['Status', 'Task', 'Step of', 'Estimate (min)', 'Scheduled'];
const XLSX_WIDTHS = [10, 46, 34, 14, 42];

const xlsxBorder = {
  top: { style: 'thin', color: { rgb: 'FFD9D9D9' } },
  bottom: { style: 'thin', color: { rgb: 'FFD9D9D9' } },
  left: { style: 'thin', color: { rgb: 'FFD9D9D9' } },
  right: { style: 'thin', color: { rgb: 'FFD9D9D9' } },
};

function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'plan'
  );
}

export async function exportPlannerXlsx(
  goal: PlannerGoal,
  tasks: PlannerTask[],
  sessions: PlannerSession[]
): Promise<PlannerShareResult> {
  try {
    const XLSX = await import('xlsx-js-style');
    const rows = buildPlannerRows(tasks, sessions);
    const done = tasks.filter((t) => t.done).length;
    const totalMinutes = tasks.reduce((acc, t) => acc + t.estMinutes, 0);
    const subtitle = [
      `Deadline ${shortDate(goal.deadline)}`,
      `${done}/${tasks.length} tasks done`,
      `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m planned`,
      `${sessions.length} sessions`,
      `Generated ${new Date().toLocaleString()}`,
    ].join(' · ');

    const ws = XLSX.utils.aoa_to_sheet([
      [`Planner — ${goal.title}`],
      [subtitle],
      [],
      XLSX_HEADERS,
      ...rows.map((r) => [r.status, r.task, r.stepOf, r.estimate, r.scheduled]),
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
        e: { r: 3 + rows.length, c: lastCol },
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
        alignment: { vertical: 'center', horizontal: c === 0 || c === 3 ? 'center' : 'left' },
        border: xlsxBorder,
      });
    });

    rows.forEach((row, ri) => {
      const r = 4 + ri;
      const banded = ri % 2 === 1;
      [row.status, row.task, row.stepOf, row.estimate, row.scheduled].forEach((_, c) => {
        styleCell(r, c, {
          font: {
            sz: 10,
            bold: c === 2 && row.stepOf === '',
            color:
              c === 0 && row.status === 'Done'
                ? { rgb: 'FF059669' }
                : { rgb: 'FF111827' },
          },
          fill: banded ? { patternType: 'solid', fgColor: { rgb: 'FFF9FAFB' } } : undefined,
          alignment: {
            vertical: 'top',
            horizontal: c === 0 || c === 3 ? 'center' : 'left',
            wrapText: c === 1 || c === 2 || c === 4,
          },
          border: xlsxBorder,
        });
      });
    });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Plan');

    const array = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([array], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const day = new Date();
    const fileName = `planner-${slug(goal.title)}-${day.getFullYear()}-${String(
      day.getMonth() + 1
    ).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}.xlsx`;
    return await deliverFile(blob, fileName, 'Planner plan');
  } catch {
    return 'failed';
  }
}
