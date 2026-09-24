/** Tiny area chart for a KPI card: one series, no axes, the last point marked. */
export function Sparkline({
  values,
  label,
  className = "text-primary",
}: {
  values: number[];
  label: string;
  className?: string;
}) {
  const w = 120;
  const h = 36;
  const max = Math.max(...values, 1);
  const step = values.length > 1 ? w / (values.length - 1) : w;
  const points = values.map((v, i) => [i * step, h - 4 - (v / max) * (h - 8)] as const);
  const line = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `0,${h} ${line} ${w},${h}`;
  const [lx, ly] = points[points.length - 1];

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className={`h-9 w-full ${className}`}
      role="img"
      aria-label={label}
      preserveAspectRatio="none"
    >
      <polygon points={area} fill="currentColor" opacity="0.08" />
      <polyline
        points={line}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        pathLength={1}
        className="sparkline-draw"
      />
      <circle cx={lx} cy={ly} r="3" fill="currentColor" />
    </svg>
  );
}
