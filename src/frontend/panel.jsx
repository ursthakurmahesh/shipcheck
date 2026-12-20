import ForgeReconciler from '@forge/react';
import React, { useCallback, useEffect, useState } from 'react';
import { invoke } from '@forge/bridge';
import {
  Box,
  Stack,
  Inline,
  Heading,
  Text,
  Lozenge,
  ProgressBar,
  Button,
  Spinner,
  SectionMessage,
  CodeBlock,
} from '@forge/react';

const bandAppearance = (band) => (band === 'ready' ? 'success' : band === 'at-risk' ? 'warning' : 'danger');
const verdictAppearance = (verdict) => (verdict === 'fail' ? 'danger' : verdict === 'warn' ? 'warning' : 'success');
const verdictLabel = (verdict) => (verdict === 'fail' ? 'Fix' : verdict === 'warn' ? 'Watch' : 'OK');

const CheckRow = ({ check }) => (
  <Box padding="space.100">
    <Stack space="space.050">
      <Inline space="space.100" alignBlock="center">
        <Lozenge appearance={verdictAppearance(check.verdict)}>{verdictLabel(check.verdict)}</Lozenge>
        <Text weight="medium">{check.label}</Text>
        {check.points ? (
          <Text size="small" color="color.text.subtlest">
            -{check.points}
          </Text>
        ) : null}
      </Inline>
      <Text size="small" color="color.text.subtle">
        {check.detail}
      </Text>
    </Stack>
  </Box>
);

const App = () => {
  const [state, setState] = useState({ status: 'loading' });
  const [showBrief, setShowBrief] = useState(false);

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const data = await invoke('getIssueCheck');
      setState({ status: 'ready', data });
    } catch (error) {
      setState({ status: 'error', message: (error && error.message) || String(error) });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (state.status === 'loading') {
    return (
      <Box padding="space.200">
        <Inline space="space.100" alignBlock="center">
          <Spinner size="small" />
          <Text>Scoring this issue against its Jira context...</Text>
        </Inline>
      </Box>
    );
  }

  if (state.status === 'error') {
    return (
      <Box padding="space.200">
        <SectionMessage appearance="error" title="ShipCheck could not score this issue">
          <Text>{state.message}</Text>
        </SectionMessage>
      </Box>
    );
  }

  const data = state.data;
  const failing = data.failing || [];
  const nextActions = data.nextActions || [];

  return (
    <Box padding="space.200">
      <Stack space="space.200">
        <Stack space="space.100">
          <Inline space="space.100" alignBlock="center" spread="space-between">
            <Inline space="space.100" alignBlock="center">
              <Heading size="small">{data.score}/100</Heading>
              <Lozenge appearance={bandAppearance(data.band)}>{data.bandLabel}</Lozenge>
            </Inline>
            <Inline space="space.100">
              <Button appearance="subtle" onClick={load}>
                Refresh
              </Button>
            </Inline>
          </Inline>
          <ProgressBar
            value={Math.max(0, Math.min(1, data.score / 100))}
            appearance={data.band === 'ready' ? 'success' : 'default'}
            ariaLabel={`Ship readiness ${data.score} out of 100`}
          />
          <Text size="small" color="color.text.subtle">
            {data.issue ? data.issue.summary : ''}
          </Text>
        </Stack>

        {failing.length ? (
          <Stack space="space.100">
            <Text weight="medium">
              {failing.length} thing{failing.length > 1 ? 's' : ''} standing between this and shipped
            </Text>
            <Stack space="space.0">
              {failing.map((check) => (
                <CheckRow key={check.id} check={check} />
              ))}
            </Stack>
          </Stack>
        ) : (
          <SectionMessage appearance="success" title="Nothing is holding this back">
            <Text>Every ShipCheck rule passes on this issue.</Text>
          </SectionMessage>
        )}

        {nextActions.length ? (
          <Stack space="space.100">
            <Text weight="medium">Do this next</Text>
            <Stack space="space.050">
              {nextActions.map((action, index) => (
                <Inline key={action.id} space="space.100" alignBlock="start">
                  <Text weight="bold">{index + 1}.</Text>
                  <Text>{action.action}</Text>
                </Inline>
              ))}
            </Stack>
          </Stack>
        ) : null}

        <Stack space="space.100">
          <Inline space="space.100">
            <Button onClick={() => setShowBrief(!showBrief)}>
              {showBrief ? 'Hide handoff brief' : 'Show handoff brief'}
            </Button>
          </Inline>
          {showBrief ? <CodeBlock text={data.brief} /> : null}
        </Stack>

        <Text size="small" color="color.text.subtlest">
          {data.counts ? `${data.counts.pass} checks passed, ${data.counts.warn} to watch, ${data.counts.fail} to fix` : ''}
        </Text>
      </Stack>
    </Box>
  );
};

ForgeReconciler.render(<App />);
