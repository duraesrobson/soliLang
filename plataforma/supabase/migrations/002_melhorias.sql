-- soliLang Plataforma — evolução profissional do estoque
-- Rode depois de 001_schema.sql. Não apaga dados existentes.

begin;

-- ---------- itens: identificação e valor ----------
alter table public.itens
  add column if not exists codigo text,
  add column if not exists categoria text,
  add column if not exists unidade text not null default 'UN',
  add column if not exists localizacao text,
  add column if not exists descricao text,
  add column if not exists valor_unitario numeric(12, 2) not null default 0;

alter table public.itens drop constraint if exists itens_valor_check;
alter table public.itens
  add constraint itens_valor_check check (valor_unitario >= 0);

create unique index if not exists itens_codigo_unico
  on public.itens (organizacao_id, lower(codigo))
  where codigo is not null and btrim(codigo) <> '';

create index if not exists itens_categoria_idx
  on public.itens (organizacao_id, categoria);

-- ---------- movimentos: rastreabilidade, valor e ajustes ----------
alter table public.movimentos
  add column if not exists origem text,
  add column if not exists destino text,
  add column if not exists documento text,
  add column if not exists valor_unitario numeric(12, 2) not null default 0,
  add column if not exists valor_total numeric(14, 2) not null default 0;

alter table public.movimentos drop constraint if exists movimentos_tipo_check;
alter table public.movimentos
  add constraint movimentos_tipo_check
  check (tipo in ('doacao', 'distribuicao', 'ajuste_entrada', 'ajuste_saida'));

alter table public.movimentos drop constraint if exists movimentos_valor_check;
alter table public.movimentos
  add constraint movimentos_valor_check
  check (valor_unitario >= 0 and valor_total >= 0);

create index if not exists movimentos_tipo_data_idx
  on public.movimentos (organizacao_id, tipo, criado_em desc);

-- ---------- movimentação com origem, destino, documento e valor ----------
drop function if exists public.registrar_movimento(uuid, text, text, integer, text);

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

  if not public.eh_dono(p_organizacao_id) then
    raise exception 'Organização não encontrada ou sem permissão.' using errcode = '42501';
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

revoke all on function public.registrar_movimento(
  uuid, text, text, integer, text, text, text, text, numeric
) from public, anon;
grant execute on function public.registrar_movimento(
  uuid, text, text, integer, text, text, text, text, numeric
) to authenticated;

-- ---------- inventário: contagem gera ajustes atômicos ----------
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

  if not public.eh_dono(p_organizacao_id) then
    raise exception 'Organização não encontrada ou sem permissão.' using errcode = '42501';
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

      update public.itens
         set saldo = v_registro.contado
       where id = v_item.id;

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

revoke all on function public.registrar_inventario(uuid, jsonb) from public, anon;
grant execute on function public.registrar_inventario(uuid, jsonb) to authenticated;

grant select, insert, update, delete on public.itens to authenticated;
grant select on public.movimentos to authenticated;

commit;
