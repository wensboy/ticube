import type { JSONContent } from '@tiptap/react'
import { create } from 'zustand'
import type { QuestionDocs } from '@/features/board/models/board'

/**
 * The board's own memory, kept per question type.
 *
 * The type selector above the board is a switch between ways of working, not a filter on one list: a reader may be
 * halfway through a multiple choice set, look at what the single choice set offers, and come back. So the source each
 * type was last on, and the question it was on inside that source, are stored per type - switching types saves the
 * place rather than losing it.
 *
 * A type that has never been opened has no source. That is deliberate: nothing is selected on the way in, and the
 * three panels say so instead of guessing at a source the reader did not choose.
 */
type BoardStore = {
  /** sourceOf is the bank/source ref each question type was last on, keyed by the type. */
  sourceOf: Record<string, string>
  /** indexOf is the question each question type was on inside its source. */
  indexOf: Record<string, number>
  /** docs holds the edited documents of a question, keyed by the question id. */
  docs: Record<string, QuestionDocs>
  /** selectSource puts one type on one source ref and sends it back to that source's first question. */
  selectSource: (questionType: string, sourceRef: string) => void
  /** setIndex remembers where in the source the reader is. */
  setIndex: (questionType: string, index: number) => void
  /** editDoc stores one of a question's three documents. */
  editDoc: (questionId: string, key: keyof QuestionDocs, doc: JSONContent) => void
  /** dropFollowing forgets a question's answer area, which is what a check and a return both do. */
  dropFollowing: (questionId: string) => void
  /** resetQuestion forgets every edit of one question. */
  resetQuestion: (questionId: string) => void
}

export const useBoardStore = create<BoardStore>((set) => ({
  sourceOf: {},
  indexOf: {},
  docs: {},

  selectSource: (questionType, sourceKey) =>
    set((state) => ({
      sourceOf: { ...state.sourceOf, [questionType]: sourceKey },
      indexOf: { ...state.indexOf, [questionType]: 0 },
    })),

  setIndex: (questionType, index) =>
    set((state) => ({ indexOf: { ...state.indexOf, [questionType]: index } })),

  editDoc: (questionId, key, doc) =>
    set((state) => ({
      docs: { ...state.docs, [questionId]: { ...state.docs[questionId], [key]: doc } },
    })),

  dropFollowing: (questionId) =>
    set((state) => {
      const entry = state.docs[questionId]
      if (!entry?.following) {
        return state
      }
      const { following: _dropped, ...rest } = entry
      return { docs: { ...state.docs, [questionId]: rest } }
    }),

  resetQuestion: (questionId) =>
    set((state) => {
      const next = { ...state.docs }
      delete next[questionId]
      return { docs: next }
    }),
}))
