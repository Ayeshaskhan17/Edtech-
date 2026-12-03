# Database

The bulk student import feature proposes a PostgreSQL schema in `schema.prisma` and uses Prisma Client Python from FastAPI. This repository previously had no Prisma schema or database models, so the listed College, Department, CollegeMembership, Student, and BulkImportJob models are proposed baseline models for review, not a migration.

Before running the backend, configure `DATABASE_URL` and generate the client from `backend/` with `prisma generate --schema ../database/schema.prisma`. Generated client files are ignored. Do not run `prisma migrate`, `prisma db push`, or any schema synchronization command as part of this feature; the team will review and migrate separately. The current checkout has no authentication provider or middleware. A host integration must set `request.state.authenticated_user` from a verified session before College Admin routes become available.
