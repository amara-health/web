-- Permite cancelar también una cita en proceso (además de la programada). Sigue exigiendo motivo y sin pago registrado.
-- Lo ya capturado en la cita (medidas, dieta) se conserva.
create or replace function public.validar_cancelacion_cita() returns trigger
language plpgsql as $$
begin
  if new.estado = 'cancelada' and old.estado is distinct from 'cancelada' then
    if old.estado not in ('programada', 'en_proceso') then
      raise exception 'Solo se puede cancelar una cita programada o en proceso' using errcode = 'check_violation';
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
