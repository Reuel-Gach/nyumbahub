import { NextResponse } from "next/server";
import { currentUser } from "@clerk/nextjs/server";
import { db } from "@/db";
import { users } from "@/db/schema/users";
import { pushSubscriptions } from "@/db/schema/push_subscriptions";
import { eq, inArray } from "drizzle-orm";
import { getConfiguredWebPush } from "@/lib/web-push-client";

export async function POST() {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { client: webpush, error: configError } = getConfiguredWebPush();
    if (!webpush) {
      return NextResponse.json(
        { error: configError || "Web push is not configured on the server." },
        { status: 500 }
      );
    }

    const [dbUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.clerkId, clerkUser.id))
      .limit(1);

    if (!dbUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const subs = await db
      .select()
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, dbUser.id));

    if (subs.length === 0) {
      return NextResponse.json(
        {
          error:
            "No push subscription saved in database for this account. Click Enable again.",
        },
        { status: 400 }
      );
    }

    const payload = JSON.stringify({
      title: "NyumbaHub Test Alert",
      body: "Phone and desktop push notifications are working!",
      url: "/dashboard",
      tag: "nyumbahub-test",
    });

    let sentCount = 0;
    const errors: string[] = [];
    const expiredEndpoints: string[] = [];

    for (const sub of subs) {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          payload
        );
        sentCount += 1;
      } catch (err: unknown) {
        const pushErr = err as {
          statusCode?: number;
          body?: string;
          message?: string;
        };
        if (pushErr?.statusCode === 404 || pushErr?.statusCode === 410) {
          expiredEndpoints.push(sub.endpoint);
        }
        errors.push(
          `HTTP ${pushErr?.statusCode || "ERR"}: ${
            pushErr?.body || pushErr?.message || "Send failed"
          }`
        );
      }
    }

    if (expiredEndpoints.length > 0) {
      await db
        .delete(pushSubscriptions)
        .where(inArray(pushSubscriptions.endpoint, expiredEndpoints));
    }

    if (sentCount === 0) {
      return NextResponse.json(
        {
          error:
            errors[0] || "Push delivery failed for all registered devices.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      sentCount,
      totalDevices: subs.length,
    });
  } catch (error: unknown) {
    console.error("Test push error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to send test push";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}