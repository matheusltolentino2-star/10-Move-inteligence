-- Operação administrativa após ativação. Recalcula agregados a partir do banco.
-- O contexto de autorização de teste é restrito à transação de manutenção.
begin;
set local statement_timeout = '0';
select set_config('request.jwt.claim.sub',m.user_id::text,true)
from public.memberships m join public.organizations o on o.id=m.org_id
where o.slug='smoov' and m.role='smoov_admin'
order by m.user_id limit 1;

with current_version as (
  select a.org_id,a.dataset_id,d.version
  from smoov_native.active_dataset a
  join public.organizations o on o.id=a.org_id and o.slug='smoov'
  join smoov_native.datasets d on d.id=a.dataset_id
), requests(section,filters) as (
  select section,'{}'::jsonb from unnest(array['overview','profile','geography','behavior','segmentation',
    'catalog','consumption','opportunities','reports']) section
  union all values ('overview','{"uf":"SP"}'::jsonb),('consumption','{"uf":"SP"}'::jsonb)
)
insert into smoov_native.dashboard_cache(dataset_id,section,filters,payload)
select v.dataset_id,r.section,r.filters,smoov_native.analytics(v.org_id,v.version,r.section,r.filters,1)
from current_version v cross join requests r
on conflict(dataset_id,section,filters) do update set payload=excluded.payload,computed_at=now();
commit;
