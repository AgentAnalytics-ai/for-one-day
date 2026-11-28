import { cn } from '@/lib/utils'

type AiProcessBadgeProps = {
  step: 'suggest' | 'recipe'
  className?: string
}

/**
 * Labels the two household AI flows — suggest titles vs recipe walk-through.
 */
export function AiProcessBadge({ step, className }: AiProcessBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em]',
        step === 'suggest'
          ? 'border-primary-200/80 bg-primary-50/90 text-primary-900'
          : 'border-[#D4CFC6] bg-white text-[#5C6478]',
        className
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-60" aria-hidden />
      {step === 'suggest' ? 'Suggest' : 'Recipe'}
    </span>
  )
}
