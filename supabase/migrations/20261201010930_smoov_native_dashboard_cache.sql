-- Os recortes padrão são materializados por versão após a carga.
-- As mesmas consultas geram o cache e calculam recortes novos.
create table smoov_native.dashboard_cache (
  dataset_id bigint not null references smoov_native.datasets(id),
  section text not null,
  filters jsonb not null,
  payload jsonb not null,
  computed_at timestamptz not null default now(),
  primary key (dataset_id,section,filters)
);
alter table smoov_native.dashboard_cache enable row level security;
revoke all on smoov_native.dashboard_cache from public, anon, authenticated;

create function smoov_native.dashboard(
  p_org uuid, p_version text, p_section text, p_filters jsonb, p_page int
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  cached jsonb;
begin
  if p_page = 1 and smoov_native.member_role(p_org) = 'smoov_admin' then
    select c.payload into cached from smoov_native.active_dataset a
    join smoov_native.datasets d on d.id=a.dataset_id and d.version=p_version
    join smoov_native.dashboard_cache c on c.dataset_id=d.id and c.section=p_section
    where a.org_id=p_org and c.filters=coalesce(p_filters,'{}');
    if found then return cached; end if;
  end if;
  return smoov_native.analytics(p_org,p_version,p_section,p_filters,p_page);
end;
$$;

create or replace function public.smoov_dashboard(
  p_org uuid, p_version text, p_section text, p_filters jsonb default '{}'::jsonb, p_page int default 1
) returns jsonb language sql stable security invoker set search_path = ''
return smoov_native.dashboard(p_org,p_version,p_section,p_filters,p_page);

revoke all on function smoov_native.dashboard(uuid,text,text,jsonb,int) from public,anon,authenticated;
revoke execute on function smoov_native.analytics(uuid,text,text,jsonb,int) from authenticated;
grant execute on function smoov_native.dashboard(uuid,text,text,jsonb,int) to authenticated;
