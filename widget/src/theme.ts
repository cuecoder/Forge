import type { PublicWidgetConfigResponse } from '@forge/contracts';
import type { WidgetEnv } from './env';

export type WidgetPosition = 'bottom-right' | 'bottom-left';

export interface ResolvedTheme {
  accent: string;
  position: WidgetPosition;
  title: string;
  welcomeMessage: string | null;
  inputPlaceholder: string;
}

/**
 * Config precedence: data-attribute > server config > defaults.
 */
export function mergeTheme(
  server: PublicWidgetConfigResponse | null,
  attrs: WidgetEnv,
): ResolvedTheme {
  const position: WidgetPosition =
    attrs.position === 'bottom-left' || attrs.position === 'bottom-right'
      ? attrs.position
      : server?.position ?? 'bottom-right';

  return {
    accent: attrs.accent || server?.primaryColor || '#6366F1',
    position,
    title: attrs.title || server?.title || server?.agentName || 'Chat',
    welcomeMessage: server?.welcomeMessage ?? null,
    inputPlaceholder: server?.inputPlaceholder || 'Type a message…',
  };
}

/** Applies the resolved theme as CSS custom properties on the shadow host. */
export function applyTheme(host: HTMLElement, theme: ResolvedTheme): void {
  host.style.setProperty('--fw-accent', theme.accent);
  host.style.setProperty('--fw-position', theme.position);
}
