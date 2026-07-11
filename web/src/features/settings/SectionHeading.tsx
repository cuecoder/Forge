interface SectionHeadingProps {
  title: string
  description: string
}

/** Standard settings page intro: section title plus a one-line description. */
export function SectionHeading({ title, description }: SectionHeadingProps) {
  return (
    <div className="flex flex-col gap-1">
      <h2 className="text-lg font-semibold text-fg-primary">{title}</h2>
      <p className="text-base text-fg-secondary">{description}</p>
    </div>
  )
}
