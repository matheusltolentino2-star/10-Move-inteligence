create or replace function smoov_native.analytics(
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
  into metrics,rows_json from totals t;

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
