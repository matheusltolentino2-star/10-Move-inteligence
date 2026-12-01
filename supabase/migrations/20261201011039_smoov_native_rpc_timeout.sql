alter function public.smoov_dashboard(uuid,text,text,jsonb,integer) set statement_timeout='35s';
notify pgrst,'reload schema';
