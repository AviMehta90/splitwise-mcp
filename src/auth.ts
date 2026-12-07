export async function authorize(header: string | null, expected: string): Promise<boolean> {
  if (!expected || !header?.startsWith("Bearer ")) return false;
  const enc = new TextEncoder();
  const a = new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(header.slice(7))));
  const b = new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(expected)));
  let diff = 0;
  for (let i=0;i<a.length;i++) diff |= a[i]^b[i];
  return diff === 0;
}
