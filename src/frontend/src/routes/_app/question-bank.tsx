import { createFileRoute } from '@tanstack/react-router'
import { QuestionBankPage } from '@/features/question-bank/pages/QuestionBankPage'

export const Route = createFileRoute('/_app/question-bank')({
  component: QuestionBankPage,
})
