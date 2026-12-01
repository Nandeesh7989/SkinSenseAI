import { supabase, isSupabaseConfigured } from "@/lib/supabase/client";
import { getAuthToken } from "@/lib/auth/auth-service";
import {
  SkinImageRecord,
  ImageQualityValidationResult,
  ImageUploadResponse,
} from "@/types/image";
import {
  validateFileConstraints,
  analyzeImageQualityClient,
} from "@/lib/validation/image";

const STORAGE_KEY_IMAGES = "skinsense_skin_images";

// Resolve API base url cleanly across local dev, Render, and Vercel
function getApiBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_BASE_URL) {
    return process.env.NEXT_PUBLIC_API_BASE_URL.replace(/\/+$/, "");
  }
  if (process.env.NEXT_PUBLIC_BACKEND_API_URL) {
    const base = process.env.NEXT_PUBLIC_BACKEND_API_URL.replace(/\/+$/, "");
    return base.endsWith("/api/v1") ? base : `${base}/api/v1`;
  }
  if (typeof window !== "undefined") {
    const origin = window.location.origin;
    if (!origin.includes("localhost") && !origin.includes("127.0.0.1")) {
      return `${origin}/api/v1`;
    }
  }
  return "http://localhost:8000/api/v1";
}

function getAuthHeaders(): Record<string, string> {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/**
 * Validates image quality both in browser and optionally through FastAPI backend.
 */
export async function validateSkinImage(file: File): Promise<ImageQualityValidationResult> {
  // 1. Client-side format & size check
  const fileCheck = validateFileConstraints(file);
  if (!fileCheck.valid) {
    return {
      isValid: false,
      score: 0,
      breakdown: {
        resolution: "Low",
        brightness: "Extreme",
        sharpness: "Blurry",
        exposure: "Uneven Lighting",
      },
      status: "error",
      messages: [],
      warnings: [],
      errors: [fileCheck.error || "Invalid file."],
    };
  }

  // 2. Client-side canvas analysis (always runs for instant feedback)
  const clientAnalysis = await analyzeImageQualityClient(file);

  // If client analysis detected critical error (e.g. corrupt or <250px), return early
  if (!clientAnalysis.isValid && clientAnalysis.errors.length > 0) {
    return clientAnalysis;
  }

  // 3. Try backend FastAPI OpenCV validation if available
  try {
    const baseUrl = getApiBaseUrl();
    const endpoint = baseUrl.endsWith("/api/v1") ? `${baseUrl}/images/validate` : `${baseUrl}/api/images/validate`;

    const formData = new FormData();
    formData.append("file", file);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);

    const res = await fetch(endpoint, {
      method: "POST",
      headers: getAuthHeaders(),
      body: formData,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      return {
        isValid: data.is_valid,
        score: data.quality_score,
        breakdown: {
          resolution: data.quality_breakdown.resolution,
          brightness: data.quality_breakdown.brightness,
          sharpness: data.quality_breakdown.sharpness,
          exposure: data.quality_breakdown.exposure,
          face_visibility: data.quality_breakdown.face_visibility,
          averageLuminance: data.quality_breakdown.average_luminance,
          contrastStd: data.quality_breakdown.contrast_std,
          laplacianVariance: data.quality_breakdown.laplacian_variance,
          width: data.quality_breakdown.width,
          height: data.quality_breakdown.height,
        },
        status: data.quality_status,
        messages: data.messages || [],
        warnings: data.warnings || [],
        errors: data.errors || [],
      };
    }
  } catch {
    // If backend isn't reached or timed out, seamlessly use client analysis
  }

  return clientAnalysis;
}

/**
 * Executes preprocessing pipeline and stores image record connected to current user profile.
 */
export async function uploadAndPreprocessImage(
  file: File,
  userId: string
): Promise<ImageUploadResponse> {
  const safeUserId = userId || "demo_user";

  // First run validation
  const validation = await validateSkinImage(file);
  if (!validation.isValid && validation.errors.length > 0) {
    throw new Error(validation.errors[0] || "Image quality is insufficient for processing.");
  }

  let backendRecord: SkinImageRecord | null = null;

  // Try FastAPI backend upload
  try {
    const baseUrl = getApiBaseUrl();
    const endpoint = baseUrl.endsWith("/api/v1") ? `${baseUrl}/images/upload` : `${baseUrl}/api/images/upload`;

    const formData = new FormData();
    formData.append("file", file);
    formData.append("user_id", safeUserId);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);

    const res = await fetch(endpoint, {
      method: "POST",
      headers: getAuthHeaders(),
      body: formData,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (res.status === 400) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(
        errJson.detail ||
          "The image quality is insufficient for reliable analysis. Please upload a clear, front-facing image in natural lighting."
      );
    }

    if (res.ok) {
      const data = await res.json();
      if (data.success && data.record) {
        backendRecord = {
          id: data.record.id,
          userId: data.record.user_id,
          fileName: data.record.file_name,
          fileType: data.record.file_type,
          fileSize: data.record.file_size,
          width: data.record.width,
          height: data.record.height,
          qualityScore: data.record.quality_score,
          qualityBreakdown: {
            resolution: data.record.quality_breakdown.resolution,
            brightness: data.record.quality_breakdown.brightness,
            sharpness: data.record.quality_breakdown.sharpness,
            exposure: data.record.quality_breakdown.exposure,
            face_visibility: data.record.quality_breakdown.face_visibility,
            averageLuminance: data.record.quality_breakdown.average_luminance,
            contrastStd: data.record.quality_breakdown.contrast_std,
            laplacianVariance: data.record.quality_breakdown.laplacian_variance,
          },
          originalImageUrl: data.record.original_image_url,
          processedImageUrl: data.record.processed_image_url,
          status: "ready_for_analysis",
          createdAt: data.record.created_at,
          updatedAt: data.record.updated_at,
        };
      }
    }
  } catch (err: any) {
    if (err?.message && !err?.name?.includes("Abort") && !String(err.message).includes("fetch")) {
      throw err;
    }
    console.warn("Backend API not reachable or timed out. Falling back to client-side pipeline.", err);
  }

  // If backend was not reachable, generate processed preview on client
  if (!backendRecord) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    const imgId = "img_" + Math.random().toString(36).substring(2, 11);
    const nowIso = new Date().toISOString();

    backendRecord = {
      id: imgId,
      userId: safeUserId,
      fileName: file.name,
      fileType: file.type || "image/jpeg",
      fileSize: file.size,
      width: validation.breakdown.width || 800,
      height: validation.breakdown.height || 800,
      qualityScore: validation.score,
      qualityBreakdown: validation.breakdown,
      originalImageUrl: dataUrl,
      processedImageUrl: dataUrl, // client fallback
      status: "ready_for_analysis",
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }

  // Sync to Supabase table & storage if live configured
  if (isSupabaseConfigured() && supabase) {
    try {
      const originalPath = `skin-images/${safeUserId}/original/${backendRecord.id}_${backendRecord.fileName}`;
      const processedPath = `skin-images/${safeUserId}/processed/${backendRecord.id}_processed.jpg`;

      // Upload to storage
      await supabase.storage.from("skin-images").upload(originalPath, file, { upsert: true });

      // Insert record to public.skin_images
      await supabase.from("skin_images").insert({
        id: backendRecord.id.includes("-") ? backendRecord.id : undefined,
        user_id: safeUserId,
        original_image_path: originalPath,
        processed_image_path: processedPath,
        file_name: backendRecord.fileName,
        file_type: backendRecord.fileType,
        file_size: backendRecord.fileSize,
        width: backendRecord.width,
        height: backendRecord.height,
        quality_score: backendRecord.qualityScore,
        quality_breakdown: backendRecord.qualityBreakdown,
        status: "ready_for_analysis",
      });
    } catch (e) {
      console.warn("Supabase image persistence notice:", e);
    }
  }

  // Store in LocalStorage for persistence
  saveImageToLocalHistory(backendRecord);

  return {
    success: true,
    imageId: backendRecord.id,
    qualityScore: backendRecord.qualityScore,
    qualityBreakdown: backendRecord.qualityBreakdown,
    originalImageUrl: backendRecord.originalImageUrl,
    processedImageUrl: backendRecord.processedImageUrl,
    status: backendRecord.status,
    message: "Image uploaded, quality verified, and preprocessed successfully.",
    record: backendRecord,
  };
}

/**
 * Retrieves image history for current user.
 */
export async function getUserSkinImages(userId: string): Promise<SkinImageRecord[]> {
  const safeUserId = userId || "demo_user";
  const localImages = getImagesFromLocalHistory(safeUserId);

  // Try fetching from backend
  try {
    const baseUrl = getApiBaseUrl();
    const endpoint = baseUrl.endsWith("/api/v1") ? `${baseUrl}/images/user/${safeUserId}` : `${baseUrl}/api/images/user/${safeUserId}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    const res = await fetch(endpoint, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.images) && data.images.length > 0) {
        const mergedMap = new Map<string, SkinImageRecord>();
        for (const item of localImages) mergedMap.set(item.id, item);
        for (const item of data.images) {
          mergedMap.set(item.id, {
            id: item.id,
            userId: item.user_id,
            fileName: item.file_name,
            fileType: item.file_type,
            fileSize: item.file_size,
            width: item.width,
            height: item.height,
            qualityScore: item.quality_score,
            qualityBreakdown: item.quality_breakdown,
            originalImageUrl: item.original_image_url,
            processedImageUrl: item.processed_image_url,
            status: item.status,
            createdAt: item.created_at,
            updatedAt: item.updated_at,
          });
        }
        const mergedList = Array.from(mergedMap.values()).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        // Sync back to local storage
        if (typeof window !== "undefined") {
          localStorage.setItem(STORAGE_KEY_IMAGES, JSON.stringify(mergedList));
        }
        return mergedList;
      }
    }
  } catch {
    // Backend unreachable, proceed with local
  }

  // Try fetching from Supabase if configured
  if (isSupabaseConfigured() && supabase) {
    try {
      const { data, error } = await supabase
        .from("skin_images")
        .select("*")
        .eq("user_id", safeUserId)
        .order("created_at", { ascending: false });

      if (!error && data) {
        return data.map((r: any) => ({
          id: r.id,
          userId: r.user_id,
          fileName: r.file_name,
          fileType: r.file_type,
          fileSize: r.file_size,
          width: r.width,
          height: r.height,
          qualityScore: r.quality_score,
          qualityBreakdown: r.quality_breakdown,
          originalImageUrl: r.original_image_path,
          processedImageUrl: r.processed_image_path,
          status: r.status,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        }));
      }
    } catch (e) {
      console.warn("Supabase get images notice:", e);
    }
  }

  return localImages;
}

/**
 * Deletes an image record.
 */
export async function deleteSkinImage(imageId: string, userId: string): Promise<boolean> {
  const safeUserId = userId || "demo_user";

  // Try backend deletion
  try {
    const baseUrl = getApiBaseUrl();
    const endpoint = baseUrl.endsWith("/api/v1") ? `${baseUrl}/images/${imageId}` : `${baseUrl}/api/images/${imageId}`;
    fetch(endpoint, { method: "DELETE" }).catch(() => {});
  } catch {}

  // Try Supabase deletion
  if (isSupabaseConfigured() && supabase) {
    try {
      await supabase.from("skin_images").delete().eq("id", imageId);
    } catch {}
  }

  // Remove from local storage
  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_IMAGES);
      if (raw) {
        const list: SkinImageRecord[] = JSON.parse(raw);
        const filtered = list.filter((item) => item.id !== imageId);
        localStorage.setItem(STORAGE_KEY_IMAGES, JSON.stringify(filtered));
      }
    } catch {}
  }

  return true;
}

// Helpers for localStorage persistence
function getImagesFromLocalHistory(userId: string): SkinImageRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_IMAGES);
    if (!raw) return [];
    const list: SkinImageRecord[] = JSON.parse(raw);
    return list.filter((img) => img.userId === userId || userId === "demo_user");
  } catch {
    return [];
  }
}

function saveImageToLocalHistory(record: SkinImageRecord): void {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_IMAGES);
    const list: SkinImageRecord[] = raw ? JSON.parse(raw) : [];
    // Prepend new image
    const updated = [record, ...list.filter((img) => img.id !== record.id)];
    localStorage.setItem(STORAGE_KEY_IMAGES, JSON.stringify(updated));
  } catch (e) {
    console.warn("Could not save to local image history:", e);
  }
}

