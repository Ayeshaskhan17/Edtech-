begin;

create table public.colleges (
    id uuid primary key,
    display_name text not null
);
insert into public.colleges values
    ('00000000-0000-4000-8000-000000000001', 'EDULINK Demo College');

create table public.student_profiles (
    user_id uuid primary key references auth.users(id) on delete cascade,
    college_id uuid not null references public.colleges(id),
    name text check (char_length(name) between 1 and 100 and name ~ '[^[:space:]]'),
    branch text check (char_length(branch) between 1 and 100 and branch ~ '[^[:space:]]'),
    graduation_year integer check (graduation_year between 1900 and 2100),
    bio text not null default '' check (char_length(bio) <= 500)
);

alter table public.colleges enable row level security;
alter table public.student_profiles enable row level security;
revoke all on public.colleges, public.student_profiles from public, anon, authenticated;
grant select on public.student_profiles to authenticated;
grant update (name, branch, graduation_year, bio) on public.student_profiles to authenticated;
create policy student_read_self on public.student_profiles for select to authenticated
    using (user_id = (select auth.uid()));
create policy student_edit_self on public.student_profiles for update to authenticated
    using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function public.provision_student_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    insert into public.student_profiles (user_id, college_id)
    values (new.id, '00000000-0000-4000-8000-000000000001');
    return new;
end;
$$;
revoke all on function public.provision_student_profile() from public, anon, authenticated;
create trigger provision_student_profile after insert on auth.users
    for each row execute function public.provision_student_profile();

insert into public.student_profiles (user_id, college_id)
select id, '00000000-0000-4000-8000-000000000001' from auth.users
on conflict (user_id) do nothing;
commit;
