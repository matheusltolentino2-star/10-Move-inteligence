-- Verificação administrativa sem alterar dados. Execute depois de finalizar a versão.
with current_version as (
  select d.* from smoov_native.datasets d join public.organizations o on o.id=d.org_id
  where o.slug='smoov' and d.version='smoov-2026.11-v1'
), line_totals as (
  select i.order_id, count(*) as lines, sum(i.quantity) as units,
         sum(i.subtotal_cents) as revenue,
         coalesce(sum(i.subtotal_cents) filter(where p.family='Smoothies'),0) as smoothies
  from current_version d join smoov_native.order_items i on i.dataset_id=d.id
  join smoov_native.products p on (p.dataset_id,p.id)=(i.dataset_id,i.product_id)
  group by i.order_id
), checkout as (
  select count(*) as orders, count(distinct o.customer_id) as buyers, sum(o.total_cents) as revenue_cents,
         sum(o.smoothie_cents) as smoothie_cents, sum(o.item_units) as units, sum(i.lines) as lines,
         count(*) filter(where (o.total_cents,o.smoothie_cents,o.item_units) is distinct from
                               (i.revenue,i.smoothies,i.units)) as inconsistent_orders
  from current_version d join smoov_native.orders o on o.dataset_id=d.id
  left join line_totals i on i.order_id=o.id
)
select d.version,d.verified_at, c.*,
       (select count(*) from smoov_native.customers where dataset_id=d.id) as population,
       (select count(*) from smoov_native.stores where dataset_id=d.id) as stores,
       (select count(*) from smoov_native.products where dataset_id=d.id) as products,
       round(c.revenue_cents::numeric/nullif(c.orders,0)/100,4) as ticket_brl,
       round(c.smoothie_cents::numeric/nullif(c.revenue_cents,0)*100,6) as smoothies_percent,
       (d.id=(select a.dataset_id from smoov_native.active_dataset a where a.org_id=d.org_id)) as is_active
from current_version d cross join checkout c;
