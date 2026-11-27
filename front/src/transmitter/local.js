// Calls the local EduStream Transmissor (C++ app on the professor's computer).
export async function local(path, options = {}) {
  const response = await fetch("/local" + path, {
    credentials: "same-origin",
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(
      data.error || "O transmissor não conseguiu completar a solicitação.",
    );
    error.status = response.status;
    throw error;
  }
  return data;
}
export const localPost = (path, body = {}) =>
  local(path, { method: "POST", body });
