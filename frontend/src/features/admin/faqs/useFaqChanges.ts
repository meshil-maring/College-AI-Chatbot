import { useEffect, useRef } from 'react'
import { useMutationState } from '@tanstack/react-query'
import { useApiMutation } from '../../../hooks/useApiQuery.ts'
import { notification } from '../../../lib/notifications/notification.ts'
import { queryClient } from '../../../lib/queryClient.ts'
import { createFaq, deleteFaq, updateFaq } from '../../../services/admin/adminApi.ts'
import type { Faq, FaqCreate } from '../../../types/admin.ts'

export type FaqAction = 'publish' | 'unpublish' | 'delete'

interface RowChange {
  faqId: string
  action: FaqAction
}

interface FormSave {
  /** Null for a new FAQ. */
  faqId: string | null
  values: FaqCreate
}

const ROW_CHANGES = ['admin', 'faqs', 'row-change']

const OUTCOMES: Record<FaqAction, { done: string; detail?: string; failed: string }> = {
  publish: {
    done: 'FAQ published successfully',
    detail: 'The AI Assistant can now use it.',
    failed: 'The FAQ was not published',
  },
  unpublish: {
    done: 'FAQ unpublished successfully',
    detail: 'The AI Assistant no longer uses it.',
    failed: 'The FAQ was not unpublished',
  },
  delete: { done: 'FAQ deleted successfully', failed: 'The FAQ was not deleted' },
}

export const faqListKey = (accessToken: string | null) => ['admin', 'faqs', accessToken]

/**
 * Changes to the listed FAQs. Publishing copies the text for the AI Assistant,
 * and so does saving a published FAQ, which takes some seconds. Several FAQs can
 * therefore change at the same time, each with its own state, which is still
 * there after leaving the page and coming back. Someone who left is told how it
 * ended, unless they have signed out.
 */
export function useFaqChanges(accessToken: string | null) {
  const listKey = faqListKey(accessToken)
  const isFormThere = useRef(true)
  useEffect(() => {
    isFormThere.current = true
    return () => {
      isFormThere.current = false
    }
  }, [])
  const listed = () => queryClient.getQueryData<Faq[]>(listKey)
  // An open page reads the list, also one that was left and opened again meanwhile.
  const isPageOpen = () => queryClient.getQueryCache().find({ queryKey: listKey })?.isActive() === true
  // Signing out clears every saved list, so one that is left means the same session.
  const isSameSession = () => isPageOpen() || listed() !== undefined

  function succeeded(change: (faqs: Faq[]) => Faq[], message: string, detail?: string) {
    if (!isSameSession()) return
    queryClient.setQueryData<Faq[]>(listKey, (faqs) => faqs && change(faqs))
    // Without a list, or with a read under way that may be older than this change, it is read again.
    if (listed() === undefined || queryClient.isFetching({ queryKey: listKey }) > 0) {
      void queryClient.invalidateQueries({ queryKey: listKey })
    }
    notification.success(message, detail)
  }

  /** The page shows the reason where it belongs; a toast does when that place is gone. */
  async function failed(message: string, error: unknown, hasPlace: () => boolean) {
    // The FAQ may be a draft now, or someone else deleted it.
    await queryClient.invalidateQueries({ queryKey: listKey })
    if (!hasPlace() && isSameSession()) notification.requestFailed(message, error)
  }

  const rowChange = useApiMutation<Faq | null, RowChange>({
    mutationKey: ROW_CHANGES,
    mutationFn: async ({ faqId, action }) => {
      if (action !== 'delete') return updateFaq(accessToken as string, faqId, { is_published: action === 'publish' })
      await deleteFaq(accessToken as string, faqId)
      return null
    },
    onSuccess: (saved, { faqId, action }) =>
      succeeded(
        (faqs) =>
          saved ? faqs.map((faq) => (faq.faq_id === faqId ? saved : faq)) : faqs.filter((faq) => faq.faq_id !== faqId),
        OUTCOMES[action].done,
        OUTCOMES[action].detail,
      ),
    onError: (error, { faqId, action }) =>
      failed(
        OUTCOMES[action].failed,
        error,
        () => isPageOpen() && listed()?.some((faq) => faq.faq_id === faqId) === true,
      ),
  })
  const rowChanges = useMutationState(
    {
      filters: { mutationKey: ROW_CHANGES },
      select: ({ state }) => ({ ...(state.variables as RowChange), status: state.status, error: state.error }),
    },
    queryClient,
  )

  const save = useApiMutation<Faq, FormSave>({
    mutationFn: ({ faqId, values }) =>
      faqId === null ? createFaq(accessToken as string, values) : updateFaq(accessToken as string, faqId, values),
    onSuccess: (saved, { faqId }) =>
      faqId === null
        ? succeeded((faqs) => [...faqs, saved], 'FAQ created successfully')
        : succeeded((faqs) => faqs.map((faq) => (faq.faq_id === faqId ? saved : faq)), 'FAQ updated successfully'),
    onError: (error) => failed('There was a problem saving the FAQ', error, () => isFormThere.current),
  })

  return {
    change(faqId: string, action: FaqAction) {
      // Asked here, because a fast second click comes before the row is shown as waiting.
      const isUnderWay = queryClient.isMutating({
        mutationKey: ROW_CHANGES,
        predicate: ({ state }) => (state.variables as RowChange).faqId === faqId,
      })
      if (!isUnderWay) rowChange.mutate({ faqId, action })
    },
    /** What is happening to one FAQ, or why its last change failed. */
    stateOf(faqId: string): { running: FaqAction | null; error: unknown } {
      const last = rowChanges.filter((change) => change.faqId === faqId).at(-1)
      return { running: last?.status === 'pending' ? last.action : null, error: last?.error ?? null }
    },
    save,
  }
}
