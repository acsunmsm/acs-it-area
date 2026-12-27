begin;
create table if not exists public.request_quotas (
  key_hash text primary key, minute timestamptz not null, used integer not null
);
alter table public.request_quotas enable row level security;
revoke all on public.request_quotas from public, anon, authenticated;
create index if not exists request_quotas_minute_idx on public.request_quotas (minute);
create or replace function public.consume_request_quota(key_hash text, quota integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  t timestamptz := date_trunc('minute',now());
  count_used integer;
begin
  delete from public.request_quotas q where q.minute < t - interval '2 minutes';
  insert into public.request_quotas as q values ($1,t,1)
    on conflict on constraint request_quotas_pkey do update
    set used = case when q.minute = excluded.minute then least(q.used + 1,$2 + 1) else 1 end,
        minute = excluded.minute returning used into count_used;
  return count_used <= $2;
end $$;
revoke all on function public.consume_request_quota(text,integer) from public, anon, authenticated;
grant execute on function public.consume_request_quota(text,integer) to service_role;
alter table public.certificados_envios enable row level security;
revoke all on public.certificados_envios from public, anon, authenticated;
grant select, insert on public.certificados_envios to service_role;
commit;
