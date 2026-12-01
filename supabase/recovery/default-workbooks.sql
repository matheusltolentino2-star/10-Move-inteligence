-- Instalação administrativa para a janela de mudança aprovada.
-- As funções são executadas explicitamente pelo operador do PostgreSQL.
begin;

alter table public.organization_default_batches add column if not exists previous_upload_id uuid;

create table if not exists private.smoov_default_checkpoints (
  org_id uuid not null references public.organizations(id),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  owner_id uuid not null,
  upload_id uuid not null,
  file_name text not null,
  file_size int not null check (file_size between 22 and 367001600),
  parts jsonb not null check (jsonb_typeof(parts)='array'),
  pinned_at timestamptz not null default now(),
  primary key (org_id, sha256)
);
revoke all on private.smoov_default_checkpoints from public, anon, authenticated;

create or replace function private.smoov_default_part_is_pinned(p_name text)
returns boolean language sql stable security definer set search_path = ''
return exists (
  select 1 from private.smoov_default_checkpoints c
  where c.org_id::text=split_part(p_name,'/',1)
    and c.owner_id::text=split_part(p_name,'/',2)
    and c.upload_id::text=split_part(p_name,'/',3)
);
revoke all on function private.smoov_default_part_is_pinned(text) from public, anon, authenticated;
grant execute on function private.smoov_default_part_is_pinned(text) to authenticated;

drop policy if exists smoov_synthetic_parts_keep_checkpoints on storage.objects;
create policy smoov_synthetic_parts_keep_checkpoints on storage.objects
as restrictive for delete to authenticated
using (bucket_id <> 'smoov-lotes-simulados' or not private.smoov_default_part_is_pinned(name));

create or replace function private.smoov_observed_parts(p_org uuid,p_owner uuid,p_upload uuid)
returns jsonb language sql stable set search_path = ''
return (
  select coalesce(jsonb_agg(jsonb_build_object(
    'name',split_part(o.name,'/',4),
    'bytes',(o.metadata->>'size')::int,
    'etag',lower(trim(both '"' from o.metadata->>'eTag'))
  ) order by o.name),'[]'::jsonb)
  from storage.objects o
  where o.bucket_id='smoov-lotes-simulados'
    and o.name like p_org::text||'/'||p_owner::text||'/'||p_upload::text||'/%'
);
revoke all on function private.smoov_observed_parts(uuid,uuid,uuid) from public, anon, authenticated;

create or replace function private.smoov_assert_part_manifest(p_parts jsonb,p_size int)
returns void language plpgsql immutable set search_path = '' as $$
declare
  block_size constant int := 5242880;
  entries int;
begin
  if p_size is null or p_size not between 22 and 367001600 or jsonb_typeof(p_parts) is distinct from 'array' then
    raise exception 'Tamanho ou manifesto inválido.';
  end if;
  entries := (p_size+block_size-1)/block_size;
  if jsonb_array_length(p_parts)<>entries or exists (
    select 1 from jsonb_array_elements(p_parts) with ordinality x(part,n)
    where part->>'name' is distinct from lpad((n-1)::text,3,'0')||'.part'
       or part->>'bytes' is distinct from least(block_size,p_size-(n-1)*block_size)::text
       or coalesce(part->>'etag','') !~ '^[a-f0-9]{32}$'
  ) then raise exception 'Há blocos ausentes, fora de ordem ou com tamanho divergente.'; end if;
end;
$$;
revoke all on function private.smoov_assert_part_manifest(jsonb,int) from public, anon, authenticated;

create or replace function private.smoov_promote_workbook(
  p_org uuid,p_owner uuid,p_upload uuid,p_filename text,p_size int,p_sha text,p_parts jsonb,p_previous_sha text
) returns text language plpgsql set search_path = '' as $$
declare
  existing public.organization_default_batches;
  old_parts jsonb;
  new_parts jsonb;
  canonical_parts jsonb;
  candidate_pinned boolean;
begin
  select d.* into strict existing
  from public.organization_default_batches d join public.organizations o on o.id=d.org_id and o.slug='smoov'
  where d.org_id=p_org for update of d;
  if existing.sha256 is distinct from p_previous_sha then
    raise exception 'O padrão atual mudou. Confira o SHA-256 antes de promover.';
  end if;
  if p_owner is null or p_upload is null or p_filename is null or p_filename !~* '[.]xlsx$'
     or length(p_filename) not between 6 and 255 or coalesce(p_sha,'') !~ '^[0-9a-f]{64}$' then
    raise exception 'Referência candidata inválida.';
  end if;

  perform s.name from storage.objects s where s.bucket_id='smoov-lotes-simulados' and (
    s.name like existing.org_id::text||'/'||existing.owner_id::text||'/'||existing.upload_id::text||'/%'
    or s.name like p_org::text||'/'||p_owner::text||'/'||p_upload::text||'/%'
  ) for share;
  old_parts:=private.smoov_observed_parts(existing.org_id,existing.owner_id,existing.upload_id);
  perform private.smoov_assert_part_manifest(old_parts,existing.file_size);
  new_parts:=private.smoov_observed_parts(p_org,p_owner,p_upload);
  perform private.smoov_assert_part_manifest(new_parts,p_size);
  perform private.smoov_assert_part_manifest(p_parts,p_size);
  select jsonb_agg(jsonb_build_object('name',part->>'name','bytes',(part->>'bytes')::int,'etag',part->>'etag') order by n)
  into canonical_parts from jsonb_array_elements(p_parts) with ordinality x(part,n);
  if new_parts is distinct from canonical_parts then
    raise exception 'Os hashes dos blocos divergem do pacote conferido.';
  end if;

  -- O checkpoint anterior e a próxima versão ficam protegidos antes de trocar a referência.
  insert into private.smoov_default_checkpoints(org_id,sha256,owner_id,upload_id,file_name,file_size,parts)
  values (existing.org_id,existing.sha256,existing.owner_id,existing.upload_id,existing.file_name,existing.file_size,old_parts),
         (p_org,p_sha,p_owner,p_upload,p_filename,p_size,new_parts)
  on conflict (org_id,sha256) do nothing;
  select exists(select 1 from private.smoov_default_checkpoints c where c.org_id=p_org and c.sha256=p_sha
    and (c.owner_id,c.upload_id,c.file_name,c.file_size,c.parts)=(p_owner,p_upload,p_filename,p_size,new_parts))
  into candidate_pinned;
  if not candidate_pinned then raise exception 'O pacote conflita com um checkpoint existente.'; end if;

  update public.organization_default_batches
  set owner_id=p_owner,upload_id=p_upload,file_name=p_filename,file_size=p_size,sha256=p_sha,
      previous_upload_id=existing.upload_id
  where org_id=p_org;
  return p_sha;
end;
$$;
revoke all on function private.smoov_promote_workbook(uuid,uuid,uuid,text,int,text,jsonb,text) from public, anon, authenticated;

create or replace function private.smoov_restore_workbook(p_org uuid,p_sha text,p_expected_active_sha text)
returns text language plpgsql set search_path = '' as $$
declare
  previous private.smoov_default_checkpoints;
begin
  select * into strict previous from private.smoov_default_checkpoints where org_id=p_org and sha256=p_sha;
  return private.smoov_promote_workbook(previous.org_id,previous.owner_id,previous.upload_id,previous.file_name,
    previous.file_size,previous.sha256,previous.parts,p_expected_active_sha);
end;
$$;
revoke all on function private.smoov_restore_workbook(uuid,text,text) from public, anon, authenticated;

commit;
