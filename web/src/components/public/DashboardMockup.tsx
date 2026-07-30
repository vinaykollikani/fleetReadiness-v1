const NAV_ITEMS = [
  { label: 'Dashboard', active: true },
  { label: 'Assets', active: false },
  { label: 'Cases', active: false },
  { label: 'Work Orders', active: false },
  { label: 'Technicians', active: false },
  { label: 'Inventory', active: false },
  { label: 'Audit Log', active: false },
];

const STATS = [
  { value: '85', label: 'Ready', dot: '#10b981' },
  { value: '12', label: 'Caution', dot: '#f59e0b' },
  { value: '3', label: 'Down', dot: '#ef4444' },
  { value: '2.3h', label: 'Avg MTTR', dot: '#2563eb' },
];

const ROWS = [
  {
    code: 'DRONE-001',
    asset: 'Phantom 4 Pro',
    glyph: '●',
    status: 'Ready',
    statusColor: '#10b981',
    sla: 'On track',
    slaColor: 'text-zinc-500',
    assigned: 'Chen, A',
  },
  {
    code: 'VEH-003',
    asset: 'Ford Transit',
    glyph: '▲',
    status: 'Caution',
    statusColor: '#f59e0b',
    sla: 'Due 2h',
    slaColor: 'text-amber-500/80',
    assigned: 'Johnson, M',
  },
  {
    code: 'GEN-007',
    asset: 'CAT XQ60',
    glyph: '✕',
    status: 'Down',
    statusColor: '#ef4444',
    sla: 'Overdue',
    slaColor: 'text-red-500/80',
    assigned: 'Unassigned',
  },
];

/**
 * The hero's product shot. Rendered entirely in markup — no image asset — so it stays
 * sharp at any density and costs nothing to load.
 */
export default function DashboardMockup() {
  return (
    <div
      className="overflow-hidden rounded-xl border border-[#1f1f1f] bg-[#0f0f0f]"
      style={{ boxShadow: '0 0 80px rgba(37,99,235,0.12), 0 40px 80px rgba(0,0,0,0.5)' }}
    >
      {/* Title bar */}
      <div className="flex items-center justify-between border-b border-[#1a1a1a] px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-[#ef4444]" />
          <span className="h-1.5 w-1.5 rounded-full bg-[#f59e0b]" />
          <span className="h-1.5 w-1.5 rounded-full bg-[#10b981]" />
        </div>
        <p className="hidden font-mono text-[13px] text-zinc-500 sm:block">
          Fleet Readiness — Operations Dashboard
        </p>
        <div className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-[#10b981]" />
          <span className="text-xs text-[#10b981]">Live</span>
        </div>
      </div>

      <div className="flex">
        {/* Sidebar */}
        <div className="hidden w-[140px] shrink-0 border-r border-[#1a1a1a] bg-[#080808] py-3 sm:block">
          {NAV_ITEMS.map((item) => (
            <div
              key={item.label}
              className={`flex h-9 items-center border-l-2 px-3 font-mono text-[13px] ${
                item.active
                  ? 'border-l-blue-600 bg-blue-600/[0.15] text-blue-400'
                  : 'border-l-transparent text-zinc-600'
              }`}
            >
              {item.label}
            </div>
          ))}
        </div>

        {/* Main panel */}
        <div className="min-w-0 flex-1 p-4 sm:p-5">
          {/* Stats */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
            {STATS.map((stat) => (
              <div key={stat.label} className="rounded-lg border border-[#1f1f1f] bg-[#111111] px-3 py-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="h-1 w-1 rounded-full" style={{ backgroundColor: stat.dot }} />
                  <span className="text-[11px] text-zinc-600">{stat.label}</span>
                </div>
                <p className="mt-1 font-mono text-xl font-medium text-white">{stat.value}</p>
              </div>
            ))}
          </div>

          {/* Table */}
          <div className="mt-4">
            <div className="grid grid-cols-[1fr_auto] gap-3 border-b border-[#1a1a1a] pb-2 text-[11px] uppercase tracking-wider text-zinc-600 sm:grid-cols-[1.1fr_1.2fr_0.9fr_0.8fr_0.9fr]">
              <span>Code</span>
              <span className="hidden sm:block">Asset</span>
              <span className="text-right sm:text-left">Status</span>
              <span className="hidden sm:block">SLA</span>
              <span className="hidden sm:block">Assigned</span>
            </div>

            {ROWS.map((row) => (
              <div
                key={row.code}
                className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-[#111111] py-2.5 text-[13px] transition-colors hover:bg-[#0f0f0f] sm:grid-cols-[1.1fr_1.2fr_0.9fr_0.8fr_0.9fr]"
              >
                <span className="truncate font-mono text-zinc-300">{row.code}</span>
                <span className="hidden truncate text-zinc-400 sm:block">{row.asset}</span>
                <span
                  className="flex items-center justify-end gap-1.5 sm:justify-start"
                  style={{ color: row.statusColor }}
                >
                  <span className="text-[9px]" aria-hidden="true">
                    {row.glyph}
                  </span>
                  {row.status}
                </span>
                <span className={`hidden sm:block ${row.slaColor}`}>{row.sla}</span>
                <span className="hidden truncate text-zinc-500 sm:block">{row.assigned}</span>
              </div>
            ))}
          </div>

          {/* Footer strip */}
          <div className="mt-4 flex items-center justify-between text-xs text-zinc-600">
            <span>Showing 3 of 98 assets</span>
            <span>Last updated: just now</span>
          </div>
          <div className="mt-3 h-0.5 w-full overflow-hidden rounded-full bg-[#1a1a1a]">
            <div className="h-full w-[60%] rounded-full bg-blue-600/70" />
          </div>
        </div>
      </div>
    </div>
  );
}
