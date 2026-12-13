// Client d'API utilisé dans les composants "use client" : il passe par le proxy /api/proxy
// (le JWT est ajouté côté serveur à partir du cookie httpOnly).

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

type ErrorBody = {
  error?: string;
  detail?: string;
  violations?: { title?: string; propertyPath?: string }[];
};

/** Extrait un message lisible d'une réponse d'erreur (Symfony 422, erreurs maison...). */
export function messageFrom(data: unknown, fallback: string): string {
  if (data && typeof data === "object") {
    const d = data as ErrorBody;
    if (d.violations?.length) {
      return d.violations
        .map((v) => (v.propertyPath ? `${v.propertyPath} : ${v.title}` : v.title))
        .join(" · ");
    }
    if (d.error) return d.error;
    if (d.detail) return d.detail;
  }
  return fallback;
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : "Une erreur est survenue";
}

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const hasBody = init?.body !== undefined;
  const res = await fetch(`/api/proxy/${path}`, {
    method: init?.method ?? "GET",
    headers: { Accept: "application/json", ...(hasBody ? { "Content-Type": "application/json" } : {}) },
    body: hasBody ? JSON.stringify(init?.body) : undefined,
  });

  if (res.status === 401) {
    // Redirection "dure" volontaire : hors d'un composant on n'a pas accès au router, et le rechargement vide l'état client.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/login";
    throw new ApiError(401, "Session expirée, reconnecte-toi");
  }
  if (res.status === 204) return undefined as T;

  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, messageFrom(data, `Erreur ${res.status}`));
  return data as T;
}
