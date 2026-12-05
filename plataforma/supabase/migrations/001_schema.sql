-- soliLang Plataforma — schema multiempresa (Supabase / Postgres)
-- Cada conta pode criar várias organizações; cada organização tem o próprio
-- estoque, histórico e relatórios. Rode no SQL Editor do Supabase.

begin;

-- ---------- limpeza do modelo anterior ----------
drop trigger if exists ao_criar_usuario on auth.users;

drop function if exists public.registrar_movimento(uuid, text, text, integer, text) cascade;
drop function if exists public.registrar_movimento(text, text, integer, text) cascade;
drop function if exists public.eh_dono(uuid) cascade;
drop function if exists public.proteger_ultimo_admin() cascade;
drop function if exists public.proteger_item() cascade;
drop function if exists public.criar_perfil() cascade;
drop function if exists public.eh_admin() cascade;
drop function if exists public.eh_ativo() cascade;

drop table if exists public.movimentos cascade;
drop table if exists public.itens cascade;
drop table if exists public.organizacoes cascade;
drop table if exists public.perfis cascade;

-- ---------- perfis ----------
create table public.perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null default '',
  email text not null default '',
  criado_em timestamptz not null default now()
);

-- ---------- organizações ----------
create table public.organizacoes (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  dono_id uuid not null references public.perfis(id) on delete cascade,
  criado_em timestamptz not null default now(),
  constraint organizacao_nome_valido
    check (char_length(trim(nome)) between 2 and 80),
  unique (dono_id, nome)
);

create index organizacoes_dono_idx on public.organizacoes (dono_id);

-- ---------- itens (por organização) ----------
create table public.itens (
  id bigint generated always as identity primary key,
  organizacao_id uuid not null references public.organizacoes(id) on delete cascade,
  nome text not null,
  minimo integer not null default 0 check (minimo >= 0),
  saldo integer not null default 0 check (saldo >= 0),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint item_nome_valido check (nome ~ '^[A-Z][A-Z0-9_]{1,40}$'),
  unique (organizacao_id, nome)
);

create index itens_organizacao_idx on public.itens (organizacao_id, nome);

-- ---------- movimentos (por organização) ----------
create table public.movimentos (
  id bigint generated always as identity primary key,
  organizacao_id uuid not null references public.organizacoes(id) on delete cascade,
  item_id bigint not null references public.itens(id) on delete restrict,
  item_nome text not null,
  tipo text not null check (tipo in ('doacao', 'distribuicao')),
  quantidade integer not null check (quantidade > 0),
  saldo_apos integer not null check (saldo_apos >= 0),
  observacao text,
  usuario_id uuid references public.perfis(id) on delete set null,
  usuario_nome text not null,
  criado_em timestamptz not null default now()
);

create index movimentos_organizacao_idx
  on public.movimentos (organizacao_id, criado_em desc);
create index movimentos_item_idx
  on public.movimentos (item_id, criado_em desc);
create index movimentos_tipo_idx
  on public.movimentos (organizacao_id, tipo, criado_em desc);

-- ---------- helpers ----------
create or replace function public.eh_dono(p_organizacao uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.organizacoes
    where id = p_organizacao and dono_id = auth.uid()
  );
$$;

create or replace function public.criar_perfil()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.perfis (id, nome, email)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'nome'), ''),
      split_part(coalesce(new.email, 'operador'), '@', 1)
    ),
    coalesce(new.email, '')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists ao_criar_usuario on auth.users;
create trigger ao_criar_usuario
after insert on auth.users
for each row execute function public.criar_perfil();

-- saldo e nome só mudam por movimentação; o dono ajusta apenas o mínimo
create or replace function public.proteger_item()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user <> 'postgres' then
    if new.nome is distinct from old.nome then
      raise exception 'O nome do item não pode ser alterado.';
    end if;
    if new.saldo is distinct from old.saldo then
      raise exception 'O saldo só pode mudar por meio de uma movimentação.';
    end if;
  end if;

  new.atualizado_em := now();
  return new;
end;
$$;

drop trigger if exists ao_atualizar_item on public.itens;
create trigger ao_atualizar_item
before update on public.itens
for each row execute function public.proteger_item();

