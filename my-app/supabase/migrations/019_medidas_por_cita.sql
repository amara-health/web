-- Cada cita concluida deja un registro de medidas, aunque no haya cambios.
-- · medidas.cita_id: cita a la que pertenece el registro.
-- · medidas.sin_cambios: true cuando el registro lo copió el sistema de las medidas anteriores.
alter table public.medidas
  add column if not exists cita_id uuid references public.citas(id) on delete set null,
  add column if not exists sin_cambios boolean not null default false;

create index if not exists medidas_cita_idx on public.medidas (cita_id) where cita_id is not null;

-- Al concluir una cita: si no se capturaron medidas en ella, se copian las más recientes del paciente.
create or replace function public.medidas_al_concluir_cita() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.estado = 'concluida' and old.estado is distinct from 'concluida'
     and not exists (select 1 from public.medidas where cita_id = new.id) then
    insert into public.medidas (
      cliente_id, tipo, cita_id, sin_cambios,
      circ_muneca, complexion, talla, edad, c_cintura, c_cadera, c_pierna, c_pantorrilla, cmb,
      pct, pcb, pcse, pcsi, grasa_pct, agua_pct, peso, imc, masa_muscular_kg, masa_muscular_pct, grasa_kg
    )
    select cliente_id, 'actual', new.id, true,
      circ_muneca, complexion, talla, edad, c_cintura, c_cadera, c_pierna, c_pantorrilla, cmb,
      pct, pcb, pcse, pcsi, grasa_pct, agua_pct, peso, imc, masa_muscular_kg, masa_muscular_pct, grasa_kg
    from public.medidas
    where cliente_id = new.cliente_id
    order by created_at desc
    limit 1;
  end if;
  return new;
end $$;

drop trigger if exists medidas_al_concluir_cita on public.citas;
create trigger medidas_al_concluir_cita
  after update of estado on public.citas
  for each row execute function public.medidas_al_concluir_cita();
