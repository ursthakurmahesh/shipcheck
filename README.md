# ShipCheck for Jira

**ShipCheck answers one question in the place the work already lives: is this issue actually ready to ship, and if not, what exactly is missing?**

Jira is good at telling you what state an issue is in. It is bad at telling you whether that state means anything: the issue that is "In Review" with three open blockers, no acceptance criteria and a due date that passed on Tuesday looks exactly as healthy as the one that is genuinely done. ShipCheck reads the context already attached to the issue - links, sub-tasks, sprint, due date, description, activity, ownership - and turns it into a readiness score you can defend line by line.

Built for Codegeist 2026, category **Apps for Software Teams**.

- Installation link for judges: **<INSTALL_LINK>**
- Demo video: **<VIDEO_LINK>**
- Bonus categories: **Best app with Atlassian MCP** (the app exposes a `rovo:mcp` module with three tools)

## What it does

Two surfaces, one scoring engine:

1. **Issue panel** (`jira:issuePanel`) - on any Jira issue, shows a 0-100 readiness score, a band (Ready / At risk / Not ready), every failing check with the evidence behind it, the top three actions that would raise the score, and a one-click handoff brief for whoever picks the work up next.
2. **Project page** (`jira:projectPage`) - every open issue in a project, scored and sorted worst first, with counts by band and the average readiness of the project.

And one agent surface:

3. **Rovo MCP server** (`rovo:mcp`) - the same engine exposed as three tools an agent can call: `shipcheck-score-issue`, `shipcheck-handoff-brief`, `shipcheck-project-risks`.

## The rules

Ten checks, each with a fixed weight. The score is `100 - sum(points)`, floored at 0. Nothing is random, nothing is time-dependent beyond the clock you pass in, so the same issue always scores the same way.

| Check | Weight | Fails when |
| --- | --- | --- |
| Unresolved blockers | 25 | An "is blocked by" link is not in a done status |
| Acceptance criteria | 15 | The description has no criteria, done-checklist, or given/when/then |
| Due date pressure | 15 | Overdue (fail), or due within 2 days and not started (warn) |
| Open sub-tasks | 12 | Any sub-task is not done |
| Ownership | 10 | Unassigned |
| Activity | 10 | No comment or update for 14+ days (7+ days is a warn) |
| Sprint runway | 10 | Sprint ends within 3 days and the issue has not started |
| Waiting on someone | 8 | A recent comment says waiting on / blocked on / awaiting |
| Cross-project dependencies | 7 | An open dependency lives in another project |
| Estimate | 6 | No story points and no original estimate |

Bands: **85-100 Ready**, **65-84 At risk**, **0-64 Not ready**.

Every check returns the evidence it used - which blocker keys, which sub-tasks, how many days overdue - so a person can disagree with a specific line instead of the whole number.

## Why it is built this way

- **Deterministic, not generative.** A readiness number that a team is asked to trust should not change because a model felt different this morning. The engine is pure functions over a normalised issue context, which also means it is fully unit-tested (17 tests, `npm test`).
- **No paid services.** No LLM calls, no external APIs, no keys. It runs entirely on Forge functions and the Jira REST API the app already has access to, so it stays inside the free tier.
- **The brief is generated from the same data.** The handoff brief is a deterministic template, not a summary written by a model, so it cannot invent a status that Jira does not have.
- **Degrades honestly.** If comments cannot be read, the "waiting on" check is skipped rather than assumed to pass.

## How it works

```
src/
  core/score.mjs      the ten rules; pure, no I/O, fully tested
  core/context.mjs    Jira REST payload -> flat context (ADF -> text, links, sprint, custom fields)
  core/brief.mjs      deterministic handoff brief
  jira.mjs            REST calls through @forge/api (asApp)
  service.mjs         checkIssue / checkProject: fetch -> normalise -> score -> brief
  index.js            Rovo MCP action handlers
  resolvers.js        UI Kit resolvers (getIssueCheck, getProjectRisks)
  frontend/panel.jsx  issue panel (UI Kit)
  frontend/page.jsx   project page (UI Kit)
test/score.test.mjs   17 tests over the rules, ADF conversion, normalisation and the brief
```

Data comes from `/rest/api/3/issue/{key}` (`expand=names` so story points and sprint are found by name rather than a hardcoded custom field id), `/rest/api/3/issue/{key}/comment`, and `/rest/api/3/search/jql` for the project page. Scopes: `read:jira-work`, `read:jira-user`. The app never writes to Jira.

## Install and use

1. Open the installation link above and install the app on a Jira site.
2. Open any issue: the **ShipCheck** panel is in the issue panel menu (the app icon next to the activity area). It scores that issue immediately.
3. Open a project: **ShipCheck** appears in the project's app navigation and scores every open issue in it.
4. MCP: the app's tools are available to custom agents in Rovo Studio. To connect a third-party MCP client, an admin enables the tools under Apps > Sites > your site > Connected apps, then the endpoint is `https://mcp.atlassian.com/forge/8698edea-bbf6-40ee-8390-a82cc43c210b`.

Judges: the demo site has a seeded SCRUM project, so both surfaces have data to score on install. If a project has no open issues, the project page says so rather than erroring.

## Limits

- Read-only by design: ShipCheck tells you what to fix, it does not change the issue.
- The acceptance-criteria check is a text heuristic over the description. It recognises explicit criteria, done-checklists and given/when/then; a team with an unusual template can make it stricter, and the check names itself in the panel so nobody is misled about what failed.
- Story points and sprint are found by field name; on a site with renamed fields the check degrades to "pass, not evaluated" rather than failing wrongly.
- Project page scoring reads up to 50 open issues per load.

## Run it locally

```bash
npm install
npm test              # 17 unit tests, no network
forge login
forge deploy -e production
forge install --site <your-site>.atlassian.net --product jira
```

## Licence

MIT.
