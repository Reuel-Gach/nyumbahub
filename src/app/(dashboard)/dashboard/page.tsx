import { currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { users } from "@/db/schema/users";
import { eq, or, ilike } from "drizzle-orm";
import { isEmailAllowlistedAdmin } from "@/lib/actions/admin";

export const dynamic = "force-dynamic";

export default async function DashboardRouter() {
  const clerkUser = await currentUser();

  if (!clerkUser) {
    redirect("/sign-in");
  }

  const primaryEmail = clerkUser.emailAddresses[0]?.emailAddress;
  const isAllowlistedAdmin = await isEmailAllowlistedAdmin(primaryEmail);

  // Match by Clerk ID or Email (heals pending owner accounts created by agents)
  const conditions = [eq(users.clerkId, clerkUser.id)];
  if (primaryEmail) {
    conditions.push(ilike(users.email, primaryEmail));
  }

  const matchingUsers = await db
    .select()
    .from(users)
    .where(or(...conditions));

  const dbUser =
    matchingUsers.find((u) => u.role === "admin") ||
    matchingUsers.find((u) => u.role === "agent" || u.role === "landlord") ||
    matchingUsers[0];

  if (dbUser && dbUser.clerkId !== clerkUser.id) {
    await db
      .update(users)
      .set({ clerkId: clerkUser.id })
      .where(eq(users.id, dbUser.id));
  }

  if (isAllowlistedAdmin || dbUser?.role === "admin") {
    redirect("/admin");
  }

  if (!dbUser || dbUser.role === "tenant") {
    redirect("/tenant/dashboard");
  }

  if (dbUser.role === "landlord" || dbUser.role === "agent") {
    redirect("/mgmt/dashboard");
  }

  redirect("/");
}