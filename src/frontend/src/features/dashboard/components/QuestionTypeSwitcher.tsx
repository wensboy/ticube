"use client"

import * as React from "react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Kbd } from "@/components/ui/kbd"
import { useLogo } from "@/lib/color-mode"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  ChevronsUpDownIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react"
import { QuestionTypeDeleteDialog } from "@/features/dashboard/components/QuestionTypeDeleteDialog"
import { QuestionTypeFormDialog } from "@/features/dashboard/components/QuestionTypeFormDialog"
import { QuestionTypeIcon } from "@/features/dashboard/components/QuestionTypeIcon"
import { useWailsEvent } from "@/hooks/useWailsEvent"
import { readAuth } from "@/features/auth/libs/session"
import { useQuestionTypeStore } from "@/features/dashboard/stores/useQuestionTypeStore"
import { cn } from "@/lib/utils"
import type { Dictionary } from "@/locales"

export type QuestionTypeSwitcherLabels = Pick<
  Dictionary["dashboard"]["questionType"],
  "questionTypes" | "customQuestionTypes" | "internalQuestionTypes" | "addQuestionType" | "update" | "delete" | "empty"
>

// QuestionTypeSwitcher picks the question type the practice surface runs on. The rows come from the backend, so the
// component never holds a list of its own: it loads once, then renders mark, name and shortcut per row.
export function QuestionTypeSwitcher({ labels }: { labels: QuestionTypeSwitcherLabels }) {
  const { isMobile } = useSidebar()
  // The app mark follows the colour mode: the two logo files are the same mark drawn for a light and a dark surface.
  const appIcon = useLogo()
  const cachedQuestionTypes = useQuestionTypeStore((state) => state.questionTypes)
  const cachedOwner = useQuestionTypeStore((state) => state.ownerUID)
  const currentOwner = readAuth()?.uid ?? ""
  // Never render another account's cached rows, even for the first frame after switching users.
  const questionTypes = cachedOwner === currentOwner ? cachedQuestionTypes : []
  const selectedKey = useQuestionTypeStore((state) => state.selectedKey)
  const select = useQuestionTypeStore((state) => state.select)
  const load = useQuestionTypeStore((state) => state.load)
  const reload = useQuestionTypeStore((state) => state.reload)
  const [formOpen, setFormOpen] = React.useState(false)
  const [editingKey, setEditingKey] = React.useState<string | null>(null)
  const [deleteKey, setDeleteKey] = React.useState<string | null>(null)

  React.useEffect(() => {
    void load()
  }, [load])

  // A save lands on the service bus, so the switcher re-reads the aggregated list when the internal mapping setting
  // changes and shows or hides the internal group with the new answer.
  const handleSettingChanged = React.useCallback(
    (payload: unknown) => {
      if (payload && typeof payload === "object" && "key" in payload) {
        const key = (payload as { key?: unknown }).key
        if (typeof key === "string" && key !== "general.questionType.enableInternal") {
          return
        }
      }
      void reload()
    },
    [reload],
  )
  useWailsEvent("setting::changed", handleSettingChanged)

  const activeQuestionType = questionTypes.find((questionType) => questionType.key === selectedKey)
  const editing = questionTypes.find((questionType) => questionType.key === editingKey) ?? null
  const deleting = questionTypes.find((questionType) => questionType.key === deleteKey) ?? null
  const customQuestionTypes = questionTypes.filter((questionType) => !questionType.internal)
  const internalQuestionTypes = questionTypes.filter((questionType) => questionType.internal)
  const hasQuestionTypes = questionTypes.length > 0
  const hasCustomQuestionTypes = customQuestionTypes.length > 0
  const hasInternalQuestionTypes = internalQuestionTypes.length > 0

  // The trigger stays on screen with an empty list: the add entry lives inside the menu it opens, so hiding the
  // trigger would leave a fresh account with no way to create its first question type.
  const openForm = (key: string | null) => {
    setEditingKey(key)
    setFormOpen(true)
  }

  const selectQuestionType = (next: unknown) => {
    if (typeof next === "string" && next) {
      select(next)
    }
  }

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <SidebarMenuButton
                  size="lg"
                  className="data-open:bg-sidebar-accent data-open:text-sidebar-accent-foreground"
                />
              }
            >
              {/* The trigger stands for the app, not for the current row, so it always carries the app mark; the
                  per question type icon belongs to the rows it lists. */}
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg">
                <img src={appIcon} alt="" className="size-full" />
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
                <span
                  className={cn(
                    "truncate font-medium",
                    !activeQuestionType && "text-muted-foreground",
                  )}
                >
                  {activeQuestionType?.name ?? labels.empty}
                </span>
                {/* The row keeps one line, so a long description is clipped; the tooltip is where the rest of it
                    reads. A row without a description opens no bubble. */}
                {activeQuestionType?.description ? (
                  <Tooltip>
                    <TooltipTrigger render={<span className="truncate text-xs" />}>
                      {activeQuestionType.description}
                    </TooltipTrigger>
                    <TooltipContent>{activeQuestionType.description}</TooltipContent>
                  </Tooltip>
                ) : null}
              </div>
              <ChevronsUpDownIcon className="ml-auto group-data-[collapsible=icon]:hidden" />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              className="w-fit"
              align="start"
              side={isMobile ? "bottom" : "right"}
              sideOffset={4}
            >
              {hasCustomQuestionTypes ? (
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="text-xs text-muted-foreground">
                    {labels.customQuestionTypes}
                  </DropdownMenuLabel>
                  {/* A radio group rather than plain items: the list is a choice of one, and the control has to say
                      which one is in effect without a separate tick that can drift from the store. */}
                  <DropdownMenuRadioGroup value={selectedKey ?? ""} onValueChange={selectQuestionType}>
                    {customQuestionTypes.map((questionType) => (
                      <DropdownMenuRadioItem
                        key={questionType.key}
                        value={questionType.key}
                        // pr-8 is the slot the radio indicator sits in; p-2 would take it back and the tick would
                        // land on top of the keycap.
                        className="gap-2 p-2 pr-8"
                      >
                        <QuestionTypeIcon icon={questionType.icon} className="size-5" />
                        <span className="flex-1 truncate">{questionType.name}</span>
                        {questionType.shortcut ? <Kbd>{questionType.shortcut}</Kbd> : null}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuGroup>
              ) : null}
              {hasCustomQuestionTypes && hasInternalQuestionTypes ? <DropdownMenuSeparator /> : null}
              {hasInternalQuestionTypes ? (
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="text-xs text-muted-foreground">
                    {labels.internalQuestionTypes}
                  </DropdownMenuLabel>
                  <DropdownMenuRadioGroup value={selectedKey ?? ""} onValueChange={selectQuestionType}>
                    {internalQuestionTypes.map((questionType) => (
                      <DropdownMenuRadioItem
                        key={questionType.key}
                        value={questionType.key}
                        className="gap-2 p-2 pr-8"
                      >
                        <QuestionTypeIcon icon={questionType.icon} className="size-5" />
                        <span className="flex-1 truncate">{questionType.name}</span>
                        {questionType.shortcut ? <Kbd>{questionType.shortcut}</Kbd> : null}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuGroup>
              ) : null}
              {hasQuestionTypes ? <DropdownMenuSeparator /> : null}
              <DropdownMenuGroup>
                <DropdownMenuItem className="gap-2 p-2" onClick={() => openForm(null)}>
                  <div className="flex size-5 items-center justify-center rounded-md border bg-transparent">
                    <PlusIcon className="size-3" />
                  </div>
                  <div className="font-medium text-muted-foreground">{labels.addQuestionType}</div>
                </DropdownMenuItem>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger disabled={!hasCustomQuestionTypes}>
                    <PencilIcon />
                    {labels.update}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    {customQuestionTypes.map((questionType) => (
                      <DropdownMenuItem
                        key={questionType.key}
                        className="gap-2"
                        onClick={() => openForm(questionType.key)}
                      >
                        <QuestionTypeIcon icon={questionType.icon} className="size-4" />
                        <span>{questionType.name}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                {/* The submenu trigger has no destructive variant of its own, so the tone is carried by the
                    attribute the component already keys on plus the text colour it does not. */}
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger
                    disabled={!hasCustomQuestionTypes}
                    data-variant="destructive"
                    className="text-destructive"
                  >
                    <Trash2Icon />
                    {labels.delete}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    {customQuestionTypes.map((questionType) => (
                      <DropdownMenuItem
                        key={questionType.key}
                        variant="destructive"
                        className="gap-2"
                        onClick={() => setDeleteKey(questionType.key)}
                      >
                        <QuestionTypeIcon icon={questionType.icon} className="size-4" />
                        <span>{questionType.name}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>
      <QuestionTypeFormDialog open={formOpen} onOpenChange={setFormOpen} editing={editing} />
      <QuestionTypeDeleteDialog
        questionType={deleting}
        open={deleteKey !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteKey(null)
          }
        }}
      />
    </>
  )
}
