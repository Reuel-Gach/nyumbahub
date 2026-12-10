import React from "react";
import Link from "next/link";
import { getLandlordTours } from "@/lib/actions/tours";
import { currentUser } from "@clerk/nextjs/server";
import { db } from "@/db";
import { users } from "@/db/schema/users";
import { eq } from "drizzle-orm";
import MgmtToursWorkspace from "@/components/MgmtToursWorkspace";

export const dynamic = "force-dynamic";

export default async function ToursPage() {
  const allTours = await getLandlordTours();

  const clerkUser = await currentUser();
  let currentUserId = "";

  if (clerkUser) {
    const existingUsers = await db
      .select()
      .from(users)
      .where(eq(users.clerkId, clerkUser.id));
    if (existingUsers.length > 0) {
      currentUserId = existingUsers[0].id;
    }
  }

  const tours = allTours.filter(
    (tour) => !tour.agentId || tour.agentId === currentUserId
  );

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 lg:p-8 mt-2">
      <div className="mb-5 flex items-end justify-between gap-3">
        <div>
          <Link
            href="/mgmt/dashboard"
            className="text-xs sm:text-sm font-medium text-slate-500 hover:text-blue-600 transition-colors inline-flex items-center gap-1 mb-2"
          >
            &larr; Dashboard
          </Link>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-800">
            Tour Requests
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Viewing schedules &amp; prospect chats
          </p>
        </div>

        <span className="text-xs font-bold bg-slate-100 text-slate-700 px-3 py-1 rounded-full shrink-0">
          {tours.length} total
        </span>
      </div>

      <MgmtToursWorkspace tours={tours} currentUserId={currentUserId} />
    </div>
  );
}