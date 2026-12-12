# Server API

Authentication endpoints (sign-up, login, logout, password reset and token refresh) use Supabase Auth directly. Privileged application routes use JSON, validate inputs on the server, check the authenticated user's role and permissions, and return paginated list responses. Errors use one shape: `{ "error": { "code": "...", "message": "...", "details": {} } }`. Expected status codes are 400, 401, 403, 404, 409, 429 and 500.

This is the planned endpoint inventory from SRS 7.2. Routes will be implemented with the corresponding feature; the inventory does not imply those handlers exist yet. `:id`, `:userId`, and `:type` are path parameters.

| Area | Method and path | Purpose |
| --- | --- | --- |
| Users | `GET /api/users` | List users |
| Users | `POST /api/users/invite` | Invite a user |
| Users | `POST /api/students/import` | Import students |
| Users | `PATCH /api/users/:id` | Update a user |
| Portals | `GET /api/sessions` | List portals |
| Portals | `POST /api/sessions` | Create a portal |
| Portals | `PUT /api/sessions/:id` | Update portal rules |
| Joining | `POST /api/sessions/:id/join-codes` | Create a join code |
| Joining | `DELETE /api/join-codes/:id` | Revoke a join code |
| Joining | `POST /api/sessions/join` | Join a portal |
| Joining | `PATCH /api/sessions/:id/members/:userId` | Update membership |
| Groups | `GET /api/groups` | List groups |
| Groups | `POST /api/groups` | Create a group |
| Groups | `PUT /api/groups/:id` | Update a draft group |
| Groups | `DELETE /api/groups/:id` | Delete a draft group |
| Invitations | `POST /api/groups/:id/invitations` | Invite a group member |
| Invitations | `PATCH /api/invitations/:id` | Accept or reject an invitation |
| Preferences | `GET /api/groups/:id/preferences` | Read ranked teacher preferences |
| Preferences | `PUT /api/groups/:id/preferences` | Replace ranked teacher preferences |
| Allocation | `POST /api/allocations/runs` | Start an allocation run |
| Allocation | `GET /api/allocations/runs/:id` | Read a run and draft results |
| Allocation | `POST /api/allocations/runs/:id/override` | Override a draft or published assignment |
| Allocation | `POST /api/allocations/runs/:id/publish` | Publish a draft run |
| Tasks | `GET /api/tasks` | List tasks |
| Tasks | `POST /api/tasks` | Create a task |
| Tasks | `PUT /api/tasks/:id` | Update a task |
| Tasks | `DELETE /api/tasks/:id` | Delete or cancel a task |
| Submissions | `POST /api/submissions/upload-url` | Request a private upload URL |
| Submissions | `POST /api/submissions` | Record a submission version |
| Submissions | `PATCH /api/submissions/:id/review` | Approve or request revisions |
| Evaluations | `PUT /api/sessions/:id/evaluators` | Configure evaluators |
| Evaluations | `GET /api/evaluations` | List evaluations |
| Evaluations | `PUT /api/evaluations` | Save draft marks |
| Evaluations | `POST /api/evaluations/publish` | Publish marks |
| Retention | `POST /api/sessions/:id/export` | Export portal records |
| Retention | `DELETE /api/sessions/:id/data` | Confirm portal data deletion |
| Notifications | `GET /api/notifications` | List notifications |
| Reports | `GET /api/reports/:type` | Export a report |
| Audit | `GET /api/audit-logs` | Read audit entries |

The assistant endpoint is excluded from the first release (SRS 4.11 and 11).
