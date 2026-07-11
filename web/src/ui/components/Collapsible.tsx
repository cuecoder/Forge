import * as CollapsiblePrimitive from '@radix-ui/react-collapsible'
import { IconChevronDown } from '@tabler/icons-react'
import {
  forwardRef,
  type ComponentPropsWithoutRef,
  type ElementRef,
} from 'react'
import { cn } from '@/lib/utils'

export const Collapsible = CollapsiblePrimitive.Root

export const CollapsibleTrigger = forwardRef<
  ElementRef<typeof CollapsiblePrimitive.Trigger>,
  ComponentPropsWithoutRef<typeof CollapsiblePrimitive.Trigger>
>(({ className, children, ...props }, ref) => (
  <CollapsiblePrimitive.Trigger
    ref={ref}
    className={cn(
      'group flex w-full items-center justify-between gap-2 rounded-md',
      'text-base font-medium text-fg-primary transition-colors duration-100',
      'focus-visible:outline-none focus-visible:shadow-focus',
      'disabled:pointer-events-none disabled:opacity-50',
      className
    )}
    {...props}
  >
    {children}
    <IconChevronDown
      size={16}
      className="shrink-0 text-fg-tertiary transition-transform duration-150 group-data-[state=open]:rotate-180"
    />
  </CollapsiblePrimitive.Trigger>
))
CollapsibleTrigger.displayName = 'CollapsibleTrigger'

export const CollapsibleContent = forwardRef<
  ElementRef<typeof CollapsiblePrimitive.Content>,
  ComponentPropsWithoutRef<typeof CollapsiblePrimitive.Content>
>(({ className, ...props }, ref) => (
  <CollapsiblePrimitive.Content
    ref={ref}
    className={cn('overflow-hidden', className)}
    {...props}
  />
))
CollapsibleContent.displayName = 'CollapsibleContent'
