import { useRef, useState } from 'preact/hooks';

interface ComposerProps {
  placeholder: string;
  disabled: boolean;
  onSend: (text: string) => void;
}

const MAX_HEIGHT_PX = 88; // 4 rows at 20px line-height + vertical padding

function SendIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="m22 2-11 11" />
      <path d="M22 2 15 22l-4-9-9-4 20-7z" />
    </svg>
  );
}

export function Composer({ placeholder, disabled, onSend }: ComposerProps) {
  const [value, setValue] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const autoGrow = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, MAX_HEIGHT_PX) + 'px';
  };

  const submit = () => {
    if (disabled) return;
    const text = value.trim();
    if (!text) return;
    setValue('');
    const el = textareaRef.current;
    if (el) el.style.height = 'auto';
    onSend(text);
  };

  return (
    <div class="fw-composer">
      <textarea
        ref={textareaRef}
        rows={1}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        aria-label="Message"
        onInput={(event) => {
          setValue((event.target as HTMLTextAreaElement).value);
          autoGrow();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            submit();
          }
        }}
      />
      <button
        type="button"
        class="fw-send"
        aria-label="Send message"
        disabled={disabled || !value.trim()}
        onClick={submit}
      >
        <SendIcon />
      </button>
    </div>
  );
}
