-- Amara: (1) la cédula profesional del nutriólogo es alfanumérica; (2) los documentos del nutriólogo solo los sube el supernutriólogo.
-- Se puede correr varias veces.

-- 1) Cédula: letras y números (mayúsculas), de 5 a 15 caracteres. Las cédulas numéricas que ya existen siguen siendo válidas.
alter table public.perfiles drop constraint if exists perfiles_cedula_formato;
alter table public.perfiles add constraint perfiles_cedula_formato check (cedula is null or cedula ~ '^[A-Z0-9]{5,15}$');

-- 2) Documentos: ahora los sube el supernutriólogo, así que la bitácora los registra desde el servidor con él como autor
-- (el disparador anterior los habría atribuido al nutriólogo dueño del documento).
drop trigger if exists bitacora_nutriologo_documentos on public.nutriologo_documentos;
