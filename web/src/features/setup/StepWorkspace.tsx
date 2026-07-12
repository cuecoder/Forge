import { useState } from 'react'
import { Controller, useFormContext } from 'react-hook-form'
import { Input } from '@/ui/components/Input'
import { slugify, type SetupFormValues } from './setupForm'

/** Step 2 — workspace name plus a URL slug auto-derived from it. */
export function StepWorkspace() {
  const {
    control,
    getValues,
    setValue,
    formState: { errors },
  } = useFormContext<SetupFormValues>()

  // The slug tracks the name until the user edits it by hand; clearing the
  // slug hands control back to auto-generation. Survives step remounts.
  const [slugEdited, setSlugEdited] = useState(() => {
    const { tenantName, tenantSlug } = getValues()
    return tenantSlug !== '' && tenantSlug !== slugify(tenantName)
  })

  return (
    <div className="flex flex-col gap-4">
      <Controller
        name="tenantName"
        control={control}
        render={({ field }) => (
          <Input
            label="Workspace name"
            id="setup-tenant-name"
            placeholder="Acme Inc"
            autoComplete="organization"
            error={errors.tenantName?.message}
            value={field.value}
            onChange={(event) => {
              field.onChange(event)
              if (!slugEdited) {
                setValue('tenantSlug', slugify(event.target.value), {
                  shouldDirty: true,
                  shouldValidate: Boolean(errors.tenantSlug),
                })
              }
            }}
            onBlur={field.onBlur}
          />
        )}
      />
      <div className="flex flex-col gap-1.5">
        <Controller
          name="tenantSlug"
          control={control}
          render={({ field }) => (
            <Input
              label="Workspace URL"
              id="setup-tenant-slug"
              placeholder="acme-inc"
              autoComplete="off"
              spellCheck={false}
              error={errors.tenantSlug?.message}
              value={field.value}
              onChange={(event) => {
                setSlugEdited(event.target.value !== '')
                field.onChange(event)
              }}
              onBlur={field.onBlur}
            />
          )}
        />
        <p className="text-xs text-fg-tertiary">
          Lowercase letters, numbers, and hyphens. Identifies this workspace in URLs.
        </p>
      </div>
    </div>
  )
}
