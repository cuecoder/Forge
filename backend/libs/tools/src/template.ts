/**
 * Placeholder rendering for stored HTTP tool templates.
 *
 * Two placeholder syntaxes coexist:
 * - `{name}` — filled from model/user-supplied arguments (renderTemplate).
 * - `{{secret:key}}` — filled from decrypted tenant secrets (renderSecrets),
 *   usable in header values, body templates, and URL templates.
 */

const PLACEHOLDER_RE = /\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g;
const SECRET_PLACEHOLDER_RE = /\{\{secret:([a-zA-Z0-9_][a-zA-Z0-9_.-]*)\}\}/g;

export interface RenderTemplateOptions {
  /** Encode substituted values with `encodeURIComponent` (URL path context). */
  uriEncode?: boolean;
}

/**
 * Replaces every `{name}` placeholder with the corresponding variable.
 * Throws when the template references a variable that was not provided.
 */
export function renderTemplate(
  template: string,
  vars: Record<string, string | number | boolean>,
  opts: RenderTemplateOptions = {},
): string {
  return template.replace(PLACEHOLDER_RE, (_match, name: string) => {
    if (!Object.prototype.hasOwnProperty.call(vars, name)) {
      throw new Error(
        `MISSING_TEMPLATE_VAR: no value provided for placeholder "{${name}}"`,
      );
    }
    const value = String(vars[name]);
    return opts.uriEncode ? encodeURIComponent(value) : value;
  });
}

/**
 * Replaces every `{{secret:key}}` placeholder with the corresponding secret
 * value. Throws when a referenced secret has not been stored.
 */
export function renderSecrets(
  template: string,
  secrets: Record<string, string>,
): string {
  return template.replace(SECRET_PLACEHOLDER_RE, (_match, key: string) => {
    const value = secrets[key];
    if (value === undefined) {
      throw new Error(`MISSING_SECRET: no value stored for secret "${key}"`);
    }
    return value;
  });
}

/** Returns the unique `{name}` placeholders of a template, in order of appearance. */
export function extractPlaceholders(template: string): string[] {
  const names: string[] = [];
  for (const match of template.matchAll(PLACEHOLDER_RE)) {
    if (!names.includes(match[1])) {
      names.push(match[1]);
    }
  }
  return names;
}
