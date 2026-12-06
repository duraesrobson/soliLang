-- soliLang Plataforma — membros e papéis por organização
-- Rode depois de 001 e 002. Não apaga dados existentes.

begin;

-- ---------- membros ----------
create table if not exists public.membros_organizacao (
  organizacao_id uuid not null references public.organizacoes(id) on delete cascade,
  usuario_id uuid not null references public.perfis(id) on delete cascade,
  papel text not null check (papel in ('admin', 'operador', 'leitor')),
  criado_em timestamptz not null default now(),
  primary key (organizacao_id, usuario_id)
);

create index if not exists membros_usuario_idx
  on public.membros_organizacao (usuario_id);

-- todo dono atual vira admin
insert into public.membros_organizacao (organizacao_id, usuario_id, papel)
select id, dono_id, 'admin'
from public.organizacoes
on conflict (organizacao_id, usuario_id) do nothing;

-- o dono deixa de ser obrigatório: excluir a conta do criador não apaga a organização
alter table public.organizacoes alter column dono_id drop not null;
alter table public.organizacoes drop constraint if exists organizacoes_dono_id_fkey;
alter table public.organizacoes
  add constraint organizacoes_dono_id_fkey
  foreign key (dono_id) references public.perfis(id) on delete set null;

create or replace function public.criar_membro_criador()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.membros_organizacao (organizacao_id, usuario_id, papel)
  values (new.id, new.dono_id, 'admin')
  on conflict (organizacao_id, usuario_id) do update set papel = 'admin';
  return new;
end;
$$;

drop trigger if exists ao_criar_organizacao on public.organizacoes;
create trigger ao_criar_organizacao
after insert on public.organizacoes
for each row execute function public.criar_membro_criador();

-- ---------- helpers ----------
create or replace function public.eh_membro(p_organizacao uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.membros_organizacao
    where organizacao_id = p_organizacao and usuario_id = auth.uid()
  );
$$;

