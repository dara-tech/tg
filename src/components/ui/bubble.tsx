'use client';
import * as React from 'react';
import clsx from 'clsx';
import { useUIStore, BUBBLE_COLOR_PRESETS, type BubbleStyleId } from '@/store/ui.store';

export type BubbleVariant =
  | 'default'
  | 'secondary'
  | 'muted'
  | 'tinted'
  | 'outline'
  | 'ghost'
  | 'destructive';

export type BubbleAlign = 'start' | 'end';

const variantStyles: Record<BubbleVariant, string> = {
  default:     'bg-tg-bubble text-white',
  secondary:   'bg-tg-bg-secondary border border-tg-border/20 text-tg-text',
  muted:       'bg-tg-surface text-tg-text-secondary',
  tinted:      'bg-tg-blue/15 text-tg-blue border border-tg-blue/30',
  outline:     'bg-transparent border border-tg-border/30 text-tg-text',
  ghost:       'bg-transparent text-tg-text',
  destructive: 'bg-rose-600 text-white',
};

export interface BubbleProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: BubbleVariant;
  align?: BubbleAlign;
  hasTail?: boolean;
}

const getBubbleCornerClass = (style: BubbleStyleId, align: BubbleAlign): string => {
  switch (style) {
    case 'squircle':
      return align === 'end' ? 'rounded-[22px] rounded-br-[8px]' : 'rounded-[22px] rounded-bl-[8px]';
    case 'sharp':
      return align === 'end' ? 'rounded-[10px] rounded-br-[2px]' : 'rounded-[10px] rounded-bl-[2px]';
    case 'pill':
      return align === 'end' ? 'rounded-full rounded-br-[12px] px-2' : 'rounded-full rounded-bl-[12px] px-2';
    case 'glass':
      return align === 'end' ? 'rounded-[18px] rounded-br-[6px]' : 'rounded-[18px] rounded-bl-[6px]';
    case 'modern':
    default:
      return align === 'end' ? 'rounded-[18px] rounded-br-[2px]' : 'rounded-[18px] rounded-bl-[2px]';
  }
};

const getBubbleTailColor = (
  align: BubbleAlign,
  hasCustomColor: boolean,
  bubbleColor: string | null
): string => {
  if (align === 'start') {
    return 'var(--tg-bg-secondary, #FFFFFF)';
  }
  if (hasCustomColor && bubbleColor) {
    if (bubbleColor.startsWith('#') || bubbleColor.startsWith('rgb')) {
      return bubbleColor;
    }
    const preset = BUBBLE_COLOR_PRESETS.find((p) => p.gradient === bubbleColor || p.color === bubbleColor);
    if (preset) {
      if (preset.id === 'ocean') return '#3B82F6';
      if (preset.id === 'sunset') return '#EC4899';
      if (preset.id === 'aurora') return '#06B6D4';
      if (preset.id === 'violet') return '#D946EF';
      if (preset.id === 'charcoal') return '#18181B';
      if (preset.id === 'cherry') return '#BE123C';
      if (preset.color) return preset.color;
    }
    return 'var(--tg-bubble, var(--tg-blue, #0A84FF))';
  }
  return 'var(--tg-bubble, var(--tg-blue, #0A84FF))';
};

