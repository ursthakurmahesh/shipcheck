# ShipCheck - what was built, so you can talk about it

One page. If a judge or a recruiter asks "walk me through this", this is the honest answer.

## In one line
A Jira app that scores whether an issue is really ready to ship, using the context already in Jira, and gives the same score to agents over MCP.

## What exists
- Forge app on Atlassian's platform (app id ari:cloud:ecosystem::app/8698edea-bbf6-40ee-8390-a82cc43c210b), installed on a Jira site.
- Issue panel: score out of 100, band, every failing check with evidence, top three actions, and a handoff brief.
- Project page: every open issue scored and sorted worst first, with counts by band and the project average.
- MCP module with three tools: score an issue, write a handoff brief, list a project's at-risk issues.
- 17 unit tests on the scoring engine; `forge lint` clean.

## How it works, in the words you would use
"Jira gives you a status, and a status can lie. I read the things a person would check by hand - is anything blocking this, are there acceptance criteria, is it overdue, who owns it, has anyone touched it in two weeks, does the sprint end before it can finish - and turn that into a score where every deducted point names the artefact that caused it. It is a pure function over the issue data, so the same issue always scores the same, and it is unit tested. No model in the loop, no paid API, so it runs free."

## Why no LLM
A number a team is asked to trust should not change because a model felt different that morning. The hard part of readiness is assembling the context, not reasoning about it.

## The one honest limitation
The acceptance-criteria check is a text heuristic: it looks for explicit criteria, done-checklists or given/when/then. If a team uses a different template it can be made stricter; the panel names the check, so nobody is misled about what failed.

## Things to say if asked "what was hard"
- Custom field ids differ per site, so story points and sprint are resolved by display name (expand=names / the field list) and the check degrades to "not evaluated" rather than failing wrongly.
- The project page scores up to 50 issues from one search call instead of N+1 REST calls.
- Keeping one engine behind three surfaces so the panel, the page and the agent tools can never disagree.
