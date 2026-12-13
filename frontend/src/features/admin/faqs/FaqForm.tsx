import { useState } from 'react'
import type { Faq, FaqCreate } from '../../../types/admin.ts'

/** The text of one FAQ, new or existing. The page saves it and closes the form; a failure is explained here. */
export default function FaqForm({
  initial,
  onSave,
  onClose,
}: {
  initial: Faq | null
  onSave: (values: FaqCreate) => Promise<void>
  onClose: () => void
}) {
  const [question, setQuestion] = useState(initial?.question ?? '')
  const [answer, setAnswer] = useState(initial?.answer ?? '')
  const [category, setCategory] = useState(initial?.category ?? 'general')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit() {
    const values = { question: question.trim(), answer: answer.trim(), category: category.trim() || 'general' }
    if (values.question.length === 0 || values.answer.length === 0) {
      setError('Question and answer are required.')
      return
    }
    setIsSaving(true)
    setError(null)
    try {
      await onSave(values)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save FAQ.')
      setIsSaving(false)
    }
  }

  return (
    <div className="rounded-lg border border-line bg-surface p-4 space-y-3">
      <h3 className="font-semibold text-content text-card">{initial ? 'Edit FAQ' : 'New FAQ'}</h3>
      {error !== null && (
        <div role="alert" className="rounded border border-danger bg-danger-bg px-3 py-2 text-xs text-danger">
          {error}
        </div>
      )}
      <label className="block">
        <span className="text-xs text-muted">Question</span>
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          className="mt-1 w-full rounded-lg border border-control bg-surface px-3 py-2 text-sm text-content focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
        />
      </label>
      <label className="block">
        <span className="text-xs text-muted">Answer</span>
        <textarea
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          rows={3}
          className="mt-1 w-full rounded-lg border border-control bg-surface px-3 py-2 text-sm text-content focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
        />
      </label>
      <label className="block">
        <span className="text-xs text-muted">Category</span>
        <input
          type="text"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="mt-1 w-full rounded-lg border border-control bg-surface px-3 py-2 text-sm text-content focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
        />
      </label>
      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={isSaving}
          className="rounded-lg bg-accent px-3 py-2 text-sm font-medium text-ink hover:bg-accent-hover disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-accent"
        >
          {isSaving ? 'Saving…' : 'Save'}
        </button>
        <button
          type="button"
          onClick={onClose}
          disabled={isSaving}
          className="rounded-lg border border-control bg-surface px-3 py-2 text-sm text-muted hover:bg-hover disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-accent"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
