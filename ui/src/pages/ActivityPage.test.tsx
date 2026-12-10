import { createFakeBackend, json, renderInHost } from '@oakestra/dashboard-sdk/testing';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ADDON_ID } from 'virtual:oakestra-addon';
import { describe, expect, it } from 'vitest';

import ActivityPage from './ActivityPage';

const info = {
  tools: [{ name: 'list_clusters', title: 'List clusters', description: '', kind: 'read' }],
};
const row = {
  id: 1,
  ts: '2026-11-10T12:00:00Z',
  user: 'alice',
  organization: '',
  client_name: 'claude-code',
  tool: 'list_clusters',
  kind: 'read',
  args: {},
  outcome: 'ok',
  error: '',
  duration_ms: 12,
  action_id: '',
};

function render(roles: string[]) {
  const backend = createFakeBackend({
    'GET /info': () => json(info),
    'GET /activity': () => json({ items: [row], next_before: null }),
  });
  renderInHost(<ActivityPage />, {
    addon: { addonId: ADDON_ID },
    user: { username: 'alice', roles },
    backend,
  });
  return backend;
}

describe('ActivityPage', () => {
  it('lists calls and offers the user filter to admins', async () => {
    const backend = render(['Admin']);
    expect(await screen.findByText('claude-code')).toBeInTheDocument();
    expect(screen.getByLabelText('User')).toBeInTheDocument();
    expect(backend.calls.some((call) => call.path.startsWith('/activity'))).toBe(true);
  });

  it('hides the user filter from other roles', async () => {
    render(['Application_Provider']);
    expect(await screen.findByText('claude-code')).toBeInTheDocument();
    expect(screen.queryByLabelText('User')).not.toBeInTheDocument();
  });

  it('opens the details of a call with its error', async () => {
    const user = userEvent.setup();
    const backend = createFakeBackend({
      'GET /info': () => json(info),
      'GET /activity': () =>
        json({
          items: [{ ...row, outcome: 'error', error: 'Cluster not found', action_id: 'a-1' }],
          next_before: null,
        }),
    });
    renderInHost(<ActivityPage />, {
      addon: { addonId: ADDON_ID },
      user: { username: 'alice', roles: ['Admin'] },
      backend,
    });

    await user.click(await screen.findByRole('button', { name: 'list_clusters' }));

    expect(await screen.findByText('Cluster not found')).toBeInTheDocument();
    expect(screen.getByText('Arguments (redacted)')).toBeInTheDocument();
    expect(screen.getByText('a-1')).toBeInTheDocument();
  });
});