create or replace function public.papel_na_org(p_organizacao uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select papel from public.membros_organizacao
  where organizacao_id = p_organizacao and usuario_id = auth.uid();
$$;

create or replace function public.eh_admin_org(p_organizacao uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.membros_organizacao
    where organizacao_id = p_organizacao
      and usuario_id = auth.uid()
      and papel = 'admin'
  );
$$;

create or replace function public.minhas_organizacoes()
returns table (
  id uuid,
  nome text,
  dono_id uuid,
  criado_em timestamptz,
  papel text
)
language sql
stable
security definer
set search_path = public
as $$
  select o.id, o.nome, o.dono_id, o.criado_em, m.papel
  from public.organizacoes o
  join public.membros_organizacao m on m.organizacao_id = o.id
  where m.usuario_id = auth.uid()
  order by o.criado_em;
$$;

create or replace function public.criar_organizacao(p_nome text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_usuario uuid := auth.uid();
  v_nome text := trim(coalesce(p_nome, ''));
  v_id uuid;
begin
  if v_usuario is null then
    raise exception 'Faça login para criar uma organização.' using errcode = '42501';
  end if;

  if char_length(v_nome) < 2 or char_length(v_nome) > 80 then
    raise exception 'O nome da organização deve ter entre 2 e 80 caracteres.'
      using errcode = '22023';
  end if;

  insert into public.organizacoes (nome, dono_id)
  values (v_nome, v_usuario)
  returning id into v_id;

  insert into public.membros_organizacao (organizacao_id, usuario_id, papel)
  values (v_id, v_usuario, 'admin')
  on conflict (organizacao_id, usuario_id) do update set papel = 'admin';

  return jsonb_build_object(
    'id', v_id,
    'nome', v_nome,
    'dono_id', v_usuario,
    'papel', 'admin'
  );
end;
$$;

create or replace function public.listar_membros(p_organizacao uuid)
returns table (
  usuario_id uuid,
  nome text,
  email text,
  papel text,
  criado_em timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.eh_admin_org(p_organizacao) then
    raise exception 'Apenas administradores podem ver a equipe.' using errcode = '42501';
  end if;

  return query
    select m.usuario_id, p.nome, p.email, m.papel, m.criado_em
    from public.membros_organizacao m
    join public.perfis p on p.id = m.usuario_id
    where m.organizacao_id = p_organizacao
    order by m.criado_em;
end;
$$;

create or replace function public.adicionar_membro(
  p_organizacao uuid,
  p_email text,
  p_papel text default 'operador'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_usuario uuid;
  v_nome text;
  v_atual text;
begin
  if not public.eh_admin_org(p_organizacao) then
    raise exception 'Apenas administradores podem adicionar membros.' using errcode = '42501';
  end if;

  if p_papel not in ('admin', 'operador', 'leitor') then
    raise exception 'Papel inválido.' using errcode = '22023';
  end if;

  select id, nome into v_usuario, v_nome
  from public.perfis
  where lower(email) = lower(trim(coalesce(p_email, '')))
  limit 1;

  if v_usuario is null then
    raise exception 'Nenhuma conta com o e-mail %. Peça para a pessoa criar a conta primeiro.',
      trim(coalesce(p_email, ''))
      using errcode = 'P0002';
  end if;

  select papel into v_atual
  from public.membros_organizacao
  where organizacao_id = p_organizacao and usuario_id = v_usuario;

  if v_atual = 'admin'
     and p_papel <> 'admin'
     and (select count(*) from public.membros_organizacao
          where organizacao_id = p_organizacao and papel = 'admin') <= 1 then
    raise exception 'A organização precisa de pelo menos um administrador.'
      using errcode = 'P0001';
  end if;

  insert into public.membros_organizacao (organizacao_id, usuario_id, papel)
  values (p_organizacao, v_usuario, p_papel)
  on conflict (organizacao_id, usuario_id) do update set papel = excluded.papel;

  return jsonb_build_object(
    'usuario_id', v_usuario,
    'nome', v_nome,
    'papel', p_papel
  );
end;
$$;

create or replace function public.atualizar_papel(
  p_organizacao uuid,
  p_usuario uuid,
  p_papel text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_atual text;
begin
  if not public.eh_admin_org(p_organizacao) then
    raise exception 'Apenas administradores podem alterar papéis.' using errcode = '42501';
  end if;

  if p_papel not in ('admin', 'operador', 'leitor') then
    raise exception 'Papel inválido.' using errcode = '22023';
  end if;

  select papel into v_atual
  from public.membros_organizacao
  where organizacao_id = p_organizacao and usuario_id = p_usuario;

  if not found then
    raise exception 'Membro não encontrado.' using errcode = 'P0002';
  end if;

  if v_atual = 'admin'
     and p_papel <> 'admin'
     and (select count(*) from public.membros_organizacao
          where organizacao_id = p_organizacao and papel = 'admin') <= 1 then
    raise exception 'A organização precisa de pelo menos um administrador.'
      using errcode = 'P0001';
  end if;

  update public.membros_organizacao
     set papel = p_papel
   where organizacao_id = p_organizacao and usuario_id = p_usuario;
end;
$$;

create or replace function public.remover_membro(
  p_organizacao uuid,
  p_usuario uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_papel text;
begin
  if not public.eh_admin_org(p_organizacao) then
    raise exception 'Apenas administradores podem remover membros.' using errcode = '42501';
  end if;

  select papel into v_papel
  from public.membros_organizacao
  where organizacao_id = p_organizacao and usuario_id = p_usuario;

  if not found then
    raise exception 'Membro não encontrado.' using errcode = 'P0002';
  end if;

  if v_papel = 'admin'
     and (select count(*) from public.membros_organizacao
          where organizacao_id = p_organizacao and papel = 'admin') <= 1 then
    raise exception 'A organização precisa de pelo menos um administrador.'
      using errcode = 'P0001';
  end if;

  delete from public.membros_organizacao
  where organizacao_id = p_organizacao and usuario_id = p_usuario;
end;
$$;

-- ---------- movimentação: admin ou operador ----------
create or replace function public.registrar_movimento(
  p_organizacao_id uuid,
  p_item text,
  p_tipo text,
  p_quantidade integer,
  p_observacao text default null,
  p_origem text default null,
  p_destino text default null,
  p_documento text default null,
  p_valor_unitario numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_usuario uuid := auth.uid();
  v_usuario_nome text;
  v_papel text;
  v_nome text := upper(trim(coalesce(p_item, '')));
  v_tipo text := lower(trim(coalesce(p_tipo, '')));
  v_item public.itens%rowtype;
  v_saldo integer;
  v_entrada boolean;
  v_valor numeric(12, 2);
  v_total numeric(14, 2);
  v_movimento_id bigint;
begin
  if v_usuario is null then
    raise exception 'Faça login para registrar movimentações.' using errcode = '42501';
  end if;

  if not public.eh_membro(p_organizacao_id) then
    raise exception 'Organização não encontrada ou sem permissão.' using errcode = '42501';
  end if;

  v_papel := public.papel_na_org(p_organizacao_id);
  if v_papel not in ('admin', 'operador') then
    raise exception 'Seu papel não permite registrar movimentações.' using errcode = '42501';
  end if;

  select nullif(trim(nome), '') into v_usuario_nome
    from public.perfis where id = v_usuario;

  if v_usuario_nome is null then
    raise exception 'Perfil não encontrado. Saia e entre novamente.' using errcode = '42501';
  end if;

  if v_nome !~ '^[A-Z][A-Z0-9_]{1,40}$' then
    raise exception 'Item inválido. Use maiúsculas, números e _ (ex.: ARROZ).' using errcode = '22023';
  end if;

  if v_tipo not in ('doacao', 'distribuicao', 'ajuste_entrada', 'ajuste_saida') then
    raise exception 'Tipo inválido.' using errcode = '22023';
  end if;

  if p_quantidade is null or p_quantidade <= 0 then
    raise exception 'A quantidade deve ser maior que zero.' using errcode = '22023';
  end if;

  if v_tipo like 'ajuste%'
     and nullif(trim(coalesce(p_observacao, '')), '') is null then
    raise exception 'Informe o motivo do ajuste.' using errcode = '22023';
  end if;

  if p_valor_unitario is not null and p_valor_unitario < 0 then
    raise exception 'O valor unitário não pode ser negativo.' using errcode = '22023';
  end if;

  v_entrada := v_tipo in ('doacao', 'ajuste_entrada');

  if v_tipo = 'doacao' then
    insert into public.itens (organizacao_id, nome)
    values (p_organizacao_id, v_nome)
    on conflict (organizacao_id, nome) do nothing;
  end if;

  select * into v_item
    from public.itens
   where organizacao_id = p_organizacao_id and nome = v_nome
   for update;

  if not found then
    raise exception 'O item % não existe nesta organização. Registre uma doação antes.', v_nome
      using errcode = 'P0002';
  end if;

  if not v_entrada and v_item.saldo < p_quantidade then
    raise exception 'Estoque insuficiente para %: solicitado %, disponível %.',
      v_nome, p_quantidade, v_item.saldo
      using errcode = 'P0001';
  end if;

  v_saldo := case when v_entrada
                  then v_item.saldo + p_quantidade
                  else v_item.saldo - p_quantidade end;

  v_valor := coalesce(p_valor_unitario, v_item.valor_unitario, 0);
  v_total := round(p_quantidade * v_valor, 2);

  update public.itens
     set saldo = v_saldo
   where id = v_item.id;

  insert into public.movimentos (
    organizacao_id, item_id, item_nome, tipo, quantidade, saldo_apos,
    observacao, origem, destino, documento, valor_unitario, valor_total,
    usuario_id, usuario_nome
  ) values (
    p_organizacao_id, v_item.id, v_nome, v_tipo, p_quantidade, v_saldo,
    nullif(trim(coalesce(p_observacao, '')), ''),
    nullif(trim(coalesce(p_origem, '')), ''),
    nullif(trim(coalesce(p_destino, '')), ''),
    nullif(trim(coalesce(p_documento, '')), ''),
    v_valor, v_total, v_usuario, v_usuario_nome
  )
  returning id into v_movimento_id;

  return jsonb_build_object(
    'id', v_movimento_id,
    'organizacao_id', p_organizacao_id,
    'item', v_nome,
    'tipo', v_tipo,
    'quantidade', p_quantidade,
    'saldo', v_saldo,
    'valor_unitario', v_valor,
    'valor_total', v_total
  );
end;
$$;

-- ---------- inventário: admin ou operador ----------
create or replace function public.registrar_inventario(
  p_organizacao_id uuid,
  p_contagens jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_usuario uuid := auth.uid();
  v_usuario_nome text;
  v_papel text;
  v_registro record;
  v_item public.itens%rowtype;
  v_diferenca integer;
  v_tipo text;
  v_itens integer := 0;
  v_ajustes integer := 0;
  v_detalhes jsonb := '[]'::jsonb;
begin
  if v_usuario is null then
    raise exception 'Faça login para registrar o inventário.' using errcode = '42501';
  end if;

  if not public.eh_membro(p_organizacao_id) then
    raise exception 'Organização não encontrada ou sem permissão.' using errcode = '42501';
  end if;

  v_papel := public.papel_na_org(p_organizacao_id);
  if v_papel not in ('admin', 'operador') then
    raise exception 'Seu papel não permite fazer inventário.' using errcode = '42501';
  end if;

  if p_contagens is null or jsonb_typeof(p_contagens) <> 'array' then
    raise exception 'Envie uma lista de contagens.' using errcode = '22023';
  end if;

  select nullif(trim(nome), '') into v_usuario_nome
    from public.perfis where id = v_usuario;

  for v_registro in
    select (valor ->> 'item_id')::bigint as item_id,
           (valor ->> 'contado')::integer as contado
      from jsonb_array_elements(p_contagens) as valor
  loop
    if v_registro.contado is null or v_registro.contado < 0 then
      raise exception 'Contagem inválida para o item %.', v_registro.item_id
        using errcode = '22023';
    end if;

    select * into v_item
      from public.itens
     where id = v_registro.item_id and organizacao_id = p_organizacao_id
     for update;

    if not found then
      raise exception 'Item % não pertence a esta organização.', v_registro.item_id
        using errcode = 'P0002';
    end if;

    v_diferenca := v_registro.contado - v_item.saldo;
    v_itens := v_itens + 1;

    if v_diferenca <> 0 then
      v_tipo := case when v_diferenca > 0 then 'ajuste_entrada' else 'ajuste_saida' end;

      update public.itens set saldo = v_registro.contado where id = v_item.id;

      insert into public.movimentos (
        organizacao_id, item_id, item_nome, tipo, quantidade, saldo_apos,
        observacao, valor_unitario, valor_total, usuario_id, usuario_nome
      ) values (
        p_organizacao_id, v_item.id, v_item.nome, v_tipo, abs(v_diferenca),
        v_registro.contado, 'Inventário: contagem',
        v_item.valor_unitario, round(abs(v_diferenca) * v_item.valor_unitario, 2),
        v_usuario, v_usuario_nome
      );

      v_ajustes := v_ajustes + 1;
      v_detalhes := v_detalhes || jsonb_build_object(
        'item', v_item.nome,
        'anterior', v_item.saldo,
        'contado', v_registro.contado,
        'diferenca', v_diferenca
      );
    end if;
  end loop;

  return jsonb_build_object(
    'itens', v_itens,
    'ajustes', v_ajustes,
    'detalhes', v_detalhes
  );
end;
$$;

-- ---------- RLS ----------
alter table public.membros_organizacao enable row level security;
revoke all on public.membros_organizacao from anon, authenticated;

drop policy if exists "organizacoes: dono lê" on public.organizacoes;
drop policy if exists "organizacoes: dono atualiza" on public.organizacoes;
drop policy if exists "organizacoes: dono exclui" on public.organizacoes;
drop policy if exists "organizacoes: membros leem" on public.organizacoes;
drop policy if exists "organizacoes: admin atualiza" on public.organizacoes;
drop policy if exists "organizacoes: admin exclui" on public.organizacoes;

create policy "organizacoes: membros leem" on public.organizacoes
  for select to authenticated using (public.eh_membro(id));

create policy "organizacoes: admin atualiza" on public.organizacoes
  for update to authenticated
  using (public.eh_admin_org(id))
  with check (public.eh_admin_org(id));

create policy "organizacoes: admin exclui" on public.organizacoes
  for delete to authenticated using (public.eh_admin_org(id));

drop policy if exists "itens: dono" on public.itens;
drop policy if exists "itens: membros leem" on public.itens;
drop policy if exists "itens: admin insere" on public.itens;
drop policy if exists "itens: admin atualiza" on public.itens;
drop policy if exists "itens: admin remove" on public.itens;

create policy "itens: membros leem" on public.itens
  for select to authenticated using (public.eh_membro(organizacao_id));

create policy "itens: admin insere" on public.itens
  for insert to authenticated with check (public.eh_admin_org(organizacao_id));

create policy "itens: admin atualiza" on public.itens
  for update to authenticated
  using (public.eh_admin_org(organizacao_id))
  with check (public.eh_admin_org(organizacao_id));

create policy "itens: admin remove" on public.itens
  for delete to authenticated using (public.eh_admin_org(organizacao_id));

drop policy if exists "movimentos: dono" on public.movimentos;
drop policy if exists "movimentos: membros leem" on public.movimentos;
create policy "movimentos: membros leem" on public.movimentos
  for select to authenticated using (public.eh_membro(organizacao_id));

-- ---------- permissões ----------
grant execute on function public.eh_membro(uuid) to authenticated;
grant execute on function public.papel_na_org(uuid) to authenticated;
grant execute on function public.eh_admin_org(uuid) to authenticated;
grant execute on function public.criar_organizacao(text) to authenticated;
grant execute on function public.minhas_organizacoes() to authenticated;
grant execute on function public.listar_membros(uuid) to authenticated;
grant execute on function public.adicionar_membro(uuid, text, text) to authenticated;
grant execute on function public.atualizar_papel(uuid, uuid, text) to authenticated;
grant execute on function public.remover_membro(uuid, uuid) to authenticated;

revoke all on function public.criar_organizacao(text) from public, anon;
revoke all on function public.minhas_organizacoes() from public, anon;
revoke all on function public.listar_membros(uuid) from public, anon;
revoke all on function public.adicionar_membro(uuid, text, text) from public, anon;
revoke all on function public.atualizar_papel(uuid, uuid, text) from public, anon;
revoke all on function public.remover_membro(uuid, uuid) from public, anon;

commit;
