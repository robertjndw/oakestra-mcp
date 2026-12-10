import {
  hasAnyRole,
  useAddonClient,
  useAddonApi,
  useCurrentUser,
  useTabParam,
} from '@oakestra/dashboard-sdk';
import {
  Button,
  CodeBlock,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  ConfirmDialog,
  EmptyState,
  Fact,
  FactList,
  FormSection,
  InlineCode,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
  Page,
  QueryState,
  SectionCard,
  Stack,
  StatusBadge,
  Subsection,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@oakestra/ui';
import { DataList } from '@oakestra/ui/data-table';
import { SettingsForm, SwitchField, useSchemaForm } from '@oakestra/ui/form';
import { useQuery } from '@tanstack/react-query';
import { WrenchIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { z } from 'zod';

import {
  claudeCodeCommand,
  cursorConfig,
  genericCurl,
  loginCommand,
  proxiedMcpUrl,
  TOKEN_PLACEHOLDER,
  vscodeConfig,
} from '../lib/snippets';
import type { ServerInfo, Settings, ToolInfo } from '../lib/types';
import { infoQuery, useUpdateSettings } from '../queries';

const CLIENT_TABS = ['claude', 'cursor', 'vscode', 'generic'] as const;

// Module scope: DataList rebuilds its row model when this function changes.
const searchTool = (tool: ToolInfo) => `${tool.name} ${tool.title} ${tool.summary}`;

export default function ConnectPage() {
  const client = useAddonClient();
  const api = useAddonApi();
  const info = useQuery(infoQuery(client));

  return (
    <Page
      title="MCP"
      description="Let AI agents inspect this Oakestra deployment and explain service placement through the Model Context Protocol."
      meta={
        info.data ? (
          <StatusBadge tone={info.data.writes_enabled ? 'warning' : 'neutral'}>
            {info.data.writes_enabled ? 'Write mode on' : 'Write mode off'}
          </StatusBadge>
        ) : null
      }
    >
      <QueryState query={info} skeleton="cards" errorTitle="Could not reach the MCP server">
        {(data) => <ConnectContent info={data} apiBase={api.baseUrl} />}
      </QueryState>
    </Page>
  );
}

function ConnectContent({ info, apiBase }: { info: ServerInfo; apiBase: string }) {
  const dashboardUrl = proxiedMcpUrl(window.location.origin, apiBase, info.mcp_path);
  const urls = [
    ...(info.public_url ? [{ label: 'Public URL', url: info.public_url }] : []),
    { label: 'Through this dashboard', url: dashboardUrl },
  ];
  const url = info.public_url || dashboardUrl;
  const [tab, setTab] = useTabParam(CLIENT_TABS);

  return (
    <>
      <WriteModeSettings saved={{ writes_enabled: info.writes_enabled }} />

      <SectionCard
        title="Endpoint"
        description="Every request needs an Oakestra token."
      >
        <Stack gap="md">
          <FactList layout="columns">
            <Fact label="Transport">Streamable HTTP</Fact>
            <Fact label="Server version">{info.version}</Fact>
          </FactList>
          {urls.map((entry) => (
            <CodeBlock key={entry.label} title={entry.label} code={entry.url} />
          ))}
          {!info.public_url ? (
            <p className="mcp:text-sm mcp:text-muted-foreground">
              No PUBLIC_URL is configured on the server. The dashboard URL works for any client
              that can reach this dashboard.
            </p>
          ) : null}
        </Stack>
      </SectionCard>

      <SectionCard
        title="Get a token"
        description={
          <>
            Agents authenticate with their own Oakestra login. Access tokens expire after 10
            minutes, so use the <InlineCode>refresh_token</InlineCode> from the login response: the
            server accepts it and renews the access token itself.
          </>
        }
      >
        <CodeBlock title="Login command" language="sh" code={loginCommand()} />
      </SectionCard>

      <SectionCard
        title="Client configuration"
        description={
          <>
            Replace <InlineCode>{TOKEN_PLACEHOLDER}</InlineCode> with the token from the previous
            step.
          </>
        }
      >
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="claude">Claude Code</TabsTrigger>
            <TabsTrigger value="cursor">Cursor</TabsTrigger>
            <TabsTrigger value="vscode">VS Code</TabsTrigger>
            <TabsTrigger value="generic">Generic</TabsTrigger>
          </TabsList>
          <TabsContent value="claude">
            <CodeBlock title="Claude Code command" language="sh" code={claudeCodeCommand(url)} />
          </TabsContent>
          <TabsContent value="cursor">
            <Subsection
              title="Cursor config"
              description={
                <>
                  Put this in <InlineCode>.cursor/mcp.json</InlineCode> or{' '}
                  <InlineCode>~/.cursor/mcp.json</InlineCode>.
                </>
              }
            >
              <CodeBlock language="json" code={cursorConfig(url)} />
            </Subsection>
          </TabsContent>
          <TabsContent value="vscode">
            <Subsection
              title="VS Code config"
              description={
                <>
                  Put this in <InlineCode>.vscode/mcp.json</InlineCode>.
                </>
              }
            >
              <CodeBlock language="json" code={vscodeConfig(url)} />
            </Subsection>
          </TabsContent>
          <TabsContent value="generic">
            <Subsection
              title="curl command"
              description={
                <>
                  Any client that speaks Streamable HTTP needs the URL and an{' '}
                  <InlineCode>Authorization: Bearer</InlineCode> header. This call lists the tools:
                </>
              }
            >
              <CodeBlock language="sh" code={genericCurl(url)} />
            </Subsection>
          </TabsContent>
        </Tabs>
      </SectionCard>

      <SectionCard
        title="Tools"
        description={`${info.tools.length} tools. Write tools change the deployment and are only served while write mode is on.`}
        flush
      >
        <DataList
          label="Tools"
          noun="tool"
          data={info.tools}
          getRowId={(tool) => tool.name}
          searchValue={searchTool}
          searchPlaceholder="Search tools"
          emptyState={
            <EmptyState
              icon={<WrenchIcon />}
              title="No tools yet"
              description="The MCP server lists the tools agents can call here."
            />
          }
          renderItem={(tool) => <ToolItem tool={tool} writesEnabled={info.writes_enabled} />}
        />
      </SectionCard>
    </>
  );
}

const writeModeSchema = z.object({ writes_enabled: z.boolean() });

function WriteModeSettings({ saved }: { saved: Settings }) {
  const client = useAddonClient();
  const update = useUpdateSettings(client);
  // The server enforces this too (PUT /settings answers 403); the check only avoids offering a
  // switch that cannot work.
  const isAdmin = hasAnyRole(useCurrentUser(), ['Admin']);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const decision = useRef<((enable: boolean) => void) | null>(null);

  const settle = (enable: boolean) => {
    decision.current?.(enable);
    decision.current = null;
    setConfirmOpen(false);
  };

  const form = useSchemaForm({
    schema: writeModeSchema,
    values: saved,
    onSubmit: async (values) => {
      // Turning writes on widens what every agent can do, so saving it asks first; turning them
      // off only narrows it and is saved at once.
      if (values.writes_enabled && !saved.writes_enabled) {
        const confirmed = await new Promise<boolean>((resolve) => {
          decision.current = resolve;
          setConfirmOpen(true);
        });
        if (!confirmed) {
          // Back to the saved value, so declining leaves nothing unsaved.
          form.setValue('writes_enabled', saved.writes_enabled);
          return;
        }
      }
      await update.mutateAsync(values);
    },
  });

  return (
    <>
      <SettingsForm
        form={form}
        readOnly={!isAdmin}
        readOnlyNotice="Only Admins can change this."
        errorTitle="Could not change write mode"
      >
        <FormSection id="write-mode" title="Write mode">
          <SwitchField
            name="writes_enabled"
            label="Let agents change the deployment"
            description="Agents can then deploy, scale, undeploy and delete through the prepare and confirm tools. Every change still needs the human to approve the plan, and only users with the Admin, Organization_Admin or Application_Provider role can make one. Without it, agents can inspect the deployment but not change it."
            resetTo={false}
            resetLabel="Reset to default (off)"
          />
        </FormSection>
      </SettingsForm>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(open) => !open && settle(false)}
        title="Enable write mode?"
        description="Agents of users with a write role can then plan and, after the user approves, apply deployments, scaling, undeploys and deletions. The change applies to the next agent request."
        confirmLabel="Enable"
        onConfirm={() => settle(true)}
      />
    </>
  );
}

// The full description is written for the agent and runs to several sentences, so the list shows
// the summary and keeps the rest one click away.
function ToolItem({ tool, writesEnabled }: { tool: ToolInfo; writesEnabled: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Item>
      <ItemContent>
        <ItemTitle>
          {tool.title}
          <InlineCode>{tool.name}</InlineCode>
        </ItemTitle>
        <Collapsible open={open} onOpenChange={setOpen}>
          <ItemDescription>{tool.summary || tool.description}</ItemDescription>
          <CollapsibleContent>
            <p className="mcp:mt-2 mcp:text-xs mcp:text-muted-foreground">{tool.description}</p>
          </CollapsibleContent>
          <CollapsibleTrigger asChild>
            <Button variant="link" size="sm" className="mcp:h-auto mcp:p-0">
              {open ? 'Hide' : 'Details'}
            </Button>
          </CollapsibleTrigger>
        </Collapsible>
      </ItemContent>
      <ItemActions>
        <KindBadge kind={tool.kind} writesEnabled={writesEnabled} />
      </ItemActions>
    </Item>
  );
}

function KindBadge({ kind, writesEnabled }: { kind: ToolInfo['kind']; writesEnabled: boolean }) {
  if (kind === 'read') return <StatusBadge tone="neutral">Read</StatusBadge>;
  return writesEnabled ? (
    <StatusBadge tone="warning">Write</StatusBadge>
  ) : (
    <StatusBadge tone="neutral">Write (disabled)</StatusBadge>
  );
}
