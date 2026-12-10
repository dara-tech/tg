import React, { useId } from 'react';
import { Check, ChevronDown, Plus, Trash2 } from 'lucide-react';
import {
  DRUG_FORM_OPTIONS,
  DRUG_STATUS_OPTIONS,
  FREQ_OPTIONS,
  PreartDrugRow,
  PreartFormOption,
  drugRowKey,
  inputDate,
  newDrugRow,
  textValue,
} from './preartForms';

export function PreartFormSection({
  title,
  subtitle,
  badge,
  open,
  onToggle,
  children,
}: {
  title: string;
  subtitle?: string;
  badge?: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-tg-border/15 bg-tg-surface">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center gap-2 px-4 py-3 text-left"
        aria-expanded={open}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold text-tg-text">{title}</span>
          {subtitle ? (
            <span className="block truncate text-[10px] text-tg-text-hint">{subtitle}</span>
          ) : null}
        </span>
        {badge ? (
          <span className="shrink-0 rounded-full bg-tg-bg px-1.5 py-0.5 text-[9px] font-semibold tabular-nums text-tg-text-hint">
            {badge}
          </span>
        ) : null}
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-tg-text-hint transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>
      {open ? (
        <div className="space-y-4 border-t border-tg-border/10 px-4 py-3.5">{children}</div>
      ) : null}
    </section>
  );
}

export function PreartFormGroup({
  title,
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2.5">
      {title ? (
        <div className="text-[11px] font-semibold text-tg-text-secondary">{title}</div>
      ) : null}
      {children}
    </div>
  );
}

