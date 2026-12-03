import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from "node:crypto";

type JsonRecord = Record<string, unknown>;

export class InstagramConfigurationError extends Error {
  constructor() {
    super("Instagram integration is not configured.");
    this.name = "InstagramConfigurationError";
  }
}

export class InstagramApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: number | null,
  ) {
    super(message);
    this.name = "InstagramApiError";
  }
}

export function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function requiredString(value: unknown, name: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new InstagramApiError(`Instagram did not return ${name}.`, 502, null);
  }
  return value;
}

export function isInstagramConfigured() {
  return getInstagramConfigurationStatus().configured;
}

export function getInstagramConfigurationStatus() {
  const missing: string[] = [];
  if (!process.env.INSTAGRAM_APP_ID) missing.push("INSTAGRAM_APP_ID");
  if (!process.env.INSTAGRAM_APP_SECRET) missing.push("INSTAGRAM_APP_SECRET");

  const redirectUri = process.env.INSTAGRAM_REDIRECT_URI;
  if (!redirectUri) {
    missing.push("INSTAGRAM_REDIRECT_URI");
  } else {
    try {
      const callbackUrl = new URL(redirectUri);
      const localHttp =
        callbackUrl.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(callbackUrl.hostname);
      if (callbackUrl.protocol !== "https:" && !localHttp) {
        missing.push("INSTAGRAM_REDIRECT_URI (must use HTTPS outside localhost)");
      }
    } catch {
      missing.push("INSTAGRAM_REDIRECT_URI (must be an absolute URL)");
    }
  }

  if (!process.env.INSTAGRAM_TOKEN_ENCRYPTION_KEY) {
    missing.push("INSTAGRAM_TOKEN_ENCRYPTION_KEY");
  } else {
    try {
      getTokenEncryptionKey();
    } catch {
      missing.push("INSTAGRAM_TOKEN_ENCRYPTION_KEY (must be 32-byte base64)");
    }
  }

  const graphVersion = process.env.INSTAGRAM_GRAPH_API_VERSION;
  if (graphVersion && !/^v\d+\.\d+$/.test(graphVersion)) {
    missing.push("INSTAGRAM_GRAPH_API_VERSION (expected a value like v27.0)");
  }

  return { configured: missing.length === 0, missing };
}

export function getInstagramConfiguration() {
  const appId = process.env.INSTAGRAM_APP_ID;
  const appSecret = process.env.INSTAGRAM_APP_SECRET;
  const redirectUri = process.env.INSTAGRAM_REDIRECT_URI;

  if (!appId || !appSecret || !redirectUri) {
    throw new InstagramConfigurationError();
  }

  const callbackUrl = new URL(redirectUri);
  const isLocalHttp =
    callbackUrl.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(callbackUrl.hostname);
  if (callbackUrl.protocol !== "https:" && !isLocalHttp) {
    throw new InstagramConfigurationError();
  }
  getTokenEncryptionKey();

  const graphVersion = process.env.INSTAGRAM_GRAPH_API_VERSION;
  if (graphVersion && !/^v\d+\.\d+$/.test(graphVersion)) {
    throw new InstagramConfigurationError();
  }

  return { appId, appSecret, redirectUri };
}

function getTokenEncryptionKey() {
  const encoded = process.env.INSTAGRAM_TOKEN_ENCRYPTION_KEY;
  if (!encoded || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    throw new InstagramConfigurationError();
  }
  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32) throw new InstagramConfigurationError();
  return key;
}

export function encryptInstagramToken(token: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getTokenEncryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final(),
  ]);
  return [
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".");
}

export function decryptInstagramToken(value: string) {
  const [encodedIv, encodedTag, encodedData, ...extra] = value.split(".");
  if (!encodedIv || !encodedTag || !encodedData || extra.length > 0) {
    throw new InstagramConfigurationError();
  }
  const iv = Buffer.from(encodedIv, "base64url");
  const tag = Buffer.from(encodedTag, "base64url");
  if (iv.length !== 12 || tag.length !== 16) {
    throw new InstagramConfigurationError();
  }
  const decipher = createDecipheriv("aes-256-gcm", getTokenEncryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([
    decipher.update(Buffer.from(encodedData, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export async function readInstagramJson(
  response: Response,
): Promise<JsonRecord> {
  const payload: unknown = await response.json().catch(() => null);
  const providerError = isRecord(payload) && isRecord(payload.error)
    ? payload.error
    : null;
  if (!response.ok || providerError) {
    const code = providerError && typeof providerError.code === "number"
      ? providerError.code
      : null;
    throw new InstagramApiError(
      "Instagram rejected the request.",
      response.status,
      code,
    );
  }
  if (!isRecord(payload)) {
    throw new InstagramApiError("Instagram returned an invalid response.", 502, null);
  }
  return payload;
}

export async function instagramGraphGet(
  path: string,
  accessToken: string,
  params: Record<string, string> = {},
) {
  const version = process.env.INSTAGRAM_GRAPH_API_VERSION ?? "v27.0";
  if (!/^v\d+\.\d+$/.test(version)) {
    throw new InstagramConfigurationError();
  }
  const url = new URL(`https://graph.instagram.com/${version}/${path}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  url.searchParams.set("access_token", accessToken);
  const response = await fetch(url, { cache: "no-store" });
  return readInstagramJson(response);
}

export async function exchangeForLongLivedToken(
  shortLivedToken: string,
  appSecret: string,
) {
  const url = new URL("https://graph.instagram.com/access_token");
  url.searchParams.set("grant_type", "ig_exchange_token");
  url.searchParams.set("client_secret", appSecret);
  url.searchParams.set("access_token", shortLivedToken);
  const response = await fetch(url, { cache: "no-store" });
  return readInstagramJson(response);
}

export async function refreshInstagramToken(
  accessToken: string,
): Promise<{ accessToken: string; expiresAt: Date }> {
  const url = new URL("https://graph.instagram.com/refresh_access_token");
  url.searchParams.set("grant_type", "ig_refresh_token");
  url.searchParams.set("access_token", accessToken);
  const response = await fetch(url, { cache: "no-store" });
  const payload = await readInstagramJson(response);
  const token = requiredString(payload.access_token, "an access token");
  const expiresIn = payload.expires_in;
  if (typeof expiresIn !== "number" || !Number.isFinite(expiresIn) || expiresIn <= 0) {
    throw new InstagramApiError("Instagram returned an invalid token expiry.", 502, null);
  }
  return {
    accessToken: token,
    expiresAt: new Date(Date.now() + expiresIn * 1000),
  };
}
