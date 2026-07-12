import { render } from 'preact';
import { App } from './components/App';
import { resolveEnv } from './env';
import css from './styles.css?inline';

const HOST_ID = 'forge-widget-root';

/*
 * Boot is wrapped entirely in try/catch: a widget must never break the host
 * page, whatever happens. The env is resolved synchronously (while
 * document.currentScript still points at our own tag); mounting waits for
 * the DOM when the script runs before <body> exists.
 */
try {
  const env = resolveEnv();
  if (env && !document.getElementById(HOST_ID)) {
    const mountWidget = () => {
      try {
        if (document.getElementById(HOST_ID) || !document.body) return;
        const host = document.createElement('div');
        host.id = HOST_ID;
        const shadow = host.attachShadow({ mode: 'open' });
        const style = document.createElement('style');
        style.textContent = css;
        shadow.appendChild(style);
        const mount = document.createElement('div');
        shadow.appendChild(mount);
        document.body.appendChild(host);
        render(<App env={env} host={host} />, mount);
      } catch {
        // Never break the host page.
      }
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', mountWidget, {
        once: true,
      });
    } else {
      mountWidget();
    }
  }
} catch {
  // Never break the host page.
}
