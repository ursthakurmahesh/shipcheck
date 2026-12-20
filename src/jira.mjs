import api, { route } from '@forge/api';

const JSON_HEADERS = { Accept: 'application/json', 'Content-Type': 'application/json' };

async function request(path, init = {}) {
  // Forge requires routes built with the `route` tag so interpolated values are encoded.
  const response = await api.asApp().requestJira(path, {
    ...init,
    headers: { ...JSON_HEADERS, ...(init.headers || {}) },
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Jira ${init.method || 'GET'} ${String(path)} failed (${response.status}): ${text.slice(0, 300)}`);
  }
  return response.json();
}

export async function fetchIssue(issueKey) {
  const issue = await request(route`/rest/api/3/issue/${issueKey}?expand=names&fields=*all`);
  return { issue, names: issue.names || {} };
}

export async function fetchComments(issueKey, maxResults = 10) {
  try {
    const data = await request(
      route`/rest/api/3/issue/${issueKey}/comment?maxResults=${maxResults}&orderBy=-created`
    );
    return data.comments || [];
  } catch (error) {
    return [];
  }
}

let cachedFieldIds = null;

export async function getFieldIds() {
  if (cachedFieldIds) return cachedFieldIds;
  const fields = await request(route`/rest/api/3/field`);
  const find = (pattern) => {
    const match = (fields || []).find((field) => pattern.test(field.name || ''));
    return match ? match.id : null;
  };
  cachedFieldIds = { storyPoints: find(/^story points?$/i), sprint: find(/^sprint$/i) };
  return cachedFieldIds;
}

export async function searchProjectIssues(projectKey, { limit = 40 } = {}) {
  const fieldIds = await getFieldIds();
  const fields = [
    'summary',
    'status',
    'assignee',
    'duedate',
    'updated',
    'created',
    'issuelinks',
    'subtasks',
    'description',
    'timeoriginalestimate',
    'issuetype',
    'project',
  ];
  if (fieldIds.storyPoints) fields.push(fieldIds.storyPoints);
  if (fieldIds.sprint) fields.push(fieldIds.sprint);

  const jql = `project = "${projectKey.replace(/"/g, '')}" AND statusCategory != Done AND issuetype != Sub-task ORDER BY updated DESC`;
  const data = await request(route`/rest/api/3/search/jql`, {
    method: 'POST',
    body: JSON.stringify({ jql, fields, maxResults: limit }),
  });
  return data.issues || [];
}
