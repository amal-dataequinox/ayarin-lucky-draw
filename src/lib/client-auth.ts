export async function signIn(email: string, password: string) {
  await localAuth({ action: "signin", email, password });
}
export async function signUp(email: string, password: string) {
  const result = await localAuth({ action: "signup", email, password });
  return result.message as string;
}
export async function signOut() {
  await localAuth({ action: "signout" });
}
async function localAuth(body: Record<string, string>) {
  const r = await fetch("/api/auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const d = await r.json();
  if (!r.ok) throw Error(d.error || "Authentication failed");
  return d;
}
