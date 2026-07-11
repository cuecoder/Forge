import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
import type { ButtonHTMLAttributes } from 'react'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 font-medium transition-all duration-100 focus-visible:outline-none focus-visible:shadow-focus disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]',
  {
    variants: {
      variant: {
        primary: 'bg-[#1A1A1A] text-white hover:bg-[#2D2D2D] rounded-pill',
        brand: 'bg-brand text-white hover:bg-brand-hover rounded-pill',
        ghost: 'bg-transparent border border-border-strong text-fg-primary hover:bg-surface-raised rounded-pill',
        danger: 'bg-danger text-white hover:bg-[#B91C1C] rounded-pill',
        link: 'text-brand hover:text-brand-hover underline-offset-4 hover:underline p-0 h-auto',
      },
      size: {
        sm: 'h-7 px-3 text-xs',
        md: 'h-9 px-5 text-base',
        lg: 'h-11 px-6 text-md',
        icon: 'h-9 w-9 p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
)

interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return (
    <button
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
}
