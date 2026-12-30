import React from 'react';
import { Award, Check, Edit3, User } from 'lucide-react';

interface JourneyPathProps {
  stageNumber: 1 | 2 | 3 | 4 | 5;
  nextActor: string;
  compact?: boolean;
  dates?: Partial<Record<1 | 2 | 3 | 4 | 5, string>>;
}

const STAGES: Array<{ num: 1 | 2 | 3 | 4 | 5; label: string; defaultSub: string }> = [
  { num: 1, label: 'Idea', defaultSub: 'Disclosed 04 Dec' },
  { num: 2, label: 'Draft 1', defaultSub: 'Initial specs' },
  { num: 3, label: 'Draft 2', defaultSub: 'Claims polish' },
  { num: 4, label: 'Filing-ready', defaultSub: 'IIC cell sign-off' },
  { num: 5, label: 'Filed', defaultSub: 'IPO application' },
];

export const JourneyPath: React.FC<JourneyPathProps> = ({
  stageNumber,
  nextActor,
  compact = false,
  dates,
}) => {
  const shortActor = nextActor.length > 18 ? nextActor.split(' ').slice(0, 2).join(' ') : nextActor;

  return (
    <div className={`relative ${compact ? 'py-2' : 'pt-4 pb-2 px-1'}`}>
      <ol className={`grid grid-cols-5 ${compact ? 'gap-2' : 'gap-2 sm:gap-4'} relative`}>
        {STAGES.map((stage, idx) => {
          const isCompleted = stage.num < stageNumber;
          const isCurrent = stage.num === stageNumber;
          const isLast = idx === STAGES.length - 1;
          const subLabel = dates?.[stage.num] ?? stage.defaultSub;

          return (
            <li
              key={stage.num}
              className="relative flex flex-col items-center text-center gap-2"
              aria-current={isCurrent ? 'step' : undefined}
            >
              {!isLast && (
                <div
                  aria-hidden="true"
                  className={`absolute ${compact ? 'top-[18px]' : 'top-5'} left-1/2 w-full z-0 ${
                    isCompleted
                      ? 'h-1 bg-spark-coral'
                      : 'h-0.5 border-t-2 border-dashed border-mist dark:border-dark-surface-variant'
                  }`}
                />
              )}

              {isCompleted && (
                <div
                  className={`relative z-10 ${
                    compact ? 'w-9 h-9' : 'w-10 h-10'
                  } rounded-full bg-spark-coral text-ink flex items-center justify-center shadow-sm`}
                >
                  <Check className={compact ? 'w-4 h-4 stroke-[2.5]' : 'w-5 h-5 stroke-[2.5]'} />
                </div>
              )}

              {isCurrent && (
                <div className={`relative z-10 flex items-center justify-center ${compact ? 'w-9 h-9' : 'w-10 h-10'}`}>
                  <span
                    className="checkpoint-pulse absolute inset-0 rounded-full bg-spark-coral"
                    aria-hidden="true"
                  />
                  <span
                    className={`relative ${
                      compact ? 'w-9 h-9' : 'w-10 h-10'
                    } rounded-full bg-spark-coral text-ink ring-4 ring-spark-coral-tint dark:ring-dark-secondary-container flex items-center justify-center font-mono text-xs font-semibold`}
                  >
                    {compact ? (
                      <Edit3 className="w-4 h-4" />
                    ) : (
                      `0${stage.num}`
                    )}
                  </span>
                </div>
              )}

              {!isCompleted && !isCurrent && (
                <div
                  className={`relative z-10 ${
                    compact ? 'w-9 h-9' : 'w-10 h-10'
                  } rounded-full bg-white dark:bg-dark-surface border-2 border-mist dark:border-dark-surface-variant text-ink-muted dark:text-dark-on-surface-variant flex items-center justify-center font-mono text-xs`}
                >
                  {stage.num === 5 && !compact ? (
                    <Award className="w-4 h-4" />
                  ) : (
                    `0${stage.num}`
                  )}
                </div>
              )}

              <div className="flex flex-col items-center gap-1 min-w-0 max-w-full">
                <span
                  className={`font-label ${
                    compact ? 'text-xs' : 'text-sm'
                  } font-semibold whitespace-nowrap ${
                    isCompleted || isCurrent
                      ? 'text-ink dark:text-dark-on-surface'
                      : 'text-ink-muted dark:text-dark-on-surface-variant'
                  }`}
                >
                  {stage.label}
                </span>

                {isCurrent ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-ink text-lime font-label text-[11px] font-semibold whitespace-nowrap">
                    {!compact && <User className="w-3 h-3 shrink-0" />}
                    <span className="truncate max-w-[140px]">
                      {compact ? `Next: ${nextActor.split(' ')[0]}` : `${shortActor} acts next`}
                    </span>
                  </span>
                ) : !compact ? (
                  <span className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant truncate max-w-full">
                    {subLabel}
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
};
