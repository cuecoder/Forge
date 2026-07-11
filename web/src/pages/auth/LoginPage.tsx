import { useState } from 'react'
import { Link, useLocation, useNavigate, type Location } from 'react-router-dom'
import { IconBrandGoogle, IconEye, IconEyeOff } from '@tabler/icons-react'
import { normalizeError } from '@/api/errors'
import { useAuth } from '@/auth/useAuth'
import { useToast } from '@/ui/components/Toast'

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login } = useAuth()
  const { toast } = useToast()
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [form, setForm] = useState({ email: '', password: '', remember: false })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setSubmitting(true)
    try {
      await login(form.email, form.password)
      const from = (location.state as { from?: Location } | null)?.from
      navigate(from?.pathname ?? '/dashboard', { replace: true })
    } catch (error) {
      toast(normalizeError(error).message, 'error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="w-full">
      <h2 className="text-[24px] font-bold text-[#1A1A1A] mb-1">Sign in</h2>
      <p className="text-[14px] text-[#6B7280] mb-8">
        Or{' '}
        <Link to="/register" className="font-medium text-[#1A1A1A] underline underline-offset-2 hover:text-[#F59E0B]">
          create a new account
        </Link>
      </p>

      <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className="text-[13px] font-medium text-[#374151]">Email address</label>
          <input
            id="email"
            type="email"
            required
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            placeholder="Enter your email"
            className="h-9 w-full rounded-md border border-[#D1D5DB] bg-white px-3 text-[13px] text-[#1A1A1A] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#1A1A1A] focus:ring-1 focus:ring-[#1A1A1A] transition-colors"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="password" className="text-[13px] font-medium text-[#374151]">Password</label>
            <Link to="/forgot-password" className="text-[12px] font-medium text-[#6B7280] hover:text-[#1A1A1A]">
              Forgot your password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              required
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              placeholder="Enter your password"
              className="h-9 w-full rounded-md border border-[#D1D5DB] bg-white px-3 pr-10 text-[13px] text-[#1A1A1A] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#1A1A1A] focus:ring-1 focus:ring-[#1A1A1A] transition-colors"
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#6B7280]"
            >
              {showPassword ? <IconEyeOff size={15} /> : <IconEye size={15} />}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            id="remember"
            type="checkbox"
            checked={form.remember}
            onChange={(e) => setForm((f) => ({ ...f, remember: e.target.checked }))}
            className="h-3.5 w-3.5 rounded border-[#D1D5DB] accent-[#1A1A1A] cursor-pointer"
          />
          <label htmlFor="remember" className="text-[13px] text-[#6B7280] cursor-pointer">Remember me</label>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full h-9 rounded-md bg-[#1A1A1A] text-[13px] font-medium text-white hover:bg-[#333] transition-colors mt-1 disabled:opacity-50"
        >
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>

      <div className="my-6 flex items-center gap-3">
        <div className="flex-1 h-px bg-[#E5E7EB]" />
        <span className="text-[12px] text-[#9CA3AF]">Or continue with</span>
        <div className="flex-1 h-px bg-[#E5E7EB]" />
      </div>

      <button
        onClick={() => navigate('/agents')}
        className="w-full h-9 flex items-center justify-center gap-2 rounded-md border border-[#D1D5DB] bg-white text-[13px] font-medium text-[#374151] hover:bg-[#F9FAFB] transition-colors"
      >
        <IconBrandGoogle size={15} />
        Continue with Google
      </button>
    </div>
  )
}
