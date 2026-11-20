"use client";

import { useEffect, useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import BotonDescargarApp from "@/components/BotonDescargarApp";

// Inicia sesión y comprueba que la cuenta sea del rol que usó el formulario.
// Si no coincide, se cierra la sesión y se devuelve el mismo error genérico (no revela qué cuentas existen).
// El acceso de nutriólogos también lo usa el supernutriólogo, que entra a su propio panel.
async function iniciarSesion(rol: "cliente" | "nutriologo", correo: string, contrasena: string): Promise<string | null> {
  const supabase = createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: correo.trim().toLowerCase(), password: contrasena });
  if (error || !data.user) return null;
  // La contraseña ya fue correcta, así que aquí sí se puede decir que la cuenta está bloqueada.
  const { data: bloqueada } = await supabase.rpc("cuenta_bloqueada");
  if (bloqueada === true) {
    await supabase.auth.signOut();
    return "bloqueada";
  }
  const { data: perfil } = await supabase.from("perfiles").select("rol, debe_cambiar_contrasena").eq("id", data.user.id).maybeSingle();
  const permitido = rol === "nutriologo" ? perfil?.rol === "nutriologo" || perfil?.rol === "supernutriologo" : perfil?.rol === "cliente";
  if (!permitido) {
    await supabase.auth.signOut();
    return null;
  }
  // Devuelve la ruta destino (o "bloqueada" si el supernutriólogo bloqueó la cuenta): un paciente con contraseña temporal va primero a crear la suya.
  if (perfil?.rol === "supernutriologo") return "/HomeSuper";
  if (rol === "cliente") return perfil?.debe_cambiar_contrasena ? "/cambiar-contrasena" : "/HomeClient";
  return "/HomeNutri";
}

const inputClase =
  "w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-base text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20";
const botonPrincipal =
  "w-full rounded-xl bg-emerald-700 px-4 py-3 text-base font-semibold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 disabled:opacity-60";

// "id" debe ser único en toda la página; "name" es la clave que se lee del formulario.
function Campo({
  id,
  etiqueta,
  ...props
}: { id: string; etiqueta: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-stone-900">
        {etiqueta}
      </label>
      <input id={id} className={inputClase} {...props} name={props.name ?? id.replace(/^(cliente|nutri|registro)-/, "")} />
    </div>
  );
}

