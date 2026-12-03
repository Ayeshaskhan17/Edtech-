# API contract
Development base URL: http://localhost:8000. Frontend uses relative /api paths via Vite proxy.

| Method | Path | Response |
|---|---|---|
| GET | /api/health | 200, JSON: {"status":"ok"} |
| GET | /api/college/students/import/template?format=csv\|xlsx | Authenticated College Admin; downloads a UTF-8 CSV or XLSX template. |
| POST | /api/college/students/import/preview | Multipart `file`; returns `import_id`, record counts and row-by-row normalized validation results. Does not create Student rows. |
| POST | /api/college/students/import/confirm | JSON `{ "import_id": "..." }`; imports only preview-valid rows in a Prisma transaction; accounts remain unprovisioned. |
| POST | /api/college/students/import/cancel | JSON `{ "import_id": "..." }`; cancels the caller's pending preview and clears staged row data. |
| GET | /api/college/students/import/history | Authenticated College Admin; returns up to 100 imports scoped to the admin's approved college membership. |
| GET | /api/college/students/import/history/{import_id} | Authenticated College Admin; returns scoped import results and row details. |

Bulk import accepts `.csv` and `.xlsx`, up to 10 MiB and 5,000 non-empty data rows. Required headers: `Full Name`, `Email`, `PRN`, `Department`, `Academic Year`; `Division` is optional. PRNs are preserved as strings. Preview returns `records[]` with source `row_number`, normalized fields, `status` (`Valid`, `Duplicate`, or `Invalid`) and `errors[]`. Confirmation is scoped to the preview creator and college and repeats duplicate checks before writing. Cancel is scoped to the preview creator and college and clears staged rows. Error responses use FastAPI's `{ "detail": "..." }` shape.

Protected endpoints require the host authentication middleware to set `request.state.authenticated_user` to a trusted principal with an `id`. College identity comes only from an `APPROVED` `COLLEGE_ADMIN` membership in Prisma; browser-supplied college IDs are ignored. The scaffold currently has no authentication middleware, so protected requests fail closed until it is integrated. Database model definitions are proposed in `database/schema.prisma`; they are not migrated or synchronized by this feature.

Production routing remains to be configured.
