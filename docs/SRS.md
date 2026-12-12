# ThesisHub: Software Requirements Specification

Automated Thesis Supervision Allocation and Management System · Version 2.0 · Draft for review · 12 December 2026

Items marked **(Proposed)** are new rules that were not in version 1.0 and need approval. Section 12 lists the open decisions, and Appendix A records what changed and why.

## 1. Introduction

### 1.1 Purpose

This document defines the requirements for ThesisHub, a web platform that allocates thesis supervisors and manages the thesis lifecycle from group formation to final evaluation. It is intended for developers, testers, the department and project evaluators.

### 1.2 Problem and objectives

Manual supervisor assignment is slow, open to bias, hard to audit and poorly communicated. ThesisHub shall:

1. Allocate supervisors by published, repeatable rules.
2. Let each group see how its result was reached.
3. Keep tasks, submissions, feedback and marks in one place.
4. Reduce the department’s administrative work.

### 1.3 Scope

**In scope:** accounts and roles, thesis portals with invitation links and join codes, group formation, preference submission, allocation and override, milestones and tasks, submissions, evaluation, notifications, dashboards, reports, data retention and audit log.

**Out of scope for the first release:** the help assistant, multiple universities, external evaluators, plagiarism detection, video file uploads, AI recommendation or prediction, and native mobile apps.

### 1.4 Definitions

| Term | Meaning |
| --- | --- |
| Academic session | One thesis cycle for a department and batch, with its own rules and deadlines |
| Thesis portal | The online space for one academic session, opened by the Chairman |
| Join code | A code or link that lets a student enter a thesis portal |
| Capacity | Maximum number of groups a teacher may supervise in a session |
| Current load | Number of groups currently assigned to a teacher |
| Allocation run | One execution of the allocation engine, producing a draft result |
| Publish | The Chairman’s action that makes a draft allocation official and visible |
| RLS | Row Level Security: database rules that limit which rows a user can access |

### 1.5 Priority levels

**M** = must have for release. **S** = should have. **C** = could have.

## 2. Users and roles

| Role | Responsibility |
| --- | --- |
| Student | Joins the portal, forms a group or works alone, ranks supervisors, submits work, views marks |
| Teacher | Sets capacity, creates tasks, reviews work, marks when supervising or appointed |
| Chairman | Opens the portal, sets its rules, invites students, verifies records, runs and publishes allocation, monitors progress |
| Super Admin | Manages departments, system settings, security and audit access |

One person may hold both the Teacher and Chairman roles **(Proposed)**. The department receives information through the Chairman’s reports and has no separate login.

### 2.1 Permission matrix

| Action | Student | Teacher | Chairman | Super Admin |
| --- | --- | --- | --- | --- |
| Edit own profile | Yes | Yes | Yes | Yes |
| Edit verified CGPA | No | No | Yes | No |
| Open a portal and set its rules | No | No | Yes | No |
| Join a portal by link or code | Yes | No | No | No |
| Manage own group and preferences | Yes | No | No | No |
| Set supervision capacity | No | Own | Any | No |
| Run, override, publish allocation | No | No | Yes | No |
| Appoint evaluators | No | No | Yes | No |
| Create tasks and review work | No | Assigned groups | No | No |
| Submit work | Own group | No | No | No |
| Enter marks | No | Assigned or appointed | No | No |
| Manage users | No | No | Own department | All |
| View audit logs | No | No | Own department | All |

## 3. Business rules

