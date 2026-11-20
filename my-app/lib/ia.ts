// Proveedor de IA intercambiable: Claude (Anthropic, de pago) o cualquier servicio compatible con OpenAI (Gemini, Groq,
// OpenRouter, Cerebras... con planes gratuitos). Se elige solo con variables de entorno; el resto del código no cambia.
//
//  Claude (por defecto):  ANTHROPIC_API_KEY, ANTHROPIC_MODEL, ANTHROPIC_MODEL_RESPALDO
//  Compatible con OpenAI: IA_PROVEEDOR=openai, IA_BASE_URL, IA_API_KEY, IA_MODELO, IA_MODELO_RESPALDO (opcional),
//                         IA_EXTRA (opcional, JSON que se agrega al cuerpo; p. ej. {"reasoning_effort":"none"} en Gemini)

export type MensajeIA = { role: "user" | "assistant"; content: string };

export const esOpenAI = () => (process.env.IA_PROVEEDOR || "").toLowerCase() === "openai";
export const claveIA = () => (esOpenAI() ? process.env.IA_API_KEY : process.env.ANTHROPIC_API_KEY) || undefined;
export const modeloIA = () => (esOpenAI() ? process.env.IA_MODELO || "" : process.env.ANTHROPIC_MODEL || "claude-haiku-5-5");
export const modeloRespaldoIA = () => (esOpenAI() ? process.env.IA_MODELO_RESPALDO || modeloIA() : process.env.ANTHROPIC_MODEL_RESPALDO || modeloIA());
export const nombreVariables = () => (esOpenAI() ? "IA_API_KEY / IA_MODELO / IA_BASE_URL" : "ANTHROPIC_API_KEY / ANTHROPIC_MODEL");
// Con Claude se piden los 7 días a la vez (una sola ronda): con 3 en paralelo la generación tardaba dos rondas y podía pasar del tiempo límite.
export const concurrenciaIA = () => Math.max(1, Number(process.env.IA_CONCURRENCIA) || (esOpenAI() ? 2 : 7));

function extra(): Record<string, unknown> {
  try { const o = JSON.parse(process.env.IA_EXTRA || "{}"); return o && typeof o === "object" ? o : {}; } catch { return {}; }
}

// Devuelve siempre una Response con la forma de Anthropic ({content:[{type:"text",text}]}) cuando va bien,
// o la respuesta de error original del proveedor; así el código que la consume es el mismo con cualquier proveedor.
export async function llamarIA(o: { modelo: string; mensajes: MensajeIA[]; sistema: string; maxTokens: number; pensar?: boolean; signal?: AbortSignal }): Promise<Response> {
  const llave = claveIA();
  if (!esOpenAI()) {
    return fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": llave ?? "", "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: o.modelo, max_tokens: o.pensar ? Math.max(o.maxTokens, 16000) : o.maxTokens, ...(o.pensar ? {} : { thinking: { type: "disabled" } }), system: o.sistema, messages: o.mensajes }),
      signal: o.signal,
    });
  }
  const base = (process.env.IA_BASE_URL || "").replace(/\/+$/, "");
  const r = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${llave ?? ""}` },
    // Se deja margen de salida: algunos modelos gratuitos "piensan" y gastan parte de los tokens antes de responder.
    body: JSON.stringify({ model: o.modelo, max_tokens: Math.max(o.maxTokens, 6000), temperature: 0.7, messages: [{ role: "system", content: o.sistema }, ...o.mensajes], ...extra() }),
    signal: o.signal,
  });
  if (!r.ok) return r;
  const j = (await r.json().catch(() => null)) as { choices?: { message?: { content?: unknown }; finish_reason?: string }[] } | null;
  const texto = typeof j?.choices?.[0]?.message?.content === "string" ? (j.choices[0].message!.content as string) : "";
  return new Response(JSON.stringify({ content: [{ type: "text", text: texto }], stop_reason: j?.choices?.[0]?.finish_reason ?? null }), { status: 200, headers: { "Content-Type": "application/json" } });
}
