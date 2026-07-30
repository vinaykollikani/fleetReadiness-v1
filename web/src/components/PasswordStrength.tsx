export interface PasswordScore {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  /** True once the password clears the backend's 8-character minimum. */
  acceptable: boolean;
}

/**
 * Heuristic strength meter — length plus character-class variety. Deliberately not a
 * gate: the only hard requirement is the 8-character minimum the API enforces, and
 * this exists to nudge rather than to block.
 */
export function scorePassword(password: string): PasswordScore {
  if (!password) return { score: 0, label: 'Enter a password', acceptable: false };

  let points = 0;
  if (password.length >= 8) points += 1;
  if (password.length >= 12) points += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points += 1;
  if (/\d/.test(password)) points += 1;
  if (/[^A-Za-z0-9]/.test(password)) points += 1;

  const acceptable = password.length >= 8;
  if (!acceptable) return { score: 1, label: 'Too short — 8 characters minimum', acceptable: false };

  const score = Math.min(points, 4) as 0 | 1 | 2 | 3 | 4;
  const labels: Record<number, string> = { 0: 'Very weak', 1: 'Weak', 2: 'Fair', 3: 'Good', 4: 'Strong' };
  return { score, label: labels[score], acceptable: true };
}

const BAR_COLORS = ['bg-gray-200', 'bg-status-down', 'bg-status-caution', 'bg-blue-500', 'bg-status-ready'];
const TEXT_COLORS = ['text-gray-500', 'text-status-down', 'text-amber-600', 'text-blue-600', 'text-emerald-600'];

export default function PasswordStrength({ password }: { password: string }) {
  const { score, label, acceptable } = scorePassword(password);

  if (!password) return null;

  return (
    <div className="mt-2">
      <div className="flex gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((segment) => (
          <span
            key={segment}
            className={`h-1 flex-1 rounded-full transition-colors ${segment <= score ? BAR_COLORS[score] : 'bg-gray-200'}`}
          />
        ))}
      </div>
      <p className={`mt-1 text-xs ${acceptable ? TEXT_COLORS[score] : 'text-status-down'}`} role="status">
        {label}
      </p>
    </div>
  );
}
