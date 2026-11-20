// Asigna una dieta semanal de PRUEBA (sin lácteos, nueces ni mariscos; ~1,600 kcal) a un cliente.
// Está pensada para Mariana (alergia a nuez y camarón, intolerancia a la lactosa, hipotiroidismo), pero sirve para cualquier cliente de prueba.
// Uso (desde la raíz del proyecto):
//   node --experimental-websocket --env-file=.env.local scripts/sembrar-dieta.mjs correo-del-nutriologo@ejemplo.com [correo-del-cliente]
// Si no indicas el cliente, se usa el más reciente de ese nutriólogo. Si ya tenía dieta, la actual pasa a "anterior".
import { createClient } from "@supabase/supabase-js";
import { huellaCorreo } from "./cifrado-datos.mjs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const llave = process.env.SUPABASE_SERVICE_ROLE_KEY;
const correoNutri = (process.argv[2] ?? "").trim().toLowerCase();
const correoCliente = (process.argv[3] ?? "").trim().toLowerCase();
if (!url || !llave) { console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY (¿corriste con --env-file=.env.local?)."); process.exit(1); }
if (!correoNutri.includes("@")) { console.error("Uso: node --experimental-websocket --env-file=.env.local scripts/sembrar-dieta.mjs correo-del-nutriologo@ejemplo.com [correo-del-cliente]"); process.exit(1); }

const admin = createClient(url, llave, { auth: { persistSession: false, autoRefreshToken: false } });

const { data: nutri } = await admin.from("perfiles").select("id, rol, nombre, apellido").eq("correo", correoNutri).maybeSingle();
if (!nutri || nutri.rol !== "nutriologo") { console.error(`No encontré un nutriólogo con el correo ${correoNutri}.`); process.exit(1); }

let consulta = admin.from("clientes").select("id").eq("nutriologo_id", nutri.id);
consulta = correoCliente ? consulta.eq("correo_hash", huellaCorreo(correoCliente)) : consulta.order("created_at", { ascending: false });
const { data: clientes } = await consulta.limit(1);
const cliente = clientes?.[0];
if (!cliente) { console.error("No encontré al cliente."); process.exit(1); }

// ───────────── Dieta ─────────────
const MOMENTOS = ["Desayuno", "Colación 1", "Comida", "Colación 2 (Pre-entreno)", "Cena"];
const linea = ([alimento, porcion]) => (/^al gusto/i.test(porcion) ? `${alimento} ${porcion}` : `${porcion} de ${alimento}`);
// comida(nombre, [titulo, [[alimento, porcion], ...]], ...)
const comida = (momento, nombre, ...grupos) => {
  const gs = grupos.map(([titulo, items]) => ({ titulo, items: items.map(([alimento, porcion]) => ({ alimento, porcion })) }));
  const cuerpo = gs.map((g) => `${g.titulo ? `${g.titulo}: ` : ""}${g.items.map((i) => linea([i.alimento, i.porcion])).join(", ")}`).join(" · ");
  return { momento, nombre, imagen: null, grupos: gs, detalle: nombre ? `${nombre} — ${cuerpo}` : cuerpo };
};

const dias = {
  Lunes: [
    comida(MOMENTOS[0], "Huevos a la mexicana", [null, [["huevo", "2 pzas"], ["jitomate", "1/2 pza"], ["cebolla", "2 cdas"], ["chile serrano", "al gusto"], ["aceite de canola", "1 cdita"]]], ["Acompañar con", [["tortilla de maíz", "2 pzas"], ["papaya picada", "1 tza"]]]),
    comida(MOMENTOS[1], null, [null, [["jícama en tiras", "1 tza"], ["limón", "al gusto"], ["manzana", "1 pza"]]]),
    comida(MOMENTOS[2], "Pollo en salsa verde con arroz", [null, [["pechuga de pollo", "120 gr"], ["tomate verde", "3 pzas"], ["cilantro", "al gusto"], ["aceite de canola", "1 cdita"]]], ["Acompañar con", [["arroz cocido", "1/2 tza"], ["frijoles de la olla", "1/2 tza"], ["lechuga con pepino", "1 tza"]]]),
    comida(MOMENTOS[3], null, [null, [["plátano", "1 pza"], ["tostada horneada", "2 pzas"], ["aguacate", "1/4 pza"]]]),
    comida(MOMENTOS[4], null, [null, [["atún en agua", "1 lata"], ["tostada horneada", "2 pzas"], ["jitomate", "1/2 pza"], ["lechuga", "1 tza"], ["aguacate", "1/4 pza"]]]),
  ],
  Martes: [
    comida(MOMENTOS[0], "Avena con manzana y canela", [null, [["avena en hojuelas (cocida con agua)", "1/2 tza"], ["manzana picada", "1 pza"], ["canela", "al gusto"]]], ["Acompañar con", [["huevo cocido", "1 pza"]]]),
    comida(MOMENTOS[1], null, [null, [["pepino en rodajas", "1 tza"], ["limón", "al gusto"], ["jamón de pavo", "2 reb"]]]),
    comida(MOMENTOS[2], "Bistec a la plancha con verduras", [null, [["bistec de res", "100 gr"], ["calabacitas", "1 tza"], ["zanahoria", "1/2 tza"], ["aceite de canola", "1 cdita"]]], ["Acompañar con", [["tortilla de maíz", "2 pzas"], ["frijoles de la olla", "1/2 tza"]]]),
    comida(MOMENTOS[3], null, [null, [["mandarina", "2 pzas"], ["galletas María", "3 pzas"]]]),
    comida(MOMENTOS[4], null, [null, [["pollo deshebrado", "80 gr"], ["chayote", "1/2 tza"], ["zanahoria", "1/2 tza"], ["calabacita", "1/2 tza"], ["caldo de pollo", "1 tza"]]], ["Acompañar con", [["tostada horneada", "1 pza"]]]),
  ],
  "Miércoles": [
    comida(MOMENTOS[0], "Tostadas de frijol con aguacate", [null, [["tostada horneada", "2 pzas"], ["frijol refrito (sin manteca)", "1/2 tza"], ["aguacate", "1/4 pza"], ["jitomate", "1/2 pza"]]], ["Acompañar con", [["naranja", "1 pza"]]]),
    comida(MOMENTOS[1], null, [null, [["piña picada", "1 tza"], ["pepino", "1/2 pza"]]]),
    comida(MOMENTOS[2], "Pescado al ajillo con arroz", [null, [["filete de tilapia", "130 gr"], ["ajo", "2 dientes"], ["aceite de oliva", "1 cdita"], ["limón", "al gusto"]]], ["Acompañar con", [["arroz cocido", "1/2 tza"], ["brócoli cocido", "1 tza"]]]),
    comida(MOMENTOS[3], null, [null, [["pan integral", "1 reb"], ["pechuga de pavo", "2 reb"], ["pera", "1 pza"]]]),
    comida(MOMENTOS[4], null, [null, [["pechuga de pollo", "90 gr"], ["lechuga", "1 tza"], ["pepino", "1/2 pza"], ["jitomate", "1/2 pza"], ["aguacate", "1/4 pza"], ["aceite de oliva", "1 cdita"], ["limón", "al gusto"]]], ["Acompañar con", [["tostada horneada", "2 pzas"]]]),
  ],
  Jueves: [
    comida(MOMENTOS[0], "Chilaquiles verdes con pollo", [null, [["totopos horneados", "1 tza"], ["salsa verde", "1/2 tza"], ["pollo deshebrado", "60 gr"], ["cebolla", "2 cdas"], ["aceite de canola", "1 cdita"]]], ["Acompañar con", [["papaya picada", "1/2 tza"]]]),
    comida(MOMENTOS[1], null, [null, [["zanahoria baby", "1 tza"], ["limón", "al gusto"], ["manzana", "1 pza"]]]),
    comida(MOMENTOS[2], "Pechuga a la plancha con papa y ejotes", [null, [["pechuga de pollo", "120 gr"], ["aceite de canola", "1 cdita"]]], ["Acompañar con", [["papa cocida", "1 pza mediana"], ["ejotes cocidos", "1 tza"], ["ensalada de lechuga", "1 tza"]]]),
    comida(MOMENTOS[3], null, [null, [["pera", "1 pza"], ["galletas María", "4 pzas"]]]),
    comida(MOMENTOS[4], null, [null, [["pan integral", "2 reb"], ["huevo", "2 pzas"], ["jitomate", "1/2 pza"], ["lechuga", "1 hoja"], ["aguacate", "1/4 pza"]]]),
  ],
  Viernes: [
    comida(MOMENTOS[0], "Omelette de espinacas con hongos", [null, [["huevo", "2 pzas"], ["espinacas", "1 tza"], ["hongos", "1/2 tza"], ["aceite de canola", "1 cdita"]]], ["Acompañar con", [["pan integral tostado", "1 reb"], ["sandía picada", "1 tza"]]]),
    comida(MOMENTOS[1], null, [null, [["pepino en rodajas", "1 tza"], ["jícama", "1/2 tza"], ["limón", "al gusto"], ["mandarina", "1 pza"]]]),
    comida(MOMENTOS[2], "Tinga de pollo", [null, [["pollo deshebrado", "120 gr"], ["jitomate", "1 pza"], ["cebolla", "1/4 pza"], ["chipotle", "al gusto"], ["aceite de canola", "1 cdita"]]], ["Acompañar con", [["tostadas horneadas", "2 pzas"], ["frijoles de la olla", "1/2 tza"], ["lechuga", "1 tza"]]]),
    comida(MOMENTOS[3], null, [null, [["plátano", "1 pza"], ["pan integral", "1 reb"]]]),
    comida(MOMENTOS[4], null, [null, [["calabacitas licuadas con caldo", "1 1/2 tza"], ["pechuga de pavo", "3 reb"]]], ["Acompañar con", [["tostada horneada", "1 pza"]]]),
  ],
  "Sábado": [
    comida(MOMENTOS[0], "Hotcakes de avena y plátano", [null, [["avena molida", "1/3 tza"], ["plátano", "1/2 pza"], ["huevo", "1 pza"], ["canela", "al gusto"]]], ["Acompañar con", [["miel de abeja", "1 cdita"], ["fresas", "1 tza"]]]),
    comida(MOMENTOS[1], null, [null, [["jícama", "1 tza"], ["limón", "al gusto"], ["manzana", "1 pza"]]]),
    comida(MOMENTOS[2], "Carne asada con nopales", [null, [["bistec de res", "100 gr"], ["nopales asados", "1 1/2 tza"], ["cebolla de rabo", "2 pzas"]]], ["Acompañar con", [["tortilla de maíz", "2 pzas"], ["frijoles de la olla", "1/2 tza"], ["salsa de jitomate", "al gusto"]]]),
    comida(MOMENTOS[3], null, [null, [["uvas", "15 pzas"], ["galletas María", "3 pzas"]]]),
    comida(MOMENTOS[4], null, [null, [["atún en agua", "1 lata"], ["lechuga", "1 tza"], ["jitomate", "1/2 pza"], ["pepino", "1/2 pza"], ["aceite de oliva", "1 cdita"]]], ["Acompañar con", [["galletas saladas", "4 pzas"]]]),
  ],
};

// Totales estimados por día (aproximaciones para la demostración; no se calcularon con una tabla de composición).
const totales = {
  Lunes: { kcal: 1590, proteinas: 82, carbohidratos: 196, grasas: 54 },
  Martes: { kcal: 1610, proteinas: 84, carbohidratos: 200, grasas: 53 },
  "Miércoles": { kcal: 1585, proteinas: 80, carbohidratos: 192, grasas: 56 },
  Jueves: { kcal: 1620, proteinas: 83, carbohidratos: 204, grasas: 52 },
  Viernes: { kcal: 1575, proteinas: 79, carbohidratos: 195, grasas: 55 },
  "Sábado": { kcal: 1605, proteinas: 86, carbohidratos: 198, grasas: 54 },
};

const contenido = {
  resumen: "Plan de 1600 kcal al día con 20 % proteínas, 50 % carbohidratos y 30 % grasas. Sin lácteos, nueces ni mariscos.",
  dias,
  totales,
  meta: { kcal: 1600, macros: { p: 20, c: 50, g: 30 } },
};
const nutriNombre = [nutri.nombre, nutri.apellido].filter(Boolean).join(" ").trim() || "Nutriólogo";

// La dieta actual (si hay) pasa a "anterior" y esta queda como "actual".
await admin.from("dietas").update({ estado: "anterior" }).eq("cliente_id", cliente.id).eq("estado", "actual");
const { error } = await admin.from("dietas").insert({
  cliente_id: cliente.id, nutriologo_id: nutri.id, nutriologo_nombre: nutriNombre,
  nombre: "Dieta semanal · Bajar de peso", contenido, estado: "actual",
});
if (error) { console.error("No se pudo guardar la dieta:", error.message); process.exit(1); }

console.log("\nDieta asignada al paciente de prueba." + "\nAbre su ficha como nutriólogo para verla y descargar el PDF, o entra como cliente para ver cómo la ve.\n");