export function PreartTextField({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  disabled,
  inputMode,
}: {
  label: string;
  value: unknown;
  onChange?: (value: string) => void;
  type?: 'text' | 'date' | 'number';
  placeholder?: string;
  disabled?: boolean;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
}) {
  return (
    <label
      className={`block rounded-xl border border-tg-border/15 px-3 py-2 ${
        disabled ? 'bg-tg-bg/60 opacity-70' : 'bg-tg-bg/40'
      }`}
    >
      <span className="block text-[10px] font-medium text-tg-text-hint">{label}</span>
      <input
        type={type}
        value={textValue(value)}
        onChange={(e) => onChange?.(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        inputMode={inputMode}
        className="mt-0.5 block w-full bg-transparent text-[13px] font-semibold text-tg-text outline-none placeholder:font-normal placeholder:text-tg-text-hint/60 disabled:cursor-not-allowed"
      />
    </label>
  );
}

export function PreartChoice({
  label,
  options,
  value,
  onChange,
  cols,
}: {
  label?: string;
  options: PreartFormOption[];
  value: unknown;
  onChange: (id: string | number) => void;
  cols?: 2 | 3;
}) {
  const dense = options.length > 6;
  const gridCols = cols ?? (dense ? 3 : 2);
  return (
    <div>
      {label ? (
        <div className="mb-1.5 text-[11px] font-semibold text-tg-text-secondary">{label}</div>
      ) : null}
      <div className={`grid gap-1.5 ${gridCols === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {options.map((opt) => {
          const active = value === opt.id || String(value) === String(opt.id);
          return (
            <button
              key={`${opt.id}`}
              type="button"
              onClick={() => onChange(opt.id)}
              className={`flex min-w-0 items-center gap-1.5 rounded-xl border px-2.5 py-2 text-left text-[11px] font-medium transition-colors ${
                active
                  ? 'border-tg-blue bg-tg-blue/10 text-tg-blue'
                  : 'border-tg-border/15 bg-tg-bg/40 text-tg-text-secondary'
              }`}
            >
              <span
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                  active ? 'border-tg-blue bg-tg-blue text-white' : 'border-tg-border/40'
                }`}
              >
                {active && <Check className="h-2.5 w-2.5" />}
              </span>
              <span className="min-w-0 truncate">{opt.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function PreartYesNoList({
  items,
  values,
  trueValue,
  falseValue,
  onChange,
}: {
  items: { key: string; label: string }[];
  values: Record<string, unknown>;
  trueValue: string;
  falseValue: string;
  onChange: (key: string, value: string) => void;
}) {
  return (
    <div className="divide-y divide-tg-border/10 overflow-hidden rounded-xl border border-tg-border/15">
      {items.map((item, idx) => {
        const raw = values[item.key];
        const isYes = raw === trueValue;
        const isNo = raw === falseValue;
        return (
          <div key={item.key} className="flex items-center gap-2.5 px-3 py-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-tg-bg text-[10px] font-semibold tabular-nums text-tg-text-hint">
              {idx + 1}
            </span>
            <span className="min-w-0 flex-1 text-[12px] leading-snug text-tg-text">
              {item.label}
            </span>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => onChange(item.key, trueValue)}
                className={`rounded-lg px-2 py-1 text-[10px] font-semibold transition-colors ${
                  isYes ? 'bg-tg-blue text-white' : 'bg-tg-bg text-tg-text-hint'
                }`}
              >
                បាទ/ចាស
              </button>
              <button
                type="button"
                onClick={() => onChange(item.key, falseValue)}
                className={`rounded-lg px-2 py-1 text-[10px] font-semibold transition-colors ${
                  isNo ? 'bg-tg-text-hint/20 text-tg-text' : 'bg-tg-bg text-tg-text-hint'
                }`}
              >
                ទេ
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function DrugSelect({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-9 w-full appearance-none rounded-lg border border-tg-border/15 bg-tg-bg/40 px-2 text-[11px] font-medium text-tg-text outline-none focus:border-tg-blue/50"
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}

export function PreartDrugEditor({
  title,
  drugs,
  onChange,
  drugOptions,
}: {
  title: string;
  drugs: PreartDrugRow[];
  onChange: (rows: PreartDrugRow[]) => void;
  drugOptions: string[];
}) {
  const listId = useId();

  const updateRow = (index: number, field: keyof PreartDrugRow, value: string) => {
    onChange(drugs.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  };

  const removeRow = (index: number) => {
    onChange(drugs.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-tg-text-secondary">
          {title}
          {drugs.length > 0 ? ` · ${drugs.length}` : ''}
        </span>
        <button
          type="button"
          onClick={() => onChange([...drugs, newDrugRow()])}
          className="inline-flex items-center gap-1 rounded-full bg-tg-blue/10 px-2.5 py-1 text-[10px] font-semibold text-tg-blue"
        >
          <Plus className="h-3 w-3" />
          បន្ថែមថ្នាំ
        </button>
      </div>

      {drugs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-tg-border/25 px-3 py-4 text-center text-[11px] text-tg-text-hint">
          មិនមានថ្នាំទេ
        </div>
      ) : (
        <div className="space-y-2">
          {drugs.map((drug, idx) => {
            const id = drugRowKey(drug, idx);
            return (
              <div
                key={id}
                className="space-y-2 rounded-xl border border-tg-border/15 bg-tg-bg/25 p-2.5"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    list={listId}
                    value={textValue(drug.DrugName)}
                    onChange={(e) => updateRow(idx, 'DrugName', e.target.value)}
                    placeholder="ឈ្មោះថ្នាំ…"
                    className="h-9 min-w-0 flex-1 rounded-lg border border-tg-border/15 bg-tg-surface px-2.5 text-[12px] font-semibold text-tg-text outline-none placeholder:font-normal placeholder:text-tg-text-hint/60 focus:border-tg-blue/50"
                  />
                  <button
                    type="button"
                    onClick={() => removeRow(idx)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-tg-text-hint hover:bg-tg-red/10 hover:text-tg-red"
                    aria-label="លុបថ្នាំ"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={textValue(drug.Dose)}
                    onChange={(e) => updateRow(idx, 'Dose', e.target.value)}
                    placeholder="កម្រិត"
                    className="h-9 rounded-lg border border-tg-border/15 bg-tg-surface px-2.5 text-[11px] text-tg-text outline-none placeholder:text-tg-text-hint/60 focus:border-tg-blue/50"
                  />
                  <input
                    type="text"
                    value={textValue(drug.Quantity)}
                    onChange={(e) => updateRow(idx, 'Quantity', e.target.value)}
                    placeholder="ចំនួន"
                    inputMode="decimal"
                    className="h-9 rounded-lg border border-tg-border/15 bg-tg-surface px-2.5 text-[11px] text-tg-text outline-none placeholder:text-tg-text-hint/60 focus:border-tg-blue/50"
                  />
                  <DrugSelect
                    value={textValue(drug.Freq) || 'qd'}
                    onChange={(v) => updateRow(idx, 'Freq', v)}
                    options={FREQ_OPTIONS}
                  />
                  <DrugSelect
                    value={textValue(drug.Form) || 'tab'}
                    onChange={(v) => updateRow(idx, 'Form', v)}
                    options={DRUG_FORM_OPTIONS}
                  />
                  <DrugSelect
                    value={textValue(drug.Status) || '0'}
                    onChange={(v) => updateRow(idx, 'Status', v)}
                    options={DRUG_STATUS_OPTIONS}
                  />
                  <input
                    type="date"
                    value={inputDate(drug.Da)}
                    onChange={(e) => updateRow(idx, 'Da', e.target.value)}
                    className="h-9 rounded-lg border border-tg-border/15 bg-tg-surface px-2 text-[11px] text-tg-text outline-none focus:border-tg-blue/50"
                  />
                </div>
                <input
                  type="text"
                  value={textValue(drug.Reason)}
                  onChange={(e) => updateRow(idx, 'Reason', e.target.value)}
                  placeholder="មូលហេតុ…"
                  className="h-9 w-full rounded-lg border border-tg-border/15 bg-tg-surface px-2.5 text-[11px] text-tg-text outline-none placeholder:text-tg-text-hint/60 focus:border-tg-blue/50"
                />
              </div>
            );
          })}
        </div>
      )}

      <datalist id={listId}>
        {drugOptions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
    </div>
  );
}
