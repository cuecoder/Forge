import { useNavigate } from 'react-router-dom'
import { IconError404, IconArrowLeft } from '@tabler/icons-react'

export function NotFoundPage() {
  const navigate = useNavigate()
  return (
    <div className="flex h-full w-full items-center justify-center bg-white">
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F5F5F5]">
          <IconError404 size={32} className="text-[#9CA3AF]" />
        </div>
        <div className="flex flex-col gap-1">
          <p className="text-[15px] font-semibold text-[#1A1A1A]">Page not found</p>
          <p className="text-sm text-[#6B7280]">This page doesn't exist or was moved.</p>
        </div>
        <button
          onClick={() => navigate(-1)}
          className="mt-1 flex items-center gap-1.5 text-sm font-medium text-[#F59E0B] hover:underline"
        >
          <IconArrowLeft size={14} />
          Go back
        </button>
      </div>
    </div>
  )
}
