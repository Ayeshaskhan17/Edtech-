# API contract

Development base URL: `http://localhost:8000`. Frontend requests use relative `/api` paths via the Vite proxy.

| Method | Path | Request and response |
|---|---|---|
| GET | `/api/health` | 200, JSON `{ "status": "ok" }` |
| GET | `/api/college/students/import/template?format=csv\|xlsx` | Supabase-authenticated College Admin; downloads a UTF-8 CSV or XLSX template. |
| POST | `/api/college/students/import/preview` | Multipart `file`; returns `import_id`, record counts and normalized row validation. Does not create Student rows. |
| POST | `/api/college/students/import/confirm` | JSON `{ "import_id": "..." }`; writes only valid rows in a Prisma transaction; student accounts remain unprovisioned. |
| POST | `/api/college/students/import/cancel` | JSON `{ "import_id": "..." }`; cancels the caller's pending preview and clears staged row data. |
| GET | `/api/college/students/import/history` | Authenticated College Admin; lists up to 100 imports scoped to the admin's approved college membership. |
| GET | `/api/college/students/import/history/{import_id}` | Authenticated College Admin; returns scoped import results and row details. |
| GET | `/api/university/memberships` | Supabase-authenticated user; lists only approved University Admin memberships. |
| GET | `/api/university/dashboard` | University Admin; returns counts and scoped college/department aggregates. Select a membership with optional `X-University-ID`, which is verified against the user's approved memberships. |
| PATCH | `/api/university/settings` | University Admin; updates only their authorized university's `{ "name?", "email?", "address?" }` settings. |
| GET | `/api/university/colleges` | University Admin; lists colleges linked to the authenticated university, including registration status. |
| GET | `/api/university/colleges/{college_id}` | University Admin; returns details only for a college associated with the selected authorized university. |
| POST | `/api/university/colleges` | University Admin; `{ "name", "code?", "email?", "address?" }`; creates a `PENDING` college registration using the server-derived university ID. |
| POST | `/api/platform/universities` | Platform Super Admin; creates a university with `{ "name", "code", "email?", "address?" }`. |
| POST | `/api/platform/universities/{university_id}/admins` | Platform Super Admin; assigns an approved University Admin membership to an existing Supabase user using `{ "user_id" }`. |
| DELETE | `/api/platform/universities/{university_id}/admins/{user_id}` | Platform Super Admin; revokes that university's University Admin membership. |
| PATCH | `/api/platform/colleges/{college_id}/status` | Platform Super Admin; approves/rejects registration with `{ "status": "APPROVED" | "REJECTED" }`. |

Bulk import accepts `.csv` and `.xlsx`, up to 10 MiB and 5,000 non-empty data rows. Required headers: `Full Name`, `Email`, `PRN`, `Department`, `Academic Year`; `Division` is optional. PRNs are preserved as strings. Preview returns `records[]` with source `row_number`, normalized fields, `status` (`Valid`, `Duplicate`, or `Invalid`), and `errors[]`. Confirmation is scoped to the preview creator and college and repeats duplicate checks before writing. Cancel is scoped to the preview creator and college and clears staged rows. Errors use FastAPI's `{ "detail": "..." }` shape.

Protected import endpoints require an `Authorization: Bearer <Supabase access token>` header. The API validates the token with Supabase Auth, then derives the user ID from the verified user response and the college from an `APPROVED` `COLLEGE_ADMIN` Prisma membership. Browser-supplied user or college IDs are ignored. Missing or invalid credentials return 401; authenticated users without an approved College Admin membership return 403.

University endpoints use the same verified Supabase identity and require an approved `UNIVERSITY_ADMIN` membership. College and university scope comes from the matching Prisma membership. `X-University-ID`, when present to select among multiple approved memberships, is checked against that membership list and never grants access by itself. University Admin queries scope colleges by `universityId`; standalone colleges have a null university relation and are excluded. New college registration requests are created as `PENDING`. Platform operations require an approved `PLATFORM_SUPER_ADMIN` membership. Administrative actions write audit events without student-level details.

The schema has no placement outcome or verified skill-coverage models. Dashboard endpoints return student, department, college, and T&P Officer counts from Prisma; placement rates, skill coverage, and placement progress are explicitly returned as unavailable (`null`) instead of fabricated.

Student profile milestone: the frontend's earlier Supabase Auth/Data API integration uses the caller JWT with `public.student_profiles`. The database assigns `user_id` and `college_id`. Editable fields are `name`, `branch`, `graduation_year`, and `bio`; the first three are required to complete the profile and bio is optional.

Student skills handoff: a proposed per-student record has `skill_id` (stable catalog ID), `display_name`, `verification_status` (`Claimed`, `Observed`, `Evidence-linked`, `Verified`, or `Expired`), and `expires_at` (ISO 8601 UTC or null). A requirement is met only by a matching skill ID with status `Verified` and no expiry or an expiry strictly later than the evaluation time. Transport and persistence are deferred to the skills milestone.

The import and university models are proposed in `database/schema.prisma`; the schema is not migrated or synchronized by this feature. Production routing remains to be configured. Existing SQL RLS only covers `student_profiles`; the new Prisma-managed tenant tables do not yet have RLS policies. Before production deployment, review and add policies in the separately reviewed database migration process; application authorization currently enforces tenant scope on every university and import query.

## AI capabilities

All AI routes use the existing Supabase Bearer session. Student routes derive the student and college from the verified session's linked `Student.userId`; callers cannot select another student. Admin industry analysis requires an approved College Admin or University Admin membership; university scope is derived from approved memberships and may be selected with `X-University-ID` only when authorized.

| Method | Endpoint | Contract |
|---|---|---|
| GET | `/api/ai/health` | Returns safe configuration status; never returns the Gemini key or configured model name. |
| POST | `/api/ai/skills/analyze` | Student-owned `skills[]`, `projects[]`, `certificates[]`, and `evidence[]`; returns self-declared/evidence-linked suggestions, missing evidence, and recommendations. |
| POST | `/api/ai/resume/generate` | Same profile payload; returns editable structured resume sections. |
| POST | `/api/ai/interview/start` | `{ role, interview_type, difficulty, skills?, question_count? }`; creates an owned persistent session and returns questions. |
| GET | `/api/ai/interview/{session_id}` | Returns the caller's saved questions, answers, and next question index for resuming. |
| POST | `/api/ai/interview/{session_id}/answer` | `{ answer }`; evaluates the next answer in the caller's session. |
| GET | `/api/ai/interview/{session_id}/report` | Returns the caller's practice report; scores are not placement predictors. |
| POST | `/api/ai/learning-path/generate` | Profile payload; returns a persisted learning path. |
| PATCH | `/api/ai/learning-path/{path_id}/tasks/{task_index}` | `{ status: NOT_STARTED | IN_PROGRESS | COMPLETED }`; owner-scoped task progress. |
| POST | `/api/ai/industry/analyze` | Admin only; `{ descriptions: string[] }` actual job descriptions. Skill demand percentages are calculated by the backend from supplied descriptions. |
| POST | `/api/ai/company-match` | Student-owned `{ student_skills: string[], jobs: [{ company, role, requirements[], eligibility? }] }`; matches only supplied requirements and does not make eligibility decisions. |

AI requests are limited to 20 per user per minute per backend process. Database-backed analyses, interview sessions, and learning paths require the reviewed Prisma schema additions to be migrated before use.
