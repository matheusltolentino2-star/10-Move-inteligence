-- A base transacional da Smoov vive em esquema privado, acessível pelo servidor.
create schema if not exists smoov_native;
revoke all on schema smoov_native from public, anon, authenticated;

create table smoov_native.datasets (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations(id),
  version text not null check (version ~ '^[a-z0-9][a-z0-9._-]{1,63}$'),
  seed integer not null check (seed > 0),
  created_at timestamptz not null default now(),
  verified_at timestamptz,
  first_day date not null,
  last_day date not null check (last_day >= first_day),
  parameters jsonb not null,
  sources jsonb not null,
  validation jsonb,
  unique (org_id, version),
  unique (org_id, id)
);

create table smoov_native.active_dataset (
  org_id uuid primary key,
  dataset_id bigint not null,
  activated_at timestamptz not null default now(),
  foreign key (org_id, dataset_id) references smoov_native.datasets(org_id, id)
);

create table smoov_native.dataset_events (
  id bigint generated always as identity primary key,
  dataset_id bigint not null references smoov_native.datasets(id),
  actor text not null default session_user,
  action text not null check (action in ('created', 'validated', 'activated')),
  occurred_at timestamptz not null default now(),
  details jsonb not null default '{}'::jsonb
);
create index on smoov_native.dataset_events (dataset_id);

create table smoov_native.stores (
  dataset_id bigint not null references smoov_native.datasets(id),
  id integer not null,
  name text not null,
  uf text check (uf ~ '^[A-Z]{2}$'),
  city text,
  address text,
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  site_model text,
  analytical_model text not null,
  sales_weight integer not null check (sales_weight > 0),
  source_url text,
  provenance text not null check (provenance in ('real_verificada','sintetica')),
  primary key (dataset_id, id),
  check ((latitude is null) = (longitude is null))
);

create table smoov_native.products (
  dataset_id bigint not null references smoov_native.datasets(id),
  id integer not null,
  sku text not null,
  name text not null,
  category text not null,
  family text not null check (family in ('Smoothies','Demais categorias')),
  size_ml smallint,
  list_price_cents integer not null check (list_price_cents > 0),
  sales_weight integer not null check (sales_weight > 0),
  source_url text,
  provenance text not null check (provenance in ('real_verificada','estimada','sintetica')),
  primary key (dataset_id, id),
  unique (dataset_id, sku)
);

create table smoov_native.customers (
  dataset_id bigint not null references smoov_native.datasets(id),
  id integer not null,
  home_store_id integer not null,
  age smallint not null check (age between 14 and 90),
  age_band text not null,
  gender text not null,
  preferred_category text not null,
  primary key (dataset_id, id),
  foreign key (dataset_id, home_store_id) references smoov_native.stores(dataset_id, id)
);
create index on smoov_native.customers (dataset_id, home_store_id);

create table smoov_native.orders (
  dataset_id bigint not null references smoov_native.datasets(id),
  id integer not null,
  customer_id integer not null,
  store_id integer not null,
  purchased_at timestamp without time zone not null,
  channel text not null,
  total_cents integer not null default 0 check (total_cents >= 0),
  smoothie_cents integer not null default 0 check (smoothie_cents between 0 and total_cents),
  item_units smallint not null default 0 check (item_units >= 0),
  primary key (dataset_id, id),
  foreign key (dataset_id, customer_id) references smoov_native.customers(dataset_id, id),
  foreign key (dataset_id, store_id) references smoov_native.stores(dataset_id, id)
);
create index on smoov_native.orders (dataset_id, purchased_at);
create index on smoov_native.orders (dataset_id, store_id, purchased_at);
create index on smoov_native.orders (dataset_id, customer_id, purchased_at);

create table smoov_native.order_items (
  dataset_id bigint not null,
  order_id integer not null,
  line_no smallint not null,
  product_id integer not null,
  quantity smallint not null check (quantity > 0),
  subtotal_cents integer not null check (subtotal_cents > 0),
  raw_cents integer not null check (raw_cents > 0),
  primary key (dataset_id, order_id, line_no),
  foreign key (dataset_id, order_id) references smoov_native.orders(dataset_id, id),
  foreign key (dataset_id, product_id) references smoov_native.products(dataset_id, id)
);
create index on smoov_native.order_items (dataset_id, product_id, order_id);

-- Preferências observadas podem ser derivadas a partir dos itens persistidos.
create view smoov_native.customer_consumption with (security_invoker = true) as
select o.dataset_id, o.customer_id, p.category,
       count(distinct o.id) as orders, sum(i.quantity) as units, sum(i.subtotal_cents) as revenue_cents,
       min(o.purchased_at) as first_purchase, max(o.purchased_at) as last_purchase
