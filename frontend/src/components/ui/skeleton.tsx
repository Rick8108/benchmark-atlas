import * as React from 'react'
import { cn } from '@/lib/utils'

function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      className={cn(
        'animate-pulse rounded-xl bg-foreground/[0.07] [background-image:linear-gradient(110deg,transparent_20%,rgba(255,255,255,0.22)_45%,transparent_70%)] [background-size:200%_100%]',
        className,
      )}
      {...props}
    />
  )
}

export { Skeleton }
