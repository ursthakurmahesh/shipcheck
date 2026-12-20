import Resolver from '@forge/resolver';
import { checkIssue, checkProject } from './service.mjs';

const resolver = new Resolver();

resolver.define('getIssueCheck', async (req) => {
  const issueKey = (req && req.context && req.context.extension && req.context.extension.issue && req.context.extension.issue.key) || (req && req.payload && req.payload.issueKey);
  return checkIssue(issueKey);
});

resolver.define('getProjectRisks', async (req) => {
  const projectKey = (req && req.context && req.context.extension && req.context.extension.project && req.context.extension.project.key) || (req && req.payload && req.payload.projectKey);
  const limit = Math.min(Number(req && req.payload && req.payload.limit) || 25, 50);
  return checkProject(projectKey, { limit });
});

export const handler = resolver.getDefinitions();
