# ShipCheck for Jira

## Tagline
A readiness score for every Jira issue, built from the context already in Jira - and exposed to agents over MCP.

## Inspiration
Every team has the same conversation before a release: "is this actually done?" Jira answers with a status, and the status lies. An issue can sit in "In Review" for three weeks with an open blocker, no acceptance criteria, nobody assigned and a due date that passed on Tuesday - and it looks exactly as healthy on the board as the one that is genuinely finished. The context that would settle the question is already in Jira: links, sub-tasks, sprints, due dates, descriptions, comments. Nobody assembles it.

Codegeist's theme is context - knowing what to do, not just being able to think. ShipCheck takes that literally: it assembles the context a person would check by hand, scores it, and shows the evidence behind every point it deducts.

## What it does
ShipCheck adds two surfaces to Jira and one agent surface:

**Issue panel.** On any issue, a panel shows a 0-100 readiness score, a band (Ready / At risk / Not ready), every failing check with its evidence ("2 blockers still open: SCRUM-12 (In Review), SCRUM-18 (To Do)"), the top three actions that would raise the score, and a handoff brief for whoever picks the work up next.

**Project page.** Every open issue in a project, scored and sorted worst first, with counts by band and the project's average readiness. This is the view a lead actually wants the morning of a release: not what is in progress, but what is least ready.

**Rovo MCP server.** The same engine as three tools an agent can call: `shipcheck-score-issue`, `shipcheck-handoff-brief`, `shipcheck-project-risks`. An agent asked "what is at risk in SCRUM?" can call the tool and get the scored list rather than guessing from issue titles. The tools are declared in the app's `rovo:mcp` module and are available to custom agents in Rovo Studio and to third-party MCP clients.

## The rules
Ten checks, fixed weights, score = 100 minus deductions, floored at zero.

- Unresolved blockers (25): an "is blocked by" link that is not done.
- Acceptance criteria (15): no criteria, done-checklist or given/when/then in the description.
- Due date (15): overdue, or due within two days and not started.
- Open sub-tasks (12).
- Ownership (10): unassigned.
- Activity (10): nothing written for 14 days while still open.
- Sprint runway (10): the sprint ends in three days and the issue has not started.
- Waiting on someone (8): a recent comment says waiting on / blocked on / awaiting.
- Cross-project dependency (7): an open dependency owned by another project.
- Estimate (6): no story points and no original estimate.

Every check returns the evidence it used, so a person can argue with one line instead of the whole number.

## How we built it
Atlassian Forge, two UI Kit surfaces and one MCP module, all in one Node app. The scoring engine is a pure function over a normalised issue context - no network, no clock reads, no randomness - so the same issue always scores the same way and the rules can be unit tested (17 tests). A separate normalisation layer turns Jira REST payloads (ADF documents, status categories, issue links, sprint and story-point custom fields found by field name rather than hardcoded ids) into that context. The MCP actions and the UI resolvers call the same service function, so the panel, the project page and the agent tools can never disagree.

No LLMs, no external APIs, no keys: it runs entirely on Forge functions and the Jira REST API, inside the free tier.

## Challenges
- Custom field ids differ per site, so story points and sprint are resolved from `expand=names` (or `/rest/api/3/field`) by display name, and the checks degrade to "not evaluated" rather than failing wrongly when a field is absent.
- The project page needs many issues scored without N+1 REST calls; it uses one `search/jql` call with the resolved custom fields and scores locally.
- Making a score defensible: the design constraint was that every deducted point must name the artefact that caused it.

## Accomplishments
- A score that survives "why is this 62?" - every point traces to a blocker, a date or a comment.
- One engine, three surfaces, no drift between them.
- Fully deterministic and fully tested, on free infrastructure.

## What we learned
Readiness is a data-assembly problem before it is an AI problem. The useful part was deciding which context actually predicts a slip - blockers, runway and ownership turned out to matter more than anything a model would add.

## What's next
Configurable rule weights per project, a Jira automation trigger so a low score can block a transition, and a portfolio view across projects.

## Built with
Atlassian Forge, UI Kit, Node.js, Jira REST API v3, Rovo MCP, node:test.
