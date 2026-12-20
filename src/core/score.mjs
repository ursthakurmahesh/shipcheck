/**
 * ShipCheck scoring engine.
 *
 * Pure functions only: every rule takes the normalised issue context built by
 * context.mjs and returns a verdict with the evidence that produced it. No
 * network, no clock reads, no randomness - the same context always produces
 * the same score, which is what makes the number safe to put in front of a
 * team and testable in isolation.
 */

export const RULES = [
  {
    id: 'blockers',
    label: 'Unresolved blockers',
    weight: 25,
    action: 'Resolve or unlink the blocking issues before this moves to review.',
  },
  {
    id: 'acceptance',
    label: 'Acceptance criteria',
    weight: 15,
    action: 'Add explicit acceptance criteria or a definition-of-done checklist.',
  },
  {
    id: 'dueDate',
    label: 'Due date pressure',
    weight: 15,
    action: 'Re-plan the due date or narrow the scope to what still fits.',
  },
  {
    id: 'subtasks',
    label: 'Open sub-tasks',
    weight: 12,
    action: 'Close the remaining sub-tasks or move them out of this issue.',
  },
  {
    id: 'assignee',
    label: 'Ownership',
    weight: 10,
    action: 'Assign an owner so the work has someone accountable for it.',
  },
  {
    id: 'staleness',
    label: 'Activity',
    weight: 10,
    action: 'Post a status update - nobody can see progress that is not written down.',
  },
  {
    id: 'sprint',
    label: 'Sprint runway',
    weight: 10,
    action: 'Either start the work or pull it out of the sprint before it slips.',
  },
  {
    id: 'waiting',
    label: 'Waiting on someone',
    weight: 8,
    action: 'Chase the answer you are waiting on, or record that it landed.',
  },
  {
    id: 'dependencies',
    label: 'Cross-project dependencies',
    weight: 7,
    action: 'Confirm the upstream issue is still on track with its owner.',
  },
  {
    id: 'estimate',
    label: 'Estimate',
    weight: 6,
    action: 'Add an estimate so the work can be planned against the sprint.',
  },
];

const BAND_READY = 85;
const BAND_AT_RISK = 65;

const DONE_CATEGORIES = new Set(['done', 'complete', 'completed', 'closed', 'resolved']);
const IN_PROGRESS_CATEGORIES = new Set(['indeterminate', 'in progress', 'in-progress', 'started']);

export function isDone(category) {
  return DONE_CATEGORIES.has(String(category || '').toLowerCase());
}

export function isInProgress(category) {
  return IN_PROGRESS_CATEGORIES.has(String(category || '').toLowerCase());
}

const AC_PATTERNS = [
  /acceptance criteria/i,
  /definition of done/i,
  /- \[ \]/,
  /\bgiven\b[\s\S]{0,200}\bwhen\b[\s\S]{0,200}\bthen\b/i,
  /\bshould\b[\s\S]{0,80}\bwhen\b/i,
];

export function hasAcceptanceCriteria(text) {
  if (!text || text.trim().length < 20) return false;
  return AC_PATTERNS.some((re) => re.test(text));
}

const WAITING_PATTERN = /\b(waiting on|blocked on|blocked by|pending|awaiting|need(s)? input from)\b/i;

function daysBetween(later, earlier) {
  return (later - earlier) / 86400000;
}

function parseDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function startOfDay(d) {
  const copy = new Date(d.getTime());
  copy.setUTCHours(0, 0, 0, 0);
  return copy;
}

/**
 * @param {object} ctx normalised issue context (see context.mjs)
 * @param {object} [options]
 * @param {Date}   [options.now] evaluation clock; defaults to ctx.now or Date.now()
 */
