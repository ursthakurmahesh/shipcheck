/**
 * Deterministic handoff brief. The point is that a teammate picking this up
 * (or an agent reading the MCP tool output) gets the state of the work in one
 * block, with no interpretation layer between them and the Jira data.
 */

const DONE = new Set(['done', 'complete', 'completed', 'closed', 'resolved']);

function day(value) {
  if (!value) return 'not set';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toISOString().slice(0, 10);
}

export function buildBrief(ctx, result) {
  const lines = [];
  lines.push(`SHIP CHECK - ${ctx.key} ${ctx.summary || ''}`.trim());
  lines.push(
    [
      `Status: ${ctx.statusName || 'unknown'}`,
      `Owner: ${ctx.assigneeName || 'unassigned'}`,
      ctx.sprint ? `Sprint: ${ctx.sprint.name} (ends ${day(ctx.sprint.endDate)})` : 'Sprint: none',
      `Due: ${ctx.dueDate || 'none'}`,
    ].join(' | ')
  );
  lines.push(`Readiness: ${result.score}/100 - ${result.bandLabel}`);
  lines.push('');

  const blockers = (ctx.blockedBy || []).filter((b) => !DONE.has(String(b.statusCategory).toLowerCase()));
  lines.push(
    blockers.length
      ? `Blocked by: ${blockers.map((b) => `${b.key} (${b.statusName || 'open'})`).join(', ')}`
      : 'Blocked by: nothing open'
  );

  const openSubs = (ctx.subtasks || []).filter((s) => !DONE.has(String(s.statusCategory).toLowerCase()));
  if ((ctx.subtasks || []).length) {
    lines.push(
      `Sub-tasks: ${openSubs.length} of ${ctx.subtasks.length} still open${
        openSubs.length ? ` (${openSubs.map((s) => s.key).join(', ')})` : ''
      }`
    );
  }

  if (result.failing.length) {
    lines.push('');
    lines.push('What is holding it back:');
    for (const check of result.failing) {
      lines.push(`- ${check.label} (${check.verdict}, -${check.points}): ${check.detail}`);
    }
  }

  if (result.nextActions.length) {
    lines.push('');
    lines.push('Next actions:');
    result.nextActions.forEach((action, index) => lines.push(`${index + 1}. ${action.action}`));
  }

  lines.push('');
  lines.push(`Last activity: ${day(ctx.lastActivityAt)} | Evaluated: ${day(result.evaluatedAt)}`);
  return lines.join('\n');
}
