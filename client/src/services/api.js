const base =
  import.meta.env?.VITE_API_BASE_URL ||
  (import.meta.env?.DEV ? "http://localhost:5000/api" : "/api");

export async function request(
  path,
  body,
  method = body === undefined ? "GET" : "POST",
) {
  const json = body !== undefined && !(body instanceof FormData);
  const response = await fetch(base + path, {
    method,
    credentials: "include",
    cache: "no-store",
    headers: json ? { "Content-Type": "application/json" } : {},
    body: json ? JSON.stringify(body) : body,
    signal: AbortSignal.timeout(60000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    if (response.status === 401 && !path.startsWith("/auth/")) {
      window.dispatchEvent(new Event("sessionexpired"));
    }
    throw Object.assign(
      new Error(data?.message || "Service unavailable. Please try again."),
      { status: response.status, code: data?.code },
    );
  }
  return data;
}

export async function list(path, key) {
  const rows = [];
  for (let offset = 0; ; offset += 100) {
    const page = await request(path + "?limit=100&offset=" + offset);
    rows.push(...page[key]);
    if (!page.pagination.hasMore) return rows;
  }
}

export function pdfBody(file) {
  if (
    !file ||
    !/^.+\.pdf$/i.test(file.name) ||
    file.name.length > 255 ||
    file.type !== "application/pdf" ||
    !file.size ||
    file.size >= 10 * 1024 ** 2
  ) {
    throw new Error(
      "Choose a non-empty PDF under 10 MB with a filename up to 255 characters.",
    );
  }
  const body = new FormData();
  body.append("pdf", file);
  return body;
}
