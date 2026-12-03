-- Run as the migration owner in a Supabase development database.
-- All fixtures and changes are rolled back.
begin;
insert into auth.users (id) values
    ('aaaaaaaa-0000-4000-8000-000000000001'),
    ('aaaaaaaa-0000-4000-8000-000000000002');

set local role authenticated;
do $$
declare
    students uuid[] := array['aaaaaaaa-0000-4000-8000-000000000001',
                             'aaaaaaaa-0000-4000-8000-000000000002']::uuid[];
    me uuid;
begin
    foreach me in array students loop
        perform set_config('request.jwt.claim.sub', me::text, true);
        if (select count(*) from public.student_profiles) <> 1 then
            raise exception 'Expected exactly one visible row';
        end if;
        update public.student_profiles set name = 'Demo Student', branch = 'Computing',
            graduation_year = 2028, bio = 'Synthetic profile' where user_id = me;
        if not found then raise exception 'Own update failed'; end if;
        update public.student_profiles set bio = 'Cross-account edit' where user_id <> me;
        if found then raise exception 'Cross-account update succeeded'; end if;
        begin
            update public.student_profiles set college_id = college_id where user_id = me;
            raise exception 'College update succeeded';
        exception when insufficient_privilege then null;
        end;
        begin
            update public.student_profiles set graduation_year = 42 where user_id = me;
            raise exception 'Invalid year accepted';
        exception when check_violation then null;
        end;
    end loop;
end;
$$;
rollback;
