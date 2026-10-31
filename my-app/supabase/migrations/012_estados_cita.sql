-- Estados de la cita: programada (aún no iniciada), en_proceso, concluida y cancelada.
-- "realizada" pasa a llamarse "concluida".
do $$
declare r record;
begin
  for r in
    select conname from pg_constraint
     where conrelid = 'public.citas'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%estado%'
       and pg_get_constraintdef(oid) not ilike '%pago_estado%'
  loop
    execute format('alter table public.citas drop constraint %I', r.conname);
  end loop;
end $$;

update public.citas set estado = 'concluida' where estado = 'realizada';

alter table public.citas
  add constraint citas_estado_check
  check (estado in ('programada', 'en_proceso', 'concluida', 'cancelada'));
