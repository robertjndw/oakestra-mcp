import { createFakeBackend, json, renderInHost } from '@oakestra/dashboard-sdk/testing';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ADDON_ID } from 'virtual:oakestra-addon';
import { describe, expect, it } from 'vitest';

import ConnectPage from './ConnectPage';

const info = {
  name: 'oakestra-mcp',
  version: '0.1.0',
  mcp_path: '/mcp',
  public_url: '',
  writes_enabled: false,
  user: { username: 'alice', roles: ['Admin'], organization: '' },
  tools: [
    {
      name: 'confirm_action',
      title: 'Confirm action',
      summary: 'Run a prepared plan.',
      description: 'A long description the agent reads.',
      kind: 'write',
    },
  ],
};

function render(roles: string[], writesEnabled = false) {
  const backend = createFakeBackend({
    'GET /info': () => json({ ...info, writes_enabled: writesEnabled }),
    'PUT /settings': ({ body }) => json(body),
  });
  const host = renderInHost(<ConnectPage />, {
    addon: { addonId: ADDON_ID },
    user: { username: 'alice', roles },
    backend,
  });
  return { backend, ...host };
}

const puts = (backend: ReturnType<typeof createFakeBackend>) =>
  backend.calls.filter((call) => call.method === 'PUT');

describe('ConnectPage', () => {
  it('shows the summary and keeps the full description collapsed', async () => {
    const user = userEvent.setup();
    render(['Admin']);
    expect(await screen.findByText('Run a prepared plan.')).toBeInTheDocument();
    expect(screen.queryByText('A long description the agent reads.')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Details' }));
    expect(screen.getByText('A long description the agent reads.')).toBeInTheDocument();
  });

  it('lets admins enable write mode after saving and confirming', async () => {
    const user = userEvent.setup();
    const { backend, notify } = render(['Admin']);

    await user.click(await screen.findByRole('switch'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await user.click(await screen.findByRole('button', { name: 'Enable write mode' }));

    await waitFor(() => expect(puts(backend)).toHaveLength(1));
    expect(puts(backend)[0]).toMatchObject({ path: '/settings', body: { writes_enabled: true } });
    await waitFor(() =>
      expect(notify.calls).toEqual([{ level: 'success', message: 'Write mode enabled' }]),
    );
    expect(screen.getByRole('switch')).toBeChecked();
    expect(screen.getByText('No unsaved changes')).toBeInTheDocument();
  });

  it('sends nothing and leaves nothing unsaved when the confirmation is declined', async () => {
    const user = userEvent.setup();
    const { backend, notify } = render(['Admin']);

    await user.click(await screen.findByRole('switch'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.getByText('No unsaved changes')).toBeInTheDocument());
    expect(screen.getByRole('switch')).not.toBeChecked();
    expect(puts(backend)).toEqual([]);
    expect(notify.calls).toEqual([]);
  });

  it('turns write mode off without asking', async () => {
    const user = userEvent.setup();
    const { backend, notify } = render(['Admin'], true);

    await user.click(await screen.findByRole('switch'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(notify.calls).toEqual([{ level: 'success', message: 'Write mode disabled' }]),
    );
    expect(puts(backend)[0]).toMatchObject({ body: { writes_enabled: false } });
    expect(screen.queryByRole('button', { name: 'Enable write mode' })).not.toBeInTheDocument();
  });

  it('shows a refused save above the form and keeps the draft', async () => {
    const user = userEvent.setup();
    const { backend, notify } = render(['Admin'], true);
    backend.use({
      'PUT /settings': () => json({ error: 'Writes are locked by the server.' }, { status: 403 }),
    });

    await user.click(await screen.findByRole('switch'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Could not change write mode')).toBeInTheDocument();
    expect(screen.getByText('Writes are locked by the server.')).toBeInTheDocument();
    expect(screen.getByRole('switch')).not.toBeChecked();
    expect(notify.calls).toEqual([]);
  });

  it('puts a server validation error on its field', async () => {
    const user = userEvent.setup();
    const { backend } = render(['Admin'], true);
    backend.use({
      'PUT /settings': () =>
        json({ errors: { writes_enabled: 'Locked by MCP_ENABLE_WRITES.' } }, { status: 422 }),
    });

    await user.click(await screen.findByRole('switch'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Locked by MCP_ENABLE_WRITES.')).toBeInTheDocument();
    expect(screen.queryByText('Could not change write mode')).not.toBeInTheDocument();
  });

  it('shows write mode read-only to other roles', async () => {
    render(['Application_Provider']);
    expect(await screen.findByText('Only Admins can change this.')).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });
});
