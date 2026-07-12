import * as ToastPrimitive from '@radix-ui/react-toast'
import {
  IconAlertCircle,
  IconCircleCheck,
  IconInfoCircle,
  IconX,
} from '@tabler/icons-react'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { cn } from '@/lib/utils'

type ToastType = 'success' | 'error' | 'info'

interface ToastItem {
  id: string
  type: ToastType
  message: string
}

interface ToastCtx {
  toast: (message: string, type?: ToastType) => void
}

const ToastContext = createContext<ToastCtx>({ toast: () => {} })

export function useToast() {
  return useContext(ToastContext)
}

type ToastListener = (message: string, type: ToastType) => void

const listeners = new Set<ToastListener>()

/**
 * Module-level emitter so non-component code (query cache, API client)
 * can raise toasts. The mounted ToastProvider subscribes to it.
 */
export const toastBus = {
  emit(message: string, type: ToastType = 'info') {
    listeners.forEach((listener) => listener(message, type))
  },
  subscribe(listener: ToastListener) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}

const icons: Record<ToastType, ReactNode> = {
  success: <IconCircleCheck size={18} className="shrink-0 text-success" />,
  error: <IconAlertCircle size={18} className="shrink-0 text-danger" />,
  info: <IconInfoCircle size={18} className="shrink-0 text-info" />,
}

const MAX_VISIBLE = 3

export function ToastProvider({ children }: { children: ReactNode }) {
  // Full FIFO queue; only the first MAX_VISIBLE render. When a visible toast
  // dismisses or expires, the next queued one is promoted with a fresh timer.
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const toast = useCallback((message: string, type: ToastType = 'info') => {
    const id = crypto.randomUUID()
    setToasts((prev) => [...prev, { id, type, message }])
  }, [])

  useEffect(() => toastBus.subscribe(toast), [toast])

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  return (
    <ToastContext.Provider value={{ toast }}>
      <ToastPrimitive.Provider swipeDirection="right" duration={4000}>
        {children}
        {toasts.slice(0, MAX_VISIBLE).map((t) => (
          <ToastPrimitive.Root
            key={t.id}
            onOpenChange={(open) => {
              if (!open) dismiss(t.id)
            }}
            className={cn(
              'pointer-events-auto flex items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3 shadow-modal',
              'data-[state=open]:animate-slide-up',
              'data-[swipe=move]:translate-x-[var(--radix-toast-swipe-move-x)]',
              'data-[swipe=cancel]:translate-x-0 data-[swipe=cancel]:transition-transform data-[swipe=cancel]:duration-150',
              'data-[swipe=end]:translate-x-full data-[swipe=end]:opacity-0 data-[swipe=end]:transition-all data-[swipe=end]:duration-150'
            )}
          >
            {icons[t.type]}
            <ToastPrimitive.Description className="flex-1 text-base text-fg-primary">
              {t.message}
            </ToastPrimitive.Description>
            <ToastPrimitive.Close asChild>
              <button
                type="button"
                aria-label="Dismiss"
                className={cn(
                  'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-pill',
                  'text-fg-tertiary transition-colors duration-100 hover:bg-surface-raised hover:text-fg-primary',
                  'focus-visible:outline-none focus-visible:shadow-focus'
                )}
              >
                <IconX size={14} />
              </button>
            </ToastPrimitive.Close>
          </ToastPrimitive.Root>
        ))}
        <ToastPrimitive.Viewport className="fixed bottom-0 right-0 z-50 flex w-full max-w-[380px] flex-col gap-2 p-6 outline-none" />
      </ToastPrimitive.Provider>
    </ToastContext.Provider>
  )
}