export function evaluate(ctx, options = {}) {
  const now = options.now ? new Date(options.now) : ctx.now ? new Date(ctx.now) : new Date();
  const checks = [];
  const add = (id, verdict, detail, extra = {}) => {
    const rule = RULES.find((r) => r.id === id);
    const points =
      verdict === 'fail' ? rule.weight : verdict === 'warn' ? Math.round(rule.weight / 2) : 0;
    checks.push({
      id,
      label: rule.label,
      weight: rule.weight,
      verdict,
      points,
      detail,
      action: verdict === 'pass' ? null : rule.action,
      ...extra,
    });
  };

  // 1. Unresolved blockers ("is blocked by" links that are not done).
  const openBlockers = (ctx.blockedBy || []).filter((b) => !isDone(b.statusCategory));
  if (openBlockers.length) {
    add(
      'blockers',
      'fail',
      `${openBlockers.length} blocker${openBlockers.length > 1 ? 's' : ''} still open: ${openBlockers
        .map((b) => `${b.key} (${b.statusName || b.statusCategory || 'open'})`)
        .join(', ')}`,
      { evidence: openBlockers.map((b) => ({ key: b.key, status: b.statusName })) }
    );
  } else if ((ctx.blockedBy || []).length) {
    add('blockers', 'pass', `All ${ctx.blockedBy.length} linked blocker(s) are done.`);
  } else {
    add('blockers', 'pass', 'No blocking links on this issue.');
  }

  // 2. Acceptance criteria in the description.
  if (isDone(ctx.statusCategory)) {
    add('acceptance', 'pass', 'Issue is already done; criteria no longer gate it.');
  } else if (hasAcceptanceCriteria(ctx.descriptionText)) {
    add('acceptance', 'pass', 'Description states acceptance criteria or a done checklist.');
  } else {
    add(
      'acceptance',
      'fail',
      'No acceptance criteria or done checklist found in the description, so "finished" is a matter of opinion.'
    );
  }

  // 3. Due date pressure.
  const due = parseDate(ctx.dueDate);
  if (!due || isDone(ctx.statusCategory)) {
    add(
      'dueDate',
      'pass',
      due ? 'Issue is done.' : 'No due date set, so nothing is counted as overdue.'
    );
  } else {
    const daysLeft = daysBetween(startOfDay(due), startOfDay(now));
    if (daysLeft < 0) {
      add('dueDate', 'fail', `Overdue by ${Math.abs(Math.round(daysLeft))} day(s) (due ${ctx.dueDate}).`);
    } else if (daysLeft <= 2 && !isInProgress(ctx.statusCategory)) {
      add(
        'dueDate',
        'warn',
        `Due in ${Math.round(daysLeft)} day(s) and the issue has not started yet (due ${ctx.dueDate}).`
      );
    } else {
      add('dueDate', 'pass', `${Math.round(daysLeft)} day(s) of runway before ${ctx.dueDate}.`);
    }
  }

  // 4. Open sub-tasks.
  const openSubs = (ctx.subtasks || []).filter((s) => !isDone(s.statusCategory));
  if (!(ctx.subtasks || []).length) {
    add('subtasks', 'pass', 'No sub-tasks, so nothing is hiding inside this issue.');
  } else if (openSubs.length) {
    add(
      'subtasks',
      'fail',
      `${openSubs.length} of ${ctx.subtasks.length} sub-tasks still open: ${openSubs
        .map((s) => s.key)
        .join(', ')}`,
      { evidence: openSubs.map((s) => ({ key: s.key, status: s.statusName })) }
    );
  } else {
    add('subtasks', 'pass', `All ${ctx.subtasks.length} sub-tasks are done.`);
  }

  // 5. Ownership.
  if (ctx.assigneeName) {
    add('assignee', 'pass', `Owned by ${ctx.assigneeName}.`);
  } else if (isDone(ctx.statusCategory)) {
    add('assignee', 'pass', 'Issue is done, so it needs no owner.');
  } else {
    add('assignee', 'fail', 'Unassigned - no single person is accountable for it.');
  }

  // 6. Activity / staleness.
  const lastTouched = parseDate(ctx.lastActivityAt || ctx.updated);
  if (!lastTouched) {
    add('staleness', 'pass', 'No activity timestamp available to judge.');
  } else if (isDone(ctx.statusCategory)) {
    add('staleness', 'pass', 'Issue is done.');
  } else {
    const quietDays = Math.round(daysBetween(now, lastTouched));
    if (quietDays >= 14) {
      add('staleness', 'fail', `No comment or update for ${quietDays} days while still open.`);
    } else if (quietDays >= 7) {
      add('staleness', 'warn', `Quiet for ${quietDays} days - progress may be stalled.`);
    } else {
      add('staleness', 'pass', `Activity ${quietDays === 0 ? 'today' : `${quietDays} day(s) ago`}.`);
    }
  }

  // 7. Sprint runway.
  const sprint = ctx.sprint;
  if (!sprint || sprint.state !== 'active' || !sprint.endDate || isDone(ctx.statusCategory)) {
    add(
      'sprint',
      'pass',
      sprint && sprint.state === 'active' ? 'Sprint has no end date to measure.' : 'Not gating an active sprint.'
    );
  } else {
    const end = parseDate(sprint.endDate);
    const daysToEnd = end ? daysBetween(end, now) : null;
    if (daysToEnd === null) {
      add('sprint', 'pass', 'Sprint end date unreadable.');
    } else if (daysToEnd <= 3 && !isInProgress(ctx.statusCategory)) {
      add(
        'sprint',
        'fail',
        `${sprint.name} ends in ${Math.max(0, Math.round(daysToEnd))} day(s) and this issue has not started.`
      );
    } else if (daysToEnd <= 3) {
      add(
        'sprint',
        'warn',
        `${sprint.name} ends in ${Math.max(0, Math.round(daysToEnd))} day(s) and the issue is still in progress.`
      );
    } else {
      add('sprint', 'pass', `${Math.round(daysToEnd)} day(s) left in ${sprint.name}.`);
    }
  }

  // 8. Waiting on a person (only when comments were fetched).
  if (Array.isArray(ctx.comments)) {
    const recent = ctx.comments.slice(0, 3);
    const waiting = recent.find((c) => WAITING_PATTERN.test(c.text || ''));
    if (waiting && !isDone(ctx.statusCategory)) {
      add(
        'waiting',
        'warn',
        `The latest thread is waiting on someone: "${trimQuote(waiting.text)}" - ${waiting.author || 'unknown'}, ${formatDay(waiting.created)}.`
      );
    } else {
      add('waiting', 'pass', 'No recent comment is waiting on another person.');
    }
  }

  // 9. Cross-project dependency links.
  const crossProject = (ctx.dependencies || []).filter(
    (d) => !isDone(d.statusCategory) && d.projectKey && d.projectKey !== ctx.projectKey
  );
  if (!crossProject.length) {
    add('dependencies', 'pass', 'No open dependencies owned by another project.');
  } else {
    add(
      'dependencies',
      'warn',
      `Depends on ${crossProject.map((d) => `${d.key} (${d.projectKey})`).join(', ')} - outside this project's control.`,
      { evidence: crossProject.map((d) => ({ key: d.key, project: d.projectKey })) }
    );
  }

  // 10. Estimate.
  if (isDone(ctx.statusCategory)) {
    add('estimate', 'pass', 'Issue is done.');
  } else if (ctx.storyPoints !== null && ctx.storyPoints !== undefined) {
    add('estimate', 'pass', `Estimated at ${ctx.storyPoints} story point(s).`);
  } else if (ctx.originalEstimateSeconds) {
    add(
      'estimate',
      'pass',
      `Estimated at ${Math.round((ctx.originalEstimateSeconds / 3600) * 10) / 10} hour(s).`
    );
  } else {
    add('estimate', 'fail', 'No estimate on the issue, so the sprint cannot size it.');
  }

  const deductions = checks.reduce((sum, c) => sum + c.points, 0);
  const score = Math.max(0, Math.min(100, 100 - deductions));
  const band = score >= BAND_READY ? 'ready' : score >= BAND_AT_RISK ? 'at-risk' : 'not-ready';

  const failing = checks
    .filter((c) => c.verdict !== 'pass')
    .sort((a, b) => b.points - a.points || a.label.localeCompare(b.label));

  return {
    key: ctx.key,
    summary: ctx.summary,
    score,
    band,
    bandLabel: band === 'ready' ? 'Ready to ship' : band === 'at-risk' ? 'At risk' : 'Not ready',
    checks,
    failing,
    deductions,
    nextActions: failing.slice(0, 3).map((c) => ({ id: c.id, action: c.action, detail: c.detail })),
    counts: {
      pass: checks.filter((c) => c.verdict === 'pass').length,
      warn: checks.filter((c) => c.verdict === 'warn').length,
      fail: checks.filter((c) => c.verdict === 'fail').length,
    },
    evaluatedAt: now.toISOString(),
  };
}

function trimQuote(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  return clean.length > 120 ? `${clean.slice(0, 117)}...` : clean;
}

function formatDay(value) {
  const d = parseDate(value);
  if (!d) return 'undated';
  return d.toISOString().slice(0, 10);
}

export function scoreContext(ctx, options) {
  return evaluate(ctx, options);
}
