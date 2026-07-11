import { useEffect, useRef, useState } from 'preact/hooks';

interface PanelHeaderProps {
  title: string;
  onReset: () => void;
  onMinimize: () => void;
}

const ARM_TIMEOUT_MS = 3000;

function ResetIcon() {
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
      <path d="M3 12a9 9 0 1 0 2.64-6.36L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  );
}

function MinimizeIcon() {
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
      <path d="M5 12h14" />
    </svg>
  );
}

export function PanelHeader({ title, onReset, onMinimize }: PanelHeaderProps) {
  // Destructive reset uses a double-tap confirmation: the first tap arms
  // the control for a few seconds, the second tap clears the conversation.
  const [armed, setArmed] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    },
    [],
  );

  const handleReset = () => {
    if (armed) {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      timerRef.current = null;
      setArmed(false);
      onReset();
    } else {
      setArmed(true);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setArmed(false);
      }, ARM_TIMEOUT_MS);
    }
  };

  return (
    <div class="fw-header">
      <span class="fw-header-title">{title}</span>
      {armed && <span class="fw-header-hint">Tap again to clear</span>}
      <button
        type="button"
        class="fw-icon-btn"
        aria-label={armed ? 'Tap again to clear' : 'Clear conversation'}
        onClick={handleReset}
      >
        <ResetIcon />
      </button>
      <button
        type="button"
        class="fw-icon-btn"
        aria-label="Minimize chat"
        onClick={onMinimize}
      >
        <MinimizeIcon />
      </button>
    </div>
  );
}
