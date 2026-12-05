import { createFileRoute } from '@tanstack/react-router'
import { PagePlaceholder } from '@/features/dashboard/components/PagePlaceholder'
import { useTitypeStore } from '@/features/dashboard/stores/useTitypeStore'
import { useText } from '@/locales'

export const Route = createFileRoute('/_app/')({
  component: BoardPage,
})

// The board follows the selected question type: the sidebar navigation stays put while this page swaps its
// content, so the choice is read here rather than owned here. Until the practice surface lands the placeholder
// names the type, which is enough to see the switch take effect.
function BoardPage() {
  const text = useText()
  const titypes = useTitypeStore((state) => state.titypes)
  const selectedKey = useTitypeStore((state) => state.selectedKey)
  const activeTitype = titypes.find((titype) => titype.key === selectedKey)

  return <PagePlaceholder title={activeTitype?.name ?? text.dashboard.nav.board} />
}
