import qrcode from "qrcode-generator";
import { readToken } from "@/lib/membership/membership";

// The pass QR as a picture (GIF), because e-mail apps don't show SVG or inline images.
export async function GET(request: Request) {
  const t = new URL(request.url).searchParams.get("t") ?? "";
  if (!(await readToken(t))) return new Response("Not found", { status: 404 });
  const qr = qrcode(0, "M");
  qr.addData(t);
  qr.make();
  const gif = Uint8Array.from(atob(qr.createDataURL(8, 32).split(",")[1]), (c) => c.charCodeAt(0));
  return new Response(gif, { headers: { "content-type": "image/gif", "cache-control": "private, max-age=86400" } });
}