export default function Start() {
  const router = useRouter();
  const [modalAbierto, setModalAbierto] = useState(false);
  const [errorCliente, setErrorCliente] = useState("");
  const [errorNutri, setErrorNutri] = useState("");
  const [exito, setExito] = useState("");
  const [cargando, setCargando] = useState(false);

  useEffect(() => {
    if (!modalAbierto) return;
    const alTeclear = (e: KeyboardEvent) => e.key === "Escape" && cerrarModal();
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [modalAbierto]);

  useEffect(() => {
    const motivo = new URLSearchParams(window.location.search).get("motivo");
    if (motivo === "vencida") setErrorCliente("Tu contraseña temporal venció. Pide una nueva a tu nutriólogo.");
    if (motivo === "bloqueada") { setErrorNutri("Tu cuenta está bloqueada. Comunícate con el administrador."); setModalAbierto(true); }
    if (motivo === "restablecida") setExito("Tu contraseña se actualizó. Ya puedes iniciar sesión.");
  }, []);

  function abrirModal() {
    setErrorNutri("");
    setModalAbierto(true);
  }
  function cerrarModal() {
    setModalAbierto(false);
  }

  async function enviarCliente(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setCargando(true);
    setErrorCliente("");
    const destino = await iniciarSesion("cliente", String(f.get("correo")), String(f.get("contrasena")));
    setCargando(false);
    // Navegación completa: así el proxy lee las cookies de sesión recién creadas y no se reutiliza una redirección guardada en caché.
    if (destino === "bloqueada") setErrorCliente("Tu cuenta está bloqueada. Comunícate con el administrador.");
    else if (destino) window.location.assign(destino);
    else setErrorCliente("El correo o la contraseña no son correctos. Revisa los datos e inténtalo de nuevo.");
  }

  async function enviarNutriLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setCargando(true);
    setErrorNutri("");
    const destino = await iniciarSesion("nutriologo", String(f.get("correo")), String(f.get("contrasena")));
    setCargando(false);
    // Navegación completa: así el proxy lee las cookies de sesión recién creadas y no se reutiliza una redirección guardada en caché.
    if (destino === "bloqueada") setErrorNutri("Tu cuenta está bloqueada. Comunícate con el administrador.");
    else if (destino) window.location.assign(destino);
    else setErrorNutri("El correo o la contraseña no son correctos. Revisa los datos e inténtalo de nuevo.");
  }

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-base text-stone-900">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5">
        <span className="text-xl font-semibold text-emerald-700">Amara</span>
        <div className="flex items-center gap-2">
        <BotonDescargarApp />
        <button
          onClick={abrirModal}
          className="rounded-xl border border-stone-200 bg-white px-4 py-2 text-sm font-semibold text-stone-900 shadow-sm transition hover:border-emerald-700 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
        >
          Soy nutriólogo
        </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5">
        <section className="relative isolate grid items-center gap-10 py-10 md:grid-cols-2 md:py-20">
          <div aria-hidden className="pointer-events-none absolute -left-12 top-2 -z-10 h-44 w-44 rounded-full bg-emerald-50" />
          <div aria-hidden className="pointer-events-none absolute bottom-4 right-1/3 -z-10 h-20 w-20 rotate-12 rounded-3xl bg-orange-500/10" />
          <div>
            <h1 className="text-4xl font-semibold leading-tight md:text-5xl">
              Tu plan de alimentación, siempre contigo. prueba.
            </h1>
            <p className="mt-5 max-w-md text-stone-500">
              Consulta la dieta de la semana, tus próximas citas y cómo van tus avances, desde tu celular o tu computadora.
            </p>
          </div>

          <form
            onSubmit={enviarCliente}
            className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-xl font-semibold">Iniciar sesión</h2>
            <Campo id="cliente-correo" etiqueta="Correo electrónico" type="email" required autoComplete="email" placeholder="tucorreo@ejemplo.com" />
            <Campo id="cliente-contrasena" etiqueta="Contraseña" type="password" required autoComplete="current-password" />
            {exito && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm">{exito}</p>}
            {errorCliente && (
              <p role="alert" className="rounded-xl bg-red-50 text-red-500 px-4 py-3 text-sm">
                {errorCliente}
              </p>
            )}
            <button type="submit" disabled={cargando} className={botonPrincipal}>
              {cargando ? "Entrando..." : "Entrar a mi cuenta"}
            </button>
            <p className="text-sm text-stone-500">
              Tu primera contraseña te la da tu nutriólogo en la consulta.
            </p>
            <a href="/olvide-contrasena" className="block text-sm font-medium text-emerald-700 hover:underline">¿Olvidaste tu contraseña?</a>
          </form>
        </section>

        <section className="border-t border-stone-200 py-14">
          <h2 className="text-2xl font-semibold">Comer bien empieza por lo simple</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {[
              {
                t: "Constancia antes que perfección",
                d: "Los cambios pequeños y sostenidos en tus comidas pesan más que una dieta estricta que dura una semana.",
              },
              {
                t: "El agua también cuenta",
                d: "Tomar agua natural durante el día ayuda a controlar el apetito y a sentirte con más energía.",
              },
              {
                t: "Planea tus comidas",
                d: "Tener tu menú de la semana a la mano facilita comprar mejor y evita decidir con hambre.",
              },
            ].map((x) => (
              <article key={x.t} className="rounded-2xl border border-stone-200 bg-emerald-50 p-6">
                <h3 className="text-lg font-semibold">{x.t}</h3>
                <p className="mt-2 text-stone-500">{x.d}</p>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-stone-200 py-8 text-center text-sm text-stone-500">
        Amara · Acompañamiento nutricional
      </footer>

      {modalAbierto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 p-4"
          onClick={cerrarModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-modal"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mb-5 flex items-start justify-between">
              <h2 id="titulo-modal" className="text-xl font-semibold">
                Acceso para nutriólogos
              </h2>
              <button
                onClick={cerrarModal}
                aria-label="Cerrar"
                className="rounded-lg p-1 text-stone-500 hover:text-stone-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
              >
                ✕
              </button>
            </div>

            <form key="nutri-login" onSubmit={enviarNutriLogin} className="space-y-4">
              <Campo id="nutri-correo" etiqueta="Correo electrónico" type="email" required autoComplete="email" />
              <Campo id="nutri-contrasena" etiqueta="Contraseña" type="password" required autoComplete="current-password" />
              {errorNutri && (
                <p role="alert" className="rounded-xl bg-red-50 text-red-500 px-4 py-3 text-sm">
                  {errorNutri}
                </p>
              )}
              <button type="submit" disabled={cargando} className={botonPrincipal}>
                {cargando ? "Entrando..." : "Iniciar sesión"}
              </button>
              <a href="/olvide-contrasena" className="block text-sm font-medium text-emerald-700 hover:underline">¿Olvidaste tu contraseña?</a>
              <p className="text-sm text-stone-500">Si necesitas una cuenta de nutriólogo, solicítala a la administración.</p>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
