/**
 * SkinSense AI - Server-Side Authentication & User Persistence
 * Built-in Node crypto (PBKDF2/SHA512 with 100,000 iterations & cryptographic salt)
 * Runs natively in Next.js Serverless & Node runtimes on Render, Vercel, and local dev.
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

const JWT_SECRET = process.env.JWT_SECRET_KEY || "skinsense-production-ai-auth-secret-key-v3-2026";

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
    // If working directory is read-only (e.g. AWS Lambda / Vercel Serverless)
    return path.join("/tmp", "skinsense_users_auth.json");
  }
}

// In-memory cache for fast lookup and serverless execution
let memoryUsers: Record<string, ServerUser> | null = null;

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const activeSalt = salt || crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(password, activeSalt, 100000, 64, "sha512").toString("hex");
  return { hash, salt: activeSalt };
}

function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  try {
    const { hash } = hashPassword(password, salt);
    return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(storedHash, "hex"));
  } catch {
    return false;
  }
}

export function createServerToken(payload: { id: string; email: string; name: string }): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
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
    .createHmac("sha256", JWT_SECRET)
    .update(`${header}.${claims}`)
    .digest("base64url");

  return `${header}.${claims}.${signature}`;
}

export function verifyServerToken(token: string): { id: string; email: string; name: string } | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, claims, signature] = parts;
    const expected = crypto
      .createHmac("sha256", JWT_SECRET)
      .update(`${header}.${claims}`)
      .digest("base64url");

    if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
      return null;
    }

    const payload = JSON.parse(Buffer.from(claims, "base64url").toString("utf-8"));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {
      return null; // Expired
    }
    return { id: payload.sub || payload.id, email: payload.email, name: payload.name };
  } catch {
    return null;
  }
}

function getInitialSeededUsers(): Record<string, ServerUser> {
  const users: Record<string, ServerUser> = {};

  // Seed 1: Dr. Elena Vance
  const elena = hashPassword("SkinSense@2026Safe");
  users["elena.vance@skinsense.ai"] = {
    id: "usr_elena_vance_2026",
    name: "Dr. Elena Vance",
    email: "elena.vance@skinsense.ai",
    passwordHash: elena.hash,
    salt: elena.salt,
    role: "user",
    createdAt: new Date().toISOString(),
  };

  // Seed 2: Test User
  const testUser = hashPassword("Password123!");
  users["test@skinsense.ai"] = {
    id: "usr_test_default_2026",
    name: "Test User",
    email: "test@skinsense.ai",
    passwordHash: testUser.hash,
    salt: testUser.salt,
    role: "user",
    createdAt: new Date().toISOString(),
  };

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

  memoryUsers = getInitialSeededUsers();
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
  password: string
): { success: boolean; user?: { id: string; name: string; email: string; created_at: string }; token?: string; error?: string } {
  const normalizedEmail = email.trim().toLowerCase();
  const users = loadUsers();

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

  const token = createServerToken({ id: newUser.id, email: newUser.email, name: newUser.name });
  return {
    success: true,
    user: {
      id: newUser.id,
      name: newUser.name,
      email: newUser.email,
      created_at: newUser.createdAt,
    },
    token,
  };
}

export function loginServerUser(
  email: string,
  password: string
): { success: boolean; user?: { id: string; name: string; email: string; created_at: string }; token?: string; error?: string } {
  const normalizedEmail = email.trim().toLowerCase();
  const users = loadUsers();
  const user = users[normalizedEmail];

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

  const token = createServerToken({ id: user.id, email: user.email, name: user.name });
  return {
    success: true,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      created_at: user.createdAt,
    },
    token,
  };
}
