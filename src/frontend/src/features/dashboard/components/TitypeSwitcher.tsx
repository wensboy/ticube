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
  FileQuestionMarkIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react"
import { TitypeDeleteDialog } from "@/features/dashboard/components/TitypeDeleteDialog"
import { TitypeFormDialog } from "@/features/dashboard/components/TitypeFormDialog"
import { useTitypeStore } from "@/features/dashboard/stores/useTitypeStore"
import { cn } from "@/lib/utils"
import type { Dictionary } from "@/locales"

export type TitypeSwitcherLabels = Pick<
  Dictionary["dashboard"]["titype"],
  "titypes" | "addTitype" | "update" | "delete" | "empty"
>

// TitypeMark renders the row mark: the stored icon when there is one, otherwise the outline glyph that follows the
// theme. Three lists show the same mark, so it lives in one place.
function TitypeMark({ icon, className }: { icon: string; className?: string }) {
  if (icon) {
    return <img src={icon} alt="" className={cn("shrink-0", className)} />
  }
  return <FileQuestionMarkIcon className={cn("shrink-0 text-muted-foreground", className)} />
}

// TitypeSwitcher picks the question type the practice surface runs on. The rows come from the backend, so the
// component never holds a list of its own: it loads once, then renders mark, name and shortcut per row.
export function TitypeSwitcher({ labels }: { labels: TitypeSwitcherLabels }) {
  const { isMobile } = useSidebar()
  // The app mark follows the colour mode: the two logo files are the same mark drawn for a light and a dark surface.
  const appIcon = useLogo()
  const titypes = useTitypeStore((state) => state.titypes)
  const selectedKey = useTitypeStore((state) => state.selectedKey)
  const select = useTitypeStore((state) => state.select)
  const load = useTitypeStore((state) => state.load)
  const [formOpen, setFormOpen] = React.useState(false)
  const [editingKey, setEditingKey] = React.useState<string | null>(null)
  const [deleteKey, setDeleteKey] = React.useState<string | null>(null)

  React.useEffect(() => {
    void load()
  }, [load])

  const activeTitype = titypes.find((titype) => titype.key === selectedKey)
  const editing = titypes.find((titype) => titype.key === editingKey) ?? null
  const deleting = titypes.find((titype) => titype.key === deleteKey) ?? null
  const hasTitypes = titypes.length > 0

  // The trigger stays on screen with an empty list: the add entry lives inside the menu it opens, so hiding the
  // trigger would leave a fresh account with no way to create its first question type.
  const openForm = (key: string | null) => {
    setEditingKey(key)
    setFormOpen(true)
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
                    !activeTitype && "text-muted-foreground",
                  )}
                >
                  {activeTitype?.name ?? labels.empty}
                </span>
                {/* The row keeps one line, so a long description is clipped; the tooltip is where the rest of it
                    reads. A row without a description opens no bubble. */}
                {activeTitype?.description ? (
                  <Tooltip>
                    <TooltipTrigger render={<span className="truncate text-xs" />}>
                      {activeTitype.description}
                    </TooltipTrigger>
                    <TooltipContent>{activeTitype.description}</TooltipContent>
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
              {hasTitypes ? (
                <>
                  <DropdownMenuGroup>
                    <DropdownMenuLabel className="text-xs text-muted-foreground">
                      {labels.titypes}
                    </DropdownMenuLabel>
                    {/* A radio group rather than plain items: the list is a choice of one, and the control has to say
                        which one is in effect without a separate tick that can drift from the store. */}
                    <DropdownMenuRadioGroup
                      value={selectedKey ?? ''}
                      onValueChange={(next) => {
                        if (typeof next === 'string' && next) {
                          select(next)
                        }
                      }}
                    >
                      {titypes.map((titype) => (
                        <DropdownMenuRadioItem
                          key={titype.key}
                          value={titype.key}
                          // pr-8 is the slot the radio indicator sits in; p-2 would take it back and the tick would
                          // land on top of the keycap.
                          className="gap-2 p-2 pr-8"
                        >
                          <TitypeMark icon={titype.icon} className="size-5" />
                          <span className="flex-1 truncate">{titype.name}</span>
                          {titype.shortcut ? <Kbd>{titype.shortcut}</Kbd> : null}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                </>
              ) : null}
              <DropdownMenuGroup>
                <DropdownMenuItem className="gap-2 p-2" onClick={() => openForm(null)}>
                  <div className="flex size-5 items-center justify-center rounded-md border bg-transparent">
                    <PlusIcon className="size-3" />
                  </div>
                  <div className="font-medium text-muted-foreground">{labels.addTitype}</div>
                </DropdownMenuItem>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger disabled={!hasTitypes}>
                    <PencilIcon />
                    {labels.update}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    {titypes.map((titype) => (
                      <DropdownMenuItem
                        key={titype.key}
                        className="gap-2"
                        onClick={() => openForm(titype.key)}
                      >
                        <TitypeMark icon={titype.icon} className="size-4" />
                        <span>{titype.name}</span>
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
                    disabled={!hasTitypes}
                    data-variant="destructive"
                    className="text-destructive"
                  >
                    <Trash2Icon />
                    {labels.delete}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    {titypes.map((titype) => (
                      <DropdownMenuItem
                        key={titype.key}
                        variant="destructive"
                        className="gap-2"
                        onClick={() => setDeleteKey(titype.key)}
                      >
                        <TitypeMark icon={titype.icon} className="size-4" />
                        <span>{titype.name}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>
      <TitypeFormDialog open={formOpen} onOpenChange={setFormOpen} editing={editing} />
      <TitypeDeleteDialog
        titype={deleting}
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
