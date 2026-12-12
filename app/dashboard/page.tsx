import { redirect } from "next/navigation";
import { dashboardPathFor, getCurrentUser } from "@/lib/auth";

export const metadata = { title: "Dashboard" };

export default async function DashboardIndexPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Fdashboard");
  redirect(dashboardPathFor(user.role));
}
