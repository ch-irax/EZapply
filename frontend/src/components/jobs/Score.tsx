export function ScoreRing({ value }: { value: number }) {
  const radius = 42
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (value / 100) * circumference
  return (
    <svg viewBox="0 0 120 120" className="h-32 w-32 text-foreground" role="img" aria-label={`Overall match ${value}`}>
      <circle cx="60" cy="60" r={radius} stroke="currentColor" className="text-muted" strokeWidth="8" fill="none" />
      <circle
        cx="60"
        cy="60"
        r={radius}
        stroke="currentColor"
        className="text-primary"
        strokeWidth="8"
        fill="none"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        strokeLinecap="round"
        transform="rotate(-90 60 60)"
      />
      <text x="60" y="66" textAnchor="middle" fontSize="22" fill="currentColor" fontWeight="600">
        {value}
      </text>
    </svg>
  )
}

export function ScoreBar({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span>{label}</span>
        <span className="tabular-nums">{value}</span>
      </div>
      <div className="h-2 rounded-full bg-muted" role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className="h-2 rounded-full bg-primary" style={{ width: `${value}%` }} />
      </div>
    </div>
  )
}
