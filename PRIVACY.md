# Privacy

ShipCheck for Jira stores nothing.

- The app has no database, no external storage and no analytics of its own.
- It reads Jira issue data through the Jira REST API, using the permissions of the person viewing the page, and returns a score to the browser. That data is not retained after the request finishes.
- No data is sent to any third party. The app makes no external network calls; its only egress is to Atlassian's own Jira API.
- No personal data is stored or processed beyond what Jira itself holds, and the app never writes to Jira.

Questions: open an issue on this repository.
