-- PDF opcional por análisis (Datos bioquímicos y pruebas médicas).
-- Bucket PRIVADO sin políticas: solo el servidor (llave de servicio) sube y firma enlaces temporales, después de comprobar que quien pide el archivo es el nutriólogo del paciente o el propio paciente.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('analisis', 'analisis', false, 3145728, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 3145728, allowed_mime_types = array['application/pdf'];
