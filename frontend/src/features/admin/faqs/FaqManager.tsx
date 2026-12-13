/** The administrator's FAQs: write, edit, publish to the AI Assistant, unpublish and delete. */

import { useState } from 'react'
import { useApiQuery } from '../../../hooks/useApiQuery.ts'
import { useAuth } from '../../auth/session/AuthProvider.tsx'
import { listFaqs } from '../../../services/admin/adminApi.ts'
import type { Faq } from '../../../types/admin.ts'
import FaqForm from './FaqForm.tsx'
import FaqRow from './FaqRow.tsx'
import { faqListKey, useFaqChanges } from './useFaqChanges.ts'

export default function FaqManager() {
  const { accessToken } = useAuth()
  const faqsQuery = useApiQuery<Faq[]>(
    faqListKey(accessToken),
    () => listFaqs(accessToken as string),
    accessToken !== null,
  )
  const { change, stateOf, save } = useFaqChanges(accessToken)
  // The FAQ in the form, 'new' for another one, or null while the form is closed.
  const [editing, setEditing] = useState<Faq | 'new' | null>(null)
  const initial = editing === 'new' ? null : editing

  if (faqsQuery.isPending) {
    return <div className="text-muted py-8">Loading FAQs…</div>
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-bold text-content text-section">FAQs</h2>
        <button
          type="button"
          onClick={() => setEditing('new')}
          // A form that is being saved stays until it is known how that ended.
          disabled={save.isPending}
          className="rounded-lg bg-accent px-3 py-2 text-sm font-medium text-ink hover:bg-accent-hover focus:outline-none focus:ring-2 focus:ring-accent"
        >
          Add FAQ
        </button>
      </div>

      {faqsQuery.isError && (
        <div role="alert" className="rounded-lg border border-danger bg-danger-bg px-4 py-2 text-sm text-danger">
          {faqsQuery.error instanceof Error ? faqsQuery.error.message : 'Failed to load FAQs.'}
        </div>
      )}

      {editing !== null && (
        <FaqForm
          key={initial?.faq_id ?? 'new'}
          initial={initial}
          onSave={async (values) => {
            await save.mutateAsync({ faqId: initial?.faq_id ?? null, values })
            setEditing(null)
          }}
          onClose={() => setEditing(null)}
        />
      )}

      {faqsQuery.data?.length === 0 ? (
        <p className="text-sm text-muted">No FAQs yet.</p>
      ) : (
        <ul className="space-y-2">
          {faqsQuery.data?.map((faq) => (
            <FaqRow
              key={faq.faq_id}
              faq={faq}
              {...stateOf(faq.faq_id)}
              isSaving={save.isPending && save.variables.faqId === faq.faq_id}
              canEdit={!save.isPending}
              onChange={(action) => change(faq.faq_id, action)}
              onEdit={() => setEditing(faq)}
            />
          ))}
        </ul>
      )}
    </div>
  )
}
