# EDULINK

EDULINK uses React, Vite, Tailwind CSS, and FastAPI. The current Member 1 frontend on `feature/student-profile` is a standalone browser demo.

## Run the student frontend

From the repository root in PowerShell:

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open `http://localhost:5173/login` and choose **Demo sign-in** for a populated portfolio, or use `/register` to create an empty local account. Use synthetic details. The dashboard, profile and resume preview, skills and evidence, and GitHub demo are available at `/dashboard`, `/profile`, `/skills`, and `/integrations`. Data persists across reloads and sign-outs in the same browser tab. Closing the tab ends the demo session. Sample GitHub repositories are bundled with the frontend. No credentials, environment file, or backend service are needed.

Run `npm.cmd run build` for a production build. Rollup uses its WebAssembly distribution for Windows Application Control compatibility. Use `npm` in place of `npm.cmd` on macOS/Linux.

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

From `frontend`, run `npm.cmd run build`. The starter has no lint or type-check script. On macOS/Linux use `npm` in place of `npm.cmd`.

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

## Team workflow

Member 1 owns this student milestone on `feature/student-profile`. Member 2 owns target companies, skill gaps, mock drives, reports, and learning paths. Review the proposed skills handoff in `docs/api-contract.md` together before adding the shared interface. Use feature branches and review pull requests before merging to main. See `AGENTS.md` and `docs/team-plan.md` for the original team plan. Use synthetic demo data.
