import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  FormProvider,
  useForm,
  type FieldErrors,
  type FieldPath,
} from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { settingsApi, setupApi } from '@/api/endpoints'
import { normalizeError, type ApiError } from '@/api/errors'
import { tokenStore } from '@/api/tokenStore'
import { Button } from '@/ui/components/Button'
import { useToast } from '@/ui/components/Toast'
import { SetupSteps } from '@/features/setup/SetupSteps'
import { StepAccount } from '@/features/setup/StepAccount'
import { StepWorkspace } from '@/features/setup/StepWorkspace'
import { StepProvider } from '@/features/setup/StepProvider'
import {
  setupFormDefaults,
  setupFormSchema,
  stepFields,
  toSetupRequest,
  type SetupFormValues,
} from '@/features/setup/setupForm'

const stepLabels = ['Account', 'Workspace', 'Provider']

export function SetupWizardPage() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const [step, setStep] = useState(0)
  // Workspace exists but the provider key failed to save: creation can't be
  // retried (it would 403), so offer a plain path into the app instead.
  const [llmSaveFailed, setLlmSaveFailed] = useState(false)

  const form = useForm<SetupFormValues>({
    resolver: zodResolver(setupFormSchema),
    defaultValues: setupFormDefaults,
    mode: 'onTouched',
  })
  const {
    clearErrors,
    handleSubmit,
    setError,
    trigger,
    formState: { errors, isSubmitting },
  } = form

  const isLastStep = step === stepFields.length - 1

  /** Map server field errors onto inputs; returns whether any field matched. */
  const applyServerFieldErrors = (error: ApiError): boolean => {
    if (!error.details) return false
    const allFields = new Set<string>(stepFields.flat())
    const matched: string[] = []
    for (const [field, messages] of Object.entries(error.details)) {
      const message = messages[0]
      if (message && allFields.has(field)) {
        setError(field as FieldPath<SetupFormValues>, { type: 'server', message })
        matched.push(field)
      }
    }
    if (matched.length === 0) return false
    const target = stepFields.findIndex((fields) =>
      fields.some((field) => matched.includes(field))
    )
    if (target !== -1) setStep(target)
    return true
  }

  const onSubmit = async (values: SetupFormValues) => {
    let accessToken: string
    try {
      const response = await setupApi.create(toSetupRequest(values))
      accessToken = response.accessToken
    } catch (error) {
      const apiError = normalizeError(error)
      if (apiError.code === 'SETUP_ALREADY_COMPLETE' || apiError.statusCode === 403) {
        toast('This instance is already set up — sign in instead', 'info')
        navigate('/login', { replace: true })
        return
      }
      if (!applyServerFieldErrors(apiError)) {
        setError('root', { type: 'server', message: apiError.message })
      }
      return
    }

    // Setup returns tokens directly; requests below are authenticated.
    tokenStore.set(accessToken)

    if (values.provider !== 'skip') {
      try {
        await settingsApi.updateLlm({
          providers: [
            { provider: values.provider, apiKey: values.apiKey, enabled: true },
          ],
        })
      } catch {
        setLlmSaveFailed(true)
        return
      }
    }

    // Hard reload so AuthProvider reboots cleanly from the refresh cookie.
    window.location.assign('/dashboard')
  }

  /** Full-form validation failed on submit: jump to the earliest broken step. */
  const onInvalid = (formErrors: FieldErrors<SetupFormValues>) => {
    const target = stepFields.findIndex((fields) =>
      fields.some((field) => field in formErrors)
    )
    if (target !== -1 && target !== step) setStep(target)
  }

  const handleNext = async () => {
    const valid = await trigger(stepFields[step])
    if (!valid) return
    clearErrors('root')
    setStep((current) => Math.min(current + 1, stepFields.length - 1))
  }

  const handleBack = () => {
    clearErrors('root')
    setStep((current) => Math.max(current - 1, 0))
  }

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (isLastStep) {
      void handleSubmit(onSubmit, onInvalid)(event)
    } else {
      event.preventDefault()
      void handleNext()
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-fg-primary">Set up your workspace</h1>
        <p className="mt-1 text-sm text-fg-secondary">
          First run — create the admin account and workspace for this instance.
        </p>
      </div>

      <SetupSteps steps={stepLabels} current={step} />

      {llmSaveFailed ? (
        <div className="flex flex-col gap-4">
          <div role="alert" className="rounded-md bg-warning-bg p-3 text-sm text-warning">
            Your workspace was created, but the provider key could not be saved. You can
            add it any time in settings.
          </div>
          <Button
            type="button"
            variant="brand"
            className="w-full"
            onClick={() => window.location.assign('/dashboard')}
          >
            Go to dashboard
          </Button>
        </div>
      ) : (
        <FormProvider {...form}>
          <form className="flex flex-col gap-5" onSubmit={handleFormSubmit} noValidate>
            {errors.root?.message && (
              <div role="alert" className="rounded-md bg-danger-bg p-3 text-sm text-danger">
                {errors.root.message}
              </div>
            )}

            {step === 0 && <StepAccount />}
            {step === 1 && <StepWorkspace />}
            {step === 2 && <StepProvider />}

            <div className="flex items-center justify-between gap-3 pt-1">
              <div>
                {step > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={handleBack}
                    disabled={isSubmitting}
                  >
                    Back
                  </Button>
                )}
              </div>
              {isLastStep ? (
                <Button type="submit" variant="brand" loading={isSubmitting}>
                  Create workspace
                </Button>
              ) : (
                <Button type="submit" variant="primary">
                  Continue
                </Button>
              )}
            </div>
          </form>
        </FormProvider>
      )}
    </div>
  )
}
