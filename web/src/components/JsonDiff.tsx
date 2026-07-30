interface JsonDiffProps {
  before: unknown;
  after: unknown;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function changedKeys(before: unknown, after: unknown): Set<string> {
  const beforeObj = isPlainObject(before) ? before : {};
  const afterObj = isPlainObject(after) ? after : {};
  const keys = new Set([...Object.keys(beforeObj), ...Object.keys(afterObj)]);
  const changed = new Set<string>();
  keys.forEach((key) => {
    if (JSON.stringify(beforeObj[key]) !== JSON.stringify(afterObj[key])) {
      changed.add(key);
    }
  });
  return changed;
}

function StateColumn({ label, value, changed }: { label: string; value: unknown; changed: Set<string> }) {
  if (!isPlainObject(value)) {
    return (
      <div>
        <p className="mb-1 text-xs font-medium uppercase text-gray-500">{label}</p>
        <pre className="rounded-lg bg-gray-50 p-3 text-xs text-gray-500">{value === null || value === undefined ? 'null' : JSON.stringify(value, null, 2)}</pre>
      </div>
    );
  }

  const entries = Object.entries(value);

  return (
    <div>
      <p className="mb-1 text-xs font-medium uppercase text-gray-500">{label}</p>
      <div className="rounded-lg bg-gray-50 p-3 font-mono text-xs">
        {entries.length === 0 && <p className="text-gray-400">{'{}'}</p>}
        {entries.map(([key, val]) => (
          <div key={key} className={changed.has(key) ? 'bg-amber-100 px-1' : 'px-1'}>
            <span className="text-gray-500">{key}: </span>
            <span className="text-gray-900">{JSON.stringify(val)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function JsonDiff({ before, after }: JsonDiffProps) {
  const changed = changedKeys(before, after);

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <StateColumn label="Before" value={before} changed={changed} />
      <StateColumn label="After" value={after} changed={changed} />
    </div>
  );
}
