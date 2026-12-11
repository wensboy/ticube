import type { JSONContent } from '@tiptap/react'
import { useEffect, useMemo, useState } from 'react'
import { BoardBody } from '@/features/board/components/BoardBody'
import { BoardFooter } from '@/features/board/components/BoardFooter'
import { BoardHeader } from '@/features/board/components/BoardHeader'
import {
  selectedIndices,
  verdictsFor,
  withVerdicts,
} from '@/features/board/libs/verdicts'
import {
  docFromAnswer,
  docFromFollowing,
  docFromReference,
  docFromText,
} from '@/features/board/libs/questionDoc'
import type {
  BoardMark,
  PanelKey,
  PanelState,
  QuestionDocs,
  SourceOption,
  SwitchMode,
} from '@/features/board/models/board'
import { useQuestionBankStore } from '@/features/question-bank/stores/useQuestionBankStore'
import { loadBoardQuestions } from '@/mocks'

// openPanels is the state the board starts in: every block on, which is the layout the question is written for.
const openPanels: PanelState = { left: true, up: true, bottom: true }

// BoardPage is the practice surface: the question identity and its actions on top, the three question blocks in the
// middle, and the controls that place and page them at the bottom.
export function BoardPage() {
  const banks = useQuestionBankStore((state) => state.banks)

  const questions = useMemo(() => loadBoardQuestions(), [])
  const [index, setIndex] = useState(0)
  const [mode, setMode] = useState<SwitchMode>('arrow-right-left')
  const [marks, setMarks] = useState<BoardMark[]>([])
  const [panels, setPanels] = useState<PanelState>(openPanels)
  // Edits survive paging: documents are keyed by question and seeded the first time it is opened. The board owns
  // them and the editors only write into them, which is the data boundary the editor design asks for.
  const [docs, setDocs] = useState<Record<string, QuestionDocs>>({})
  // The answer panel is opened by the verify button and closes when the question changes: a result is not kept, and
  // the panel must never be left open over the next question.
  // verified is true once the answer has been checked. From then on the button shows or hides the answer instead of
  // checking it again, because a second check would only compare the reader with a key they have already seen.
  const [verified, setVerified] = useState(false)
  // checkedDoc is the following document as it was drawn when the answer was checked. It is a view of the question,
  // never written back into the stored document: leaving the question and returning must show the answer area as the
  // reader left it, not as the check left it.
  const [checkedDoc, setCheckedDoc] = useState<JSONContent | null>(null)

  // Every source of every bank, with the owning bank kept beside it: the combobox lists them in one run and prints
  // the bank on the second line.
  const sourceOptions = useMemo<SourceOption[]>(
    () =>
      banks.flatMap((bank) =>
        bank.sources.map((source) => ({
          value: `${bank.key}/${source.key}`,
          label: source.name,
          bank: bank.name,
        })),
      ),
    [banks],
  )
  const [sourceValue, setSourceValue] = useState('')
  const activeSource = sourceValue || (sourceOptions[0]?.value ?? '')

  const question = questions[index]

  // A written answer opens the answer panel; a choice question is checked in place, by drawing the verdict on the
  // options themselves. Both are the same button, because it is the same act: ask for the answer.
  const written = question?.titype === 'descriptive' || question?.titype === 'program'

  useEffect(() => {
    setVerified(false)
    setCheckedDoc(null)
    // The answer area goes back to the fixture. Picks, edits and anything a check drew belong to the visit, not to the
    // question: coming back has to look like arriving.
    setDocs((current) => {
      const entry = current[question.id]
      if (!entry?.following) {
        return current
      }
      const { following: _dropped, ...rest } = entry
      return { ...current, [question.id]: rest }
    })
  }, [question?.id, question.id])

  // Seeded once per question, and memoised so an untouched question keeps handing the editors the same document
  // objects instead of fresh ones on every render.
  const seeds = useMemo<Required<QuestionDocs>>(
    () => ({
      preceding: docFromReference(question),
      prompt: docFromText(question.prompt),
      following: docFromFollowing(question),
    }),
    [question],
  )
  const questionDocs = docs[question.id]
  const answerDoc = useMemo(() => docFromAnswer(question), [question])
  const currentDocs: Required<QuestionDocs> = {
    preceding: questionDocs?.preceding ?? seeds.preceding,
    prompt: questionDocs?.prompt ?? seeds.prompt,
    following: questionDocs?.following ?? seeds.following,
  }
  // The answer area on screen: the reader's own document, or the checked view of it while that is being shown.
  const shownFollowing = !written && verified && checkedDoc ? checkedDoc : currentDocs.following

  // Reset drops this question's edits: the seeds take over again on the next render, and the marks go with them
  // because they belong to the same attempt.
  const resetQuestion = () => {
    setDocs((current) => {
      const next = { ...current }
      delete next[question.id]
      return next
    })
    setMarks([])
  }

  const editDoc = (key: keyof QuestionDocs) => (doc: JSONContent) => {
    setDocs((current) => ({
      ...current,
      [question.id]: { ...current[question.id], [key]: doc },
    }))
  }

  // A mark belongs to the question it was taken on, so moving on clears both rather than carrying them forward.
  const goTo = (next: number) => {
    setIndex(next)
    setMarks([])
  }

  // step applies the paging mode the footer selects: the two arrow modes wrap one direction each, the rotate mode
  // wraps both, and shuffle never lands on the question it started from.
  const step = (direction: -1 | 1) => {
    const total = questions.length
    if (total === 0) {
      return
    }
    switch (mode) {
      case 'arrow-left-right':
        goTo(direction === -1 && index === 0 ? total - 1 : Math.min(Math.max(index + direction, 0), total - 1))
        return
      case 'arrow-right-left':
        goTo(direction === 1 && index === total - 1 ? 0 : Math.min(Math.max(index + direction, 0), total - 1))
        return
      case 'rotate-ccw':
        goTo((index + direction + total) % total)
        return
      case 'shuffle': {
        if (total < 2) {
          return
        }
        let next = index
        while (next === index) {
          next = Math.floor(Math.random() * total)
        }
        goTo(next)
        return
      }
    }
  }

  const togglePanel = (panel: PanelKey) => {
    setPanels((current) => ({ ...current, [panel]: !current[panel] }))
  }

  if (!question) {
    return <div className="min-h-0 flex-1" />
  }

  return (
    <div className="grid min-h-0 min-w-0 flex-1 grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden">
      <BoardHeader
        question={question}
        marks={marks}
        onMarksChange={setMarks}
        onReset={resetQuestion}
        canVerify
        // The icon follows what is on screen, which is what makes it alternate: checked, hidden, checked again.
        // The icon says which document is on screen: the checked one, or the reader's own.
        verified={verified}
        onVerify={() => {
          if (!verified) {
            if (written) {
              setVerified(true)
              return
            }
            // Nothing picked yet is not an answer to check: the press is accepted and does nothing, which keeps the
            // button live for the hint that will explain why.
            const picked = selectedIndices(currentDocs.following)
            if (picked.length === 0) {
              return
            }
            // The checked document is the reader's document with the verdict written onto a copy: the same nodes, one
            // attribute different, so the view can only say what the rules say.
            setCheckedDoc(withVerdicts(currentDocs.following, verdictsFor(question, picked)))
            setVerified(true)
            return
          }

          // Back to unchecked: the answer and every pick go with it, which is why nothing has to lock the reader out
          // while the answer is up - there is no second check to spoil.
          setVerified(false)
          setCheckedDoc(null)
          setDocs((current) => {
            const entry = current[question.id]
            if (!entry?.following) {
              return current
            }
            const { following: _dropped, ...rest } = entry
            return { ...current, [question.id]: rest }
          })
        }}
      />
      <BoardBody
        panels={panels}
        question={question}
        docs={{ ...currentDocs, following: shownFollowing }}
        onDocChange={editDoc}
        showAnswer={written && verified}
        answerDoc={answerDoc}
      />
      <BoardFooter
        panels={panels}
        onTogglePanel={togglePanel}
        options={sourceOptions}
        sourceValue={activeSource}
        onSourceChange={setSourceValue}
        mode={mode}
        onModeChange={setMode}
        index={index}
        total={questions.length}
        onStep={step}
      />
    </div>
  )
}
