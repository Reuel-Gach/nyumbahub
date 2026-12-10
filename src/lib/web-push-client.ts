import crypto from "crypto";

export interface PushSubscriptionData {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface WebPushClient {
  sendNotification: (
    subscription: PushSubscriptionData,
    payload?: string | Buffer | null
  ) => Promise<void>;
}

export function cleanEnv(val?: string): string {
  return (val || "").trim().replace(/^["']|["']$/g, "");
}

function encodeBase64Url(buf: Buffer): string {
  return buf
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function decodeBase64Url(input: string): Buffer {
  const normalized = cleanEnv(input).replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4;
  const padded = pad ? normalized + "=".repeat(4 - pad) : normalized;
  return Buffer.from(padded, "base64");
}

function createVapidJwt(
  audience: string,
  subject: string,
  privateKeyObj: crypto.KeyObject
): string {
  const header = encodeBase64Url(
    Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" }), "utf8")
  );
  const payload = encodeBase64Url(
    Buffer.from(
      JSON.stringify({
        aud: audience,
        exp: Math.floor(Date.now() / 1000) + 12 * 3600,
        sub: subject,
      }),
      "utf8"
    )
  );

  const unsignedToken = `${header}.${payload}`;
  const signature = crypto.sign("sha256", Buffer.from(unsignedToken, "utf8"), {
    key: privateKeyObj,
    dsaEncoding: "ieee-p1363",
  });

  return `${unsignedToken}.${encodeBase64Url(signature)}`;
}

// RFC 8291 (aes128gcm) Web Push payload encryption
function encryptWebPushPayload(
  plaintext: Buffer,
  p256dhB64: string,
  authB64: string
): ArrayBuffer {
  const uaPublic = decodeBase64Url(p256dhB64);
  const authSecret = decodeBase64Url(authB64);

  if (uaPublic.length !== 65 || uaPublic[0] !== 0x04) {
    throw new Error("Invalid subscriber p256dh public key.");
  }
  if (authSecret.length !== 16) {
    throw new Error("Invalid subscriber auth secret.");
  }

  const ecdh = crypto.createECDH("prime256v1");
  const asPublic = ecdh.generateKeys();
  const sharedSecret = ecdh.computeSecret(uaPublic);

  const ikmInfo = Buffer.concat([
    Buffer.from("WebPush: info\0", "utf8"),
    uaPublic,
    asPublic,
  ]);
  const ikm = Buffer.from(
    crypto.hkdfSync("sha256", sharedSecret, authSecret, ikmInfo, 32)
  );

  const salt = crypto.randomBytes(16);

  const cek = Buffer.from(
    crypto.hkdfSync(
      "sha256",
      ikm,
      salt,
      Buffer.from("Content-Encoding: aes128gcm\0", "utf8"),
      16
    )
  );
  const nonce = Buffer.from(
    crypto.hkdfSync(
      "sha256",
      ikm,
      salt,
      Buffer.from("Content-Encoding: nonce\0", "utf8"),
      12
    )
  );

  // Delimiter 0x02 marks the final record per RFC 8188
  const paddedPlaintext = Buffer.concat([plaintext, Buffer.from([0x02])]);

  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const encrypted = Buffer.concat([
    cipher.update(paddedPlaintext),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  const recordSize = Buffer.alloc(4);
  recordSize.writeUInt32BE(4096, 0);

  const header = Buffer.concat([
    salt,
    recordSize,
    Buffer.from([asPublic.length]),
    asPublic,
  ]);

  const combined = Buffer.concat([header, encrypted, authTag]);
  const arrayBuffer = new ArrayBuffer(combined.byteLength);
  new Uint8Array(arrayBuffer).set(combined);
  return arrayBuffer;
}

export function getConfiguredWebPush(): {
  client: WebPushClient | null;
  error?: string;
} {
  const rawPublicKey = cleanEnv(
    process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  );
  const rawPrivateKey = cleanEnv(process.env.VAPID_PRIVATE_KEY);
  const subject =
    cleanEnv(process.env.VAPID_SUBJECT) || "mailto:support@nyumbahub.co.ke";

  if (!rawPublicKey || !rawPrivateKey) {
    return {
      client: null,
      error:
        "Server is missing VAPID_PUBLIC_KEY or VAPID_PRIVATE_KEY in environment variables.",
    };
  }

  try {
    const pubBuf = decodeBase64Url(rawPublicKey);
    const privBuf = decodeBase64Url(rawPrivateKey);

    if (pubBuf.length !== 65 || pubBuf[0] !== 0x04 || privBuf.length !== 32) {
      return {
        client: null,
        error:
          "Invalid VAPID key format. Verify VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY match your generated pair.",
      };
    }

    const privateKeyObj = crypto.createPrivateKey({
      key: {
        kty: "EC",
        crv: "P-256",
        x: encodeBase64Url(pubBuf.subarray(1, 33)),
        y: encodeBase64Url(pubBuf.subarray(33, 65)),
        d: encodeBase64Url(privBuf),
      },
      format: "jwk",
    });

    const vapidPublicKeyB64Url = encodeBase64Url(pubBuf);

    const client: WebPushClient = {
      async sendNotification(subscription, payload) {
        const endpointUrl = new URL(subscription.endpoint);
        const audience = endpointUrl.origin;
        const jwt = createVapidJwt(audience, subject, privateKeyObj);

        const headers: Record<string, string> = {
          Authorization: `vapid t=${jwt}, k=${vapidPublicKeyB64Url}`,
          TTL: "86400",
          Urgency: "high",
        };

        let bodyBuffer: ArrayBuffer | undefined;

        if (payload !== undefined && payload !== null) {
          const plaintext = Buffer.isBuffer(payload)
            ? payload
            : Buffer.from(String(payload), "utf8");
          bodyBuffer = encryptWebPushPayload(
            plaintext,
            subscription.keys.p256dh,
            subscription.keys.auth
          );
          headers["Content-Encoding"] = "aes128gcm";
          headers["Content-Type"] = "application/octet-stream";
        } else {
          headers["Content-Length"] = "0";
        }

        const res = await fetch(subscription.endpoint, {
          method: "POST",
          headers,
          body: bodyBuffer,
        });

        if (!res.ok) {
          const errBody = await res.text().catch(() => "");
          const err = new Error(
            errBody || `Push service responded with HTTP ${res.status}`
          ) as Error & { statusCode?: number; body?: string };
          err.statusCode = res.status;
          err.body = errBody;
          throw err;
        }
      },
    };

    return { client };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to initialize Web Push.";
    console.error("Web Push configuration error:", err);
    return { client: null, error: message };
  }
}