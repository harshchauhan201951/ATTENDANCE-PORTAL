-- Add school information and maintain RACER roll numbers for current and future students.
alter table public.students
  add column if not exists roll_number text,
  add column if not exists school_name text;

create unique index if not exists students_roll_number_unique
  on public.students (roll_number)
  where roll_number is not null;

create or replace function public.assign_student_roll_number()
returns trigger
language plpgsql
as $$
declare
  name_parts text[];
  initials text;
  roll_prefix text;
  next_number integer;
begin
  if nullif(btrim(new.roll_number), '') is not null then
    new.roll_number := upper(btrim(new.roll_number));
    return new;
  end if;

  select array_agg(part order by part_index)
    into name_parts
  from (
    select part, ordinality as part_index
    from regexp_split_to_table(
      btrim(regexp_replace(upper(coalesce(new.student_name, '')), '[^A-Z0-9]+', ' ', 'g')),
      '\s+'
    ) with ordinality as tokens(part, ordinality)
    where part <> ''
  ) as clean_parts;

  if coalesce(cardinality(name_parts), 0) = 0 then
    name_parts := array['STUDENT'];
  end if;

  if cardinality(name_parts) = 1 then
    initials := left(name_parts[1], 2);
  else
    initials := left(name_parts[1], 1) || left(name_parts[cardinality(name_parts)], 1);
  end if;
  initials := left(rpad(initials, 2, 'X'), 2);
  roll_prefix := 'RACER-' || initials;

  -- Serialize assignments sharing these initials so concurrent registrations cannot collide.
  perform pg_advisory_xact_lock(hashtext(roll_prefix));

  select coalesce(max(
    case
      when substring(existing.roll_number from length(roll_prefix) + 1) ~ '^[0-9]+$'
      then substring(existing.roll_number from length(roll_prefix) + 1)::integer
      else null
    end
  ), 0) + 1
    into next_number
  from public.students as existing
  where left(existing.roll_number, length(roll_prefix)) = roll_prefix;

  new.roll_number := roll_prefix || lpad(next_number::text, 2, '0');
  return new;
end;
$$;

drop trigger if exists students_assign_roll_number on public.students;
create trigger students_assign_roll_number
before insert or update of student_name, roll_number on public.students
for each row
execute function public.assign_student_roll_number();

-- Fill only missing assignments and retain every roll number already in use.
update public.students
set roll_number = null
where roll_number is null or btrim(roll_number) = '';
