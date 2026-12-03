# API contract
Development base URL: http://localhost:8000. Frontend uses relative /api paths via Vite proxy.

| Method | Path | Response |
|---|---|---|
| GET | /api/health | 200, JSON: {"status":"ok"} |

Agree on request/response schemas, error responses and authentication before implementing additional endpoints. Production routing remains to be configured.
