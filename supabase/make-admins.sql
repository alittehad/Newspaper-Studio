-- Run this in Supabase SQL Editor after BOTH users have created accounts.
-- Only these exact email accounts are promoted.
update public.profiles
set role = 'admin', updated_at = now()
where id in (
  select id
  from auth.users
  where lower(email) in (
    lower('ngogrant454@gmail.com'),
    lower('zaradigitalseva@gmail.com')
  )
);

-- Verify which requested accounts now have admin access:
select u.email, p.role
from auth.users u
join public.profiles p on p.id = u.id
where lower(u.email) in (
  lower('ngogrant454@gmail.com'),
  lower('zaradigitalseva@gmail.com')
)
order by u.email;
