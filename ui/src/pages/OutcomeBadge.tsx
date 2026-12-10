import { createToneMap, StatusBadge } from '@oakestra/ui';

import type { Outcome } from '../lib/types';

const toneOf = createToneMap<Outcome>({ ok: 'success', error: 'destructive', denied: 'warning' });
const LABELS: Record<Outcome, string> = { ok: 'OK', error: 'Error', denied: 'Denied' };

export function OutcomeBadge({ outcome }: { outcome: Outcome }) {
  return <StatusBadge tone={toneOf(outcome)}>{LABELS[outcome]}</StatusBadge>;
}
