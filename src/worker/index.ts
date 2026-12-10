export {};

interface PushPayload {
  title?: string;
  body?: string;
  url?: string;
  tag?: string;
}

interface SwWindowClient {
  url: string;
  focus: () => Promise<SwWindowClient>;
  navigate?: (url: string) => Promise<SwWindowClient | null>;
}

interface SwPushEvent extends Event {
  data?: {
    json: () => PushPayload;
    text: () => string;
  } | null;
  waitUntil: (promise: Promise<unknown>) => void;
}

interface SwNotificationEvent extends Event {
  notification: Notification & {
    data?: { url?: string };
  };
  waitUntil: (promise: Promise<unknown>) => void;
}

interface SwGlobalScope {
  location: Location;
  registration: ServiceWorkerRegistration;
  clients: {
    matchAll: (options?: {
      type?: "window" | "worker" | "sharedworker" | "all";
      includeUncontrolled?: boolean;
    }) => Promise<SwWindowClient[]>;
    openWindow?: (url: string) => Promise<SwWindowClient | null>;
  };
  addEventListener: (type: string, listener: (event: any) => void) => void;
}

const sw = self as unknown as SwGlobalScope;

sw.addEventListener("push", (event: SwPushEvent) => {
  if (!event.data) return;

  let payload: PushPayload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = {
      title: "NyumbaHub",
      body: event.data.text(),
      url: "/dashboard",
    };
  }

  const title = payload.title || "NyumbaHub";
  const options: NotificationOptions = {
    body: payload.body || "You have a new update.",
    icon: "/icon-192x192.png",
    badge: "/icon-192x192.png",
    tag: payload.tag || "nyumbahub-alert",
    data: {
      url: payload.url || "/dashboard",
    },
  };

  event.waitUntil(sw.registration.showNotification(title, options));
});

sw.addEventListener("notificationclick", (event: SwNotificationEvent) => {
  event.notification.close();

  const rawUrl = (event.notification.data?.url as string) || "/dashboard";
  const targetUrl = new URL(rawUrl, sw.location.origin).href;

  event.waitUntil(
    sw.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (
            client.url.startsWith(sw.location.origin) &&
            "focus" in client
          ) {
            return client.focus().then(() => {
              if (client.navigate) {
                return client.navigate(targetUrl);
              }
              return client;
            });
          }
        }
        if (sw.clients.openWindow) {
          return sw.clients.openWindow(targetUrl);
        }
      })
  );
});