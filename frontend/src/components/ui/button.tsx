import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium outline-none transition-all duration-200 ease-out select-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 active:scale-[0.985] [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          'bg-primary text-primary-foreground shadow-[0_12px_24px_-14px_rgba(11,13,18,0.8),inset_0_1px_0_rgba(255,255,255,0.16)] hover:bg-primary/90 dark:shadow-[0_12px_26px_-14px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.4)]',
        secondary:
          'bg-secondary text-secondary-foreground shadow-soft hover:shadow-raised active:shadow-pressed',
        outline:
          'border border-border bg-card/55 text-foreground shadow-soft backdrop-blur-sm hover:bg-card hover:shadow-raised active:shadow-pressed',
        ghost: 'text-muted-foreground hover:bg-foreground/[0.055] hover:text-foreground active:bg-foreground/[0.08]',
        destructive: 'bg-destructive text-destructive-foreground shadow-soft hover:bg-destructive/90',
        link: 'h-auto rounded-md px-0 text-foreground underline-offset-4 hover:underline',
        ink: 'border border-white/15 bg-white/[0.08] text-white backdrop-blur-md hover:bg-white/[0.14]',
        'ink-solid': 'bg-white text-neutral-950 shadow-[0_14px_30px_-14px_rgba(0,0,0,0.6)] hover:bg-white/92',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-8 rounded-[10px] px-3 text-[13px]',
        lg: 'h-12 rounded-2xl px-6 text-[15px]',
        icon: 'size-10 rounded-xl',
        'icon-sm': 'size-8 rounded-[10px]',
        'icon-lg': 'size-12 rounded-2xl',
        pill: 'h-9 rounded-full px-4 text-[13px]',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : 'button'
  return <Comp data-slot="button" className={cn(buttonVariants({ variant, size, className }))} {...props} />
}

export { Button, buttonVariants }
