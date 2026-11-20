-- Al concluir una cita antes de la hora, el horario que sobraba queda libre para agendar otra cita justo después.
-- Ejemplo: cita de 3:00 pm (dura 1 h) concluida a las 3:30 pm -> se puede agendar otra a las 3:30 pm.
-- Las citas ya concluidas antes de esta migración (sin hora de término) siguen ocupando su hora completa. Se puede ejecutar más de una vez.

alter table public.citas add column if not exists concluida_en timestamptz;

-- La hora de término la pone la base de datos, no el navegador: se fija al pasar a "concluida" y no se puede alterar a mano.
create or replace function public.fijar_concluida_en() returns trigger
language plpgsql as $$
begin
  if new.estado = 'concluida' and old.estado is distinct from 'concluida' then
    new.concluida_en := now();
  elsif new.estado = 'concluida' then
    new.concluida_en := old.concluida_en;
  else
    new.concluida_en := null;
  end if;
  return new;
end $$;
drop trigger if exists fijar_concluida_en on public.citas;
create trigger fijar_concluida_en before update on public.citas
for each row execute function public.fijar_concluida_en();

-- Una cita ocupa desde su inicio hasta 1 hora después; si se concluyó antes, hasta su hora de término (mínimo 1 minuto).
-- Si se concluye pasada la hora, sigue ocupando solo su hora programada.
alter table public.citas drop constraint if exists citas_sin_traslape;
alter table public.citas
  add constraint citas_sin_traslape
  exclude using gist (
    nutriologo_id with =,
    tsrange(
      (fecha_hora at time zone 'UTC'),
      case
        when estado = 'concluida' and concluida_en is not null then
          greatest(
            least((concluida_en at time zone 'UTC'), (fecha_hora at time zone 'UTC') + interval '1 hour'),
            (fecha_hora at time zone 'UTC') + interval '1 minute'
          )
        else (fecha_hora at time zone 'UTC') + interval '1 hour'
      end
    ) with &&
  ) where (estado <> 'cancelada');
