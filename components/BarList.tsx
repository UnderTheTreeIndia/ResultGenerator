/**
 * Horizontal single-series bar list: one bar per row, value at the bar end,
 * hover tooltip. Bars grow from a square baseline with a 4px rounded end.
 */
export interface BarItem {
  label: string;
  value: number;
  /** Text after the bar (defaults to the value). */
  display?: string;
  /** Hover tooltip (defaults to "label: display"). */
  tooltip?: string;
}

export function BarList({
  items,
  max,
  labelWidth = "7rem",
  ariaLabel,
}: {
  items: BarItem[];
  /** Scale maximum; defaults to the largest value. */
  max?: number;
  labelWidth?: string;
  ariaLabel: string;
}) {
  const scaleMax = Math.max(max ?? 0, ...items.map((i) => i.value), 1);
  return (
    <ul role="list" aria-label={ariaLabel} className="space-y-1.5">
      {items.map((item) => {
        const display = item.display ?? String(item.value);
        const pct = (item.value / scaleMax) * 100;
        return (
          <li
            key={item.label}
            className="group grid items-center gap-3"
            style={{ gridTemplateColumns: `${labelWidth} 1fr` }}
            title={item.tooltip ?? `${item.label}: ${display}`}
          >
            <span className="truncate text-right text-sm text-gray-700">
              {item.label}
            </span>
            <span className="flex items-center gap-2">
              <span
                className="block h-4 rounded-r bg-utt-green transition-opacity group-hover:opacity-80 print:[print-color-adjust:exact]"
                // Leave ~15% of the row for the value label at the bar end.
                style={{ width: `calc(${pct}% * 0.85)`, minWidth: item.value > 0 ? 3 : 0 }}
              />
              <span className="shrink-0 text-xs tabular-nums text-gray-700">
                {display}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