| ID | Rule |
| --- | --- |
| BR-01 | The Chairman sets the maximum group size for each portal. The default is 2. A maximum of 1 makes the thesis individual. |
| BR-02 | One-person thesis work is allowed. That student submits their own preferences. |
| BR-03 | A student belongs to at most one group per session. |
| BR-04 | Default teacher capacity is 2 groups. The Chairman can change it at any time, to any number, for one teacher or all. The Chairman’s value is final. |
| BR-05 | No new assignment may take a teacher above capacity. If capacity is lowered below current load, existing assignments stay and no new ones are added **(Proposed)**. |
| BR-06 | A preference list cannot contain the same teacher twice. |
| BR-07 | The Chairman sets the minimum number of preferences to any number, with a default of 1 **(Proposed)**. A group may rank every available teacher. |
| BR-08 | Preferences can be edited until the deadline and are locked afterwards. |
| BR-09 | Only CGPA values verified by the Chairman are used in allocation **(Proposed)**. |
| BR-10 | An allocation is not visible to students or teachers until it is published **(Proposed)**. |
| BR-11 | The Chairman sets the rules for the whole thesis period when opening a portal. Rules can differ between batches. |
| BR-12 | The Chairman chooses ranking by highest member CGPA or by group average CGPA. |
| BR-13 | The Chairman decides whether marks are individual or shared by the group, and who marks each criterion. |
| BR-14 | Files and records are kept until the semester ends, unless the Chairman sets another date. |
| BR-15 | Rule changes after preference submission opens are logged and announced. The ranking method is locked once allocation is published **(Proposed)**. |

## 4. Functional requirements

### 4.1 Accounts and authentication

| ID | Requirement | Priority |
| --- | --- | --- |
| AUTH-01 | Students register with email and password or Google sign-in. The Chairman may restrict a portal to university email domains **(Proposed)**. | M |
| AUTH-02 | Teacher and Chairman accounts are created by invitation from an authorised administrator. Users cannot choose their own role **(Proposed)**. | M |
| AUTH-03 | The system supports email verification, login, logout and password reset. | M |
| AUTH-04 | Supabase Auth manages password hashing, access tokens and refresh tokens. The application never stores passwords. | M |
| AUTH-05 | Administrators can deactivate accounts without deleting their thesis records. | S |

### 4.2 Thesis portal and profiles

| ID | Requirement | Priority |
| --- | --- | --- |
| SES-01 | The Chairman opens a thesis portal for a batch and sets group size, minimum preferences, ranking method, default capacity, marking mode, rubric, evaluators, deadlines and retention date. | M |
| SES-02 | The portal provides an invitation link and a join code that the Chairman sends to students. | M |
| SES-03 | The Chairman can set an expiry, revoke or regenerate the link and code **(Proposed)**. | S |
| SES-04 | A signed-in student joins with the link or code. Students on the imported batch list join directly; others wait for Chairman approval **(Proposed)**. | M |
| SES-05 | Portal members can view its rules at any time **(Proposed)**. | S |
| PRO-01 | A student profile holds student ID, registration number, name, email, CGPA, batch, department, skills, research interests and photo. | M |
| PRO-02 | Student ID and registration number are unique. | M |
| PRO-03 | The Chairman imports official CGPA and registration data by CSV or verifies it individually. Students cannot edit verified values. | M |
| PRO-04 | A teacher profile holds name, designation, research areas, capacity, current load, availability and photo. | M |
| PRO-05 | Research areas and interests are chosen from a shared tag list so that matching is consistent **(Proposed)**. | S |

### 4.3 Group management

| ID | Requirement | Priority |
| --- | --- | --- |
| GRP-01 | A student can create a group and invite others in the same thesis portal. | M |
| GRP-02 | A student who receives several invitations can accept one or reject any. Accepting one cancels the others. | M |
| GRP-03 | The creator can cancel a pending invitation. Invitations expire at the group formation deadline. | S |
| GRP-04 | A member can leave before preferences are locked. After that, only the Chairman can change membership, with a reason. | M |
| GRP-05 | A group confirms its membership before it can submit preferences. A one-person group can confirm directly. | M |

### 4.4 Preference submission

| ID | Requirement | Priority |
| --- | --- | --- |
| PRE-01 | A confirmed group ranks available teachers, seeing their research areas and capacity. | M |
| PRE-02 | The server enforces BR-06 to BR-08, including the deadline, using server time. | M |
| PRE-03 | All members are notified when the preference list is submitted or changed. | S |

### 4.5 Supervisor allocation engine

