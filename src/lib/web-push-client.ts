import { createRequire } from "node:module";
import path from "node:path";

export interface WebPushClient {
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

export function cleanEnv(val?: string): string {
  return (val || "").trim().replace(/^["']|["']$/g, "");
}

export function getConfiguredWebPush(): {
  client: WebPushClient | null;
  error?: string;
} {
  const publicKey = cleanEnv(
    process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  );
  const privateKey = cleanEnv(process.env.VAPID_PRIVATE_KEY);
  const subject =
    cleanEnv(process.env.VAPID_SUBJECT) || "mailto:support@nyumbahub.co.ke";

  if (!publicKey || !privateKey) {
    return {
      client: null,
      error:
        "Server is missing VAPID_PUBLIC_KEY or VAPID_PRIVATE_KEY in environment variables.",
    };
  }

  try {
    const req = createRequire(path.join(process.cwd(), "package.json"));
    const mod = req("web-push");
    const candidate = (mod?.default || mod) as WebPushClient;

    if (!candidate || typeof candidate.setVapidDetails !== "function") {
      return {
        client: null,
        error: "web-push loaded without setVapidDetails.",
      };
    }

    candidate.setVapidDetails(subject, publicKey, privateKey);
    return { client: candidate };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to initialize web-push.";
    console.error("Failed to load web-push:", err);
    return { client: null, error: message };
  }
}