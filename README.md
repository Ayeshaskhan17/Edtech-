# EDULINK

EdTech hackathon starter monorepo. React + Vite + Tailwind CSS frontend, Python FastAPI backend. SQLite is a provisional local-development database choice; confirm the final requirements before designing the schema.

## Quick start (two terminals)
Prerequisites: Node.js 22+, Python 3.11+, Git.

Frontend:
```sh
cd frontend
npm install
npm run dev
```
Backend (Windows PowerShell):
```powershell
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m uvicorn app.main:app --reload
```
On macOS/Linux use .venv/bin/python instead. Frontend: http://localhost:5173; API docs: http://localhost:8000/docs.

## Team workflow
Member 1: frontend/ on feature/frontend. Member 2: backend/ and database/ on feature/backend. Coordinate shared API changes in docs/api-contract.md. Open pull requests to main; review and test before merging. See AGENTS.md and docs/team-plan.md.

This is a starter scaffold, not the finished hackathon solution. Never commit secrets or real student data.
