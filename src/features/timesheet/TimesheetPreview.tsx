'use client';

import { Download, Loader2, X } from 'lucide-react';
import {
  MONTH_NAMES,
  STAFF,
  entryOf,
  monthDays,
  monthStats,
  pad2,
  parseMonth,
  timesheetNo,
  type TimesheetEntry,
} from './timesheetData';
import { assetUrl } from './timesheetExport';

interface TimesheetPreviewProps {
  month: string;
  entries: Record<string, TimesheetEntry>;
  format: 'xlsx' | 'pdf';
  exporting: boolean;
  onClose: () => void;
  onExport: () => void;
}

const TH = 'border border-slate-500/80 px-1 py-1 align-middle font-bold';
const TD = 'border border-slate-400/80 px-1 py-[3px] align-middle';

export function TimesheetPreview({ month, entries, format, exporting, onClose, onExport }: TimesheetPreviewProps) {
  const { y: year, m: monthNum } = parseMonth(month);
  const monthName = MONTH_NAMES[monthNum - 1];
  const stats = monthStats(month, entries);
  const days = monthDays(month);
  const dateLabel = `${pad2(stats.total)}/${pad2(monthNum)}/${year}`;

  const blocks = [
    { label: 'Approved by:', name: STAFF.approvedBy, role: STAFF.approvedRole },
    { label: 'Certified by:', name: STAFF.certBy, role: STAFF.certRole },
    { label: 'Submitted by:', name: STAFF.submittedBy, role: STAFF.submittedRole },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Timesheet preview"
      className="absolute inset-0 z-[60] flex flex-col overflow-hidden bg-tg-bg animate-fade-in"
    >
      <header className="flex shrink-0 items-center gap-3 border-b border-tg-border/20 bg-tg-bg/95 px-4 pb-2.5 pt-3 backdrop-blur-xl safe-top">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close preview"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-tg-border/40 bg-tg-surface transition-transform active:scale-95"
        >
          <X className="h-[18px] w-[18px]" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-bold leading-tight">
            Preview · {monthName} {year}
          </div>
          <div className="truncate text-[10.5px] text-tg-text-hint">
            {format === 'pdf' ? 'PDF · A4 print-out' : 'Excel · Official workbook sheet'} · {timesheetNo(monthNum)}
          </div>
        </div>
        <span className="shrink-0 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wide text-emerald-500">
          {format}
        </span>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-hide bg-black/25 px-2 py-3 sm:px-4">
        <div className="mx-auto mb-2 text-center text-[10.5px] text-tg-text-hint sm:hidden">
          ← Swipe sideways to see all columns →
        </div>
        <div className="overflow-x-auto scrollbar-hide">
          <div className="mx-auto w-full min-w-[520px] max-w-[640px] rounded-[6px] bg-white px-3 pb-4 pt-3 text-slate-900 shadow-[0_14px_44px_rgba(0,0,0,0.45)]">
            <div className="relative flex min-h-[52px] items-center">
              <img
                src={assetUrl('timesheet/logo.jpg')}
                alt=""
                className="absolute left-0 top-0 h-[50px] w-auto object-contain"
              />
              <div className="w-full px-[62px] text-center">
                <div className="text-[10.5px] font-bold leading-tight">
                  National Center for HIV/AIDS, Dermatology &amp; STD (NCHADS)
                </div>
                <div className="mt-0.5 text-[9.5px] font-bold leading-tight">
                  The Global Fund HIV/AIDS grant (KHM-C-MEF/3599)
                </div>
              </div>
            </div>

            <div className="mt-2.5 flex items-end justify-between gap-2">
              <div className="bg-[#fff6a8] px-1.5 py-0.5 text-[9px] font-bold">
                Contract No.: <span className="font-semibold">{STAFF.contract}</span>
              </div>
              <div className="text-right text-[9px] leading-snug">
                <div>
                  Timesheet No. <b>{timesheetNo(monthNum)}</b>
                </div>
                <div>
                  For 01 - {pad2(stats.total)} {monthName} {year}
                </div>
              </div>
            </div>

            <table className="mt-2 w-full table-fixed border-collapse">
              <colgroup>
                <col className="w-[11%]" />
                <col className="w-[9%]" />
                <col className="w-[16%]" />
                <col className="w-[7%]" />
                <col className="w-[30%]" />
                <col className="w-[27%]" />
              </colgroup>
              <thead>
                <tr className="bg-white text-[8.5px] leading-tight">
                  <th className={TH}>
                    <span className="block text-[7px] font-normal text-slate-500">(1)</span>Day
                  </th>
                  <th className={TH}>
                    <span className="block text-[7px] font-normal text-slate-500">(2)</span>Date
                  </th>
                  <th className={TH}>
                    <span className="block text-[7px] font-normal text-slate-500">(3)</span>Location
                  </th>
                  <th className={TH}>
                    <span className="block text-[7px] font-normal text-slate-500">(4)</span>Per Diem
                    <br />
                    (Y/N)
                  </th>
                  <th className={TH}>
                    <span className="block text-[7px] font-normal text-slate-500">(5)</span>Activity/Remarks
                  </th>
                  <th className={TH}>
                    <span className="block text-[7px] font-normal text-slate-500">(6)</span>Justification for work
                    claimed on non-weekdays or official holidays observed by PMU
                  </th>
                </tr>
              </thead>
              <tbody>
                {days.map((day) => {
                  const e = entryOf(entries, day.iso);
                  const loc = (e.loc || '').trim();
                  const pd = e.pd === 'Y' ? 'Y' : '';
                  const act = (e.act || '').trim() || day.holiday || '';
                  const just = (e.just || '').trim();
                  const fill = day.weekend ? 'bg-[#fff3a0]' : day.holiday ? 'bg-[#d9d9d9]' : 'bg-white';
                  return (
                    <tr key={day.iso} className={`${fill} text-[8.5px] leading-[1.35]`}>
                      <td className={`${TD} whitespace-nowrap text-center`}>{day.wdLong}</td>
                      <td className={`${TD} whitespace-nowrap text-center`}>
                        {day.d}-{monthName.slice(0, 3)}
                      </td>
                      <td className={`${TD} break-words text-center`}>{loc}</td>
                      <td className={`${TD} text-center`}>{pd}</td>
                      <td className={`${TD} break-words`}>{act}</td>
                      <td className={`${TD} break-words`}>{just}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="mt-3">
              <div className="inline-block border-b border-slate-800 pb-0.5 text-[10px] font-bold">
                Summary of staff&apos;s inputs as per contract
              </div>
              <div className="mt-1.5 text-[9px]">
                <b>Total inputs/days as per contract:</b> {stats.total} days / {stats.weekdays} working days
              </div>
              <div className="mt-3 grid grid-cols-3 gap-3 text-[8.5px] leading-snug">
                {blocks.map((b) => (
                  <div key={b.label}>
                    <div className="flex items-baseline gap-1 whitespace-nowrap font-semibold">
                      {b.label}
                      <span className="inline-block h-[7px] flex-1 border-b border-slate-500" />
                    </div>
                    <div className="mt-1">Date: {dateLabel}</div>
                    <div className="mt-1.5 font-semibold">{b.name}</div>
                    <div className="text-slate-600">{b.role}</div>
                  </div>
                ))}
              </div>
              <div className="mt-3 space-y-1 text-[7.5px] leading-snug text-slate-600">
                <div>[1] Under Column 3, indicate location of services</div>
                <div>
                  [2] Under Column 4, please indicate &quot;Yes&quot; if Per Diem is being claimed for services in the
                  field.
                </div>
                <div>
                  [3] Under Column 5, indicate activities/work undertaken, e.g. report preparation, meeting, field
                  survey, workshop, etc.
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 border-t border-tg-border/20 bg-tg-bg px-4 pb-4 pt-2.5 safe-bottom">
        <button
          type="button"
          onClick={onClose}
          className="h-11 shrink-0 rounded-2xl border border-tg-border/45 bg-tg-surface px-4 text-sm font-semibold text-tg-text transition-transform active:scale-[0.985]"
        >
          Close
        </button>
        <button
          type="button"
          onClick={onExport}
          disabled={exporting}
          className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-b from-[#129C71] to-[#0B7E59] text-sm font-semibold text-white transition-all active:scale-[0.985] disabled:opacity-70"
        >
          {exporting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Preparing…
            </>
          ) : (
            <>
              <Download className="h-4 w-4" />
              Export {format === 'pdf' ? 'PDF' : 'Excel'}
            </>
          )}
        </button>
      </div>
    </div>
  );
}
