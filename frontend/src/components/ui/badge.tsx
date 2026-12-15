import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border border-transparent px-2.5 py-0.5 text-[11px] leading-4 font-medium whitespace-nowrap transition-colors [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground',
        secondary: 'bg-secondary text-secondary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]',
        outline: 'border-border bg-transparent text-foreground',
        soft: 'bg-foreground/[0.055] text-muted-foreground',
        accent: 'bg-accent text-accent-foreground',
        positive: 'bg-positive/12 text-positive',
        warning: 'bg-warning/12 text-warning',
        destructive: 'bg-destructive/12 text-destructive',
        info: 'bg-chart-1/12 text-chart-1',
        ink: 'border-white/15 bg-white/10 text-white backdrop-blur-md',
        'ink-solid': 'bg-white text-neutral-950',
      },
      size: {
        default: 'h-5',
        sm: 'h-[18px] px-2 text-[10px]',
        lg: 'h-6 px-3 text-xs',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

function Badge({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : 'span'
  return <Comp data-slot="badge" className={cn(badgeVariants({ variant, size }), className)} {...props} />
}

export { Badge, badgeVariants }
