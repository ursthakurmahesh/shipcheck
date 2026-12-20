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
  useProductContext,
} from '@forge/react';

const bandAppearance = (band) => (band === 'ready' ? 'success' : band === 'at-risk' ? 'warning' : 'danger');

const IssueRow = ({ issue }) => (
  <Box padding="space.100">
    <Inline space="space.150" alignBlock="center" spread="space-between">
      <Inline space="space.150" alignBlock="center">
        <Lozenge appearance={bandAppearance(issue.band)}>{issue.score}</Lozenge>
        <Text weight="medium">{issue.key}</Text>
        <Text>{issue.summary}</Text>
      </Inline>
      <Inline space="space.150" alignBlock="center">
        <Text size="small" color="color.text.subtle">
          {issue.assignee || 'unassigned'}
        </Text>
        <Text size="small" color="color.text.subtle">
          {issue.topIssue || 'nothing outstanding'}
        </Text>
      </Inline>
    </Inline>
  </Box>
);

const App = () => {
  const context = useProductContext();
  const projectKey = context && context.extension && context.extension.project ? context.extension.project.key : null;
  const [state, setState] = useState({ status: 'loading' });

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const data = await invoke('getProjectRisks', { limit: 25 });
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
      <Box padding="space.400">
        <Inline space="space.100" alignBlock="center">
          <Spinner size="small" />
          <Text>Scoring every open issue in {projectKey || 'this project'}...</Text>
        </Inline>
      </Box>
    );
  }

  if (state.status === 'error') {
    return (
      <Box padding="space.400">
        <SectionMessage appearance="error" title="ShipCheck could not read this project">
          <Text>{state.message}</Text>
        </SectionMessage>
      </Box>
    );
  }

  const data = state.data;

  return (
    <Box padding="space.400">
      <Stack space="space.300">
        <Inline space="space.200" alignBlock="center" spread="space-between">
          <Stack space="space.050">
            <Heading size="medium">ShipCheck</Heading>
            <Text color="color.text.subtle">
              Every open issue in {data.projectKey}, scored against the context already in Jira.
            </Text>
          </Stack>
          <Button onClick={load}>Rescore</Button>
        </Inline>

        <Stack space="space.100">
          <Inline space="space.400">
            <Stack space="space.0">
              <Text size="small" color="color.text.subtle">
                Average readiness
              </Text>
              <Heading size="small">{data.averageScore}/100</Heading>
            </Stack>
            <Stack space="space.0">
              <Text size="small" color="color.text.subtle">
                Not ready
              </Text>
              <Heading size="small">{data.counts.notReady}</Heading>
            </Stack>
            <Stack space="space.0">
              <Text size="small" color="color.text.subtle">
                At risk
              </Text>
              <Heading size="small">{data.counts.atRisk}</Heading>
            </Stack>
            <Stack space="space.0">
              <Text size="small" color="color.text.subtle">
                Ready
              </Text>
              <Heading size="small">{data.counts.ready}</Heading>
            </Stack>
          </Inline>
          <ProgressBar
            value={Math.max(0, Math.min(1, data.averageScore / 100))}
            ariaLabel={`Average readiness ${data.averageScore} out of 100`}
          />
        </Stack>

        {data.issues.length ? (
          <Stack space="space.0">
            {data.issues.map((issue) => (
              <IssueRow key={issue.key} issue={issue} />
            ))}
          </Stack>
        ) : (
          <SectionMessage appearance="info" title="No open issues">
            <Text>There is nothing open in this project to score.</Text>
          </SectionMessage>
        )}
      </Stack>
    </Box>
  );
};

ForgeReconciler.render(<App />);
