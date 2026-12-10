import { NextResponse } from "next/server";
import { currentUser } from "@clerk/nextjs/server";
import { db } from "@/db";
import { users } from "@/db/schema/users";
import { pushSubscriptions } from "@/db/schema/push_subscriptions";
import { eq, inArray } from "drizzle-orm";

interface WebPushClient {
  setVapidDetails: (
    subject: string,
    publicKey: string,
    privateKey: string
  ) => void;
  sendNotification: (
    subscription: {
      endpoint: string;
      keys: { p256dh: string; auth: string };
    },
    payload?: string | Buffer | null
  ) => Promise<unknown>;
}

function cleanEnv(val?: string) {
  return (val || "").trim().replace(/^["']|["']$/g, "");
}

export async function POST() {
  try {
    const clerkUser = await currentUser();
    if (!clerkUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const publicKey = cleanEnv(
      process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
    );
    const privateKey = cleanEnv(process.env.VAPID_PRIVATE_KEY);
    const subject =
      cleanEnv(process.env.VAPID_SUBJECT) || "mailto:support@nyumbahub.co.ke";

    if (!publicKey || !privateKey) {
      return NextResponse.json(
        {
          error:
            "Server is missing VAPID_PUBLIC_KEY or VAPID_PRIVATE_KEY in environment variables.",
        },
        { status: 500 }
      );
    }

    const mod = await import("web-push");
    const webpush = (
      (mod as unknown as { default?: WebPushClient }).default || mod
    ) as WebPushClient;

    if (!webpush || typeof webpush.setVapidDetails !== "function") {
      return NextResponse.json(
        { error: "Failed to load web-push runtime on server." },
        { status: 500 }
      );
    }

    webpush.setVapidDetails(subject, publicKey, privateKey);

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