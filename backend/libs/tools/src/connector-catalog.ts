import type { ConnectorTemplate } from '@forge/contracts';

/**
 * Pre-built connector templates shipped with Forge. Instantiating a template
 * creates a normal tool row in the tenant database with the user's secrets
 * stored encrypted alongside it.
 */
export const CONNECTOR_TEMPLATES: readonly ConnectorTemplate[] = [
  {
    slug: 'generic-rest',
    name: 'Generic REST',
    description:
      'Blank canvas for any REST endpoint — set the method, URL, inputs, and response mapping yourself.',
    category: 'general',
    icon: 'api',
    tool: {
      name: 'generic_rest',
      displayName: 'Generic REST call',
      description:
        'Calls a REST endpoint using the configured request template.',
      method: 'GET',
      urlTemplate: 'https://api.example.com/items/{id}',
      headers: [],
      queryParams: [],
      bodyTemplate: null,
      auth: { type: 'none' },
      inputFields: [
        {
          name: 'id',
          type: 'string',
          description: 'Identifier of the resource to fetch.',
          required: true,
        },
      ],
      responseMapping: null,
      timeoutMs: 10000,
      connectorSlug: 'generic-rest',
      enabled: true,
    },
    requiredSecrets: [],
  },
  {
    slug: 'github-search-issues',
    name: 'GitHub: Search Issues',
    description: 'Search issues and pull requests across GitHub.',
    category: 'developer',
    icon: 'brand-github',
    tool: {
      name: 'github_search_issues',
      displayName: 'GitHub issue search',
      description:
        'Searches GitHub issues and pull requests matching a search query.',
      method: 'GET',
      urlTemplate: 'https://api.github.com/search/issues',
      headers: [
        { name: 'Accept', value: 'application/vnd.github+json' },
        { name: 'X-GitHub-Api-Version', value: '2022-11-28' },
      ],
      queryParams: [{ name: 'q', value: '{query}' }],
      bodyTemplate: null,
      auth: { type: 'bearer' },
      inputFields: [
        {
          name: 'query',
          type: 'string',
          description:
            'GitHub issue search query, e.g. "repo:owner/name is:open label:bug".',
          required: true,
        },
      ],
      responseMapping: '$.items',
      timeoutMs: 10000,
      connectorSlug: 'github-search-issues',
      enabled: true,
    },
    requiredSecrets: [
      {
        key: 'token',
        label: 'GitHub personal access token',
        help: 'Token with read access to the repositories you want to search.',
      },
    ],
  },
  {
    slug: 'slack-post-message',
    name: 'Slack: Post Message',
    description: 'Post a message to a Slack channel via an incoming webhook.',
    category: 'communication',
    icon: 'brand-slack',
    tool: {
      name: 'slack_post_message',
      displayName: 'Slack message',
      description: 'Posts a text message to the configured Slack channel.',
      method: 'POST',
      // The webhook URL is itself the credential; renderSecrets substitutes
      // it into the URL template at execute time.
      urlTemplate: '{{secret:webhook_url}}',
      headers: [],
      queryParams: [],
      bodyTemplate: '{"text": "{text}"}',
      auth: { type: 'none' },
      inputFields: [
        {
          name: 'text',
          type: 'string',
          description: 'Message text to post to the Slack channel.',
          required: true,
        },
      ],
      responseMapping: null,
      timeoutMs: 10000,
      connectorSlug: 'slack-post-message',
      enabled: true,
    },
    requiredSecrets: [
      {
        key: 'webhook_url',
        label: 'Slack incoming webhook URL',
        help: 'Create an incoming webhook in your Slack workspace and paste its URL.',
      },
    ],
  },
  {
    slug: 'openweather-current',
    name: 'OpenWeather: Current Weather',
    description: 'Look up the current weather for a city.',
    category: 'data',
    icon: 'cloud',
    tool: {
      name: 'openweather_current',
      displayName: 'Current weather',
      description: 'Fetches the current weather conditions for a city.',
      method: 'GET',
      urlTemplate: 'https://api.openweathermap.org/data/2.5/weather',
      headers: [],
      queryParams: [
        { name: 'q', value: '{city}' },
        { name: 'units', value: 'metric' },
      ],
      bodyTemplate: null,
      auth: { type: 'api_key', in: 'query', name: 'appid' },
      inputFields: [
        {
          name: 'city',
          type: 'string',
          description: 'City name, e.g. "London" or "London,GB".',
          required: true,
        },
      ],
      responseMapping: null,
      timeoutMs: 10000,
      connectorSlug: 'openweather-current',
      enabled: true,
    },
    requiredSecrets: [
      {
        key: 'api_key',
        label: 'OpenWeather API key',
        help: 'API key from your OpenWeather account.',
      },
    ],
  },
  {
    slug: 'jsonplaceholder-todos',
    name: 'JSONPlaceholder: Todos',
    description:
      'Fetch a sample todo from JSONPlaceholder — works without credentials, handy for demos and testing.',
    category: 'demo',
    icon: 'checklist',
    tool: {
      name: 'jsonplaceholder_todos',
      displayName: 'JSONPlaceholder todo lookup',
      description: 'Fetches a sample todo item by id from JSONPlaceholder.',
      method: 'GET',
      urlTemplate: 'https://jsonplaceholder.typicode.com/todos/{id}',
      headers: [],
      queryParams: [],
      bodyTemplate: null,
      auth: { type: 'none' },
      inputFields: [
        {
          name: 'id',
          type: 'number',
          description: 'Todo id between 1 and 200.',
          required: true,
        },
      ],
      responseMapping: null,
      timeoutMs: 10000,
      connectorSlug: 'jsonplaceholder-todos',
      enabled: true,
    },
    requiredSecrets: [],
  },
];

export function findConnectorTemplate(
  slug: string,
): ConnectorTemplate | undefined {
  return CONNECTOR_TEMPLATES.find((template) => template.slug === slug);
}
