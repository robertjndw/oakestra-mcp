import { hasAnyRole, useAddonClient, useCurrentUser } from '@oakestra/dashboard-sdk';
import {
  Button,
  cn,
  EmptyState,
  formatDuration,
  Input,
  Inline,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
  OptionSelect,
  Page,
  QueryState,
  RelativeTime,
  stretchedLinkClassName,
} from '@oakestra/ui';
import { DataList } from '@oakestra/ui/data-table';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { ActivityIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import type { ActivityFilters } from '../lib/activity-query';
import type { ActivityItem, Outcome } from '../lib/types';
import { ACTIVITY_REFETCH_MS, activityQuery, infoQuery } from '../queries';
import { ActivityDetail } from './ActivityDetail';
import { OutcomeBadge } from './OutcomeBadge';

// Typing in the user filter would otherwise start one request per keystroke.
const USER_FILTER_DEBOUNCE_MS = 300;
const OUTCOME_OPTIONS = [
  { value: 'ok', label: 'OK' },
  { value: 'error', label: 'Error' },
  { value: 'denied', label: 'Denied' },
];
// The server pages by 50, so the list's first page holds one whole server page.
const PAGE_SIZES = [50, 100, 200];
const refreshNote = `Refreshes every ${ACTIVITY_REFETCH_MS / 1000} seconds.`;

export default function ActivityPage() {
  const client = useAddonClient();
  const user = useCurrentUser();
  // Only Admins see other users' calls, so only they get the user filter.
  const isAdmin = hasAnyRole(user, ['Admin']);

  const [tool, setTool] = useState('');
  const [outcome, setOutcome] = useState<Outcome | ''>('');
  const [userFilter, setUserFilter] = useState('');
  const [debouncedUser, setDebouncedUser] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedUser(userFilter), USER_FILTER_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [userFilter]);

  const filters: ActivityFilters = { tool, outcome, user: isAdmin ? debouncedUser : '' };
  const activity = useInfiniteQuery(activityQuery(client, filters));
  // Shares its cache entry with the Connect page; only used to fill the tool filter.
  const info = useQuery(infoQuery(client));
  const toolOptions = useMemo(
    () => (info.data?.tools ?? []).map((t) => ({ value: t.name, label: t.name })),
    [info.data],
  );

  const items = useMemo(
    () => activity.data?.pages.flatMap((page) => page.items) ?? [],
    [activity.data],
  );
  const selected = items.find((item) => item.id === selectedId) ?? null;

  return (
    <Page
      title="Agent activity"
      description={
        isAdmin
          ? `Every tool call agents made through the MCP server. ${refreshNote}`
          : `The tool calls made with your account. ${refreshNote}`
      }
    >
      <Inline gap="sm">
        <OptionSelect
          aria-label="Tool"
          value={tool}
          onValueChange={setTool}
          options={toolOptions}
          emptyOption={{ label: 'All tools' }}
        />
        <OptionSelect
          aria-label="Outcome"
          value={outcome}
          onValueChange={(next) => setOutcome(next as Outcome | '')}
          options={OUTCOME_OPTIONS}
          emptyOption={{ label: 'All outcomes' }}
        />
        {isAdmin ? (
          <Input
            aria-label="User"
            placeholder="Filter by user"
            className="mcp:w-48"
            value={userFilter}
            onChange={(e) => setUserFilter(e.target.value)}
          />
        ) : null}
      </Inline>

      <QueryState
        query={activity}
        skeleton="list"
        errorTitle="Could not load the activity log"
      >
        {() => (
          <>
            <DataList
              label="Tool calls"
              noun="call"
              data={items}
              getRowId={(item) => String(item.id)}
              hideSearch
              pageSizeOptions={PAGE_SIZES}
              emptyState={
                <EmptyState
                  icon={<ActivityIcon />}
                  title="No activity yet"
                  description="Calls agents make will show up here."
                />
              }
              renderItem={(item) => (
                <ActivityRow
                  item={item}
                  showUser={isAdmin}
                  onOpen={() => setSelectedId(item.id)}
                />
              )}
            />
            {activity.hasNextPage ? (
              <Inline justify="start">
                <Button
                  variant="outline"
                  disabled={activity.isFetchingNextPage}
                  onClick={() => void activity.fetchNextPage()}
                >
                  {activity.isFetchingNextPage ? 'Loading...' : 'Load older calls'}
                </Button>
              </Inline>
            ) : null}
          </>
        )}
      </QueryState>

      <ActivityDetail
        item={selected}
        related={
          selected?.action_id
            ? items.filter((i) => i.action_id === selected.action_id && i.id !== selected.id)
            : []
        }
        onSelect={setSelectedId}
        onClose={() => setSelectedId(null)}
      />
    </Page>
  );
}

function ActivityRow({
  item,
  showUser,
  onOpen,
}: {
  item: ActivityItem;
  showUser: boolean;
  onOpen: () => void;
}) {
  return (
    <Item>
      <ItemContent>
        <ItemTitle>
          <button
            type="button"
            className={cn(stretchedLinkClassName, 'mcp:text-left mcp:font-mono')}
            onClick={onOpen}
          >
            {item.tool}
          </button>
        </ItemTitle>
        <ItemDescription className="mcp:flex mcp:flex-wrap mcp:gap-x-3">
          <RelativeTime value={item.ts} />
          {showUser ? <span>{item.user}</span> : null}
          <span>{item.client_name || '-'}</span>
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        <span className="mcp:text-sm mcp:text-muted-foreground mcp:tabular-nums">
          {formatDuration(item.duration_ms)}
        </span>
        <OutcomeBadge outcome={item.outcome} />
      </ItemActions>
    </Item>
  );
}
