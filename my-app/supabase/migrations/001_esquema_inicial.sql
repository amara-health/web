-- Amara: esquema inicial. Ejecutar en Supabase (SQL Editor o `supabase db push`).
-- Todas las tablas tienen RLS: cada nutriólogo solo ve a sus clientes; cada cliente solo se ve a sí mismo.

-- ───────────── Perfiles (uno por cuenta de Supabase Auth) ─────────────
create table public.perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  rol text not null check (rol in ('nutriologo', 'cliente')),
  nombre text,
  apellido text,
  celular text,
  correo text,
  created_at timestamptz not null default now()
);

-- Crea el perfil al registrarse. El rol 'cliente' solo lo asigna el servidor al crear clientes.
create function public.crear_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfiles (id, rol, nombre, apellido, celular, correo)
  values (
    new.id,
    case when new.raw_user_meta_data->>'rol' = 'cliente' then 'cliente' else 'nutriologo' end,
    new.raw_user_meta_data->>'nombre',
    new.raw_user_meta_data->>'apellido',
    new.raw_user_meta_data->>'celular',
    new.email
  );
  return new;
end $$;

create trigger al_crear_usuario after insert on auth.users
for each row execute function public.crear_perfil();

-- ───────────── Clientes ─────────────
create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null, -- cuenta de acceso del cliente
  nutriologo_id uuid not null references public.perfiles(id) on delete cascade,
  estatus text not null default 'nuevo' check (estatus in ('nuevo', 'cliente')),
  debe_cambiar_contrasena boolean not null default true,
  -- C-H.1 (obligatorios)
  nombre text not null,
  fecha_nacimiento date not null,
  genero text not null,
  edad integer not null,
  colonia text not null,
  municipio text not null,
  codigo_postal text not null,
  telefono text not null,
  correo text not null unique,
  estado_civil text not null,
  motivo_consulta text not null,
  -- Resto de la historia clínica, un objeto JSON por sección (opcional)
  historia jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index on public.clientes (nutriologo_id);

-- ───────────── Medidas antropométricas y dietéticas ─────────────
-- Un registro 'inicio' por cliente; cada actualización posterior es un registro 'actual' nuevo.
create table public.medidas (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  tipo text not null check (tipo in ('inicio', 'actual')),
  fecha date not null default current_date,
  circ_muneca numeric, complexion numeric, talla numeric, edad numeric,
  c_cintura numeric, c_cadera numeric, c_abdomen numeric, c_pierna numeric,
  c_pantorrilla numeric, cmb numeric,
  pct numeric, pcb numeric, pcse numeric, pcsi numeric,
  grasa_pct numeric, agua_pct numeric, peso numeric, imc numeric,
  masa_muscular_kg numeric, masa_muscular_pct numeric, grasa_kg numeric,
  created_at timestamptz not null default now()
);
create unique index medidas_un_inicio on public.medidas (cliente_id) where tipo = 'inicio';
create index on public.medidas (cliente_id, created_at desc);

-- Al guardar los datos de inicio, el cliente deja de ser "nuevo".
create function public.marcar_cliente() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.tipo = 'inicio' then
    update public.clientes set estatus = 'cliente' where id = new.cliente_id;
  end if;
  return new;
end $$;

create trigger al_guardar_inicio after insert on public.medidas
for each row execute function public.marcar_cliente();

-- ───────────── Citas ─────────────
create table public.citas (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  nutriologo_id uuid not null references public.perfiles(id) on delete cascade,
  fecha_hora timestamptz not null,
  created_at timestamptz not null default now()
);
create index on public.citas (nutriologo_id, fecha_hora);
create index on public.citas (cliente_id, fecha_hora);

-- ───────────── Dietas asignadas ─────────────
create table public.dietas (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  nutriologo_id uuid not null references public.perfiles(id) on delete cascade,
  nombre text not null,
  contenido jsonb not null,            -- semana completa: día → comidas
  activa boolean not null default true,
  asignada_en timestamptz not null default now()
);
create unique index dietas_una_activa on public.dietas (cliente_id) where activa;
create index on public.dietas (cliente_id, asignada_en desc);

-- ───────────── Funciones de apoyo para las políticas ─────────────
create function public.es_mi_cliente(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.clientes c where c.id = cid and c.nutriologo_id = auth.uid());
$$;

create function public.soy_el_cliente(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.clientes c where c.id = cid and c.user_id = auth.uid());
$$;

-- ───────────── Row Level Security ─────────────
alter table public.perfiles enable row level security;
alter table public.clientes enable row level security;
alter table public.medidas  enable row level security;
alter table public.citas    enable row level security;
alter table public.dietas   enable row level security;

-- Perfiles: cada persona ve y edita solo el suyo.
create policy "perfil propio: leer"   on public.perfiles for select using (id = auth.uid());
create policy "perfil propio: editar" on public.perfiles for update using (id = auth.uid()) with check (id = auth.uid() and rol = (select rol from public.perfiles where id = auth.uid()));

-- Clientes: el nutriólogo gestiona los suyos; el cliente solo se lee a sí mismo.
create policy "nutriologo: sus clientes" on public.clientes for all
  using (nutriologo_id = auth.uid()) with check (nutriologo_id = auth.uid());
create policy "cliente: leer su ficha" on public.clientes for select using (user_id = auth.uid());

-- Medidas
create policy "nutriologo: medidas de sus clientes" on public.medidas for all
  using (public.es_mi_cliente(cliente_id)) with check (public.es_mi_cliente(cliente_id));
create policy "cliente: leer sus medidas" on public.medidas for select using (public.soy_el_cliente(cliente_id));

-- Citas
create policy "nutriologo: sus citas" on public.citas for all
  using (nutriologo_id = auth.uid() and public.es_mi_cliente(cliente_id))
  with check (nutriologo_id = auth.uid() and public.es_mi_cliente(cliente_id));
create policy "cliente: leer sus citas" on public.citas for select using (public.soy_el_cliente(cliente_id));

-- Dietas
create policy "nutriologo: dietas de sus clientes" on public.dietas for all
  using (nutriologo_id = auth.uid() and public.es_mi_cliente(cliente_id))
  with check (nutriologo_id = auth.uid() and public.es_mi_cliente(cliente_id));
create policy "cliente: leer sus dietas" on public.dietas for select using (public.soy_el_cliente(cliente_id));
