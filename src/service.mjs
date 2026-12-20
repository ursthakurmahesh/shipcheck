import { evaluate } from './core/score.mjs';
import { buildBrief } from './core/brief.mjs';
import { normalizeIssue } from './core/context.mjs';
import { fetchIssue, fetchComments, searchProjectIssues, getFieldIds } from './jira.mjs';

export async function checkIssue(issueKey) {
  if (!issueKey) throw new Error('issueKey is required');
  const { issue, names } = await fetchIssue(issueKey);
  const comments = await fetchComments(issueKey);
  const ctx = normalizeIssue(issue, { names, comments });
  const result = evaluate(ctx);
  return {
    ...result,
    brief: buildBrief(ctx, result),
    issue: {
      key: ctx.key,
      summary: ctx.summary,
      status: ctx.statusName,
      statusCategory: ctx.statusCategory,
      assignee: ctx.assigneeName,
      sprint: ctx.sprint ? ctx.sprint.name : null,
      dueDate: ctx.dueDate,
      projectKey: ctx.projectKey,
    },
  };
}

export async function checkProject(projectKey, { limit = 25 } = {}) {
  if (!projectKey) throw new Error('projectKey is required');
  const [issues, fieldIds] = await Promise.all([
    searchProjectIssues(projectKey, { limit }),
    getFieldIds(),
  ]);
  const scored = issues.map((issue) => {
    const ctx = normalizeIssue(issue, { fieldIds });
    const result = evaluate(ctx);
    return {
      key: result.key,
      summary: ctx.summary,
      score: result.score,
      band: result.band,
      bandLabel: result.bandLabel,
      assignee: ctx.assigneeName,
      status: ctx.statusName,
      topIssue: result.failing.length ? result.failing[0].label : null,
      failingCount: result.failing.length,
    };
  });
  scored.sort((a, b) => a.score - b.score || a.key.localeCompare(b.key));
  const counts = {
    ready: scored.filter((i) => i.band === 'ready').length,
    atRisk: scored.filter((i) => i.band === 'at-risk').length,
    notReady: scored.filter((i) => i.band === 'not-ready').length,
  };
  return {
    projectKey,
    total: scored.length,
    counts,
    averageScore: scored.length
      ? Math.round(scored.reduce((sum, i) => sum + i.score, 0) / scored.length)
      : 100,
    issues: scored,
    evaluatedAt: new Date().toISOString(),
  };
}
