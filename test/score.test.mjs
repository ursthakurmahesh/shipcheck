import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, hasAcceptanceCriteria, isDone } from '../src/core/score.mjs';
import { normalizeIssue, adfToText } from '../src/core/context.mjs';
import { buildBrief } from '../src/core/brief.mjs';

const NOW = new Date('2026-12-20T09:00:00.000Z');

function base(overrides = {}) {
  return {
    key: 'SHIP-1',
    summary: 'Add audit trail to approvals',
    projectKey: 'SHIP',
    statusName: 'In progress',
    statusCategory: 'indeterminate',
    assigneeName: 'Priya Raman',
    dueDate: null,
    updated: '2026-12-19T10:00:00.000Z',
    lastActivityAt: '2026-12-19T10:00:00.000Z',
    descriptionText:
      'We need an audit trail.\n\nAcceptance criteria:\n- [ ] every approval writes an event\n- [ ] events are queryable',
    storyPoints: 3,
    originalEstimateSeconds: null,
    sprint: { name: 'Sprint 42', state: 'active', endDate: '2027-01-02T00:00:00.000Z' },
    subtasks: [],
    blockedBy: [],
    dependencies: [],
    comments: [{ author: 'Priya Raman', created: '2026-12-19T10:00:00.000Z', text: 'Picked this up.' }],
    now: NOW.toISOString(),
    ...overrides,
  };
}

test('a complete issue is ready', () => {
  const result = evaluate(base(), { now: NOW });
  assert.equal(result.score, 100);
  assert.equal(result.band, 'ready');
  assert.equal(result.failing.length, 0);
});

test('an open blocker costs the blocker weight and names the issue', () => {
  const result = evaluate(
    base({ blockedBy: [{ key: 'SHIP-9', statusCategory: 'new', statusName: 'To Do' }] }),
    { now: NOW }
  );
  assert.equal(result.score, 75);
  assert.equal(result.band, 'at-risk');
  const blocker = result.checks.find((c) => c.id === 'blockers');
  assert.equal(blocker.verdict, 'fail');
  assert.match(blocker.detail, /SHIP-9/);
});

test('a done blocker is not a blocker', () => {
  const result = evaluate(
    base({ blockedBy: [{ key: 'SHIP-9', statusCategory: 'done', statusName: 'Done' }] }),
    { now: NOW }
  );
  assert.equal(result.checks.find((c) => c.id === 'blockers').verdict, 'pass');
});

test('overdue work fails the due date check', () => {
  const result = evaluate(base({ dueDate: '2026-12-15' }), { now: NOW });
  const due = result.checks.find((c) => c.id === 'dueDate');
  assert.equal(due.verdict, 'fail');
  assert.match(due.detail, /Overdue by 5 day/);
});

test('missing acceptance criteria is caught', () => {
  const result = evaluate(base({ descriptionText: 'Make the thing better.' }), { now: NOW });
  assert.equal(result.checks.find((c) => c.id === 'acceptance').verdict, 'fail');
});

test('unassigned work fails ownership', () => {
  const result = evaluate(base({ assigneeName: null }), { now: NOW });
  assert.equal(result.checks.find((c) => c.id === 'assignee').verdict, 'fail');
});

test('quiet work goes stale', () => {
  const result = evaluate(
    base({ updated: '2026-12-01T10:00:00.000Z', lastActivityAt: '2026-12-01T10:00:00.000Z', comments: [] }),
    { now: NOW }
  );
  assert.equal(result.checks.find((c) => c.id === 'staleness').verdict, 'fail');
});

test('sprint runway catches work that has not started', () => {
  const result = evaluate(
    base({
      statusName: 'To Do',
      statusCategory: 'new',
      sprint: { name: 'Sprint 42', state: 'active', endDate: '2026-12-22T00:00:00.000Z' },
    }),
    { now: NOW }
  );
  assert.equal(result.checks.find((c) => c.id === 'sprint').verdict, 'fail');
});

test('a recent waiting-on comment is a warning, not a failure', () => {
  const result = evaluate(
    base({ comments: [{ author: 'Sam', created: '2026-12-19T10:00:00.000Z', text: 'waiting on infra approval' }] }),
    { now: NOW }
  );
  const waiting = result.checks.find((c) => c.id === 'waiting');
  assert.equal(waiting.verdict, 'warn');
});

test('score never goes below zero', () => {
  const result = evaluate(
    base({
      assigneeName: null,
      dueDate: '2026-12-01',
      descriptionText: 'nope',
      storyPoints: null,
      updated: '2026-11-01T10:00:00.000Z',
      lastActivityAt: '2026-11-01T10:00:00.000Z',
      comments: [],
      blockedBy: [{ key: 'SHIP-9', statusCategory: 'new' }],
      subtasks: [{ key: 'SHIP-2', statusCategory: 'new' }],
      statusName: 'To Do',
      statusCategory: 'new',
      sprint: { name: 'Sprint 42', state: 'active', endDate: '2026-12-21T00:00:00.000Z' },
    }),
    { now: NOW }
  );
  assert.equal(result.score, 0);
  assert.equal(result.band, 'not-ready');
  assert.ok(result.nextActions.length <= 3);
});

test('acceptance criteria detection handles checklists and given/when/then', () => {
  assert.equal(hasAcceptanceCriteria('- [ ] something that is long enough to count'), true);
  assert.equal(
    hasAcceptanceCriteria('Given a logged in user, when they approve, then an event is written.'),
    true
  );
  assert.equal(hasAcceptanceCriteria('do the needful'), false);
});

