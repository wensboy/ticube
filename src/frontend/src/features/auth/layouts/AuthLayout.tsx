import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useLogo } from '@/lib/color-mode'
import { useText } from '@/locales'

// AuthLayout stacks two layers: the artwork covers the window, and the form floats above it on the left half inside a
// translucent card so the image stays visible behind the content.
//
// The artwork is sized to the window, not to the content: the scrollbar belongs to the inner column, so the picture
// keeps covering the viewport at any scroll offset. Letting the whole page scroll would size the image to the first
// screenful only, and scrolling past it would leave the content on a bare surface.
export function AuthLayout({ children }: { children: ReactNode }) {
  const text = useText()
  const logo = useLogo()

  return (
    <div className="relative h-svh overflow-hidden">
      <img
        src="/login-bg-light.jpg"
        alt=""
        className="absolute inset-0 size-full object-cover dark:hidden"
      />
      <img
        src="/login-bg-dark.jpg"
        alt=""
        className="absolute inset-0 hidden size-full object-cover dark:block"
      />
      <div className="relative z-10 flex h-full flex-col gap-4 overflow-y-auto p-6 md:p-10">
        <div className="flex justify-center gap-2 md:justify-start">
          <Link to="/" className="flex items-center gap-2 font-medium">
            <img src={logo} alt="" className="size-6" />
            {text.common.app.name}
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center lg:w-1/2">
          {/* A frosted layer: the artwork shows through the translucent surface, while the ring and the
              shadow keep the card outline visible against it. */}
          <div className="w-full max-w-xs rounded-xl bg-background/60 p-6 shadow-lg ring-1 ring-foreground/15 backdrop-blur-md">
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
