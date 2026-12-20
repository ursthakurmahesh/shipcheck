import { checkIssue, checkProject } from './service.mjs';

/**
 * Rovo MCP tools. Each action returns a plain object; the MCP layer serialises
 * it back to the agent, so the field names here are the contract the agent sees.
 */

export async function scoreIssue(payload = {}) {
  const issueKey = payload.issueKey || (payload.context && payload.context.jira && payload.context.jira.issueKey);
  try {
    const result = await checkIssue(issueKey);
    return {
      issueKey: result.issue.key,
      summary: result.issue.summary,
      score: result.score,
      band: result.band,
      bandLabel: result.bandLabel,
      headline: `${result.issue.key} scores ${result.score}/100 (${result.bandLabel}).`,
      failing: result.failing.map((check) => ({
        id: check.id,
        label: check.label,
        verdict: check.verdict,
        points: check.points,
        detail: check.detail,
      })),
      nextActions: result.nextActions.map((action) => action.action),
    };
  } catch (error) {
    return { error: error.message, issueKey };
  }
}

export async function handoffBrief(payload = {}) {
  const issueKey = payload.issueKey || (payload.context && payload.context.jira && payload.context.jira.issueKey);
  try {
    const result = await checkIssue(issueKey);
    return { issueKey: result.issue.key, score: result.score, band: result.band, brief: result.brief };
  } catch (error) {
    return { error: error.message, issueKey };
  }
}

export async function projectRisks(payload = {}) {
  const projectKey =
    payload.projectKey || (payload.context && payload.context.jira && payload.context.jira.projectKey);
  const limit = Math.min(Number(payload.limit) || 25, 50);
  try {
    const result = await checkProject(projectKey, { limit });
    return {
      projectKey: result.projectKey,
      total: result.total,
      averageScore: result.averageScore,
      counts: result.counts,
      headline: `${result.total} open issues in ${result.projectKey}: ${result.counts.notReady} not ready, ${result.counts.atRisk} at risk, average ${result.averageScore}/100.`,
      issues: result.issues.map((issue) => ({
        key: issue.key,
        summary: issue.summary,
        score: issue.score,
        band: issue.band,
        topIssue: issue.topIssue,
      })),
    };
  } catch (error) {
    return { error: error.message, projectKey };
  }
}