from smoov_native.orders o
join smoov_native.order_items i on (i.dataset_id, i.order_id) = (o.dataset_id, o.id)
join smoov_native.products p on (p.dataset_id, p.id) = (i.dataset_id, i.product_id)
group by o.dataset_id, o.customer_id, p.category;

revoke all on all tables in schema smoov_native from public, anon, authenticated;
revoke all on all sequences in schema smoov_native from public, anon, authenticated;
alter table smoov_native.datasets enable row level security;
alter table smoov_native.active_dataset enable row level security;
alter table smoov_native.dataset_events enable row level security;
alter table smoov_native.stores enable row level security;
alter table smoov_native.products enable row level security;
alter table smoov_native.customers enable row level security;
alter table smoov_native.orders enable row level security;
alter table smoov_native.order_items enable row level security;


-- Rotinas administrativas. Execute pelo PostgreSQL como operador autorizado.
create function smoov_native.draw(seed integer, row_number integer, salt text)
returns bigint language sql immutable strict parallel safe set search_path = ''
return ('x' || substr(md5(seed::text || '/' || row_number::text || '/' || salt), 1, 8))::bit(32)::bigint;

create function smoov_native.prepare(
  p_org uuid, p_version text, p_seed integer, p_parameters jsonb,
  p_sources jsonb, p_stores jsonb, p_products jsonb
) returns bigint language plpgsql set search_path = '' as $$
declare
  current_dataset smoov_native.datasets;
  model text;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_org::text, 70));
  select * into current_dataset from smoov_native.datasets
  where org_id = p_org and version = p_version;
  if found then
    if current_dataset.seed <> p_seed or current_dataset.parameters <> p_parameters
       or current_dataset.sources <> p_sources then
      raise exception 'Versão existente com configuração diferente. Use uma nova versão.';
    end if;
    return current_dataset.id;
  end if;

  insert into smoov_native.datasets (org_id, version, seed, first_day, last_day, parameters, sources)
  values (p_org, p_version, p_seed, (p_parameters->>'start')::date,
          (p_parameters->>'end')::date, p_parameters, p_sources)
  returning * into current_dataset;

  insert into smoov_native.stores
  with verified as (
    select ordinality as id, value as spec from jsonb_array_elements(p_stores) with ordinality
  ), population as (
    select id, spec from verified
    union all
    select id, jsonb_build_object('name', 'Unidade sintética ' || lpad(id::text, 3, '0'),
                                  'provenance', 'sintetica')
    from generate_series(jsonb_array_length(p_stores) + 1, (p_parameters->>'stores')::int) id
  ), missing_models as (
    select id, row_number() over(order by smoov_native.draw(p_seed,id::int,'store-model'),id) as slot
    from population where spec->>'site_model' is null
  ), model_slots as (
    select key as model_name, row_number() over(order by key, member) as slot
    from jsonb_each_text(p_parameters->'models') m
    cross join lateral generate_series(1, m.value::int -
      (select count(*)::int from population where spec->>'site_model' = m.key)) member
  )
  select current_dataset.id, p.id, p.spec->>'name', p.spec->>'uf', p.spec->>'city', p.spec->>'address',
         (p.spec->>'latitude')::float8, (p.spec->>'longitude')::float8, p.spec->>'site_model',
         coalesce(p.spec->>'site_model', ms.model_name),
         coalesce((p_parameters->'store_weights'->>(p.spec->>'name'))::int,
           4 + (smoov_native.draw(p_seed,p.id::int,'store-weight') % 97)::int /
             case when p.spec->>'provenance' = 'sintetica' then 5 else 2 end),
         p.spec->>'source_url', p.spec->>'provenance'
  from population p
  left join missing_models mm on mm.id = p.id
  left join model_slots ms on ms.slot = mm.slot;

  for model in select key from jsonb_each(p_parameters->'models') loop
    if (select count(*) from smoov_native.stores
        where dataset_id = current_dataset.id and analytical_model = model)
       <> (p_parameters->'models'->>model)::int then
      raise exception 'Cota incompatível para %', model;
    end if;
  end loop;

  insert into smoov_native.products
  select current_dataset.id, ordinality, value->>'sku', value->>'name', value->>'category',
         value->>'family', (value->>'size_ml')::smallint, (value->>'list_price_cents')::int,
         (value->>'weight')::int, value->>'source_url', value->>'provenance'
  from jsonb_array_elements(p_products) with ordinality;

  insert into smoov_native.customers
  with stores as materialized (
    select array_agg(s.id order by s.id, copies.n) as members
    from smoov_native.stores s cross join lateral generate_series(1,s.sales_weight) copies(n)
    where s.dataset_id = current_dataset.id
  ), age_bands as (
    select value->>'label' label, (value->>'min')::int minimum, (value->>'max')::int maximum,
           sum((value->>'count')::int) over(order by ordinality) upper_bound
    from jsonb_array_elements(p_parameters->'age_bands') with ordinality
  )
  select current_dataset.id, g.id,
         stores.members[1 + smoov_native.draw(p_seed,g.id,'home') % cardinality(stores.members)],
         band.minimum + smoov_native.draw(p_seed,g.id,'age') % (band.maximum - band.minimum + 1),
         band.label,
         case when h.gender < 56 then 'Feminino' when h.gender < 94 then 'Masculino' else 'Não informado' end,
         case when h.preference < 43 then 'Proteinados' when h.preference < 87 then 'Frutados' else 'Healthy Shakes' end
  from generate_series(1, (p_parameters->>'customers')::int) g(id)
  cross join stores
  cross join lateral (
    select * from age_bands
    where upper_bound >= 1 + ((g.id::bigint * 7919 + p_seed) % (p_parameters->>'customers')::int)
    order by upper_bound limit 1
  ) band
  cross join lateral (
    select smoov_native.draw(p_seed,g.id,'gender') % 100 as gender,
           smoov_native.draw(p_seed,g.id,'preference') % 100 as preference
  ) h;

  insert into smoov_native.dataset_events (dataset_id,action) values (current_dataset.id,'created');
  return current_dataset.id;
