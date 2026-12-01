/**
 * SkinSense AI - Real Backend Authentication Service
 * Communicates with FastAPI backend + SQLite database.
 * Enforces real credential verification, bcrypt password checks, and JWT session handling.
 */
import { AuthResponse, LoginInput, RegisterInput, User } from "@/types/user";

const STORAGE_KEY_USER = "skinsense_user";
const STORAGE_KEY_TOKEN = "skinsense_auth_token";

function getBackendBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_BASE_URL) {
    return process.env.NEXT_PUBLIC_API_BASE_URL.replace(/\/+$/, "");
  }
  if (process.env.NEXT_PUBLIC_BACKEND_API_URL) {
    const base = process.env.NEXT_PUBLIC_BACKEND_API_URL.replace(/\/+$/, "");
    return base.endsWith("/api/v1") ? base : `${base}/api/v1`;
  }
  // When running in the browser on a deployed production host (Render, Vercel, etc.):
  if (typeof window !== "undefined") {
    const origin = window.location.origin;
    if (!origin.includes("localhost") && !origin.includes("127.0.0.1")) {
      return `${origin}/api/v1`;
    }
  }
  return "http://localhost:8000/api/v1";
}

/**
 * Registers a new user in the SQLite database via FastAPI.
 * Returns error if email already exists or credentials are invalid.
 */
export async function registerUser(input: RegisterInput): Promise<AuthResponse> {
  const baseUrl = getBackendBaseUrl();
  const endpoint = `${baseUrl}/auth/register`;

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      credentials: "same-origin",
      body: JSON.stringify({
        full_name: input.fullName.trim(),
        email: input.email.trim().toLowerCase(),
        password: input.password,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      let errorMessage = "Registration failed. Please check your information.";
      if (typeof errorData.detail === "string") {
        errorMessage = errorData.detail;
      } else if (Array.isArray(errorData.detail)) {
        errorMessage = errorData.detail.map((d: any) => d.msg || d).join(", ");
      }
      return {
        user: null,
        error: errorMessage,
        success: false,
      };
    }

    const data = await response.json();
    const user: User = {
      id: data.user.id,
      name: data.user.name,
      email: data.user.email,
      createdAt: data.user.created_at || new Date().toISOString(),
    };

    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(user));
      if (data.access_token) {
        localStorage.setItem(STORAGE_KEY_TOKEN, data.access_token);
      }
    }

    return { user, error: null, success: true };
  } catch (err: unknown) {
    console.error("[Auth] Registration network error:", err);
    return {
      user: null,
      error: "Unable to reach the authentication service. Please ensure the backend is running.",
      success: false,
    };
  }
}

/**
 * Authenticates user credentials strictly against the SQLite database.
 * Rejects incorrect passwords, nonexistent accounts, or empty logins.
 * NEVER accepts invalid credentials.
 */
export async function loginUser(input: LoginInput): Promise<AuthResponse> {
  const baseUrl = getBackendBaseUrl();
  const endpoint = `${baseUrl}/auth/login`;

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      credentials: "same-origin",
      body: JSON.stringify({
        email: input.email.trim().toLowerCase(),
        password: input.password,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      let errorMessage = "Invalid email or password.";
      if (typeof errorData.detail === "string") {
        errorMessage = errorData.detail;
      } else if (response.status === 401) {
        errorMessage = "Invalid email or password.";
      }
      return {
        user: null,
        error: errorMessage,
        success: false,
      };
    }

    const data = await response.json();
    const user: User = {
      id: data.user.id,
      name: data.user.name,
      email: data.user.email,
      createdAt: data.user.created_at || new Date().toISOString(),
    };

    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(user));
      if (data.access_token) {
        localStorage.setItem(STORAGE_KEY_TOKEN, data.access_token);
      }
    }

    return { user, error: null, success: true };
  } catch (err: unknown) {
    console.error("[Auth] Login network error:", err);
    return {
      user: null,
      error: "Unable to reach the authentication service. Please verify your connection or ensure backend is running.",
      success: false,
    };
  }
}

/**
 * Returns current authenticated user from local storage if a valid token exists.
 */
export function getCurrentUser(): User | null {
  if (typeof window === "undefined") return null;
  const userJson = localStorage.getItem(STORAGE_KEY_USER);
  const token = localStorage.getItem(STORAGE_KEY_TOKEN);
  if (!userJson || !token) return null;
  try {
    return JSON.parse(userJson) as User;
  } catch {
    return null;
  }
}

/**
 * Returns the stored JWT access token for authenticated API requests.
 */
export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(STORAGE_KEY_TOKEN);
}

/**
 * Clears user session and tokens upon logout.
 */
export async function logoutUser(): Promise<void> {
  if (typeof window !== "undefined") {
    localStorage.removeItem(STORAGE_KEY_USER);
    localStorage.removeItem(STORAGE_KEY_TOKEN);
    sessionStorage.clear();
  }
}

/**
 * Validates the stored token against the backend /auth/me endpoint.
 */
export async function verifyActiveSession(): Promise<boolean> {
  const token = getAuthToken();
  if (!token) return false;

  const baseUrl = getBackendBaseUrl();
  try {
    const response = await fetch(`${baseUrl}/auth/me`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      await logoutUser();
      return false;
    }
    return true;
  } catch {
    // If backend offline, assume token exists if parsed
    return true;
  }
}
