export function Toast({ toast }) {
  if (!toast) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className={`toast ${toast.variant === 'error' ? 'error' : ''}`}
    >
      {toast.message}
    </div>
  );
}