-- ---------- movimentação atômica por organização ----------
create or replace function public.registrar_movimento(
  p_organizacao_id uuid,
  p_item text,
  p_tipo text,
  p_quantidade integer,
  p_observacao text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_usuario uuid := auth.uid();
  v_usuario_nome text;
  v_nome text := upper(trim(coalesce(p_item, '')));
  v_tipo text := lower(trim(coalesce(p_tipo, '')));
  v_item public.itens%rowtype;
  v_saldo integer;
  v_movimento_id bigint;
begin
  if v_usuario is null then
    raise exception 'Faça login para registrar movimentações.' using errcode = '42501';
  end if;

  if not public.eh_dono(p_organizacao_id) then
    raise exception 'Organização não encontrada ou sem permissão.' using errcode = '42501';
  end if;

  select nullif(trim(nome), '') into v_usuario_nome
    from public.perfis
   where id = v_usuario;

  if v_usuario_nome is null then
    raise exception 'Perfil não encontrado. Saia e entre novamente.' using errcode = '42501';
  end if;

  if v_nome !~ '^[A-Z][A-Z0-9_]{1,40}$' then
    raise exception 'Item inválido. Use maiúsculas, números e _ (ex.: ARROZ).' using errcode = '22023';
  end if;

  if v_tipo not in ('doacao', 'distribuicao') then
    raise exception 'Tipo inválido: use doacao ou distribuicao.' using errcode = '22023';
  end if;

  if p_quantidade is null or p_quantidade <= 0 then
    raise exception 'A quantidade deve ser maior que zero.' using errcode = '22023';
  end if;

  if v_tipo = 'doacao' then
    insert into public.itens (organizacao_id, nome)
    values (p_organizacao_id, v_nome)
    on conflict (organizacao_id, nome) do nothing;
  end if;

  select * into v_item
    from public.itens
   where organizacao_id = p_organizacao_id
     and nome = v_nome
   for update;

  if not found then
    raise exception 'O item % não existe nesta organização. Registre uma doação antes.', v_nome
      using errcode = 'P0002';
  end if;

  if v_tipo = 'distribuicao' and v_item.saldo < p_quantidade then
    raise exception 'Estoque insuficiente para %: solicitado %, disponível %.',
      v_nome, p_quantidade, v_item.saldo
      using errcode = 'P0001';
  end if;

  v_saldo := case
    when v_tipo = 'doacao' then v_item.saldo + p_quantidade
    else v_item.saldo - p_quantidade
  end;

  update public.itens
     set saldo = v_saldo
   where id = v_item.id;

  insert into public.movimentos (
    organizacao_id, item_id, item_nome, tipo, quantidade, saldo_apos,
    observacao, usuario_id, usuario_nome
  ) values (
    p_organizacao_id, v_item.id, v_nome, v_tipo, p_quantidade, v_saldo,
    nullif(trim(coalesce(p_observacao, '')), ''), v_usuario, v_usuario_nome
  )
  returning id into v_movimento_id;

  return jsonb_build_object(
    'id', v_movimento_id,
    'organizacao_id', p_organizacao_id,
    'item', v_nome,
    'tipo', v_tipo,
    'quantidade', p_quantidade,
    'saldo', v_saldo
  );
end;
$$;

revoke all on function public.registrar_movimento(uuid, text, text, integer, text)
  from public, anon;
grant execute on function public.registrar_movimento(uuid, text, text, integer, text)
  to authenticated;

-- ---------- RLS ----------
alter table public.perfis enable row level security;
alter table public.organizacoes enable row level security;
alter table public.itens enable row level security;
alter table public.movimentos enable row level security;

drop policy if exists "perfis: próprio" on public.perfis;
create policy "perfis: próprio" on public.perfis
  for select to authenticated using (id = auth.uid());

drop policy if exists "perfis: usuário cria o próprio" on public.perfis;
create policy "perfis: usuário cria o próprio" on public.perfis
  for insert to authenticated with check (id = auth.uid());

drop policy if exists "perfis: atualiza próprio" on public.perfis;
create policy "perfis: atualiza próprio" on public.perfis
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists "organizacoes: dono lê" on public.organizacoes;
create policy "organizacoes: dono lê" on public.organizacoes
  for select to authenticated using (dono_id = auth.uid());

drop policy if exists "organizacoes: dono cria" on public.organizacoes;
create policy "organizacoes: dono cria" on public.organizacoes
  for insert to authenticated with check (dono_id = auth.uid());

drop policy if exists "organizacoes: dono atualiza" on public.organizacoes;
create policy "organizacoes: dono atualiza" on public.organizacoes
  for update to authenticated
  using (dono_id = auth.uid())
  with check (dono_id = auth.uid());

drop policy if exists "organizacoes: dono exclui" on public.organizacoes;
create policy "organizacoes: dono exclui" on public.organizacoes
  for delete to authenticated using (dono_id = auth.uid());

drop policy if exists "itens: dono" on public.itens;
create policy "itens: dono" on public.itens
  for all to authenticated
  using (public.eh_dono(organizacao_id))
  with check (public.eh_dono(organizacao_id));

drop policy if exists "movimentos: dono" on public.movimentos;
create policy "movimentos: dono" on public.movimentos
  for select to authenticated using (public.eh_dono(organizacao_id));

-- ---------- permissões ----------
grant select, insert, update on public.perfis to authenticated;
grant select, insert, update, delete on public.organizacoes to authenticated;
grant select, insert, update, delete on public.itens to authenticated;
grant select on public.movimentos to authenticated;
grant usage, select on all sequences in schema public to authenticated;

commit;
