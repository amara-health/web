-- Tercer rol: supernutriologo. Gestiona (crea, edita y elimina) a los nutriólogos; no ve datos de pacientes.
-- La cuenta se crea con scripts/crear-supernutriologo.mjs (el rol nunca se puede asignar desde la web: el trigger crear_perfil solo asigna 'cliente' o 'nutriologo').
-- Se puede ejecutar más de una vez sin error.
do $$
declare c text;
begin
  -- Quita la restricción de rol anterior (la que solo permitía 'nutriologo' y 'cliente'), sea cual sea su nombre.
  for c in
    select conname from pg_constraint
    where conrelid = 'public.perfiles'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%rol%'
  loop
    execute format('alter table public.perfiles drop constraint %I', c);
  end loop;
end $$;

alter table public.perfiles
  add constraint perfiles_rol_check check (rol in ('nutriologo', 'cliente', 'supernutriologo'));