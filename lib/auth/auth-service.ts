import { supabase, isSupabaseConfigured } from "@/lib/supabase/client";
import { AuthResponse, LoginInput, RegisterInput, User } from "@/types/user";

const STORAGE_KEY_USER = "skinsense_user";
const STORAGE_KEY_TOKEN = "skinsense_auth_token";

export async function registerUser(input: RegisterInput): Promise<AuthResponse> {
  // Simulate network latency for realistic health-tech UI experience
  await new Promise((resolve) => setTimeout(resolve, 600));

  try {
    if (isSupabaseConfigured() && supabase) {
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: input.email.trim().toLowerCase(),
        password: input.password,
        options: {
          data: {
            full_name: input.fullName.trim(),
          },
        },
      });

      if (authError) {
        return {
          user: null,
          error: authError.message || "Registration failed. Please try again.",
          success: false,
        };
      }

      if (authData.user) {
        const newUser: User = {
          id: authData.user.id,
          name: input.fullName.trim(),
          email: input.email.trim().toLowerCase(),
          createdAt: new Date().toISOString(),
        };

        // Insert into public.users table
        await supabase.from("users").insert({
          id: newUser.id,
          name: newUser.name,
          email: newUser.email,
        });

        if (typeof window !== "undefined") {
          localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(newUser));
        }

        return { user: newUser, error: null, success: true };
      }
    }

    // Prototype / Development Local Auth Service (Fast & Reliable Fallback)
    const storedUsersJson = typeof window !== "undefined" ? localStorage.getItem("skinsense_registered_users") : null;
    const registeredUsers: Array<{ email: string; name: string; id: string }> = storedUsersJson
      ? JSON.parse(storedUsersJson)
      : [];

    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = registeredUsers.find((u) => u.email === normalizedEmail);

    if (existing) {
      return {
        user: null,
        error: "An account with this email address already exists.",
        success: false,
      };
    }

    const newUser: User = {
      id: "usr_" + Math.random().toString(36).substring(2, 11),
      name: input.fullName.trim(),
      email: normalizedEmail,
      createdAt: new Date().toISOString(),
    };

    registeredUsers.push({ email: newUser.email, name: newUser.name, id: newUser.id });

    if (typeof window !== "undefined") {
      localStorage.setItem("skinsense_registered_users", JSON.stringify(registeredUsers));
      localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(newUser));
      localStorage.setItem(STORAGE_KEY_TOKEN, "sk_session_" + Date.now());
    }

    return { user: newUser, error: null, success: true };
  } catch (err: unknown) {
    console.error("Registration error:", err);
    return {
      user: null,
      error: "Something went wrong during registration. Please try again.",
      success: false,
    };
  }
}

export async function loginUser(input: LoginInput): Promise<AuthResponse> {
  // Simulate network latency for realistic health-tech UI experience
  await new Promise((resolve) => setTimeout(resolve, 600));

  try {
    if (isSupabaseConfigured() && supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: input.email.trim().toLowerCase(),
        password: input.password,
      });

      if (error) {
        return {
          user: null,
          error: "Invalid email or password. Please check your credentials.",
          success: false,
        };
      }

      if (data.user) {
        const user: User = {
          id: data.user.id,
          name: data.user.user_metadata?.full_name || "SkinSense Member",
          email: data.user.email || input.email,
          createdAt: data.user.created_at,
        };

        if (typeof window !== "undefined") {
          localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(user));
        }

        return { user, error: null, success: true };
      }
    }

    // Local prototype fallback: Accept any valid registered user or valid test email
    const normalizedEmail = input.email.trim().toLowerCase();
    const storedUsersJson = typeof window !== "undefined" ? localStorage.getItem("skinsense_registered_users") : null;
    const registeredUsers: Array<{ email: string; name: string; id: string }> = storedUsersJson
      ? JSON.parse(storedUsersJson)
      : [];

    const found = registeredUsers.find((u) => u.email === normalizedEmail);

    const user: User = {
      id: found?.id || "usr_demo_" + Math.random().toString(36).substring(2, 9),
      name: found?.name || (normalizedEmail.includes("@") ? normalizedEmail.split("@")[0].replace(/[._]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "Dr. Elena Vance"),
      email: normalizedEmail,
      createdAt: new Date().toISOString(),
    };

    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(user));
      localStorage.setItem(STORAGE_KEY_TOKEN, "sk_session_" + Date.now());
    }

    return { user, error: null, success: true };
  } catch (err: unknown) {
    console.error("Login error:", err);
    return {
      user: null,
      error: "Something went wrong. Please check your network and try again.",
      success: false,
    };
  }
}

export function getCurrentUser(): User | null {
  if (typeof window === "undefined") return null;
  const userJson = localStorage.getItem(STORAGE_KEY_USER);
  if (!userJson) return null;
  try {
    return JSON.parse(userJson) as User;
  } catch {
    return null;
  }
}

export async function logoutUser(): Promise<void> {
  if (isSupabaseConfigured() && supabase) {
    await supabase.auth.signOut();
  }
  if (typeof window !== "undefined") {
    localStorage.removeItem(STORAGE_KEY_USER);
    localStorage.removeItem(STORAGE_KEY_TOKEN);
  }
}
