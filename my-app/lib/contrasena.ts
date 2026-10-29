import { randomInt } from "crypto";

// Solo para código de servidor (rutas de API): usa el módulo crypto de Node.
export const HORAS_DE_VIGENCIA = 48;

// 12 caracteres con mayúscula, minúscula y número; sin letras que se confunden al dictar (O, 0, l, 1, I).
export function generarContrasena(largo = 12) {
  const mayus = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const minus = "abcdefghijkmnpqrstuvwxyz";
  const nums = "23456789";
  const todo = mayus + minus + nums;
  const elegir = (s: string) => s[randomInt(s.length)];
  const chars = [elegir(mayus), elegir(minus), elegir(nums)];
  while (chars.length < largo) chars.push(elegir(todo));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}
