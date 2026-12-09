import React, { useState } from 'react';
import { Calendar, Check, ChevronLeft, ChevronRight, X } from 'lucide-react';

export interface PreartPeriod {
  type: 'quarter' | 'month' | 'year';
  year: number;
  values: string[]; // e.g. ['Q4 2026'] or ['2026-12'] or ['2026']
}

interface Props {
  open: boolean;
  period: PreartPeriod;
  onClose: () => void;
  onApply: (period: PreartPeriod) => void;
}

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export default function PreartPeriodPickerModal({ open, period, onClose, onApply }: Props) {
  const [tab, setTab] = useState<'quarter' | 'month' | 'year'>(period.type);
  const [year, setYear] = useState(period.year);
  const [draftValues, setDraftValues] = useState<string[]>(period.values);

  if (!open) return null;

  const options: string[] =
    tab === 'quarter'
      ? [`Q1 ${year}`, `Q2 ${year}`, `Q3 ${year}`, `Q4 ${year}`]
      : tab === 'month'
      ? MONTHS.map((m) => `${m} ${year}`)
      : [String(year - 2), String(year - 1), String(year), String(year + 1)];

  const toggleValue = (val: string) => {
    setDraftValues((prev) =>
      prev.includes(val) ? prev.filter((v) => v !== val) : [...prev, val]
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[82vh] bg-tg-surface border-t sm:border border-tg-border/15 rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between px-4 py-3.5 border-b border-tg-border/15">
          <div className="flex items-start gap-2.5">
            <Calendar className="w-5 h-5 text-tg-blue mt-0.5 shrink-0" />
            <div>
              <h2 className="text-base font-semibold">Select Period</h2>
              <p className="text-xs text-tg-text-hint">
                Browse by year, then pick quarter, month, or full year.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-tg-bg"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto">
          <div className="flex items-center justify-between px-3 py-2 rounded-xl border border-tg-border/15 bg-tg-bg/60">
            <button
              type="button"
              onClick={() => setYear((y) => y - 1)}
              className="p-1.5 rounded-lg hover:bg-tg-surface"
              aria-label="Previous Year"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="text-center">
              <div className="text-base font-bold">{year}</div>
              <div className="text-[11px] text-tg-text-hint">Year</div>
            </div>
            <button
              type="button"
              onClick={() => setYear((y) => y + 1)}
              className="p-1.5 rounded-lg hover:bg-tg-surface"
              aria-label="Next Year"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2 border-b border-tg-border/15 pb-2">
            {(['quarter', 'month', 'year'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setTab(t);
                  setDraftValues([]);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                  tab === t
                    ? 'bg-tg-blue/15 text-tg-blue'
                    : 'text-tg-text-hint hover:bg-tg-bg'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => setDraftValues(options)}
              className="text-tg-blue font-medium hover:underline"
            >
              Select All
            </button>
            <button
              type="button"
              onClick={() => setDraftValues([])}
              className="text-tg-text-hint hover:underline"
            >
              Clear
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {options.map((opt) => {
              const selected = draftValues.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => toggleValue(opt)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left text-xs font-medium transition-colors ${
                    selected
                      ? 'border-tg-blue bg-tg-blue/10 text-tg-blue'
                      : 'border-tg-border/15 bg-tg-bg/40 hover:bg-tg-bg'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                      selected
                        ? 'bg-tg-blue border-tg-blue text-white'
                        : 'border-tg-border/40'
                    }`}
                  >
                    {selected && <Check className="w-3 h-3" />}
                  </span>
                  <span className="truncate">{opt}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-tg-border/15 bg-tg-surface">
          <div className="text-xs text-tg-text-hint truncate">
            Selected:{' '}
            <span className="text-tg-blue font-medium">
              {draftValues.length > 0 ? draftValues.join(', ') : 'None'}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-xl text-xs font-medium text-tg-text-hint hover:bg-tg-bg"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onApply({ type: tab, year, values: draftValues });
                onClose();
              }}
              className="px-4 py-1.5 rounded-xl bg-tg-blue text-white text-xs font-semibold hover:opacity-90"
            >
              Apply
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
