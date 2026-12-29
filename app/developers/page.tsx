import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { verifySession } from "@/lib/auth";
import { getUserById } from "@/lib/users";
import DeveloperApiPanel from "@/components/developer-api-panel";
export const dynamic = "force-dynamic";
export default async function DevelopersPage() {
  const token = (await cookies()).get("scanty_session")?.value;
  if (!token) redirect("/login");
  let session; try { session = await verifySession(token); } catch { redirect("/login"); }
  const user = await getUserById(session.sub); if (!user) redirect("/login");
  return <main style={{ minHeight: "100vh", padding: "32px", background: "#070b13", color: "#edf4ff", fontFamily: "inherit" }}><Link href="/" style={{ color: "#8fc3ff", textDecoration: "none" }}>← Back to dashboard</Link><div style={{ maxWidth: 960, margin: "40px auto" }}><small>SCANTY HOST / PLATFORM TOOLS</small><h1 style={{ fontSize: 42, margin: "10px 0" }}>Developer API</h1><p style={{ color: "#a9bddc", maxWidth: 680 }}>Manage programmatic access to your bot hosting account. API secrets are displayed only once.</p><DeveloperApiPanel /></div></main>;
}
