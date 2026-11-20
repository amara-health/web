// Crea un paciente de PRUEBA completo (cuenta, ficha, historia, medidas y análisis) para un nutriólogo existente.
// Uso (desde la raíz del proyecto):
//   node --env-file=.env.local scripts/sembrar-paciente.mjs correo-del-nutriologo@ejemplo.com
// Requiere NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en .env.local. Se puede correr varias veces con --otro para crear más de uno.
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { cifrarCampos, huellaCorreo } from "./cifrado-datos.mjs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const llave = process.env.SUPABASE_SERVICE_ROLE_KEY;
const correoNutri = (process.argv[2] ?? "").trim().toLowerCase();
if (!url || !llave) { console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY (¿corriste con --env-file=.env.local?)."); process.exit(1); }
if (!correoNutri.includes("@")) { console.error("Uso: node --env-file=.env.local scripts/sembrar-paciente.mjs correo-del-nutriologo@ejemplo.com"); process.exit(1); }

const admin = createClient(url, llave, { auth: { persistSession: false, autoRefreshToken: false } });
const slug = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

// Nutriólogo dueño del paciente.
const { data: nutri } = await admin.from("perfiles").select("id, rol").eq("correo", correoNutri).maybeSingle();
if (!nutri || nutri.rol !== "nutriologo") { console.error(`No encontré un nutriólogo con el correo ${correoNutri}.`); process.exit(1); }

const sufijo = Date.now().toString(36).slice(-4);
const correo = `mariana.prueba.${sufijo}@example.com`;
const contrasena = "Prueba2026Amara";

// 1) Cuenta de acceso del paciente (queda con contraseña temporal, como un alta real).
const { data: creado, error: eCuenta } = await admin.auth.admin.createUser({
  email: correo, password: contrasena, email_confirm: true,
  user_metadata: { rol: "cliente" },
});
if (eCuenta || !creado?.user) { console.error("No se pudo crear la cuenta:", eCuenta?.message); process.exit(1); }
const userId = creado.user.id;
await admin.from("perfiles").update({ debe_cambiar_contrasena: true, contrasena_temporal_vence: new Date(Date.now() + 48 * 3600e3).toISOString() }).eq("id", userId);

// 2) Historia clínica (las claves son el "slug" de la etiqueta del formulario).
const texto = {
  "Antecedentes personales": "Hipotiroidismo diagnosticado hace 3 años, controlado.",
  "Antecedentes familiares (padres, hermanos, abuelos)": "Padre con hipertensión; abuela materna con diabetes tipo 2.",
  "Embarazos": "2", "Hijos": "2", "Lactancia": "No",
  "Dinero para alimentos en casa por día": "250", "Personas que viven en el hogar": "4",
  "Ocupación": "Contadora, trabajo de oficina", "Cuenta con apoyo médico social": "Sí, IMSS",
  "Tratamientos nutricionales previos": "Dieta baja en calorías con un nutriólogo, dos ocasiones.",
  "Número de veces": "2", "Acudió con nutriólogo": "Sí", "Tipo de tratamiento": "Dieta baja en calorías", "Edad de inicio": "28",
  "Resultados obtenidos": "Bajó 5 kg en tres meses y los recuperó en seis.",
  "Motivaciones para el tratamiento": "Quiere sentirse con más energía y tener ropa más cómoda.",
  "Barreras o complicaciones esperadas": "Poco tiempo para cocinar entre semana.",
  "Importancia del cambio (1-10)": "9", "Disposición al cambio (1-10)": "8",
  "Comidas al día": "4", "Hora de mayor apetito": "Por la noche",
  "Comidas fuera de casa": "Come en la oficina de lunes a viernes.", "Tiempo promedio de comida": "15 minutos",
  "Preferencias alimentarias": "Ensaladas, pollo y fruta.", "Aversiones alimentarias": "Hígado, pescado azul", "Alimentos eliminados": "Ninguno",
  "Recordatorio 24 h: desayuno": "Café con leche y pan dulce.", "Recordatorio 24 h: comida": "Arroz, pollo guisado, tortillas y refresco.",
  "Recordatorio 24 h: cena": "Quesadillas o cereal con leche.", "Recordatorio 24 h: colaciones": "Galletas por la tarde.",
  "Consumo de agua natural": "1 litro al día",
  "Fármacos": "Levotiroxina 75 mcg en ayunas.", "Suplementos, complementos y vitaminas": "Ninguno",
  "Actividad física (tipo, frecuencia, duración)": "Caminata de 30 minutos, 3 veces por semana.", "Horas de sueño": "6",
  "Peso máximo (kg)": "86", "Peso mínimo (kg)": "62", "Peso habitual (kg)": "75", "Peso deseado (kg)": "68",
};
const historia = Object.fromEntries(Object.entries(texto).map(([k, v]) => [slug(k), v]));
historia.condiciones = ["Hipotiroidismo"];
historia.alergias = ["Nuez", "Camarón"];
historia.intolerancias = ["Lactosa"];
historia.analisis = [
  { parametro: "Glucosa en ayunas", fecha: "2026-10-10", resultado: "94 mg/dL", referencia: "70–99 mg/dL", interpretacion: "Normal." },
  { parametro: "TSH", fecha: "2026-10-10", resultado: "3.8 mUI/L", referencia: "0.4–4.0 mUI/L", interpretacion: "Alto-normal; en control con levotiroxina." },
];

// 3) Ficha del cliente.
const clienteId = randomUUID();
const { data: cliente, error: eCliente } = await admin.from("clientes").insert({
  id: clienteId, nutriologo_id: nutri.id, user_id: userId, genero: "Femenino", estado_civil: "Casado/a", correo_hash: huellaCorreo(correo),
  ...cifrarCampos(clienteId, {
    nombre: "Mariana", apellido: "Ortega Salinas", fecha_nacimiento: "1991-03-14",
    colonia: "Jardines del Valle", municipio: "Zapopan", codigo_postal: "45138", telefono: "3312345678", correo,
    motivo_consulta: "Quiere bajar de peso después de su segundo embarazo y mejorar sus niveles de energía.",
    historia,
  }),
}).select("id").single();
if (eCliente || !cliente) {
  console.error("No se pudo guardar la ficha:", eCliente?.message);
  await admin.auth.admin.deleteUser(userId); // no deja cuentas huérfanas
  process.exit(1);
}

// 4) Medidas: inicio (hace 4 semanas) y una actual, para ver el progreso. El inicio vuelve al cliente "cliente" (ya no "nuevo").
const hace = (d) => new Date(Date.now() - d * 86400e3);
const imc = (kg, cm) => Math.round((kg / (cm / 100) ** 2) * 10) / 10;
const medidas = [
  { tipo: "inicio", dias: 28, peso: 82.4, c_cintura: 92, c_cadera: 108, grasa_pct: 36, agua_pct: 48, masa_muscular_kg: 24.1 },
  { tipo: "actual", dias: 1, peso: 80.9, c_cintura: 90, c_cadera: 107, grasa_pct: 35, agua_pct: 49, masa_muscular_kg: 24.3 },
];
for (const m of medidas) {
  const { dias, ...resto } = m;
  const f = hace(dias);
  const { error } = await admin.from("medidas").insert({ cliente_id: cliente.id, fecha: f.toISOString().slice(0, 10), created_at: f.toISOString(), talla: 163, imc: imc(m.peso, 163), ...resto });
  if (error) { console.error("No se pudo guardar la medida:", error.message); process.exit(1); }
}

console.log("\nPaciente de prueba creado.");
console.log("  Nombre:     Mariana Ortega Salinas");
console.log("  Correo:     " + correo);
console.log("  Contraseña: " + contrasena + "  (temporal: pedirá cambiarla al entrar; vence en 48 h)");
console.log("  Nutriólogo: " + correoNutri + "\n");