test('ADF converts to readable text including task lists', () => {
  const text = adfToText({
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Goal: ship it' }] },
      {
        type: 'taskList',
        content: [
          { type: 'taskItem', attrs: { state: 'TODO' }, content: [{ type: 'text', text: 'write tests' }] },
          { type: 'taskItem', attrs: { state: 'DONE' }, content: [{ type: 'text', text: 'design' }] },
        ],
      },
    ],
  });
  assert.match(text, /Goal: ship it/);
  assert.match(text, /- \[ \] write tests/);
  assert.match(text, /- \[x\] design/);
});

test('normalisation maps Jira links, subtasks and custom fields', () => {
  const issue = {
    key: 'SHIP-7',
    fields: {
      summary: 'Wire up approvals',
      status: { name: 'In review', statusCategory: { key: 'indeterminate' } },
      assignee: { displayName: 'Priya Raman' },
      project: { key: 'SHIP' },
      duedate: '2026-12-24',
      updated: '2026-12-19T10:00:00.000Z',
      description: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Acceptance criteria: done' }] }] },
      issuelinks: [
        {
          type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
          inwardIssue: {
            key: 'OPS-4',
            fields: { status: { name: 'To Do', statusCategory: { key: 'new' } }, project: { key: 'OPS' } },
          },
        },
      ],
      subtasks: [{ key: 'SHIP-8', fields: { summary: 'tests', status: { name: 'Done', statusCategory: { key: 'done' } } } }],
      customfield_10016: 5,
      customfield_10020: [{ name: 'Sprint 42', state: 'active', endDate: '2027-01-02T00:00:00.000Z' }],
    },
  };
  const ctx = normalizeIssue(issue, {
    names: { customfield_10016: 'Story Points', customfield_10020: 'Sprint' },
    now: NOW.toISOString(),
  });
  assert.equal(ctx.key, 'SHIP-7');
  assert.equal(ctx.storyPoints, 5);
  assert.equal(ctx.sprint.name, 'Sprint 42');
  assert.equal(ctx.blockedBy[0].key, 'OPS-4');
  assert.equal(ctx.blockedBy[0].statusCategory, 'new');
  assert.equal(ctx.subtasks[0].statusCategory, 'done');
  assert.equal(isDone(ctx.subtasks[0].statusCategory), true);
});

test('brief carries the state, the blockers and the next actions', () => {
  const ctx = base({ blockedBy: [{ key: 'SHIP-9', statusCategory: 'new', statusName: 'To Do' }] });
  const result = evaluate(ctx, { now: NOW });
  const brief = buildBrief(ctx, result);
  assert.match(brief, /SHIP-1/);
  assert.match(brief, /Readiness: 75\/100 - At risk/);
  assert.match(brief, /Blocked by: SHIP-9 \(To Do\)/);
  assert.match(brief, /Next actions:/);
});

test('"relates to" links are context, not dependencies', () => {
  const issue = {
    key: 'SHIP-3',
    fields: {
      summary: 'Tidy up',
      status: { name: 'To Do', statusCategory: { key: 'new' } },
      project: { key: 'SHIP' },
      issuelinks: [
        {
          type: { name: 'Relates', inward: 'relates to', outward: 'relates to' },
          outwardIssue: {
            key: 'OPS-9',
            fields: { status: { name: 'To Do', statusCategory: { key: 'new' } }, project: { key: 'OPS' } },
          },
        },
      ],
    },
  };
  const ctx = normalizeIssue(issue, { now: NOW.toISOString() });
  assert.equal(ctx.dependencies.length, 0);
  const result = evaluate(ctx, { now: NOW });
  assert.equal(result.checks.find((c) => c.id === 'dependencies').verdict, 'pass');
});

test('dependency links across projects are caught', () => {
  const issue = {
    key: 'SHIP-4',
    fields: {
      summary: 'Needs the auth service',
      status: { name: 'To Do', statusCategory: { key: 'new' } },
      project: { key: 'SHIP' },
      issuelinks: [
        {
          type: { name: 'Depends', inward: 'is depended on by', outward: 'depends on' },
          outwardIssue: {
            key: 'AUTH-2',
            fields: { status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } }, project: { key: 'AUTH' } },
          },
        },
      ],
    },
  };
  const ctx = normalizeIssue(issue, { now: NOW.toISOString() });
  const result = evaluate(ctx, { now: NOW });
  assert.equal(result.checks.find((c) => c.id === 'dependencies').verdict, 'warn');
});

test('story points and sprint are found when ids are resolved up front', () => {
  const issue = {
    key: 'SHIP-5',
    fields: {
      summary: 'Sized',
      status: { name: 'To Do', statusCategory: { key: 'new' } },
      project: { key: 'SHIP' },
      customfield_10016: 8,
      customfield_10020: [{ name: 'Sprint 9', state: 'future', endDate: '2027-02-01T00:00:00.000Z' }],
    },
  };
  const ctx = normalizeIssue(issue, { fieldIds: { storyPoints: 'customfield_10016', sprint: 'customfield_10020' }, now: NOW.toISOString() });
  assert.equal(ctx.storyPoints, 8);
  assert.equal(ctx.sprint.name, 'Sprint 9');
});
