import { redirect } from "next/navigation";
import { employeeSession } from "@/lib/employee-session";

// The root has no screen of its own: signed-in employees go to their
// workspace, everyone else to the login page.
export default async function HomePage() {
  const { employee } = await employeeSession();
  redirect(employee ? "/workspace" : "/login");
}
