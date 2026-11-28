'use client'

import { MealSuggestThree } from '@/components/planner/meal-suggest-three'

type MealPickerChipsProps = {
  favoriteTitles: string[]
  recentDinners: string[]
  selectedTitle: string
  onSelectTitle: (title: string) => void
  notes?: string
  canUseAi?: boolean
  compact?: boolean
}

export function MealPickerChips({
  selectedTitle,
  onSelectTitle,
  notes = '',
  canUseAi = true,
  compact = false,
}: MealPickerChipsProps) {
  if (compact) return null

  return (
    <MealSuggestThree
      selectedTitle={selectedTitle}
      onSelect={onSelectTitle}
      notes={notes}
      canUseAi={canUseAi}
      autoLoad
    />
  )
}