end;
$$;

create function smoov_native.seed_orders(p_dataset bigint, p_from int, p_through int)
returns integer language plpgsql set search_path = '' as $$
declare
  d smoov_native.datasets;
  customer_count int;
  affected int;
begin
  perform pg_advisory_xact_lock(p_dataset);
  select * into strict d from smoov_native.datasets where id=p_dataset;
  if d.verified_at is not null then return 0; end if;
  customer_count := (d.parameters->>'customers')::int;
  if p_from < 1 or p_through < p_from or p_through > (d.parameters->>'orders')::int then
    raise exception 'Intervalo de pedidos fora dos limites da versão.';
  end if;

  insert into smoov_native.orders (dataset_id,id,customer_id,store_id,purchased_at,channel)
  with draws as materialized (
    select id, smoov_native.draw(d.seed,id,'repeat') % 100 as tier,
           smoov_native.draw(d.seed,id,'customer') as customer_draw,
           smoov_native.draw(d.seed,id,'date') as day_draw,
           smoov_native.draw(d.seed,id,'time') % 100 as hour_draw,
           smoov_native.draw(d.seed,id,'minute') % 60 as minute_draw,
           smoov_native.draw(d.seed,id,'store') as store_draw,
           smoov_native.draw(d.seed,id,'channel') % 100 as channel_draw
    from generate_series(p_from,p_through) id
  ), customers as (
    select *, case when id <= customer_count then id
      when tier < 48 then 1 + (customer_draw % (customer_count / 5)) * 5
      when tier < 78 then 1 + (customer_draw % (customer_count / 5)) * 5 + (customer_draw / 40000 % 2) + 1
      else 1 + (customer_draw % customer_count) end as customer_id
    from draws
  ), regions as (
    select uf, array_agg(id order by id) ids from smoov_native.stores
    where dataset_id = p_dataset and uf is not null group by uf
  )
  select p_dataset, x.id, c.id,
         case when x.id <= customer_count or r.ids is null or x.store_draw % 100 < 86
              then c.home_store_id else r.ids[1 + x.store_draw / 100 % cardinality(r.ids)] end,
         d.first_day + (x.day_draw % (d.last_day - d.first_day + 1))::int +
         make_time((case when x.hour_draw < 24 then 7 + x.hour_draw % 4
                         when x.hour_draw < 64 then 11 + x.hour_draw % 4
                         when x.hour_draw < 91 then 15 + x.hour_draw % 4 else 19 + x.hour_draw % 3 end)::int,
                   x.minute_draw::int,0),
         case when x.channel_draw < 76 then 'Balcão' when x.channel_draw < 93 then 'Delivery' else 'Retirada' end
  from customers x
  join smoov_native.customers c on c.dataset_id=p_dataset and c.id=x.customer_id
  join smoov_native.stores s on s.dataset_id=p_dataset and s.id=c.home_store_id
  left join regions r on r.uf=s.uf
  on conflict (dataset_id,id) do nothing;
  get diagnostics affected = row_count;
  return affected;
end;
$$;

create function smoov_native.seed_items(p_dataset bigint, p_from int, p_through int)
returns integer language plpgsql set search_path = '' as $$
declare
  d smoov_native.datasets;
  affected int;
