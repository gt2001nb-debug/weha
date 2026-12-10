// Sends e-mail as the store's Google account through the Gmail API (gmail.send scope).

export type Attachment = { name: string; type: string; data: Uint8Array };
export type Mail = {
  from: string; // address of the connected account
  fromName?: string;
  to: string;
  bcc?: string;
  replyTo?: string;
  subject: string;
  html?: string;
  text?: string;
  attachments?: Attachment[];
};

function b64(bytes: Uint8Array): string {
  const u = bytes as Uint8Array & { toBase64?: () => string };
  if (typeof u.toBase64 === "function") return u.toBase64();
  let s = "";
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
}
const b64s = (s: string) => b64(new TextEncoder().encode(s));
const wrap76 = (s: string) => s.replace(/.{76}/g, "$&\r\n");
const hdr = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64s(s)}?=`);
const addr = (name: string | undefined, email: string) => (name ? `${hdr(name.replace(/"/g, ""))} <${email}>` : email);

export function buildMime(m: Mail): string {
  const id = crypto.randomUUID().replace(/-/g, "");
  const mixed = `m_${id}`, alt = `a_${id}`;
  const head = [
    `From: ${addr(m.fromName, m.from)}`,
    `To: ${m.to}`,
    m.bcc ? `Bcc: ${m.bcc}` : "",
    m.replyTo ? `Reply-To: ${m.replyTo}` : "",
    `Subject: ${hdr(m.subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${mixed}"`,
  ].filter(Boolean);
  const body: string[] = [`--${mixed}`, `Content-Type: multipart/alternative; boundary="${alt}"`, ""];
  if (m.text) body.push(`--${alt}`, "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "", wrap76(b64s(m.text)));
  if (m.html) body.push(`--${alt}`, "Content-Type: text/html; charset=UTF-8", "Content-Transfer-Encoding: base64", "", wrap76(b64s(m.html)));
  body.push(`--${alt}--`);
  for (const a of m.attachments ?? []) {
    body.push(
      `--${mixed}`,
      `Content-Type: ${a.type}; name="${a.name.replace(/"/g, "")}"`,
      `Content-Disposition: attachment; filename="${a.name.replace(/"/g, "")}"`,
      "Content-Transfer-Encoding: base64",
      "",
      wrap76(b64(a.data)),
    );
  }
  body.push(`--${mixed}--`, "");
  return head.join("\r\n") + "\r\n\r\n" + body.join("\r\n");
}

export async function sendMail(token: string, m: Mail) {
  // Upload endpoint takes the raw message as-is (no second base64 pass).
  const res = await fetch("https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=media", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "message/rfc822" },
    body: buildMime(m),
  });
  const j = (await res.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
  if (!res.ok) throw new Error(`Gmail ${res.status}: ${j.error?.message ?? "error"}`);
  return j.id;
}
