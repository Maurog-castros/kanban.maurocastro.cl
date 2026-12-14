import { createHash } from "node:crypto";
export const digest = (key: string) =>
  createHash("sha256").update(key).digest();
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function check(
  condition: unknown,
  message = "Solicitud inválida",
  status = 400,
): asserts condition {
  if (!condition) throw new ApiError(status, message);
}
export const policy = {
  objective: "Objetivo y contexto de la tarea",
  action: "Qué se hizo, dónde y por qué",
  result: "Estado real y resultado obtenido",
  evidence: "Prueba, comando, artefacto o verificación pendiente con motivo",
  blockers: "Bloqueos y riesgos, o Sin bloqueos",
  next: "Siguiente acción concreta o criterio de cierre",
};
export function validateHandoff(value: unknown) {
  check(
    value && typeof value === "object" && !Array.isArray(value),
    "Falta handoff",
  );
  const data = value as Record<string, string>;
  check(
    Object.keys(data).every((k) => Object.hasOwn(policy, k)),
    "Campo de handoff desconocido",
  );
  const lines = Object.entries(policy).map(([key, label]) => {
    const v = data[key];
    check(
      typeof v === "string" &&
        v.trim().length >= (key === "blockers" ? 4 : 12) &&
        v.length <= 1200 &&
        !/^(ok|n\/a|pendiente|listo|sin cambios)[.! ]*$/i.test(v.trim()),
      "Falta detalle en handoff." + key,
    );
    return label + ": " + v.trim();
  });
  check(
    new Set(Object.values(data).map((v) => v.trim().toLowerCase())).size ===
      lines.length,
    "Evita repetir el mismo texto",
  );
  return lines.join("\n");
}
