import {
  Alert,
  AlertDescription,
  Button,
  Fact,
  FactList,
  formatDateTime,
  formatDuration,
  InlineCode,
  JsonViewer,
  RelativeTime,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Subsection,
} from '@oakestra/ui';

import type { ActivityItem } from '../lib/types';
import { OutcomeBadge } from './OutcomeBadge';

interface ActivityDetailProps {
  item: ActivityItem | null;
  /** Other rows that share the action_id of `item`. */
  related: ActivityItem[];
  onSelect: (id: number) => void;
  onClose: () => void;
}

export function ActivityDetail({ item, related, onSelect, onClose }: ActivityDetailProps) {
  return (
    <Sheet open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="mcp:w-full mcp:overflow-y-auto mcp:sm:max-w-xl">
        {item ? (
          <>
            <SheetHeader>
              <SheetTitle className="mcp:font-mono">{item.tool}</SheetTitle>
              <SheetDescription>{formatDateTime(new Date(item.ts))}</SheetDescription>
            </SheetHeader>
            <div className="mcp:flex mcp:flex-col mcp:gap-4 mcp:px-4 mcp:pb-4">
              <FactList layout="columns">
                <Fact label="Outcome">
                  <OutcomeBadge outcome={item.outcome} />
                </Fact>
                <Fact label="User">
                  {item.user}
                  {item.organization ? ` (${item.organization})` : ''}
                </Fact>
                <Fact label="Client">{item.client_name || '-'}</Fact>
                <Fact label="Kind">{item.kind}</Fact>
                <Fact label="Duration">{formatDuration(item.duration_ms)}</Fact>
                <Fact label="Action ID">
                  {item.action_id ? <InlineCode>{item.action_id}</InlineCode> : null}
                </Fact>
              </FactList>

              {item.error ? (
                <Alert variant="destructive">
                  <AlertDescription>{item.error}</AlertDescription>
                </Alert>
              ) : null}

              <JsonViewer title="Arguments (redacted)" data={item.args ?? {}} />

              {related.length > 0 ? (
                <Subsection title="Same action">
                  <ul className="mcp:flex mcp:flex-col mcp:gap-1">
                    {related.map((r) => (
                      <li key={r.id}>
                        <Button
                          variant="link"
                          className="mcp:h-auto mcp:p-0"
                          onClick={() => onSelect(r.id)}
                        >
                          {r.tool} <RelativeTime value={r.ts} /> ({r.outcome})
                        </Button>
                      </li>
                    ))}
                  </ul>
                </Subsection>
              ) : null}
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
