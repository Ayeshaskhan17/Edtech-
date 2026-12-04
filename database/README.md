# Database

Student authentication and profiles use Supabase PostgreSQL. The upstream profile migration is `migrations/001_student_profiles.sql`; follow the root README when setting up a development database. Do not apply it as part of the bulk import implementation.

The bulk student import adds Prisma Client Python access to the same PostgreSQL database. `schema.prisma` maps the existing `public.colleges` table and proposes CollegeMembership, Department, Student, and BulkImportJob models. Review those additions against the deployed schema before creating any migration. No migration or database synchronization was run for this feature.

Before running the import API, configure `DATABASE_URL`, `SUPABASE_URL`, and `SUPABASE_PUBLISHABLE_KEY` in the backend environment, then generate the client from `backend/` with `prisma generate --schema ../database/schema.prisma`. Generated client files are ignored. Import authorization validates the bearer token with Supabase Auth and then requires an approved College Admin membership in Prisma. Imported student records remain separate from Supabase Auth accounts.
