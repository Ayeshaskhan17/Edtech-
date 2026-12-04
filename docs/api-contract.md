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

Bulk import accepts `.csv` and `.xlsx`, up to 10 MiB and 5,000 non-empty data rows. Required headers: `Full Name`, `Email`, `PRN`, `Department`, `Academic Year`; `Division` is optional. PRNs are preserved as strings. Preview returns `records[]` with source `row_number`, normalized fields, `status` (`Valid`, `Duplicate`, or `Invalid`), and `errors[]`. Confirmation is scoped to the preview creator and college and repeats duplicate checks before writing. Cancel is scoped to the preview creator and college and clears staged rows. Errors use FastAPI's `{ "detail": "..." }` shape.

Protected import endpoints require an `Authorization: Bearer <Supabase access token>` header. The API validates the token with Supabase Auth, then derives the user ID from the verified user response and the college from an `APPROVED` `COLLEGE_ADMIN` Prisma membership. Browser-supplied user or college IDs are ignored. Missing or invalid credentials return 401; authenticated users without an approved College Admin membership return 403.

Student profile milestone: the frontend's earlier Supabase Auth/Data API integration uses the caller JWT with `public.student_profiles`. The database assigns `user_id` and `college_id`. Editable fields are `name`, `branch`, `graduation_year`, and `bio`; the first three are required to complete the profile and bio is optional.

Student skills handoff: a proposed per-student record has `skill_id` (stable catalog ID), `display_name`, `verification_status` (`Claimed`, `Observed`, `Evidence-linked`, `Verified`, or `Expired`), and `expires_at` (ISO 8601 UTC or null). A requirement is met only by a matching skill ID with status `Verified` and no expiry or an expiry strictly later than the evaluation time. Transport and persistence are deferred to the skills milestone.

The import models are proposed in `database/schema.prisma`; the schema is not migrated or synchronized by this feature. Production routing remains to be configured.
