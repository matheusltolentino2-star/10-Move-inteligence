alter function smoov_native.analytics(uuid,text,text,jsonb,integer) set work_mem='64MB';
alter function smoov_native.analytics(uuid,text,text,jsonb,integer) set jit='off';
analyze smoov_native.customers;
analyze smoov_native.stores;
analyze smoov_native.products;
analyze smoov_native.orders;
analyze smoov_native.order_items;
