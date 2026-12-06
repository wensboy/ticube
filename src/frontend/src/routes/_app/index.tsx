import { createFileRoute } from '@tanstack/react-router'
import { BoardPage } from '@/features/board/pages/BoardPage'

export const Route = createFileRoute('/_app/')({
  component: BoardPage,
})