**Inputs:** confirmed groups, the portal’s ranking method, verified CGPA, ranked preferences, teacher capacity, availability and research tags.

**Procedure:**

1. Compare the number of eligible groups with total free capacity and warn the Chairman of any shortage before the run.
2. Order groups that submitted preferences by ranking score, descending. The score is the highest member CGPA or the group average, as the Chairman selected.
3. Break ties by the other CGPA measure, then by earlier final preference submission, then by group ID **(Proposed)**.
4. For each group in order, assign the highest-ranked teacher who is available and has a free slot. Continue through the whole preference list.
5. If every ranked teacher is full, assign the available teacher with the lowest load ratio (current load ÷ capacity). Break ties by the number of matching research tags, then by teacher ID **(Proposed)**.
6. Process groups without preferences last, ordered as above and assigned by step 5 **(Proposed)**.
7. If no capacity remains, mark the group Unallocated and alert the Chairman.

| ID | Requirement | Priority |
| --- | --- | --- |
| ALC-01 | The same input data always produces the same result. | M |
| ALC-02 | A run produces a draft that the Chairman can review, discard or run again. | M |
| ALC-03 | Each result records the reason, for example “choice 2: choice 1 was full”. A group sees its own reason after publication. | M |
| ALC-04 | The Chairman can override an assignment only with a written reason. Capacity is checked again. | M |
| ALC-05 | Publishing is a single database transaction: all assignments are saved or none are. | M |
| ALC-06 | Two runs or publications for one session cannot execute at the same time. | M |
| ALC-07 | Each run stores a snapshot of its inputs, rules, user and time. | M |

**Complexity:** O(n log n + n·m) for n groups and m teachers: sorting, then checking teachers for each group.

### 4.6 Thesis workflow and tasks

Stages: Proposal → Literature Review → Methodology → Implementation → Testing → Final Thesis → Defense.

| ID | Requirement | Priority |
| --- | --- | --- |
| WF-01 | The supervisor moves a group to the next stage after the current stage’s required tasks are approved **(Proposed)**. | M |
| TSK-01 | A teacher creates, edits and deletes tasks with title, description, stage, deadline, attachments and weight. | M |
| TSK-02 | Task weights for a group total 100% before progress is finalised **(Proposed)**. | S |
| TSK-03 | Progress is the sum of the weights of approved tasks **(Proposed)**. | M |
| TSK-04 | A task with submissions cannot be deleted, only cancelled with a reason. | S |

### 4.7 Submissions

| ID | Requirement | Priority |
| --- | --- | --- |
| SUB-01 | Group members upload PDF, DOCX, PPTX or ZIP files up to 10 MB each. | M |
| SUB-02 | Profile images are JPEG, PNG or WebP up to 10 MB. | M |
| SUB-03 | A demo video is shared as a link, not uploaded **(Proposed)**. | C |
| SUB-04 | Every resubmission creates a new version. Earlier versions are kept. | M |
| SUB-05 | The system records server time and marks late submissions **(Proposed)**. | M |
| SUB-06 | The teacher approves a submission or returns it for revision with feedback. | M |
| SUB-07 | Files go directly to private storage through short-lived signed URLs. The server validates type and size. | M |
| SUB-08 | A file cannot be downloaded until it passes a malware scan. | M |

### 4.8 Evaluation

The rubric below is the default. The Chairman can change its criteria and marks, keeping a total of 100 **(Proposed)**.

| Criterion | Marks |
| --- | --- |
| Literature Review | 20 |
| Methodology | 20 |
| Implementation | 30 |
| Presentation | 15 |
| Final Report | 15 |
| **Total** | **100** |

| ID | Requirement | Priority |
| --- | --- | --- |
| EVL-01 | The Chairman chooses individual or group marking for the portal. Group marking gives every member the same mark. | M |
| EVL-02 | The Chairman appoints who marks each criterion, including presentation and defense: the supervisor, other teachers or both. | M |
| EVL-03 | When several evaluators mark one criterion, the result is their average **(Proposed)**. | S |
| EVL-04 | The rubric gives the final grade. Task weights measure progress only **(Proposed)**. | M |
| EVL-05 | Marks stay in draft until published. Students see only their own published marks. | M |
| EVL-06 | A change to a published mark requires a reason and records the old and new values. | M |

