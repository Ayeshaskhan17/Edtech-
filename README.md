# EDULINK

EDULINK uses React, Vite, Tailwind CSS, and FastAPI. Phase 1 on `feature/student-profile` is a standalone placement platform demo for students, T&P officers and recruiters. Shared synthetic records live in the browser tab. The hosted backend and external integrations are deferred to Phase 2.

## Run the frontend

From the repository root in PowerShell:

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open `http://localhost:5173/`, choose a portal, and expand the demo credentials on its sign-in page. All three sample accounts use `EdulinkDemo2026!`. Enter the credentials or choose the demo-account sign-in button.

| Role | Sign in | Register | Demo email | Dashboard |
|---|---|---|---|---|
| Student | `/student/login` | `/student/register` | `mira@example.test` | `/dashboard` |
| T&P Officer | `/officer/login` | `/officer/register` | `officer@example.test` | `/officer` |
| Recruiter | `/recruiter/login` | `/recruiter/register` | `recruiter@example.test` | `/recruiter` |

Use fictional details. Student registrations can sign in immediately. New officer and recruiter requests remain pending in this demo. Sign out to return to the public entry page, then sign in to the other portal. Use the same tab to keep shared placement records across sessions. Sample integrations and access controls run in the browser.

Officer operations are at `/officer`, setup and invitations at `/officer/setup`, sample analyses at `/officer/intelligence`, and college/department/university reports at `/officer/reports`. The [20-feature review checklist](docs/feature-checklist.md) maps the brief to demo interactions, backend dependencies and acceptance checks.

Run `npm.cmd run typecheck` for the TypeScript data modules and `npm.cmd run build` for the full production bundle. The PDF and Excel exporters load on demand. Rollup uses its WebAssembly distribution for Windows Application Control compatibility. Use `npm` in place of `npm.cmd` on macOS/Linux.

## Earlier Supabase profile milestone

The following setup applies to the integrated frontend at commit `acf1139`. The current demo uses local state.

1. Use a dedicated Supabase development project. In SQL Editor, open a new query, paste the complete contents of `database/migrations/001_student_profiles.sql`, and run it once as the project database owner. The migration assigns existing and new users to the synthetic EDULINK Demo College.
2. Enable the Email provider and new user signups in Authentication. Set the Site URL to `http://localhost:5173` and add `http://localhost:5173/dashboard` to Redirect URLs. Choose the project's email confirmation policy. With confirmation enabled, a student follows the emailed link before entering the dashboard. With it disabled, registration signs the student in immediately. Use a development inbox you control.
3. Enable the project's Data API with the `public` schema exposed. Copy the project URL and **publishable** API key from the project's Connect dialog or API settings. Keep database passwords, secret keys, and service-role keys out of all frontend environment files. This milestone needs no privileged runtime key.
4. From the repository root, run the following in PowerShell with Node.js 22 or later. Replace both placeholders in `frontend/.env.local` before starting Vite.

```powershell
cd frontend
Copy-Item .env.example .env.local
notepad .env.local
npm.cmd ci
npm.cmd run dev
```

Open `http://localhost:5173/register`. Sign in at `/login`, view `/dashboard`, and edit `/profile`. Name, branch, and graduation year complete a profile. Bio is optional. Restart Vite after changing environment variables. Production hosting must serve the SPA entry point for these paths and allow the deployed dashboard URL in Supabase Auth.

## Checks

From `frontend`, run `npm.cmd run typecheck` and `npm.cmd run build`. No lint script is configured.

From the repository root, set up and check the existing FastAPI service in a separate terminal:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\python -m pytest
.\.venv\Scripts\python -m uvicorn app.main:app --reload
```

On macOS/Linux use `.venv/bin/python`. API docs are at `http://localhost:8000/docs`. The student flow can run independently of the FastAPI health endpoint.

To test database authorization, run the full `database/tests/student_profile_isolation.sql` in SQL Editor after the migration. It provisions two synthetic identities, switches into the authenticated database role, checks both directions of isolation, and rolls back. For an end-to-end check, register two synthetic students in separate browser sessions, edit each profile, reload, and sign out. Check that opening either protected URL after signing out returns to sign in.

## Bulk student import integration

The T&P Officer workspace includes **Bulk Import Students**. This route requires a real Supabase Auth College Admin session; the local demo sign-in does not authorize imports. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `frontend/.env.local`, and set `DATABASE_URL`, `SUPABASE_URL`, and `SUPABASE_PUBLISHABLE_KEY` in `backend/.env` from the placeholders in `backend/.env.example`. The API verifies the bearer token with Supabase Auth and checks an approved `COLLEGE_ADMIN` membership through Prisma.

The bulk import Prisma schema additions are review-only. Generate the Prisma client with `prisma generate --schema ../database/schema.prisma` from `backend/` after installing requirements. Do not run `prisma migrate`, `prisma db push`, or SQL to synchronize the proposed import models; migrations are reviewed and applied separately.

## University Admin

`/university` is the authenticated University Admin workspace. Sign in with Supabase Auth; the API derives university scope from approved University Admin memberships and lists only colleges linked to that university. University Admins can inspect real college/student/department/T&P Officer counts and submit college registration requests. Requests are pending until a Platform Super Admin approves them. Placement rates, skill coverage, and placement progress display as unavailable because those outcome metrics are not stored by the current schema.

The Prisma schema proposes `University`, `UniversityMembership`, `PlatformMembership`, and `AuditEvent`, and extends the shared `MembershipRole` enum. `College.universityId` is nullable so standalone colleges remain outside university access. Platform Super Admin setup/role assignment is restricted to existing approved `PLATFORM_SUPER_ADMIN` memberships; initial membership provisioning requires a separately reviewed administrative setup. No migrations or schema synchronization were performed. The current PostgreSQL RLS policies cover only student profiles; review and add RLS for new tenant tables through the separately managed migration process before production deployment. See [API contract](docs/api-contract.md) and [database notes](database/README.md).

## Gemini AI

The AI API uses the existing backend `GEMINI_API_KEY` and `GEMINI_MODEL` variables. Keep them in the ignored `backend/.env`; never add them to frontend variables. Configure the existing Supabase settings on backend and frontend as well. Student access requires a verified Supabase account linked to an imported `Student.userId`; the local demo accounts do not grant backend access. Admin industry analysis requires an approved College Admin or University Admin membership.

The six student/admin capabilities and their request contracts are documented in [API contract](docs/api-contract.md). The Prisma schema now proposes `AIAnalysis`, `AIInterviewSession`, and `LearningPath`; no migration or database synchronization was run. Review/migrate those models and add tenant RLS policies before enabling persistence in a deployed environment. The current schema has no student skill/evidence or company posting dataset, so profile inputs and matching requirements are supplied by the signed-in student, and the industry analyzer accepts actual job description text. Historical trends and database-derived skill gaps are reported unavailable.

Run the backend from `backend/` with `python -m uvicorn app.main:app --reload`; run the frontend from `frontend/` with `npm run dev`. The safe health endpoint is `GET /api/ai/health`; it reports whether the two Gemini settings are present and does not reveal either value. A live Gemini model/connectivity check could not be completed in this environment.

## Team workflow

Member 1 owns this student milestone on `feature/student-profile`. Member 2 owns target companies, skill gaps, mock drives, reports, and learning paths. Review the proposed skills handoff in `docs/api-contract.md` together before adding the shared interface. Use feature branches and review pull requests before merging to main. See `AGENTS.md` and `docs/team-plan.md` for the original team plan. Use synthetic demo data.