begin
  perform pg_advisory_xact_lock(p_dataset);
  select * into strict d from smoov_native.datasets where id=p_dataset;
  if d.verified_at is not null then return 0; end if;
  if p_from < 1 or p_through < p_from or p_through > (d.parameters->>'orders')::int then
    raise exception 'Intervalo de itens fora dos limites da versão.';
  end if;

  insert into smoov_native.order_items
  with weights as materialized (
    select category, array_agg(p.id order by p.id, copies.n) as ids
    from smoov_native.products p cross join lateral generate_series(1,p.sales_weight) copies(n)
    where p.dataset_id=p_dataset group by category
  ), orders as materialized (
    select o.id, c.preferred_category, c.age,
           smoov_native.draw(d.seed,o.id,'main-category') % 100 as main_draw,
           smoov_native.draw(d.seed,o.id,'basket-size') % 100 as basket_draw,
           smoov_native.draw(d.seed,o.id,'addon') % 100 as addon_draw
    from smoov_native.orders o
    join smoov_native.customers c on c.dataset_id=o.dataset_id and c.id=o.customer_id
    where o.dataset_id=p_dataset and o.id between p_from and p_through
  ), lines as (
    select id, age, 1 as line_no,
           case when main_draw < 8 and preferred_category = 'Healthy Shakes' then 'Healthy Shakes'
                when main_draw < 50 and preferred_category='Proteinados' then 'Proteinados'
                when main_draw < 48 then 'Frutados' when main_draw < 95 then 'Proteinados'
                else 'Healthy Shakes' end as category from orders
    union all
    select id, age, 2, case when basket_draw < 8 then 'Frutados' else 'Proteinados' end
    from orders where basket_draw < 14
    union all
    select id, age, 3, case when addon_draw < 13 then 'Adicionais' when addon_draw < 18 then 'Healthy Shakes'
                            else 'Acompanhamentos' end
    from orders where addon_draw < 25
  )
  select p_dataset,l.id,l.line_no,p.id,1,
         a.amount,a.amount
  from lines l join weights w on w.category=l.category
  join smoov_native.products p on p.dataset_id=p_dataset and
    p.id=w.ids[1 + smoov_native.draw(d.seed,l.id,'sku-' || l.line_no) % cardinality(w.ids)]
  cross join lateral (
    select p.list_price_cents * (92 + smoov_native.draw(d.seed,l.id,'price-' || l.line_no) % 17
      + case when l.age between 35 and 54 then 3 else 0 end) / 100 as amount
  ) a
  on conflict (dataset_id,order_id,line_no) do nothing;
  get diagnostics affected = row_count;
  return affected;
end;
$$;

create function smoov_native.finalize(p_dataset bigint)
returns jsonb language plpgsql set search_path = '' as $$
declare
  d smoov_native.datasets;
  report jsonb;
  target bigint;
begin
  perform pg_advisory_xact_lock(p_dataset);
  select * into strict d from smoov_native.datasets where id=p_dataset;
  if d.verified_at is not null then return d.validation; end if;
  target := (d.parameters->>'revenue_cents')::bigint;
  if (select count(*) from smoov_native.orders where dataset_id=p_dataset) <> (d.parameters->>'orders')::int
     or (select count(distinct customer_id) from smoov_native.orders where dataset_id=p_dataset)
        <> (d.parameters->>'customers')::int then
    raise exception 'Pedidos ou cobertura da população ainda incompletos.';
  end if;

  -- Cada linha recebe a diferença entre dois acumulados arredondados.
  -- A soma é exatamente a meta em centavos, sem concentrar ajustes em um pedido.
  with running as (
    select i.order_id,i.line_no,i.raw_cents,
           case when p.family='Smoothies' then round(target * (d.parameters->>'smoothie_share')::numeric)
                else target - round(target * (d.parameters->>'smoothie_share')::numeric) end as goal,
           sum(i.raw_cents) over(partition by p.family order by i.order_id,i.line_no) as through_cents,
           sum(i.raw_cents) over(partition by p.family) as family_cents
    from smoov_native.order_items i
    join smoov_native.products p on (p.dataset_id,p.id)=(i.dataset_id,i.product_id)
    where i.dataset_id=p_dataset
  ), allocations as (
    select order_id,line_no,
           floor(goal*through_cents/family_cents)
           - floor(goal*(through_cents-raw_cents)/family_cents) as cents
    from running
  )
  update smoov_native.order_items i set subtotal_cents=a.cents
  from allocations a
  where i.dataset_id=p_dataset and (i.order_id,i.line_no)=(a.order_id,a.line_no);

  with sums as (
    select i.order_id, sum(i.subtotal_cents) as cents, sum(i.quantity) as units,
           coalesce(sum(i.subtotal_cents) filter(where p.family='Smoothies'),0) as smoothie
    from smoov_native.order_items i
    join smoov_native.products p on (p.dataset_id,p.id)=(i.dataset_id,i.product_id)
    where i.dataset_id=p_dataset group by i.order_id
  )
  update smoov_native.orders o set total_cents=s.cents, smoothie_cents=s.smoothie, item_units=s.units
  from sums s where o.dataset_id=p_dataset and o.id=s.order_id;

  select jsonb_build_object('orders', count(*), 'customers', count(distinct customer_id),
    'revenue_cents', sum(total_cents), 'ticket_cents', round(avg(total_cents),4),
    'smoothie_cents', sum(smoothie_cents), 'unit_items', sum(item_units), 'empty_orders', count(*) filter (where item_units=0),
    'stores', (select count(*) from smoov_native.stores where dataset_id=p_dataset),
    'verified_stores', (select count(*) from smoov_native.stores where dataset_id=p_dataset and provenance='real_verificada'),
    'products', (select count(*) from smoov_native.products where dataset_id=p_dataset),
    'item_rows', (select count(*) from smoov_native.order_items where dataset_id=p_dataset))
  into report from smoov_native.orders where dataset_id=p_dataset;

  if (report->>'empty_orders')::int <> 0 or (report->>'revenue_cents')::bigint <> target
     or (report->>'smoothie_cents')::bigint <> round(target * (d.parameters->>'smoothie_share')::numeric)
     or (report->>'stores')::int <> (d.parameters->>'stores')::int
     or exists (
       select 1 from jsonb_array_elements(d.parameters->'age_bands') b(spec)
       where (select count(*) from smoov_native.customers c
              where c.dataset_id=p_dataset and c.age_band=b.spec->>'label') <> (b.spec->>'count')::int
     )
  then raise exception 'Dataset reprovado na validação. %', report; end if;

  update smoov_native.datasets set verified_at=clock_timestamp(), validation=report where id=p_dataset;
  insert into smoov_native.dataset_events(dataset_id,action,details) values(p_dataset,'validated',report);
  return report;
