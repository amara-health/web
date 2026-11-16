-- Cancelar una cita: solo si está programada y sin pago registrado, y siempre con motivo.
alter table public.citas add column if not exists motivo_cancelacion text;
alter table public.citas add column if not exists cancelada_en timestamptz;

create or replace function public.validar_cancelacion_cita() returns trigger
language plpgsql as $$
begin
  if new.estado = 'cancelada' and old.estado is distinct from 'cancelada' then
    if old.estado <> 'programada' then
      raise exception 'Solo se puede cancelar una cita programada' using errcode = 'check_violation';
    end if;
    if old.pago_estado = 'pagado' then
      raise exception 'La cita tiene un pago registrado; quita el pago antes de cancelarla' using errcode = 'check_violation';
    end if;
    if length(btrim(coalesce(new.motivo_cancelacion, ''))) < 3 then
      raise exception 'Escribe el motivo de la cancelación' using errcode = 'check_violation';
    end if;
    new.motivo_cancelacion := left(btrim(new.motivo_cancelacion), 300);
    new.cancelada_en := coalesce(new.cancelada_en, now());
  end if;
  return new;
end $$;
drop trigger if exists validar_cancelacion on public.citas;
create trigger validar_cancelacion before update on public.citas
for each row execute function public.validar_cancelacion_cita();
