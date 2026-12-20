/**
 * Turns raw Jira REST payloads into the flat, predictable shape the scoring
 * engine works on. Keeping this translation in one place means the engine never
 * needs to know about ADF, status categories or custom field ids.
 */

export function adfToText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(adfToText).join('');
  const type = node.type;
  const inner = (node.content || []).map(adfToText).join('');
  switch (type) {
    case 'text':
      return node.text || '';
    case 'hardBreak':
      return '\n';
    case 'paragraph':
    case 'heading':
      return inner + '\n';
    case 'listItem':
      return '- ' + inner;
    case 'taskItem':
      return (node.attrs && node.attrs.state === 'DONE' ? '- [x] ' : '- [ ] ') + inner + '\n';
    case 'taskList':
    case 'bulletList':
    case 'orderedList':
      return inner;
    case 'codeBlock':
      return inner + '\n';
    default:
      return inner;
  }
}

function statusOf(obj) {
  const status = (obj && obj.fields && obj.fields.status) || {};
  return {
    statusName: status.name || null,
    statusCategory:
      (status.statusCategory && (status.statusCategory.key || status.statusCategory.name)) || '',
  };
}

function pickSprint(value) {
  if (!value) return null;
  const list = Array.isArray(value) ? value : [value];
  if (!list.length) return null;
  const active = list.find((s) => s && s.state === 'active');
  const chosen = active || list[list.length - 1];
  if (!chosen) return null;
  return {
    name: chosen.name || 'Sprint',
    state: chosen.state || 'unknown',
    endDate: chosen.endDate || null,
    startDate: chosen.startDate || null,
  };
}

function findFieldId(names, pattern) {
  if (!names) return null;
  return Object.keys(names).find((id) => pattern.test(names[id] || '')) || null;
}

/**
 * @param {object} issue Jira REST issue object (with fields)
 * @param {object} options
 * @param {object} [options.names] field id -> display name map (from ?expand=names)
 * @param {Array}  [options.comments] raw comment objects, newest first
 * @param {object} [options.fieldIds] {storyPoints, sprint} pre-resolved ids
 */
export function normalizeIssue(issue, options = {}) {
  const f = (issue && issue.fields) || {};
  const names = options.names || {};
  const fieldIds = options.fieldIds || {};
  const storyPointsId = fieldIds.storyPoints || findFieldId(names, /^story points?$/i);
  const sprintId = fieldIds.sprint || findFieldId(names, /^sprint$/i);
  const { statusName, statusCategory } = statusOf(issue);

  const comments = Array.isArray(options.comments)
    ? options.comments.map((c) => ({
        author: (c.author && c.author.displayName) || 'unknown',
        created: c.created || null,
        text: adfToText(c.body),
      }))
    : null;

  const blockedBy = [];
  const dependencies = [];
  for (const link of f.issuelinks || []) {
    const type = link.type || {};
    const other = link.inwardIssue || link.outwardIssue;
    if (!other) continue;
    const otherStatus = statusOf(other);
    const entry = {
      key: other.key,
      summary: (other.fields && other.fields.summary) || '',
      projectKey: other.fields && other.fields.project ? other.fields.project.key : null,
      type: type.name || '',
      statusName: otherStatus.statusName,
      statusCategory: otherStatus.statusCategory,
    };
    const inwardText = `${type.inward || ''} ${type.name || ''}`;
    if (link.inwardIssue && /blocked by|blocks/i.test(inwardText)) {
      blockedBy.push(entry);
    } else if (/depend|block/i.test(type.name || '')) {
      // Only real dependency link types count. "relates to", "cloners" and
      // similar are context, not prerequisites, and counting them would make
      // almost every issue look dependent on another project.
      dependencies.push(entry);
    }
  }

  const subtasks = (f.subtasks || []).map((s) => ({
    key: s.key,
    summary: (s.fields && s.fields.summary) || '',
    ...statusOf(s),
  }));

  const descriptionText = adfToText(f.description);
  const latestComment = comments && comments.length ? comments[0].created : null;
  const updated = f.updated || null;
  const lastActivityAt =
    latestComment && updated
      ? new Date(latestComment) > new Date(updated)
        ? latestComment
        : updated
      : latestComment || updated;

  return {
    key: issue && issue.key,
    summary: f.summary || '',
    issueType: (f.issuetype && f.issuetype.name) || null,
    projectKey: (f.project && f.project.key) || null,
    statusName,
    statusCategory,
    assigneeName: (f.assignee && f.assignee.displayName) || null,
    reporterName: (f.reporter && f.reporter.displayName) || null,
    priority: (f.priority && f.priority.name) || null,
    dueDate: f.duedate || null,
    created: f.created || null,
    updated,
    lastActivityAt,
    descriptionText,
    storyPoints:
      storyPointsId && f[storyPointsId] !== undefined && f[storyPointsId] !== null
        ? Number(f[storyPointsId])
        : null,
    originalEstimateSeconds: f.timeoriginalestimate || null,
    sprint: pickSprint(sprintId ? f[sprintId] : null),
    subtasks,
    blockedBy,
    dependencies,
    comments,
    labels: f.labels || [],
    now: options.now || new Date().toISOString(),
  };
}
