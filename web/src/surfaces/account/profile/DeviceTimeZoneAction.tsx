export function DeviceTimeZoneAction({
  value,
  inputId,
  disabled,
  onSelect,
}: {
  value: string;
  inputId: string;
  disabled: boolean;
  onSelect: (zone: string) => void;
}) {
  if (disabled) return null;
  let zone: string;
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return null;
  }
  if (!zone || zone === value.trim()) return null;
  return (
    <button
      tabIndex={0}
      type="button"
      aria-controls={inputId}
      className="mt-1.5 rounded-sm text-start text-xs font-medium text-accent underline-offset-2 [overflow-wrap:anywhere] hover:underline focus-visible:outline-2 focus-visible:outline-accent pointer-coarse:min-h-11"
      onClick={() => {
        onSelect(zone);
        document.getElementById(inputId)?.focus();
      }}
    >
      Use device time zone ({zone})
    </button>
  );
}