### 4.9 Notifications

| Recipient | Events |
| --- | --- |
| Student | Invitation, rules changed, supervisor assigned, new task, deadline reminder, revision requested, marks published |
| Teacher | New submission, new group assigned, appointed as evaluator |
| Chairman | Join request, allocation run completed or failed, capacity shortage, unallocated groups, retention date approaching |

| ID | Requirement | Priority |
| --- | --- | --- |
| NOT-01 | Every event creates an in-app notification within 10 seconds. | M |
| NOT-02 | Important events are also queued for email within 1 minute, with retry on failure **(Proposed)**. | S |
| NOT-03 | Deadline reminders are sent 3 days and 1 day before the deadline **(Proposed)**. | S |

### 4.10 Dashboards and reports

| ID | Requirement | Priority |
| --- | --- | --- |
| DSH-01 | Students see group status, supervisor, progress, deadlines and published marks. | M |
| DSH-02 | Teachers see assigned groups, pending reviews, average progress and capacity use. | M |
| DSH-03 | The Chairman sees total, allocated and unallocated groups, teacher workload and progress statistics. | M |
| RPT-01 | The Chairman exports allocation, workload and marks reports as CSV and PDF **(Proposed formats)**. | S |

### 4.11 Help assistant (later release)

| ID | Requirement | Priority |
| --- | --- | --- |
| AST-01 | The assistant answers questions about using ThesisHub. It cannot change data or make allocation or grading decisions **(Proposed)**. | C |
| AST-02 | It supports English first, then Bangla. It calls Gemini only from the server and falls back to an FAQ matcher in both languages when the AI service is unavailable. | C |
| AST-03 | No CGPA, marks or personal identifiers are sent to the AI service **(Proposed)**. | M if built |
| AST-04 | Voice input and output are optional, and text always works, since browser speech support varies. | C |

### 4.12 Audit logging

| ID | Requirement | Priority |
| --- | --- | --- |
| AUD-01 | Log logins, role changes, portal rule changes, join code changes, CGPA changes, allocation runs, publications, overrides, evaluator appointments, task changes, mark changes and data deletion. | M |
| AUD-02 | Each entry holds user, action, record, old and new value, reason and time. | M |
| AUD-03 | Audit entries cannot be edited or deleted by users through the application. | M |

### 4.13 Records retention

| ID | Requirement | Priority |
| --- | --- | --- |
| RET-01 | Thesis files and records are kept until the semester ends. The Chairman can set a different date for each portal. | M |
| RET-02 | The Chairman is warned 14 days before that date and can export marks and reports first **(Proposed)**. | M |
| RET-03 | Data is deleted only after the Chairman confirms. The record of the deletion is kept **(Proposed)**. | M |

## 5. States

| Object | States and transitions |
| --- | --- |
| Thesis portal | Setup → Open → Closed → Data deleted |
| Invitation | Pending → Accepted, Rejected, Cancelled or Expired |
| Group | Draft (forming) → Pending (confirmed, awaiting preferences) → Active (preferences submitted) → Assigned (allocation published) → Completed (final marks published) |
| Submission | Submitted → Under review → Approved or Revision requested |
| Allocation run | Running → Draft or Failed; Draft → Published or Discarded |
| Mark | Draft → Published → Amended |

When the preference deadline passes, a confirmed group without preferences remains Pending and is handled by allocation step 6.

## 6. Data requirements