export const Bubble = React.forwardRef<HTMLDivElement, BubbleProps>(
  ({ className, variant = 'default', align = 'start', hasTail = true, children, style, ...props }, ref) => {
    const bubbleStyle = useUIStore((s) => s.bubbleStyle) || 'modern';
    const bubbleColor = useUIStore((s) => s.bubbleColor);

    const isGlass = bubbleStyle === 'glass';
    const hasCustomColor = align === 'end' && variant === 'default' && Boolean(bubbleColor);
    const showTail = hasTail && variant !== 'ghost' && bubbleStyle === 'modern';

    return (
      <div
        ref={ref}
        data-slot="bubble"
        data-align={align}
        data-variant={variant}
        data-bubble-style={bubbleStyle}
        className={clsx(
          'group/bubble relative flex w-fit max-w-full min-w-0 flex-col gap-1',
          align === 'end' ? 'ml-auto items-end' : 'mr-auto items-start',
          className
        )}
        {...props}
      >
        <div
          className={clsx(
            'relative max-w-full min-w-0',
            variant !== 'ghost' &&
              (showTail
                ? 'filter drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.08)] dark:drop-shadow-[0_1px_2px_rgba(0,0,0,0.3)]'
                : 'shadow-sm')
          )}
        >
          <div
            data-slot="bubble-surface"
            style={
              hasCustomColor
                ? {
                    background: bubbleColor!,
                    borderColor: 'transparent',
                    color: '#FFFFFF',
                  }
                : undefined
            }
            className={clsx(
              'relative max-w-full min-w-0 overflow-hidden text-sm transition-all',
              getBubbleCornerClass(bubbleStyle, align),
              isGlass && align === 'end' && '!backdrop-blur-2xl !bg-tg-bubble/85 !border !border-white/20 !text-white',
              isGlass && align === 'start' && '!backdrop-blur-2xl !bg-white/70 dark:!bg-white/10 !border !border-white/30 dark:!border-white/10',
              variantStyles[variant]
            )}
          >
            {children}
          </div>

          {/* Authentic Seamless Vector Speech Bubble Tail */}
          {showTail && (
            <svg
              aria-hidden="true"
              data-slot="bubble-tail"
              viewBox="0 0 7 17"
              className={clsx(
                'absolute bottom-0 pointer-events-none z-[1] w-[7px] h-[17px]',
                align === 'end' ? '-right-[6px]' : '-left-[6px]'
              )}
            >
              <path
                d={
                  align === 'end'
                    ? 'M 6 17 H 0 V 0 C 0.193 2.84 0.876 5.767 2.05 8.782 C 2.954 11.107 4.496 13.267 6.675 15.262 A 1 1 0 0 1 6 17 Z'
                    : 'M 1 17 H 7 V 0 C 6.807 2.84 6.124 5.767 4.95 8.782 C 4.046 11.107 2.504 13.267 0.325 15.262 A 1 1 0 0 0 1 17 Z'
                }
                fill={getBubbleTailColor(align, hasCustomColor, bubbleColor)}
              />
            </svg>
          )}
        </div>
      </div>
    );
  }
);
Bubble.displayName = 'Bubble';

export interface BubbleContentProps extends React.HTMLAttributes<HTMLDivElement> {
  asChild?: boolean;
}

export const BubbleContent = React.forwardRef<HTMLDivElement, BubbleContentProps>(
  ({ className, children, ...props }, ref) => {
    return (
      <div
        ref={ref}
        data-slot="bubble-content"
        className={clsx('min-w-0 px-3.5 py-2 leading-relaxed break-words [overflow-wrap:anywhere]', className)}
        {...props}
      >
        {children}
      </div>
    );
  }
);
BubbleContent.displayName = 'BubbleContent';

export interface BubbleReactionsProps extends React.HTMLAttributes<HTMLDivElement> {
  align?: BubbleAlign;
}

export const BubbleReactions = React.forwardRef<HTMLDivElement, BubbleReactionsProps>(
  ({ className, align = 'start', children, ...props }, ref) => {
    return (
      <div
        ref={ref}
        data-slot="bubble-reactions"
        className={clsx(
          'flex flex-wrap items-center gap-1.5 px-3.5 pb-2 pt-0',
          align === 'end' ? 'justify-end' : 'justify-start',
          className
        )}
        {...props}
      >
        {children}
      </div>
    );
  }
);
BubbleReactions.displayName = 'BubbleReactions';

export interface BubbleGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  align?: BubbleAlign;
}

export const BubbleGroup = React.forwardRef<HTMLDivElement, BubbleGroupProps>(
  ({ className, align = 'start', children, ...props }, ref) => {
    return (
      <div
        ref={ref}
        data-slot="bubble-group"
        data-align={align}
        className={clsx(
          'flex w-full flex-col gap-1 mb-2',
          align === 'end' ? 'items-end' : 'items-start',
          className
        )}
        {...props}
      >
        {children}
      </div>
    );
  }
);
BubbleGroup.displayName = 'BubbleGroup';
