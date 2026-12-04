# API contract
Development base URL: http://localhost:8000. Frontend uses relative /api paths via Vite proxy.

| Method | Path | Response |
|---|---|---|
| GET | /api/health | 200, JSON: {"status":"ok"} |

Agree on request/response schemas, error responses and authentication before implementing additional endpoints. Production routing remains to be configured.

## Student profile

The student frontend uses Supabase Auth and the Supabase Data API. A signed-in student's JWT authorizes reads and updates on `public.student_profiles`. The database assigns `user_id` and `college_id`. Editable fields are `name`, `branch`, `graduation_year`, and `bio`. Name, branch and year start null. Providing all three completes the profile. Bio is optional.

## Student skills handoff for Member 2

Proposed per-student record for review before implementing a shared endpoint:

| Field | Type | Meaning |
|---|---|---|
| `skill_id` | string | Stable catalog identifier used for matching requirements |
| `display_name` | string | Human-readable skill name |
| `verification_status` | string | Claimed, Observed, Evidence-linked, Verified, or Expired |
| `expires_at` | ISO 8601 UTC timestamp or null | Exclusive expiry instant, or null when no expiry is set |

A target-role requirement is met only by a matching skill ID with status **Verified** and either no expiry or an expiry strictly later than the evaluation time. At the expiry instant it stops counting, even if a stored status has yet to change. Member 2 can apply this rule to gap analysis and reports. Transport and persistence are deferred to the skills milestone.
