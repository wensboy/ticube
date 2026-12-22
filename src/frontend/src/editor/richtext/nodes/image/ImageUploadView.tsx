import { NodeViewWrapper } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'
import { ImagePlusIcon, XIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { useText } from '@/locales'

/** uploaded is the file being sent, kept so the row can print its name and size while it travels. */
type Uploaded = { name: string; size: number }

/**
 * ImageUploadView is the placeholder a picture starts as: a drop zone first, a progress row while the file is being
 * read, and then the picture itself.
 *
 * The zone is a node rather than a dialog because the answer is written where the picture goes: the placeholder holds
 * the place, shows how far the upload got, and is replaced by the image in the same position.
 *
 * The transfer is simulated - the build has no upload endpoint - but the states, the progress and the cancellation are
 * the ones the real one will have.
 */
export function ImageUploadView({ editor, getPos, deleteNode }: NodeViewProps) {
  const text = useText()
  const messages = text.editor
  const [upload, setUpload] = useState<Uploaded | null>(null)
  const [progress, setProgress] = useState(0)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const stop = () => {
    if (timer.current) {
      clearInterval(timer.current)
      timer.current = null
    }
  }

  const finish = (file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      const pos = getPos()
      if (typeof pos !== 'number') {
        return
      }
      const node = editor.state.doc.nodeAt(pos)
      if (!node) {
        return
      }
      // The placeholder becomes the picture in place: same position, same document, one transaction.
      editor
        .chain()
        .focus()
        .insertContentAt(
          { from: pos, to: pos + node.nodeSize },
          {
            type: 'dynamicImage',
            attrs: {
              src: String(reader.result ?? ''),
              alt: file.name,
              title: null,
              width: 60,
              align: 'center',
            },
          },
        )
        .run()
    }
    reader.readAsDataURL(file)
  }

  const start = (file: File) => {
    setUpload({ name: file.name, size: file.size })
    setProgress(0)
    stop()
    timer.current = setInterval(() => {
      setProgress((current) => {
        const next = current + 8 + Math.random() * 12
        if (next >= 100) {
          stop()
          finish(file)
          return 100
        }
        return next
      })
    }, 140)
  }

  const cancel = () => {
    stop()
    setUpload(null)
    setProgress(0)
  }

  if (upload) {
    return (
      <NodeViewWrapper className="my-2 block" contentEditable={false}>
        <div className="relative flex items-center gap-2 overflow-hidden rounded-md border border-border px-2 py-1.5">
          {/* The fill is the progress: the row itself is the bar, which avoids a second bar under the text. */}
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 bg-primary/20 transition-[width] duration-150"
            style={{ width: `${Math.min(progress, 100)}%` }}
          />
          <span className="relative flex size-6 shrink-0 items-center justify-center rounded-full border border-border">
            <ImagePlusIcon className="size-3.5" />
          </span>
          <span className="relative flex min-w-0 flex-1 flex-col">
            <span className="truncate text-xs">{upload.name}</span>
            <span className="text-[0.7rem] text-muted-foreground tabular-nums">
              {formatSize(upload.size)}
            </span>
          </span>
          <span className="relative text-xs text-muted-foreground tabular-nums">
            {Math.round(Math.min(progress, 100))}%
          </span>
          <button
            type="button"
            aria-label={messages.imageUploadCancel}
            className="relative text-muted-foreground hover:text-foreground"
            onMouseDown={(event) => event.preventDefault()}
            onClick={cancel}
          >
            <XIcon className="size-3.5" />
          </button>
        </div>
      </NodeViewWrapper>
    )
  }

  return (
    <NodeViewWrapper className="my-2 block" contentEditable={false}>
      <div
        className={cn(
          'relative flex flex-col items-center justify-center gap-1 rounded-md border border-dashed border-border px-3 py-6 text-center',
          'hover:bg-accent/40',
        )}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault()
          const file = event.dataTransfer.files[0]
          if (file) {
            start(file)
          }
        }}
      >
        <button
          type="button"
          aria-label={messages.removeImage}
          className="absolute top-2 right-2 inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => deleteNode()}
        >
          <XIcon className="size-3.5" />
        </button>
        <button
          type="button"
          className="flex flex-col items-center gap-1"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => inputRef.current?.click()}
        >
          <span className="flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <ImagePlusIcon className="size-4" />
          </span>
          <span className="text-xs underline">{messages.imageUploadAction}</span>
          <span className="text-[0.7rem] text-muted-foreground">{messages.imageUploadHint}</span>
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) {
              start(file)
            }
          }}
        />
      </div>
    </NodeViewWrapper>
  )
}

// formatSize prints bytes the way the upload row reads: one unit, one decimal at most.
function formatSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(2)} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}
