/**
 * Resolves the widget's boot configuration from the embedding script tag.
 *
 * Embed contract:
 *
 *     <script src="https://host/widget.js"
 *             data-agent-token="pub_..."
 *             data-position="bottom-right|bottom-left"
 *             data-accent="#6366F1"
 *             data-title="Support"
 *             defer></script>
 *
 * The API base is the origin of the script's own `src` URL, so the widget
 * always talks to the host that served it. The dev harness (index.html) can
 * inject `window.__forgeWidgetConfig` instead, since module scripts have no
 * `document.currentScript`.
 */

export interface WidgetEnv {
  token: string;
  apiBase: string;
  position: string | null;
  accent: string | null;
  title: string | null;
}

interface DevWidgetConfig {
  token?: string;
  apiBase?: string;
  position?: string;
  accent?: string;
  title?: string;
}

declare global {
  interface Window {
    __forgeWidgetConfig?: DevWidgetConfig;
  }
}

export function resolveEnv(): WidgetEnv | null {
  try {
    const current = document.currentScript;
    const script =
      (current instanceof HTMLScriptElement ? current : null) ??
      document.querySelector<HTMLScriptElement>('script[data-agent-token]');
    const dev = window.__forgeWidgetConfig;

    const token = script?.dataset.agentToken || dev?.token;
    if (!token) return null;

    let apiBase = location.origin;
    if (script?.src) {
      try {
        apiBase = new URL(script.src, location.href).origin;
      } catch {
        // Malformed src — keep the location fallback.
      }
    }
    if (dev?.apiBase) apiBase = dev.apiBase;

    return {
      token,
      apiBase,
      position: script?.dataset.position || dev?.position || null,
      accent: script?.dataset.accent || dev?.accent || null,
      title: script?.dataset.title || dev?.title || null,
    };
  } catch {
    return null;
  }
}
