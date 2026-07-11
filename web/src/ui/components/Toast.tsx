import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import {
  IconCheck,
  IconAlertCircle,
  IconInfoCircle,
  IconX,
} from '@tabler/icons-react'
import { cn } from '@/lib/utils'

type ToastType = 'success' | 'error' | 'info'

interface Toast {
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

const icons = {
  success: <IconCheck size={16} />,
  error: <IconAlertCircle size={16} />,
  info: <IconInfoCircle size={16} />,
}

const styles = {
  success: 'bg-success-bg text-success border-success/20',
  error: 'bg-danger-bg text-danger border-danger/20',
  info: 'bg-brand-muted text-brand-DEFAULT border-brand/20',
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const toast = useCallback((message: string, type: ToastType = 'info') => {
    const id = crypto.randomUUID()
    setToasts((prev) => [...prev, { id, type, message }])
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4000)
  }, [])

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              'flex items-center gap-2 rounded-lg border px-4 py-3 text-sm font-medium shadow-modal pointer-events-auto animate-slide-up',
              styles[t.type]
            )}
          >
            {icons[t.type]}
            <span>{t.message}</span>
            <button
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="ml-2 opacity-60 hover:opacity-100"
            >
              <IconX size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
