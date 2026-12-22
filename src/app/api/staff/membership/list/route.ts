import { fail } from "@/lib/http";
import { staffCtx, needLogin } from "@/lib/staff-http";
import { answer } from "@/lib/membership/http";
import { listPasses, passCharges } from "@/lib/membership/membership";

// All passes, or with ?id= the charges of one pass.
export async function GET(request: Request) {
  const { store, user } = await staffCtx(request);
  if (!store) return fail("unknown store", 404);
  if (!user) return needLogin();
  const id = new URL(request.url).searchParams.get("id");
  return answer("staff/membership/list", async () => (id ? { charges: await passCharges(store, id) } : { ...(await listPasses(store)) }));
}