| Entity | Key fields and constraints |
| --- | --- |
| profiles | User ID, name, email (unique), photo, active flag |
| user\_roles | User, role, department |
| student\_records | Student ID (unique), registration number (unique), batch, CGPA, verification status |
| teacher\_profiles | Designation, research tags |
| academic\_sessions | Department, batch, group size limit, minimum preferences, ranking method, default capacity, marking mode, rubric, deadlines, retention date, status |
| session\_join\_codes | Session, code (unique), expiry, revoked flag |
| session\_members | Session, student, join status |
| teacher\_sessions | Teacher, session, capacity, availability |
| groups, group\_members | Session, state; one group per student per session |
| invitations | Group, invitee, status, expiry |
| preferences | Group, teacher, rank; unique per group and teacher, and per group and rank |
| allocation\_runs | Session, input snapshot, rules, status, run by, time |
| allocations | Run, group, teacher, reason, override reason |
| tasks | Group, stage, weight, deadline, status |
| submissions | Task, version, file path, time, late flag, scan status |
| evaluator\_assignments | Session, group, criterion, teacher |
| evaluations | Group, student, evaluator, criterion, mark, feedback, status |
| notifications | Recipient, event, read time, email status |
| audit\_logs | Actor, action, record, old value, new value, reason, time |

Current load is calculated from allocations rather than typed by a user. Row Level Security shall be enabled on every table: students read their own and their group’s data, teachers read assigned groups, Chairmen read their department, and privileged writes run only on the server.

## 7. External interfaces

### 7.1 User interface

Responsive web interface for desktop and mobile, with a dashboard per role. Errors state what went wrong and how to fix it. Destructive actions ask for confirmation.

### 7.2 Server API

Sign-up, login, logout, password reset and token refresh use Supabase Auth directly. All other privileged actions use these endpoints, each checking the session, role and input.

| Area | Endpoints |
| --- | --- |
| Users | GET /api/users, POST /api/users/invite, POST /api/students/import, PATCH /api/users/:id |
| Portals | GET, POST /api/sessions; PUT /api/sessions/:id |
| Joining | POST /api/sessions/:id/join-codes; DELETE /api/join-codes/:id; POST /api/sessions/join; PATCH /api/sessions/:id/members/:userId |
| Groups | GET, POST /api/groups; PUT, DELETE /api/groups/:id (draft only) |
| Invitations | POST /api/groups/:id/invitations; PATCH /api/invitations/:id |
| Preferences | GET, PUT /api/groups/:id/preferences |
| Allocation | POST /api/allocations/runs; GET /api/allocations/runs/:id; POST /api/allocations/runs/:id/override; POST /api/allocations/runs/:id/publish |
| Tasks | GET, POST /api/tasks; PUT, DELETE /api/tasks/:id |
| Submissions | POST /api/submissions/upload-url; POST /api/submissions; PATCH /api/submissions/:id/review |
| Evaluations | PUT /api/sessions/:id/evaluators; GET, PUT /api/evaluations; POST /api/evaluations/publish |
| Retention | POST /api/sessions/:id/export; DELETE /api/sessions/:id/data |
| Other | GET /api/notifications; GET /api/reports/:type; GET /api/audit-logs; POST /api/assistant (later release) |

Responses use standard status codes (400, 401, 403, 404, 409, 429, 500) and one JSON error format. List endpoints are paginated.

### 7.3 External services

| Service | Use | If unavailable |
| --- | --- | --- |
| Supabase | Database, authentication, storage, realtime | Show a maintenance message |
| Resend | Email | Queue and retry; in-app notices continue |
| Google OAuth | Sign-in | Email and password login |
| Gemini API | Help assistant (later release) | FAQ matcher in English and Bangla |

## 8. Non-functional requirements

