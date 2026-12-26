import type { JSONContent } from '@tiptap/react'
import { useEffect, useMemo, useState } from 'react'
import { BoardBody, BoardEmpty } from '@/features/board/components/BoardBody'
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
import { questionsOfSource } from '@/features/board/libs/questionSource'
import { useBoardStore } from '@/features/board/stores/useBoardStore'
import { BANK_STATUS } from '@/features/question-bank/models/bank'
import { useQuestionBankStore } from '@/features/question-bank/stores/useQuestionBankStore'
import { useQuestionTypeStore } from '@/features/dashboard/stores/useQuestionTypeStore'
import { questionBankService } from '@/services/biz/questionbank'

// openPanels is the state the board starts in: every block on, which is the layout the question is written for.
const openPanels: PanelState = { left: true, up: true, bottom: true }

// BoardPage is the practice surface: the question identity and its actions on top, the three question blocks in the
// middle, and the controls that place and page them at the bottom.
export function BoardPage() {
  const banks = useQuestionBankStore((state) => state.banks)
  const reloadBanks = useQuestionBankStore((state) => state.reload)

  useEffect(() => {
    void reloadBanks()
  }, [reloadBanks])

  const [mode, setMode] = useState<SwitchMode>('arrow-right-left')
  const [marks, setMarks] = useState<BoardMark[]>([])
  const [panels, setPanels] = useState<PanelState>(openPanels)
  // The type above the board decides which sources it offers, and each type keeps its own place: the source it was on
  // and the question inside it live in the store, so switching types and coming back resumes rather than restarts.
  const questionType = useQuestionTypeStore((state) => state.selectedKey)
  const sourceOf = useBoardStore((state) => state.sourceOf)
  const indexOf = useBoardStore((state) => state.indexOf)
  const docs = useBoardStore((state) => state.docs)
  const selectSource = useBoardStore((state) => state.selectSource)
  const rememberIndex = useBoardStore((state) => state.setIndex)
  const editDoc = useBoardStore((state) => state.editDoc)
  const dropFollowing = useBoardStore((state) => state.dropFollowing)
  const resetStored = useBoardStore((state) => state.resetQuestion)
  // The answer panel is opened by the verify button and closes when the question changes: a result is not kept, and
  // the panel must never be left open over the next question.
  // verified is true once the answer has been checked. From then on the button shows or hides the answer instead of
  // checking it again, because a second check would only compare the reader with a key they have already seen.
  const [verified, setVerified] = useState(false)
  // checkedDoc is the following document as it was drawn when the answer was checked. It is a view of the question,
  // never written back into the stored document: leaving the question and returning must show the answer area as the
  // reader left it, not as the check left it.
  const [checkedDoc, setCheckedDoc] = useState<JSONContent | null>(null)

  // The type selector constrains what the source selector offers: a source holds one question type, so only the
  // sources of the current type are listed. Nothing is selected until the reader picks one - a type that was never
  // opened shows the empty state rather than a source it guessed at.
  const sourceOptions = useMemo<SourceOption[]>(
    () =>
      banks.flatMap((bank) =>
        bank.sources
          .filter((source) => !questionType || source.questionType === questionType)
          .map((source) => ({
            value: `${bank.key}/${source.key}`,
            label: source.name,
            bank: bank.name,
          })),
      ),
    [banks, questionType],
  )

  const sourceRef = sourceOf[questionType] ?? ''
  const activeSource = sourceOptions.some((option) => option.value === sourceRef) ? sourceRef : ''
  const sourceSeparator = activeSource.indexOf('/')
  const bankKey = sourceSeparator >= 0 ? activeSource.slice(0, sourceSeparator) : ''
  const sourceKey = sourceSeparator >= 0 ? activeSource.slice(sourceSeparator + 1) : activeSource

  // The board opens one source at a time: its own questions, in the order the bank lists them.
  const questions = useMemo(
    () => (bankKey && sourceKey ? questionsOfSource(bankKey, sourceKey) : []),
    [bankKey, sourceKey],
  )

  const index = Math.min(indexOf[questionType] ?? 0, Math.max(questions.length - 1, 0))
  const question = questions[index]

  // A written answer opens the answer panel; a choice question is checked in place, by drawing the verdict on the
  // options themselves. Both are the same button, because it is the same act: ask for the answer.
  const written = question?.questionType === 'descriptive' || question?.questionType === 'program'

  // A successful check on the board is one practice attempt of the current chunk and, for choice questions, one
  // passed_per_source verification record the practice grids and pass rate groups derive their figures from.
  const recordPractice = (verifiedState?: number) => {
    if (!question || !bankKey || !sourceKey) {
      return
    }
    const writes: Promise<unknown>[] = [
      questionBankService.practiceChunk({ bankKey, sourceKey, chunkId: question.id }),
    ]
    if (verifiedState !== undefined && question.qsource && question.qchunk) {
      writes.push(
        questionBankService.recordPassedPerSource({
          bankKey,
          qsource: question.qsource,
          qchunk: question.qchunk,
          verifiedState,
          timestamp: Math.floor(Date.now() / 1000),
        }),
      )
    }
    void Promise.allSettled(writes)
  }

  useEffect(() => {
    setVerified(false)
    setCheckedDoc(null)
    // The answer area goes back to the fixture. Picks, edits and anything a check drew belong to the visit, not to the
    // question: coming back has to look like arriving.
    if (question) {
      dropFollowing(question.id)
    }
  }, [question?.id, dropFollowing])

  // Seeded once per question, and memoised so an untouched question keeps handing the editors the same document
  // objects instead of fresh ones on every render.
  //
  // A board with no source selected has no question, and the empty state still runs every hook above the return: the
  // documents it seeds are blank ones nobody reads, which keeps the hook order the same on both paths.
  const seeds = useMemo<Required<QuestionDocs>>(() => {
    if (!question) {
      const blank: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] }
      return { preceding: blank, prompt: blank, following: blank }
    }
    // An imported question arrives with its documents written; a built in one is written from its text here.
    return {
      preceding: question.docs?.preceding ?? docFromReference(question),
      prompt: question.docs?.prompt ?? docFromText(question.prompt, question.promptI18n),
      following: question.docs?.following ?? docFromFollowing(question),
    }
  }, [question])
  const questionDocs = question ? docs[question.id] : undefined
  const answerDoc = useMemo(
    () => (question ? (question.docs?.answer ?? docFromAnswer(question)) : undefined),
    [question],
  )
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
    if (question) {
      resetStored(question.id)
    }
    setMarks([])
  }

  const changeDoc = (key: keyof QuestionDocs) => (doc: JSONContent) => {
    if (question) {
      editDoc(question.id, key, doc)
    }
  }

  // A mark belongs to the question it was taken on, so moving on clears both rather than carrying them forward.
  const goTo = (next: number) => {
    rememberIndex(questionType, next)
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

  // No source, no question: the blocks stay on screen and say what to do, and the footer still offers the choice.
  if (!question) {
    return (
      <div className="grid min-h-0 min-w-0 flex-1 grid-rows-[minmax(0,1fr)_auto] overflow-hidden">
        <BoardEmpty />
        <BoardFooter
          panels={panels}
          onTogglePanel={togglePanel}
          options={sourceOptions}
          sourceValue={activeSource}
          onSourceChange={(value) => selectSource(questionType, value)}
          mode={mode}
          onModeChange={setMode}
          index={0}
          total={0}
          onStep={step}
          onSelect={goTo}
        />
      </div>
    )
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
              recordPractice()
              setVerified(true)
              return
            }
            // Nothing picked yet is not an answer to check: the press is accepted and does nothing, which keeps the
            // button live for the hint that will explain why.
            const picked = selectedIndices(currentDocs.following)
            if (picked.length === 0 || question.answer.length === 0) {
              return
            }
            const key = new Set(question.answer)
            const exact = picked.length === key.size && picked.every((index) => key.has(index))
            const subset = picked.every((index) => key.has(index))
            const verifiedState = exact
              ? BANK_STATUS.success
              : question.questionType === 'multiple.choice' && subset
                ? BANK_STATUS.partial
                : BANK_STATUS.failed
            recordPractice(verifiedState)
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
          dropFollowing(question.id)
        }}
      />
      <BoardBody
        panels={panels}
        question={question}
        docs={{ ...currentDocs, following: shownFollowing }}
        onDocChange={changeDoc}
        showAnswer={written && verified}
        answerDoc={answerDoc}
      />
      <BoardFooter
        panels={panels}
        onTogglePanel={togglePanel}
        options={sourceOptions}
        sourceValue={activeSource}
        onSourceChange={(value) => selectSource(questionType, value)}
        mode={mode}
        onModeChange={setMode}
        index={index}
        total={questions.length}
        onStep={step}
        onSelect={goTo}
      />
    </div>
  )
}
