import {
  IconApi,
  IconBrandAsana,
  IconBrandDiscord,
  IconBrandGithub,
  IconBrandGoogle,
  IconBrandNotion,
  IconBrandSlack,
  IconBrandStripe,
  IconBrandTeams,
  IconBrandTrello,
  IconBrandZapier,
  IconCalendar,
  IconChartBar,
  IconCloud,
  IconCurrencyDollar,
  IconDatabase,
  IconFileText,
  IconMail,
  IconMessage,
  IconPlug,
  IconSearch,
  IconSend,
  IconShoppingCart,
  IconTicket,
  IconUsers,
  IconWebhook,
  IconWorld,
} from '@tabler/icons-react'

const ICONS: Record<string, typeof IconPlug> = {
  api: IconApi,
  'brand-asana': IconBrandAsana,
  'brand-discord': IconBrandDiscord,
  'brand-github': IconBrandGithub,
  'brand-google': IconBrandGoogle,
  'brand-notion': IconBrandNotion,
  'brand-slack': IconBrandSlack,
  'brand-stripe': IconBrandStripe,
  'brand-teams': IconBrandTeams,
  'brand-trello': IconBrandTrello,
  'brand-zapier': IconBrandZapier,
  calendar: IconCalendar,
  'chart-bar': IconChartBar,
  cloud: IconCloud,
  'currency-dollar': IconCurrencyDollar,
  database: IconDatabase,
  'file-text': IconFileText,
  mail: IconMail,
  message: IconMessage,
  search: IconSearch,
  send: IconSend,
  'shopping-cart': IconShoppingCart,
  ticket: IconTicket,
  users: IconUsers,
  webhook: IconWebhook,
  world: IconWorld,
}

/**
 * Resolve a connector template icon name (kebab, snake or `IconPascalCase`)
 * to a tabler icon component, falling back to a generic plug.
 */
export function connectorIcon(name: string | undefined): typeof IconPlug {
  if (!name) return IconPlug
  const key = name
    .replace(/^Icon/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/_/g, '-')
    .toLowerCase()
  return ICONS[key] ?? IconPlug
}