| ID | Area | Requirement |
| --- | --- | --- |
| NFR-01 | API speed | 95% of requests finish within 500 ms with 500 concurrent users, excluding file transfer, allocation runs and AI replies. |
| NFR-02 | Login | Completes within 2 seconds in 95% of attempts. |
| NFR-03 | Allocation | Under 1 minute for 1,000 groups and 100 teachers. |
| NFR-04 | Correctness | Zero capacity violations and zero duplicate assignments. |
| NFR-05 | Availability | 99.5% per month, about 3.6 hours of downtime at most **(Proposed)**. |
| NFR-06 | Backup | Daily backup, restore tested each session; at most 24 hours of data lost and 4 hours to recover **(Proposed)**. |
| NFR-07 | Security | HTTPS only, RBAC plus RLS, server-side validation, output encoding and a content security policy against XSS, CSRF protection for cookie-based requests. |
| NFR-08 | Rate limiting | Login, portal joining, invitation, upload and assistant requests are limited per user and IP address. |
| NFR-09 | Secrets | Service keys stay on the server and out of source control. |
| NFR-10 | Privacy | Collect only needed data. CGPA and marks are visible only to those in section 2.1. Retention follows section 4.13. |
| NFR-11 | Accessibility | Core tasks meet WCAG 2.2 level AA **(Proposed)**. |
| NFR-12 | Browsers | Current versions of Chrome, Edge, Firefox and Safari. |
| NFR-13 | Scalability | Data is separated by department so that more departments and faculties can be added. |
| NFR-14 | Quality | Unit, integration and end-to-end tests run before every release, including allocation tie and capacity cases. |

## 9. Technology stack and constraints

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16 (App Router), React 19, TypeScript 5 |
| Interface | Tailwind CSS 4, Radix UI, lucide-react, Framer Motion |
| State and forms | Zustand (no sensitive data saved in the browser), React Hook Form, Zod |
| Backend | Supabase: PostgreSQL with RLS, Auth, Realtime, Storage |
| Email | Resend |
| Assistant (later release) | Gemini through @google/genai (gemini-3.5-flash-lite), Web Speech APIs |
| Testing | Vitest, Playwright |
| Hosting | Vercel |

**Constraints:** Production use needs service plans that meet the availability, backup and storage targets. As checked on 12 December 2026, the [Supabase Free plan limits](https://supabase.com/pricing) include 50 MB per file, 1 GB of file storage and pausing after one week of inactivity. Large files must upload directly to storage, not through a Vercel function. Email volume must fit the Resend plan’s sending limits.

**Assumptions:** Each student has a unique university email address, the department can supply official CGPA data, and the Chairman sets the rules when opening a thesis portal.

## 10. Acceptance criteria

| ID | Scenario | Expected result |
| --- | --- | --- |
| AT-01 | Two groups choose a teacher with one free slot | The group ranked higher gets the slot; the other gets its next available choice |
| AT-02 | Two groups have the same ranking score | The documented tie-breakers decide, with the same result on every run |
| AT-03 | All ranked teachers are full | The group gets the available teacher with the lowest load ratio |
| AT-04 | Total capacity is less than the number of groups | Chairman is warned; extra groups are Unallocated; no new assignment exceeds capacity |
| AT-05 | A preference list is sent after the deadline | The server rejects it |
| AT-06 | A student requests another group’s files or marks | Access is denied |
| AT-07 | A student tries to change a verified CGPA | The change is rejected |
| AT-08 | A student accepts one of several invitations | The other invitations are cancelled |
| AT-09 | A publication fails partway | No assignment is published |
| AT-10 | A published mark is changed without a reason | The change is rejected |
| AT-11 | Ranking is set to group average; pair A has CGPA 3.90 and 3.00, pair B has 3.60 and 3.60 | Pair B (3.60) is ranked above pair A (3.45) |
| AT-12 | A student uses an expired or revoked join code | Joining is refused |
| AT-13 | Capacity is lowered below a teacher’s current load | Existing assignments stay; no new group is added |
| AT-14 | Maximum group size is 1 | Each student submits their own preferences; group invitations are disabled |

## 11. Future enhancements

- **AI supervisor recommendation:** match research interests, publications, student skills and past topics, using gemini-embedding-2. It advises only and does not allocate.
- **AI progress prediction:** estimate late submission, project risk and completion probability, after enough historical data and a bias review.
- **External evaluators from outside the department.**
- **Multiple universities.**
- **Campus maps,** if a real user need is identified.



The planned embedding model also changes: gemini-embedding-001 has a [scheduled shutdown date](https://ai.google.dev/gemini-api/docs/deprecations) of 14 May 2028, so future work uses gemini-embedding-2.
