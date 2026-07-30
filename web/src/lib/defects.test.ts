import { ALLOWED_STATUS_TRANSITIONS, deriveTitleFromDescription, SEVERITY_META, STATUS_META } from './defects';

describe('deriveTitleFromDescription', () => {
  it('uses the full description when it fits within 255 characters', () => {
    expect(deriveTitleFromDescription('Battery drains fast')).toBe('Battery drains fast');
  });

  it('trims surrounding whitespace', () => {
    expect(deriveTitleFromDescription('  Battery drains fast  ')).toBe('Battery drains fast');
  });

  it('truncates with an ellipsis when longer than 255 characters', () => {
    const longDescription = 'a'.repeat(300);
    const title = deriveTitleFromDescription(longDescription);

    expect(title).toHaveLength(255);
    expect(title.endsWith('...')).toBe(true);
    expect(title.startsWith('a'.repeat(252))).toBe(true);
  });
});

describe('ALLOWED_STATUS_TRANSITIONS', () => {
  it('mirrors the backend: open can move to merged or closed', () => {
    expect(ALLOWED_STATUS_TRANSITIONS.open).toEqual(['merged', 'closed']);
  });

  it('treats merged and closed as terminal states', () => {
    expect(ALLOWED_STATUS_TRANSITIONS.merged).toEqual([]);
    expect(ALLOWED_STATUS_TRANSITIONS.closed).toEqual([]);
  });
});

describe('display metadata', () => {
  it('defines a label and badge class for every severity', () => {
    (['critical', 'high', 'medium', 'low'] as const).forEach((severity) => {
      expect(SEVERITY_META[severity].label).toBeTruthy();
      expect(SEVERITY_META[severity].badge).toContain('bg-');
    });
  });

  it('defines a label and badge class for every status', () => {
    (['open', 'merged', 'closed'] as const).forEach((status) => {
      expect(STATUS_META[status].label).toBeTruthy();
      expect(STATUS_META[status].badge).toContain('bg-');
    });
  });
});
