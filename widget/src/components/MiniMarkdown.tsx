import { Fragment, h } from 'preact';
import type { ComponentChildren, VNode } from 'preact';

/**
 * A tiny markdown renderer covering the subset an assistant reply needs:
 * **bold**, *italic*, `inline code`, [links](https://...), line breaks,
 * "- " bullet lists and "1. " numbered lists.
 *
 * Safe by construction: output is built exclusively from h() nodes with
 * plain-string children (which Preact escapes) — innerHTML is never used —
 * and link hrefs must match http(s), so javascript: URLs cannot slip in.
 */

const INLINE =
  /\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;

const BULLET = /^\s*-\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;

function renderInline(text: string): ComponentChildren[] {
  const parts: ComponentChildren[] = [];
  let last = 0;
  INLINE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = INLINE.exec(text))) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    if (match[1] !== undefined) {
      parts.push(h('strong', null, match[1]));
    } else if (match[2] !== undefined) {
      parts.push(h('em', null, match[2]));
    } else if (match[3] !== undefined) {
      parts.push(h('code', null, match[3]));
    } else {
      parts.push(
        h(
          'a',
          { href: match[5], target: '_blank', rel: 'noopener noreferrer' },
          match[4],
        ),
      );
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

function renderBlocks(text: string): ComponentChildren[] {
  const lines = text.split('\n');
  const blocks: ComponentChildren[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }

    const listMatch = BULLET.exec(line) ? BULLET : NUMBERED.exec(line) ? NUMBERED : null;
    if (listMatch) {
      const items: ComponentChildren[] = [];
      let itemMatch: RegExpExecArray | null;
      while (i < lines.length && (itemMatch = listMatch.exec(lines[i]))) {
        items.push(h('li', null, renderInline(itemMatch[1])));
        i += 1;
      }
      blocks.push(h(listMatch === BULLET ? 'ul' : 'ol', null, items));
      continue;
    }

    // Paragraph: consecutive non-blank, non-list lines joined by <br>.
    const para: ComponentChildren[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !BULLET.test(lines[i]) &&
      !NUMBERED.test(lines[i])
    ) {
      if (para.length) para.push(h('br', null));
      para.push(...renderInline(lines[i]));
      i += 1;
    }
    blocks.push(h('p', null, para));
  }

  return blocks;
}

export function MiniMarkdown({ text }: { text: string }): VNode {
  return h(Fragment, null, renderBlocks(text));
}
