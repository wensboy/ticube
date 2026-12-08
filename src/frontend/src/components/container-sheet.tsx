'use client'

import { Dialog as SheetPrimitive } from '@base-ui/react/dialog'
import * as React from 'react'
import { cn } from '@/lib/utils'

/**
 * ContainerSheet is a sheet that opens inside an element instead of over the window.
 *
 * The registry sheet is written for the whole viewport: a fixed overlay and a fixed panel sliding in from an edge. That
 * is right for a dialog and wrong for a note attached to one block of a page - it covers the block, dims everything
 * around it, and has nothing to do with the box it describes.
 *
 * Here the portal is given a container, the panel is absolutely positioned in it, and the backdrop is transparent: the
 * sheet becomes a drawer of that box. The parts keep the sheet's names so the two read the same way at the call site;
 * the registry component is untouched.
 */
function ContainerSheet({ ...props }: SheetPrimitive.Root.Props) {
  return <SheetPrimitive.Root data-slot="container-sheet" {...props} />
}

function ContainerSheetTrigger({ ...props }: SheetPrimitive.Trigger.Props) {
  return <SheetPrimitive.Trigger data-slot="container-sheet-trigger" {...props} />
}

function ContainerSheetClose({ ...props }: SheetPrimitive.Close.Props) {
  return <SheetPrimitive.Close data-slot="container-sheet-close" {...props} />
}

/**
 * ContainerSheetContent draws the drawer inside `container`.
 *
 * `side="top"` slides down from the top edge of that element, which is the placement a note above an editor wants: it
 * takes the space it needs at the top of the block and leaves the editor below it alone.
 */
function ContainerSheetContent({
  className,
  children,
  container,
  side = 'top',
  ...props
}: SheetPrimitive.Popup.Props & {
  /** container is the element the drawer belongs to. It must be positioned (relative or absolute). */
  container: HTMLElement | null
  side?: 'top' | 'bottom'
}) {
  if (!container) {
    return null
  }

  return (
    <SheetPrimitive.Portal container={container}>
      <SheetPrimitive.Backdrop
        data-slot="container-sheet-overlay"
        // Transparent on purpose: the drawer is part of the block, and dimming the block behind it would say the
        // opposite. The backdrop stays for the dismiss-on-press-outside behaviour.
        className="absolute inset-0 z-10 bg-transparent"
      />
      <SheetPrimitive.Popup
        data-slot="container-sheet-content"
        data-side={side}
        className={cn(
          'absolute inset-x-0 z-20 flex flex-col gap-2 border-border bg-popover text-sm text-popover-foreground shadow-sm transition duration-150 ease-out',
          'data-starting-style:opacity-0 data-ending-style:opacity-0',
          side === 'top'
            ? 'top-0 rounded-t-md border-b data-starting-style:-translate-y-2 data-ending-style:-translate-y-2'
            : 'bottom-0 rounded-b-md border-t data-starting-style:translate-y-2 data-ending-style:translate-y-2',
          className,
        )}
        {...props}
      >
        {children}
      </SheetPrimitive.Popup>
    </SheetPrimitive.Portal>
  )
}

function ContainerSheetHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="container-sheet-header"
      className={cn('flex flex-col gap-0.5 px-3 pt-2', className)}
      {...props}
    />
  )
}

function ContainerSheetTitle({ className, ...props }: SheetPrimitive.Title.Props) {
  return (
    <SheetPrimitive.Title
      data-slot="container-sheet-title"
      className={cn('text-xs font-medium text-muted-foreground', className)}
      {...props}
    />
  )
}

function ContainerSheetBody({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="container-sheet-body"
      className={cn('min-h-0 flex-1 overflow-y-auto px-3 pb-2', className)}
      {...props}
    />
  )
}

export {
  ContainerSheet,
  ContainerSheetBody,
  ContainerSheetClose,
  ContainerSheetContent,
  ContainerSheetHeader,
  ContainerSheetTitle,
  ContainerSheetTrigger,
}