end;
$$;

create function smoov_native.activate(p_org uuid, p_version text)
returns bigint language plpgsql set search_path = '' as $$
declare
  d smoov_native.datasets;
  previous_id bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_org::text, 70));
  select * into strict d from smoov_native.datasets where org_id=p_org and version=p_version;
  if d.verified_at is null then raise exception 'A validação deve ser concluída antes da ativação.'; end if;
  select dataset_id into previous_id from smoov_native.active_dataset where org_id=p_org;
  if previous_id = d.id then return d.id; end if;
  insert into smoov_native.active_dataset(org_id,dataset_id) values(p_org,d.id)
  on conflict(org_id) do update set dataset_id=excluded.dataset_id, activated_at=clock_timestamp();
  insert into smoov_native.dataset_events(dataset_id,action,details)
  values(d.id,'activated',jsonb_build_object('previous_dataset_id',previous_id));
  return d.id;
end;
$$;

revoke all on all functions in schema smoov_native from public, anon, authenticated;


-- A autorização usa associação e aprovações no servidor. As funções expostas
-- são invocadoras e chamam somente as funções agregadas do esquema privado.
create function smoov_native.member_role(p_org uuid)
returns text language sql stable security definer set search_path = ''
return (
  select m.role::text from public.memberships m
  join public.organizations o on o.id=m.org_id and o.slug='smoov'
  where m.org_id=p_org and m.user_id=(select auth.uid())
    and m.role::text in ('smoov_admin','tech_admin','tenmove_team')
  limit 1
);

