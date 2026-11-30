'use client';
import * as React from 'react';
import clsx from 'clsx';
import { useUIStore, type BubbleStyleId } from '@/store/ui.store';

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
  default:     'bg-tg-blue text-white',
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
      return align === 'end' ? 'rounded-[24px] rounded-br-[6px]' : 'rounded-[24px] rounded-bl-[6px]';
    case 'sharp':
      return align === 'end' ? 'rounded-[10px] rounded-br-[2px]' : 'rounded-[10px] rounded-bl-[2px]';
    case 'pill':
      return align === 'end' ? 'rounded-[28px] rounded-br-[12px]' : 'rounded-[28px] rounded-bl-[12px]';
    case 'glass':
      return align === 'end' ? 'rounded-[18px] rounded-br-[5px]' : 'rounded-[18px] rounded-bl-[5px]';
    case 'modern':
    default:
      return align === 'end' ? 'rounded-[18px] rounded-br-[4px]' : 'rounded-[18px] rounded-bl-[4px]';
  }
};

export const Bubble = React.forwardRef<HTMLDivElement, BubbleProps>(
  ({ className, variant = 'default', align = 'start', hasTail = true, children, style, ...props }, ref) => {
    const bubbleStyle = useUIStore((s) => s.bubbleStyle) || 'modern';
    const bubbleColor = useUIStore((s) => s.bubbleColor);

    const isGlass = bubbleStyle === 'glass';
    const hasCustomColor = align === 'end' && variant === 'default' && Boolean(bubbleColor);
    const showTail = hasTail && variant !== 'ghost' && bubbleStyle !== 'sharp' && bubbleStyle !== 'glass';

    return (
      <div
        ref={ref}
        data-slot="bubble"
        data-align={align}
        data-variant={variant}
        data-bubble-style={bubbleStyle}
        className={clsx(
          'group/bubble relative flex w-fit max-w-full min-w-0 flex-col gap-1',
          align === 'end' ? 'ml-auto items-end pr-2' : 'mr-auto items-start pl-2',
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
              showTail
                ? align === 'end'
                  ? 'rounded-[18px] rounded-br-[4px]'
                  : 'rounded-[18px] rounded-bl-[4px]'
                : getBubbleCornerClass(bubbleStyle, align),
              isGlass && align === 'end' && '!backdrop-blur-2xl !bg-tg-blue/85 !border !border-white/20 !text-white',
              isGlass && align === 'start' && '!backdrop-blur-2xl !bg-white/70 dark:!bg-white/10 !border !border-white/30 dark:!border-white/10',
              variantStyles[variant]
            )}
          >
            {children}
          </div>

          {/* Authentic Vector Speech Bubble Tail matching exact vector design */}
          {showTail && (
            <div
              aria-hidden="true"
              data-slot="bubble-tail"
              className={clsx(
                'absolute bottom-0 pointer-events-none z-[1] w-[11px] h-[20px]',
                align === 'end' ? '-right-[8px] scale-x-[-1]' : '-left-[8px]'
              )}
              style={{
                background: hasCustomColor
                  ? bubbleColor!
                  : align === 'end'
                  ? 'var(--tg-bubble, var(--tg-blue, #0A84FF))'
                  : 'var(--tg-bg-secondary, #FFFFFF)',
                mask: `url("data:image/svg+xml,%3Csvg viewBox='0 0 11 20' xmlns='http://www.w3.org/2000/svg'%3E%3Cg transform='translate(9 -14)' fill-rule='evenodd'%3E%3Cpath d='M-6 16h6v17c-.193-2.84-.876-5.767-2.05-8.782-.904-2.325-2.446-4.485-4.625-6.48A1 1 0 01-6 16z' transform='matrix(1 0 0 -1 0 49)' fill='black'/%3E%3C/g%3E%3C/svg%3E") no-repeat 0 0 / 100% 100%`,
                WebkitMask: `url("data:image/svg+xml,%3Csvg viewBox='0 0 11 20' xmlns='http://www.w3.org/2000/svg'%3E%3Cg transform='translate(9 -14)' fill-rule='evenodd'%3E%3Cpath d='M-6 16h6v17c-.193-2.84-.876-5.767-2.05-8.782-.904-2.325-2.446-4.485-4.625-6.48A1 1 0 01-6 16z' transform='matrix(1 0 0 -1 0 49)' fill='black'/%3E%3C/g%3E%3C/svg%3E") no-repeat 0 0 / 100% 100%`,
              }}
            />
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
