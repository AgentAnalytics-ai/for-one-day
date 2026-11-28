import Link from 'next/link'
import { getListPageData } from '@/app/actions/list-actions'
import { ListsUpgradeBanner } from '@/components/lists/lists-upgrade-banner'
import { SharedListSection } from '@/components/lists/shared-list-section'
import { PageHeader } from '@/components/ui/page-header'
import { ScrollReveal } from '@/components/ui/scroll-reveal'

export default async function ListsPage() {
  const result = await getListPageData()

  if (!result.success) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader title="Groceries" subtitle="Could not load your store list." />
        <p className="text-sm text-red-700">{result.error}</p>
      </div>
    )
  }

  const { canEdit, shopping, todos } = result

  return (
    <div className="lists-page-shell mx-auto flex h-full max-w-3xl flex-col gap-6 sm:gap-8">
      <ScrollReveal>
        <PageHeader
          eyebrow={<span className="text-primary-900">For the store</span>}
          title="Groceries"
          subtitle={
            canEdit
              ? 'What to buy — and a short to-do list for the day.'
              : 'Upgrade to Pro to share the store list with your household.'
          }
        />
      </ScrollReveal>

      {!canEdit ? (
        <ScrollReveal delay={50}>
          <ListsUpgradeBanner />
        </ScrollReveal>
      ) : null}

      <ScrollReveal delay={100}>
        <div className="lists-page-body surface-card min-h-0 flex-1 divide-y divide-[#F0EBE3] overflow-hidden">
          <SharedListSection
            sectionId="groceries"
            title="Groceries"
            kind="shopping"
            items={shopping}
            canEdit={canEdit}
            emptyMessage="Nothing to buy — plan a meal on Home, or add what you’re out of."
            addLabel="Add to the list"
          />
          <SharedListSection
            sectionId="todo"
            title="Also today"
            kind="todo"
            items={todos}
            canEdit={canEdit}
            emptyMessage="No extra tasks — keep this for errands that aren’t groceries."
            addLabel="Add a task"
          />
        </div>
      </ScrollReveal>

      <ScrollReveal delay={150}>
        <p className="lists-page-back text-center text-sm text-[#5C6478]">
          <Link href="/dashboard" className="font-medium text-primary-900 hover:underline">
            ← Home
          </Link>
        </p>
      </ScrollReveal>
    </div>
  )
}