create function smoov_native.dataset_info(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  access_role text := smoov_native.member_role(p_org);
  d smoov_native.datasets;
  allowed text[];
begin
  if access_role is null then raise insufficient_privilege using message='Acesso restrito à organização Smoov.'; end if;
  select ds.* into d from smoov_native.active_dataset a
  join smoov_native.datasets ds on ds.id=a.dataset_id where a.org_id=p_org;
  if not found then return null; end if;

  select coalesce(array_agg(indicator_id),array[]::text[]) into allowed
  from public.approved_indicators where org_id=p_org and approved;

  return jsonb_build_object(
    'version',d.version,'created_at',d.created_at,'first_day',d.first_day,'last_day',d.last_day,
    'provenance','sintetica','seed',case when access_role <> 'tenmove_team' then d.seed end,
    'customers',case when access_role <> 'tenmove_team' or 'base.volume'=any(allowed)
                     then (d.validation->>'customers')::int end,
    'quality',case when access_role <> 'tenmove_team' then d.validation end,
    'parameters',case when access_role <> 'tenmove_team' then d.parameters end,
    'sources',d.sources,
    'options',jsonb_build_object(
      'uf',(select jsonb_agg(uf order by uf) from (select distinct coalesce(uf,'ND') uf
             from smoov_native.stores where dataset_id=d.id) f),
      'store_id',(select jsonb_agg(jsonb_build_object('id',id,'label',name,'uf',uf,'city',city)
                     order by name,id) from smoov_native.stores where dataset_id=d.id),
      'model',(select jsonb_agg(key order by key) from jsonb_object_keys(d.parameters->'models') m(key)),
      'age',(select jsonb_agg(value->>'label' order by position)
             from jsonb_array_elements(d.parameters->'age_bands') with ordinality b(value,position)),
      'gender',jsonb_build_array('Feminino','Masculino','Não informado'),
      'channel',jsonb_build_array('Balcão','Delivery','Retirada'),
      'category',(select jsonb_agg(category order by category) from (select distinct category
                  from smoov_native.products where dataset_id=d.id) f),
      'product_id',(select jsonb_agg(jsonb_build_object('id',id,'label',name ||
                      coalesce(' · ' || size_ml || ' ml',''),'category',category) order by name,id)
                    from smoov_native.products where dataset_id=d.id)
    )
  );
end;
$$;

create function smoov_native.analytics(
  p_org uuid, p_version text, p_section text, p_filters jsonb, p_page int
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  access_role text := smoov_native.member_role(p_org);
  d smoov_native.datasets;
  allowed text[];
  k int;
  f jsonb := coalesce(p_filters,'{}'::jsonb);
  start_day date;
  end_day date;
  filter_store int;
  filter_product int;
  item_filter boolean;
  metrics jsonb;
  rows_json jsonb := '{}'::jsonb;
  unique_visible boolean;
  revenue_visible boolean;
  order_visible boolean;
  dimensions text[];
  filter_key text;
begin
  if access_role is null then raise insufficient_privilege using message='Acesso restrito à organização Smoov.'; end if;
  select ds.* into strict d from smoov_native.active_dataset a
  join smoov_native.datasets ds on ds.id=a.dataset_id where a.org_id=p_org;
  if d.version is distinct from p_version then
    raise sqlstate 'PT409' using message='A versão da base mudou. Atualize a sessão.';
  end if;
  if p_section is null or p_section not in ('overview','profile','geography','behavior','segmentation','catalog','consumption','opportunities','reports')
     or p_page is null or p_page not between 1 and 100
     or jsonb_typeof(f) <> 'object' then
    raise invalid_parameter_value using message='Consulta analítica inválida.';
  end if;

  select coalesce(array_agg(indicator_id) filter (where approved),array[]::text[]),
         case when access_role='smoov_admin' then 1 else greatest(30,coalesce(max(k_threshold),30)) end
  into allowed,k from public.approved_indicators where org_id=p_org;

  for filter_key in select jsonb_object_keys(f) loop
    if filter_key not in ('from','to','uf','store_id','model','age','gender','channel','category','product_id')
       or jsonb_typeof(f->filter_key) <> 'string' or length(f->>filter_key) > 100 then
      raise invalid_parameter_value using message='Filtro inválido.';
    end if;
    if access_role='tenmove_team' and not (
      filter_key in ('from','to')
      or (filter_key in ('uf','store_id','model') and allowed && array['geo.uf','geo.cidade','cons.geo'])
      or (filter_key='age' and allowed && array['demo.idade','cons.perfil'])
      or (filter_key='gender' and allowed && array['demo.genero','cons.perfil'])
      or (filter_key='channel' and 'neg.canal'=any(allowed))
      or (filter_key in ('category','product_id') and allowed && array['cons.produtos','cat.catalogo','cons.ticket'])
    ) then raise insufficient_privilege using message='Filtro depende de uma aprovação da Smoov.'; end if;
  end loop;

  if (f ? 'from' and f->>'from' !~ '^\d{4}-\d{2}-\d{2}$')
     or (f ? 'to' and f->>'to' !~ '^\d{4}-\d{2}-\d{2}$')
     or (f ? 'store_id' and f->>'store_id' !~ '^[1-9][0-9]{0,8}$')
     or (f ? 'product_id' and f->>'product_id' !~ '^[1-9][0-9]{0,8}$') then
    raise invalid_parameter_value using message='Data ou identificador inválido.';
  end if;

  start_day := coalesce((f->>'from')::date,d.first_day);
  end_day := coalesce((f->>'to')::date,d.last_day);
  if start_day > end_day then raise invalid_parameter_value using message='Data inicial posterior à data final.'; end if;
  filter_store := (f->>'store_id')::int;
  filter_product := (f->>'product_id')::int;
  item_filter := filter_product is not null or f ? 'category';

  unique_visible := access_role <> 'tenmove_team' or 'base.volume'=any(allowed);
  revenue_visible := access_role <> 'tenmove_team' or 'neg.ticket'=any(allowed)
    or (p_section='consumption' and 'cons.ticket'=any(allowed));
  order_visible := unique_visible or revenue_visible;

  if p_section = 'catalog' then
    if access_role <> 'tenmove_team' or 'cat.catalogo'=any(allowed) then
      select jsonb_build_object('catalog',coalesce(jsonb_agg(to_jsonb(p) order by p.name,p.size_ml),'[]'::jsonb))
      into rows_json from (
        select id,sku,name,category,family,size_ml,list_price_cents,source_url,provenance
        from smoov_native.products q where dataset_id=d.id
          and (filter_product is null or q.id=filter_product)
          and (f->>'category' is null or q.category=f->>'category')
        order by name,size_ml,id limit 25 offset (p_page-1)*25
      ) p;
    end if;
    return jsonb_build_object('version',d.version,'section',p_section,'groups',rows_json);
  end if;

  dimensions := case p_section
    when 'overview' then array['month','store']
    when 'profile' then array['age','gender','age_gender']
    when 'geography' then array['uf','city','store','model']
    when 'behavior' then array['hour','weekday','month','channel','frequency']
    when 'segmentation' then array['age','gender','frequency']
    when 'consumption' then array['product','category','frequency']
    when 'opportunities' then array['store','channel','category']
    when 'reports' then array['month','store','category'] end;
  if access_role='tenmove_team' then
    select coalesce(array_agg(axis),array[]::text[]) into dimensions from unnest(dimensions) axis
    where (axis='month' and 'comp.sazonalidade'=any(allowed))
       or (axis='store' and 'cons.geo'=any(allowed))
       or (axis='age' and 'demo.idade'=any(allowed))
       or (axis='gender' and 'demo.genero'=any(allowed))
       or (axis='age_gender' and 'demo.cruzamento'=any(allowed))
       or (axis='uf' and 'geo.uf'=any(allowed))
       or (axis='city' and 'geo.cidade'=any(allowed))
       or (axis in ('hour','weekday') and allowed && array['comp.horarios','cons.horarios'])
       or (axis='channel' and 'neg.canal'=any(allowed))
       or (axis='frequency' and allowed && array['comp.frequencia','cons.recorrencia'])
       or (axis in ('product','category') and 'cons.produtos'=any(allowed));
  end if;
  if not order_visible and cardinality(dimensions)=0 then
    return jsonb_build_object('version',d.version,'section',p_section,'groups',rows_json);
  end if;

  with orders_in_scope as materialized (
    select o.id,o.customer_id,o.store_id,o.purchased_at,o.channel,
           o.total_cents,o.smoothie_cents,o.item_units,c.age_band,c.gender,
           s.name as store_name,s.uf,s.city,s.analytical_model
    from smoov_native.orders o
    join smoov_native.customers c on (c.dataset_id,c.id)=(o.dataset_id,o.customer_id)
    join smoov_native.stores s on (s.dataset_id,s.id)=(o.dataset_id,o.store_id)
    where o.dataset_id=d.id and o.purchased_at>=start_day and o.purchased_at<end_day+1
      and (filter_store is null or o.store_id=filter_store)
      and (f->>'uf' is null or coalesce(s.uf,'ND')=f->>'uf')
      and (f->>'model' is null or s.analytical_model=f->>'model')
      and (f->>'age' is null or c.age_band=f->>'age')
      and (f->>'gender' is null or c.gender=f->>'gender')
      and (f->>'channel' is null or o.channel=f->>'channel')
  ), item_scope as materialized (
    select i.order_id, o.customer_id, i.quantity, i.subtotal_cents, p.id as sku_id,
           p.name || coalesce(' · ' || p.size_ml || ' ml','') as product_name,
           p.category, p.family
    from orders_in_scope o
    join smoov_native.order_items i on i.dataset_id=d.id and i.order_id=o.id
    join smoov_native.products p on (p.dataset_id,p.id)=(i.dataset_id,i.product_id)
    where (item_filter or dimensions && array['product','category'])
      and (filter_product is null or p.id=filter_product)
      and (f->>'category' is null or p.category=f->>'category')
  ), scoped_item_totals as (
    select i.order_id,sum(i.quantity) units,sum(i.subtotal_cents) amount,
           coalesce(sum(i.subtotal_cents) filter(where i.family='Smoothies'),0) smoothie
    from item_scope i where item_filter group by i.order_id
  ), scope as materialized (
    select o.*,o.total_cents::bigint amount,o.smoothie_cents::bigint smoothie,o.item_units::bigint units
    from orders_in_scope o where not item_filter
    union all
    select o.*,i.amount,i.smoothie,i.units from scoped_item_totals i
    join orders_in_scope o on o.id=i.order_id
  ), customer_frequency as (
    select customer_id,count(*) as purchases,sum(amount) amount,sum(units) units
    from scope where 'frequency'=any(dimensions) group by customer_id
  ), buckets as (
    select entry.axis,entry.key,entry.label,count(distinct x.customer_id) customers,
           count(*) purchases,sum(x.amount) revenue_cents,sum(x.units) units
    from scope x cross join lateral (
      values ('month', to_char(x.purchased_at,'YYYY-MM'), to_char(x.purchased_at,'YYYY-MM')),
        ('store', x.store_id::text, x.store_name || coalesce(' · ' || x.city,'')),
        ('uf', coalesce(x.uf,'ND'), coalesce(x.uf,'UF não identificada')),
        ('city', coalesce(x.city || ' · ' || x.uf,'Município não identificado'),
                 coalesce(x.city || ' · ' || x.uf,'Município não identificado')),
        ('model',x.analytical_model,x.analytical_model),
        ('age',x.age_band,x.age_band),
        ('gender',x.gender,x.gender),
        ('age_gender',x.age_band || ' · ' || x.gender,x.age_band || ' · ' || x.gender),
        ('hour',to_char(x.purchased_at,'HH24'),to_char(x.purchased_at,'HH24') || 'h'),
        ('weekday',extract(isodow from x.purchased_at)::text,
          (array['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'])[extract(isodow from x.purchased_at)::int]),
        ('channel',x.channel,x.channel)
    ) entry(axis,key,label)
    where entry.axis=any(dimensions)
    group by entry.axis,entry.key,entry.label
    union all
    select entry.axis,entry.key,entry.label,count(distinct i.customer_id),count(distinct i.order_id),
           sum(i.subtotal_cents),sum(i.quantity)
    from item_scope i cross join lateral (
      values ('product',i.sku_id::text,i.product_name),('category',i.category,i.category)
    ) entry(axis,key,label)
    where entry.axis=any(dimensions)
    group by entry.axis,entry.key,entry.label
    union all
    select 'frequency',bucket::text,(array['1 compra','2 a 3 compras','4 a 7 compras','8 ou mais compras'])[bucket],
           count(*),sum(purchases),sum(amount),sum(units)
    from (select *,case when purchases=1 then 1 when purchases<=3 then 2 when purchases<=7 then 3 else 4 end bucket
          from customer_frequency) ff group by bucket
  ), ranked as (
    select *,row_number() over(partition by axis order by
      case when axis in ('month','hour','weekday','frequency','age','gender','age_gender','model') then key end,
      case when axis in ('store','city','uf','category') and revenue_visible then revenue_cents end desc,
      case when axis in ('product','category','store','city','uf','channel') then units end desc,
      key) position
    from buckets where customers>=k
  ), limited as (
    select axis,jsonb_agg(jsonb_build_object('key',key,'label',label,
      'customers',customers,'purchases',purchases,'units',units,
      'revenue_cents',case when revenue_visible then revenue_cents end) order by position) as entries
    from ranked
    where position <= case when axis in ('store','city','product') then 12 else 40 end
    group by axis
  ), totals as (
    select count(distinct customer_id) as customers,count(*) as purchases,coalesce(sum(amount),0) as revenue,
      coalesce(sum(smoothie),0) as smoothie,coalesce(sum(units),0) as units
    from scope where order_visible
  )
  select case when order_visible and (t.customers>=k or access_role='smoov_admin') then
    jsonb_build_object('customers',case when unique_visible then t.customers end,'purchases',t.purchases,
      'revenue_cents',case when revenue_visible then t.revenue end,
      'ticket_cents',case when revenue_visible then t.revenue/nullif(t.purchases,0)::numeric end,
      'smoothie_share',case when revenue_visible then t.smoothie/nullif(t.revenue,0)::numeric end,'units',t.units) end,
    coalesce((select jsonb_object_agg(axis,entries) from limited),'{}'::jsonb)
  into metrics,rows_json from totals;

  if p_section='geography' and (access_role<>'tenmove_team' or allowed && array['geo.uf','geo.cidade','cons.geo']) then
    rows_json := rows_json || jsonb_build_object('directory', (select coalesce(jsonb_agg(to_jsonb(s)),'[]'::jsonb) from (
      select id,name,city,uf,address,latitude,longitude,site_model,analytical_model,source_url,provenance
      from smoov_native.stores a where dataset_id=d.id
        and (f->>'uf' is null or coalesce(a.uf,'ND')=f->>'uf')
        and (filter_store is null or a.id=filter_store)
        and (f->>'model' is null or a.analytical_model=f->>'model')
      order by name,id limit 25 offset (p_page-1)*25
    ) s));
  end if;
  return jsonb_build_object('version',d.version,'section',p_section,'summary',metrics,'groups',rows_json);
end;
$$;

create function public.smoov_dataset(p_org uuid)
returns jsonb language sql stable security invoker set search_path = ''
return smoov_native.dataset_info(p_org);

create function public.smoov_dashboard(
  p_org uuid, p_version text, p_section text, p_filters jsonb default '{}'::jsonb, p_page int default 1
) returns jsonb language sql stable security invoker set search_path = ''
return smoov_native.analytics(p_org,p_version,p_section,p_filters,p_page);

revoke all on all functions in schema smoov_native from public, anon, authenticated;
revoke all on function public.smoov_dataset(uuid), public.smoov_dashboard(uuid,text,text,jsonb,int)
from public, anon, authenticated;
grant usage on schema smoov_native to authenticated;
grant execute on function smoov_native.dataset_info(uuid),
  smoov_native.analytics(uuid,text,text,jsonb,int) to authenticated;
grant execute on function public.smoov_dataset(uuid),
  public.smoov_dashboard(uuid,text,text,jsonb,int) to authenticated;
