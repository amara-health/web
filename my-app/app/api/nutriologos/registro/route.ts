import { NextResponse } from "next/server";

// Cerrado: ya no existe el registro público ni el código global de nutriólogos.
// Los nutriólogos los da de alta el supernutriólogo desde su panel (POST /api/nutriologos).
// Puedes borrar esta carpeta (app/api/nutriologos/registro) sin problema.
export function POST() {
  return NextResponse.json({ error: "El registro de nutriólogos ya no está disponible." }, { status: 410 });
}
