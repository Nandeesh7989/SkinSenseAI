/**
 * SkinSense AI - Server-Side Authentication & User Persistence
 * Built-in Node crypto (PBKDF2/SHA512 with 100,000 iterations & cryptographic salt)
 * plus AES-256-GCM encrypted HttpOnly account vault fallback for stateless hosts
 * (Vercel Serverless & Render Free Tier) when no external DB is connected.
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";

export interface ServerUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  salt: string;
  role: string;
  createdAt: string;
}

export const VAULT_COOKIE_NAME = "skinsense_vault";
const MAX_VAULT_USERS = 5;

let cachedSecret: string | null = null;

function getJwtSecret(): string {
  if (cachedSecret) return cachedSecret;

  const envSecret =
    process.env.JWT_SECRET_KEY ||
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET;
  if (envSecret && envSecret.trim().length >= 16) {
    cachedSecret = envSecret.trim();
    return cachedSecret;
  }

  const isEphemeralCloud =
    Boolean(process.env.VERCEL) ||
    Boolean(process.env.RENDER) ||
    Boolean(process.env.RENDER_SERVICE_ID) ||
    process.env.NODE_ENV === "production";

  if (!isEphemeralCloud) {
    const primaryDir = path.join(process.cwd(), "data");
    const secretFile = path.join(primaryDir, ".jwt_secret");
    try {
      if (!fs.existsSync(primaryDir)) {
        fs.mkdirSync(primaryDir, { recursive: true });
      }
      if (fs.existsSync(secretFile)) {
        const existing = fs.readFileSync(secretFile, "utf-8").trim();
        if (existing.length >= 16) {
          cachedSecret = existing;
          return cachedSecret;
        }
      }
      const generated = crypto.randomBytes(32).toString("hex");
      fs.writeFileSync(secretFile, generated, "utf-8");
      cachedSecret = generated;
      return cachedSecret;
    } catch {
      // Fall through to deterministic runtime key
    }
  }

  console.warn(
    "[ServerAuth] JWT_SECRET_KEY env var is not set; using deployment-scoped fallback. Configure JWT_SECRET_KEY in your hosting environment variables."
  );
  const runtimeSeed = [
    process.env.VERCEL_PROJECT_ID || "",
    process.env.VERCEL_GIT_REPO_ID || "",
    process.env.RENDER_SERVICE_ID || "",
    process.cwd(),
    "skinsense-runtime-kdf-v1",
  ].join(":");
  cachedSecret = crypto.createHash("sha256").update(runtimeSeed).digest("hex");
  return cachedSecret;
}

function getVaultKey(): Buffer {
  return crypto.createHash("sha256").update(getJwtSecret()).digest();
}

export function encryptVault(usersList: ServerUser[]): string {
  const trimmed = usersList.slice(-MAX_VAULT_USERS);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getVaultKey(), iv);
  const plaintext = Buffer.from(JSON.stringify(trimmed), "utf-8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${authTag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptVault(cookieValue?: string): ServerUser[] {
  if (!cookieValue) return [];
  try {
    const parts = cookieValue.split(".");
    if (parts.length !== 3) return [];
    const [ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, "base64url");
    const authTag = Buffer.from(tagB64, "base64url");
    const encrypted = Buffer.from(dataB64, "base64url");

    const decipher = crypto.createDecipheriv("aes-256-gcm", getVaultKey(), iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    const parsed = JSON.parse(decrypted.toString("utf-8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function upsertVaultCookie(
  existingCookie: string | undefined,
  user: ServerUser
): string {
  const vaultUsers = decryptVault(existingCookie).filter(
    (u) => u.email.toLowerCase() !== user.email.toLowerCase()
  );
  vaultUsers.push(user);
  return encryptVault(vaultUsers);
}

// Resolve storage file location safely (with /tmp fallback for Vercel/Render read-only filesystem)
function getStoragePath(): string {
  const primaryDir = path.join(process.cwd(), "data");
  try {
    if (!fs.existsSync(primaryDir)) {
      fs.mkdirSync(primaryDir, { recursive: true });
    }
    const testFile = path.join(primaryDir, ".write_test");
    fs.writeFileSync(testFile, "test");
    fs.unlinkSync(testFile);
    return path.join(primaryDir, "users_auth.json");
  } catch {
    return path.join("/tmp", "skinsense_users_auth.json");
  }
}

let memoryUsers: Record<string, ServerUser> | null = null;

function hashPassword(
  password: string,
  salt?: string
): { hash: string; salt: string } {
  const activeSalt = salt || crypto.randomBytes(16).toString("hex");
  const hash = crypto
    .pbkdf2Sync(password, activeSalt, 100000, 64, "sha512")
    .toString("hex");
  return { hash, salt: activeSalt };
}

function verifyPassword(
  password: string,
  storedHash: string,
  salt: string
): boolean {
  try {
    const { hash } = hashPassword(password, salt);
    return crypto.timingSafeEqual(
      Buffer.from(hash, "hex"),
      Buffer.from(storedHash, "hex")
    );
  } catch {
    return false;
  }
}

export function createServerToken(payload: {
  id: string;
  email: string;
  name: string;
}): string {
  const secret = getJwtSecret();
  const header = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" })
  ).toString("base64url");
  const claims = Buffer.from(
    JSON.stringify({
      sub: payload.id,
      id: payload.id,
      email: payload.email,
      name: payload.name,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7, // 7 days
    })
  ).toString("base64url");

  const signature = crypto
    .createHmac("sha256", secret)
    .update(`${header}.${claims}`)
    .digest("base64url");

  return `${header}.${claims}.${signature}`;
}

export function verifyServerToken(
  token: string
): { id: string; email: string; name: string } | null {
  try {
    const secret = getJwtSecret();
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, claims, signature] = parts;
    const expected = crypto
      .createHmac("sha256", secret)
      .update(`${header}.${claims}`)
      .digest("base64url");

    if (
      signature.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
    ) {
      return null;
    }

    const payload = JSON.parse(
      Buffer.from(claims, "base64url").toString("utf-8")
    );
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return {
      id: payload.sub || payload.id,
      email: payload.email,
      name: payload.name,
    };
  } catch {
    return null;
  }
}

function getEnvSeededUsers(): Record<string, ServerUser> {
  const users: Record<string, ServerUser> = {};
  if (process.env.NODE_ENV === "production") {
    return users;
  }

  const devEmail = process.env.DEV_SEED_USER_EMAIL?.trim().toLowerCase();
  const devPassword = process.env.DEV_SEED_USER_PASSWORD;
  const devName = process.env.DEV_SEED_USER_NAME?.trim() || "SkinSense Dev User";

  if (devEmail && devPassword) {
    const { hash, salt } = hashPassword(devPassword);
    users[devEmail] = {
      id: "usr_dev_seeded",
      name: devName,
      email: devEmail,
      passwordHash: hash,
      salt,
      role: "user",
      createdAt: new Date().toISOString(),
    };
  }

  return users;
}

function loadUsers(): Record<string, ServerUser> {
  if (memoryUsers) return memoryUsers;

  const filePath = getStoragePath();
  try {
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, "utf-8");
      memoryUsers = JSON.parse(content);
      return memoryUsers!;
    }
  } catch (err) {
    console.warn("[ServerAuth] Warning loading users file:", err);
  }

  memoryUsers = getEnvSeededUsers();
  persistUsers(memoryUsers);
  return memoryUsers;
}

function persistUsers(users: Record<string, ServerUser>): void {
  memoryUsers = users;
  const filePath = getStoragePath();
  try {
    fs.writeFileSync(filePath, JSON.stringify(users, null, 2), "utf-8");
  } catch (err) {
    console.warn("[ServerAuth] Could not write to disk, using memory cache:", err);
  }
}

export function registerServerUser(
  fullName: string,
  email: string,
  password: string,
  existingVaultCookie?: string
): {
  success: boolean;
  user?: { id: string; name: string; email: string; created_at: string };
  token?: string;
  vaultCookie?: string;
  error?: string;
} {
  const normalizedEmail = email.trim().toLowerCase();
  const users = loadUsers();

  // Hydrate any vault users from cookie so duplicate checks remain accurate across cold starts
  for (const vu of decryptVault(existingVaultCookie)) {
    const vEmail = vu.email.toLowerCase();
    if (!users[vEmail]) {
      users[vEmail] = vu;
    }
  }

  if (users[normalizedEmail]) {
    return {
      success: false,
      error: "An account with this email address already exists.",
    };
  }

  const { hash, salt } = hashPassword(password);
  const newUser: ServerUser = {
    id: "usr_" + crypto.randomUUID(),
    name: fullName.trim(),
    email: normalizedEmail,
    passwordHash: hash,
    salt,
    role: "user",
    createdAt: new Date().toISOString(),
  };

  users[normalizedEmail] = newUser;
  persistUsers(users);

  const token = createServerToken({
    id: newUser.id,
    email: newUser.email,
    name: newUser.name,
  });
  const vaultCookie = upsertVaultCookie(existingVaultCookie, newUser);

  return {
    success: true,
    user: {
      id: newUser.id,
      name: newUser.name,
      email: newUser.email,
      created_at: newUser.createdAt,
    },
    token,
    vaultCookie,
  };
}

export function loginServerUser(
  email: string,
  password: string,
  existingVaultCookie?: string
): {
  success: boolean;
  user?: { id: string; name: string; email: string; created_at: string };
  token?: string;
  vaultCookie?: string;
  error?: string;
} {
  const normalizedEmail = email.trim().toLowerCase();
  const users = loadUsers();
  let user = users[normalizedEmail];

  // Recover user across serverless cold starts / 24h Render restarts from encrypted HttpOnly vault
  if (!user && existingVaultCookie) {
    const vaultUsers = decryptVault(existingVaultCookie);
    const match = vaultUsers.find(
      (u) => u.email.toLowerCase() === normalizedEmail
    );
    if (match) {
      user = match;
      users[normalizedEmail] = match;
      persistUsers(users);
    }
  }

  if (!user) {
    return {
      success: false,
      error: "Invalid email or password.",
    };
  }

  const isMatch = verifyPassword(password, user.passwordHash, user.salt);
  if (!isMatch) {
    return {
      success: false,
      error: "Invalid email or password.",
    };
  }

  const token = createServerToken({
    id: user.id,
    email: user.email,
    name: user.name,
  });
  const vaultCookie = upsertVaultCookie(existingVaultCookie, user);

  return {
    success: true,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      created_at: user.createdAt,
    },
    token,
    vaultCookie,
  };
}
