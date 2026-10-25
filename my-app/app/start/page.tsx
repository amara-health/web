"use client";

import { useEffect, useState, FormEvent } from "react";
import { useRouter } from "next/navigation";

type Modo = "login" | "registro";

// TODO: reemplazar por Supabase Auth (signInWithPassword) y consultar el rol.
async function iniciarSesion(
  rol: "cliente" | "nutriologo",
  correo: string,
  contrasena: string
): Promise<boolean> {
  console.log("login", rol, correo, contrasena.length);
  return false;
}

// TODO: reemplazar por una llamada a tu ruta de API que guarde en Supabase.
async function registrarNutriologo(datos: Record<string, string>): Promise<boolean> {
  console.log("registro", datos);
  return true;
}

const inputClase =
  "w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-base text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20";
const botonPrincipal =
  "w-full rounded-xl bg-emerald-700 px-4 py-3 text-base font-semibold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 disabled:opacity-60";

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
      <input id={id} name={id} className={inputClase} {...props} />
    </div>
  );
}

export default function Start() {
  const router = useRouter();
  const [modalAbierto, setModalAbierto] = useState(false);
  const [modo, setModo] = useState<Modo>("login");
  const [errorCliente, setErrorCliente] = useState("");
  const [errorNutri, setErrorNutri] = useState("");
  const [cargando, setCargando] = useState(false);
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    if (!modalAbierto) return;
    const alTeclear = (e: KeyboardEvent) => e.key === "Escape" && cerrarModal();
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [modalAbierto]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(""), 3500);
    return () => clearTimeout(t);
  }, [aviso]);

  function abrirModal() {
    setModo("login");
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
    const ok = await iniciarSesion("cliente", String(f.get("correo")), String(f.get("contrasena")));
    setCargando(false);
    if (ok) router.push("/HomeClient");
    else setErrorCliente("El correo o la contraseña no son correctos. Revisa los datos e inténtalo de nuevo.");
  }

  async function enviarNutriLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setCargando(true);
    setErrorNutri("");
    const ok = await iniciarSesion("nutriologo", String(f.get("correo")), String(f.get("contrasena")));
    setCargando(false);
    if (ok) router.push("/HomeNutri");
    else setErrorNutri("El correo o la contraseña no son correctos. Revisa los datos e inténtalo de nuevo.");
  }

  async function enviarRegistro(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.get("contrasena") !== f.get("confirmar")) {
      setErrorNutri("Las contraseñas no coinciden.");
      return;
    }
    setErrorNutri("");
    setCargando(true);
    const ok = await registrarNutriologo(Object.fromEntries(f.entries()) as Record<string, string>);
    setCargando(false);
    if (ok) {
      setModo("login");
      setAviso("Nutriólogo registrado");
    } else {
      setErrorNutri("No pudimos completar el registro. Inténtalo de nuevo.");
    }
  }

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-base text-stone-900">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5">
        <span className="text-xl font-semibold text-emerald-700">Amara</span>
        <button
          onClick={abrirModal}
          className="rounded-xl border border-stone-200 bg-white px-4 py-2 text-sm font-semibold text-stone-900 shadow-sm transition hover:border-emerald-700 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
        >
          Soy nutriólogo
        </button>
      </header>

      <main className="mx-auto max-w-5xl px-5">
        <section className="relative isolate grid items-center gap-10 py-10 md:grid-cols-2 md:py-20">
          <div aria-hidden className="pointer-events-none absolute -left-12 top-2 -z-10 h-44 w-44 rounded-full bg-emerald-50" />
          <div aria-hidden className="pointer-events-none absolute bottom-4 right-1/3 -z-10 h-20 w-20 rotate-12 rounded-3xl bg-orange-500/10" />
          <div>
            <h1 className="text-4xl font-semibold leading-tight md:text-5xl">
              Tu plan de alimentación, siempre contigo.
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
            <Campo id="correo" etiqueta="Correo electrónico" type="email" required autoComplete="email" placeholder="tucorreo@ejemplo.com" />
            <Campo id="contrasena" etiqueta="Contraseña" type="password" required autoComplete="current-password" />
            {errorCliente && (
              <p role="alert" className="rounded-xl bg-orange-50 px-4 py-3 text-sm text-stone-900">
                {errorCliente}
              </p>
            )}
            <button type="submit" disabled={cargando} className={botonPrincipal}>
              {cargando ? "Entrando..." : "Entrar a mi cuenta"}
            </button>
            <p className="text-sm text-stone-500">
              Tu primera contraseña te la da tu nutriólogo en la consulta.
            </p>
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

      {aviso && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-xl bg-stone-900 px-5 py-3 text-sm font-medium text-white shadow-lg"
        >
          {aviso}
        </div>
      )}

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
                {modo === "login" ? "Acceso para nutriólogos" : "Registrar nutriólogo"}
              </h2>
              <button
                onClick={cerrarModal}
                aria-label="Cerrar"
                className="rounded-lg p-1 text-stone-500 hover:text-stone-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
              >
                ✕
              </button>
            </div>

            {modo === "login" ? (
              <form onSubmit={enviarNutriLogin} className="space-y-4">
                <Campo id="correo" etiqueta="Correo electrónico" type="email" required autoComplete="email" />
                <Campo id="contrasena" etiqueta="Contraseña" type="password" required autoComplete="current-password" />
                {errorNutri && (
                  <p role="alert" className="rounded-xl bg-orange-50 px-4 py-3 text-sm">
                    {errorNutri}
                  </p>
                )}
                <button type="submit" disabled={cargando} className={botonPrincipal}>
                  {cargando ? "Entrando..." : "Iniciar sesión"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorNutri("");
                    setModo("registro");
                  }}
                  className="w-full rounded-xl border border-stone-200 px-4 py-3 text-base font-semibold text-emerald-700 transition hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
                >
                  Registrarme como nutriólogo
                </button>
              </form>
            ) : (
              <form onSubmit={enviarRegistro} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Campo id="nombre" etiqueta="Nombre" required autoComplete="given-name" />
                  <Campo id="apellido" etiqueta="Apellido" required autoComplete="family-name" />
                </div>
                <Campo id="celular" etiqueta="Celular" type="tel" required autoComplete="tel" />
                <Campo id="correo" etiqueta="Correo electrónico" type="email" required autoComplete="email" />
                <Campo id="contrasena" etiqueta="Contraseña" type="password" required minLength={8} autoComplete="new-password" />
                <Campo id="confirmar" etiqueta="Confirmar contraseña" type="password" required minLength={8} autoComplete="new-password" />
                {errorNutri && (
                  <p role="alert" className="rounded-xl bg-orange-50 px-4 py-3 text-sm">
                    {errorNutri}
                  </p>
                )}
                <button type="submit" disabled={cargando} className={botonPrincipal}>
                  {cargando ? "Enviando..." : "Enviar registro"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorNutri("");
                    setModo("login");
                  }}
                  className="w-full text-sm font-medium text-stone-500 hover:text-stone-900"
                >
                  Ya tengo cuenta, volver a iniciar sesión
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
