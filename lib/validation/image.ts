import { ImageQualityValidationResult, ImageQualityBreakdown } from "@/types/image";

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
export const ALLOWED_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"];
export const MIN_IMAGE_DIMENSION = 250;
export const RECOMMENDED_MIN_DIMENSION = 480;

/**
 * Validates initial file format and size constraints before reading
 */
export function validateFileConstraints(file: File): { valid: boolean; error?: string } {
  if (!file) {
    return { valid: false, error: "No file selected." };
  }

  // Type check
  const fileType = file.type.toLowerCase();
  const fileName = file.name.toLowerCase();
  const hasAllowedExt = ALLOWED_EXTENSIONS.some((ext) => fileName.endsWith(ext));

  if (!ALLOWED_IMAGE_TYPES.includes(fileType) && !hasAllowedExt) {
    return {
      valid: false,
      error: "Unsupported file format. Please upload a JPG, JPEG, PNG, or WEBP image.",
    };
  }

  // Size check (10 MB max)
  if (file.size > MAX_FILE_SIZE_BYTES) {
    const sizeInMb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      valid: false,
      error: `File size is ${sizeInMb} MB, which exceeds the maximum limit of 10 MB.`,
    };
  }

  if (file.size < 1024) {
    return {
      valid: false,
      error: "The selected file is empty or corrupted. Please choose another image.",
    };
  }

  return { valid: true };
}

/**
 * Perform client-side image quality analysis using Canvas API
 */
export async function analyzeImageQualityClient(
  fileOrUrl: File | string
): Promise<ImageQualityValidationResult> {
  return new Promise((resolve) => {
    let objectUrl = "";
    if (typeof fileOrUrl === "string") {
      objectUrl = fileOrUrl;
    } else {
      objectUrl = URL.createObjectURL(fileOrUrl);
    }

    const img = new Image();
    img.crossOrigin = "anonymous";

    img.onload = () => {
      try {
        const width = img.naturalWidth || img.width;
        const height = img.naturalHeight || img.height;

        const errors: string[] = [];
        const warnings: string[] = [];
        const messages: string[] = [];

        // 1. Resolution Check
        let resolutionScore = 100;
        let resolutionLabel: ImageQualityBreakdown["resolution"] = "Good";

        if (width < MIN_IMAGE_DIMENSION || height < MIN_IMAGE_DIMENSION) {
          errors.push(
            `Image resolution is too low (${width}x${height}px). Minimum required is ${MIN_IMAGE_DIMENSION}x${MIN_IMAGE_DIMENSION}px.`
          );
          resolutionLabel = "Low";
          resolutionScore = 20;
        } else if (width < RECOMMENDED_MIN_DIMENSION || height < RECOMMENDED_MIN_DIMENSION) {
          warnings.push("Image resolution is slightly low. For optimal analysis, use a higher resolution camera.");
          resolutionLabel = "Sufficient";
          resolutionScore = 65;
        } else {
          messages.push("Resolution is sufficient");
          resolutionLabel = "Good";
          resolutionScore = 100;
        }

        // Draw onto a sample canvas for luminance and sharpness check
        // Sample at max 500x500 to maintain high performance
        const sampleSize = 400;
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });

        if (!ctx) {
          // If 2D context fails, fallback to basic valid response
          resolve({
            isValid: errors.length === 0,
            score: errors.length === 0 ? 80 : 30,
            breakdown: {
              resolution: resolutionLabel,
              brightness: "Good",
              sharpness: "Acceptable",
              exposure: "Balanced",
              width,
              height,
            },
            status: errors.length > 0 ? "error" : "good",
            messages: ["Image loaded successfully"],
            warnings: [],
            errors,
          });
          return;
        }

        canvas.width = sampleSize;
        canvas.height = sampleSize;
        ctx.drawImage(img, 0, 0, sampleSize, sampleSize);

        const imgData = ctx.getImageData(0, 0, sampleSize, sampleSize);
        const data = imgData.data;

        // Calculate Average Luminance & High/Low Clipping
        let totalLuminance = 0;
        let darkPixelCount = 0;
        let brightPixelCount = 0;
        const totalPixels = sampleSize * sampleSize;

        // Convert sample to grayscale array for Laplacian / sharpness estimation
        const gray = new Float32Array(totalPixels);

        for (let i = 0; i < totalPixels; i++) {
          const r = data[i * 4];
          const g = data[i * 4 + 1];
          const b = data[i * 4 + 2];
          // Standard ITU-R BT.601 perceptual luminance
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          gray[i] = lum;
          totalLuminance += lum;

          if (lum < 25) darkPixelCount++;
          if (lum > 235) brightPixelCount++;
        }

        const avgLuminance = totalLuminance / totalPixels; // 0 to 255
        const darkRatio = darkPixelCount / totalPixels;
        const brightRatio = brightPixelCount / totalPixels;

        // 2. Brightness & Lighting Evaluation
        let brightnessScore = 100;
        let brightnessLabel: ImageQualityBreakdown["brightness"] = "Good";

        if (avgLuminance < 45 || darkRatio > 0.55) {
          errors.push("Image appears extremely dark. Please upload an image with better lighting.");
          brightnessLabel = "Extreme";
          brightnessScore = 20;
        } else if (avgLuminance < 75 || darkRatio > 0.35) {
          warnings.push("Image appears slightly dark. Try uploading an image with better lighting.");
          brightnessLabel = "Slightly Dark";
          brightnessScore = 65;
        } else if (avgLuminance > 220 || brightRatio > 0.5) {
          errors.push("Image is overexposed and washed out. Avoid harsh direct flash or backlighting.");
          brightnessLabel = "Extreme";
          brightnessScore = 25;
        } else if (avgLuminance > 185 || brightRatio > 0.3) {
          warnings.push("Image appears slightly bright. Avoid strong direct glare.");
          brightnessLabel = "Slightly Bright";
          brightnessScore = 70;
        } else {
          messages.push("Lighting appears acceptable");
          brightnessLabel = "Good";
          brightnessScore = 95;
        }

        // 3. Sharpness / Blur estimation via 3x3 Laplacian kernel variance
        let laplacianSum = 0;
        let laplacianSqSum = 0;
        let evaluatedPixels = 0;

        for (let y = 1; y < sampleSize - 1; y += 2) {
          const rowOffset = y * sampleSize;
          for (let x = 1; x < sampleSize - 1; x += 2) {
            const idx = rowOffset + x;
            // 4-neighbor Laplacian: -4 * center + up + down + left + right
            const center = gray[idx];
            const up = gray[idx - sampleSize];
            const down = gray[idx + sampleSize];
            const left = gray[idx - 1];
            const right = gray[idx + 1];
            const lapVal = Math.abs(up + down + left + right - 4 * center);

            laplacianSum += lapVal;
            laplacianSqSum += lapVal * lapVal;
            evaluatedPixels++;
          }
        }

        const laplacianMean = laplacianSum / evaluatedPixels;
        const laplacianVariance = laplacianSqSum / evaluatedPixels - laplacianMean * laplacianMean;

        let sharpnessScore = 100;
        let sharpnessLabel: ImageQualityBreakdown["sharpness"] = "Sharp";

        // Lower variance indicates a smooth, blurry image
        if (laplacianVariance < 18) {
          errors.push("Image quality is too low or blurry. Please keep camera steady and upload a clearer image.");
          sharpnessLabel = "Blurry";
          sharpnessScore = 25;
        } else if (laplacianVariance < 38) {
          warnings.push("Image has slight motion blur. For best facial analysis, hold the camera steady.");
          sharpnessLabel = "Acceptable";
          sharpnessScore = 68;
        } else {
          sharpnessLabel = "Sharp";
          sharpnessScore = 95;
        }

        // 4. Exposure Balance
        let exposureLabel: ImageQualityBreakdown["exposure"] = "Balanced";
        let exposureScore = 90;
        if (darkRatio > 0.25 && brightRatio > 0.2) {
          exposureLabel = "High Contrast";
          exposureScore = 60;
          warnings.push("High contrast or uneven shadows detected. Use natural, even lighting.");
        } else if (darkRatio > 0.3 || brightRatio > 0.25) {
          exposureLabel = "Uneven Lighting";
          exposureScore = 70;
        } else {
          exposureLabel = "Balanced";
          exposureScore = 95;
        }

        // Overall Composite Quality Score (0 - 100)
        // Weighted formula: Resolution 25%, Brightness 35%, Sharpness 30%, Exposure 10%
        let totalScore = Math.round(
          resolutionScore * 0.25 +
            brightnessScore * 0.35 +
            sharpnessScore * 0.3 +
            exposureScore * 0.1
        );

        totalScore = Math.max(15, Math.min(99, totalScore));

        const isValid = errors.length === 0 && totalScore >= 45;
        let overallStatus: "good" | "warning" | "error" = "good";

        if (errors.length > 0 || totalScore < 50) {
          overallStatus = "error";
        } else if (warnings.length > 0 || totalScore < 75) {
          overallStatus = "warning";
        } else {
          overallStatus = "good";
        }

        if (overallStatus === "good" && messages.length === 0) {
          messages.push("Image quality looks suitable");
        }

        // Clean up object URL if we created one
        if (typeof fileOrUrl !== "string") {
          URL.revokeObjectURL(objectUrl);
        }

        resolve({
          isValid,
          score: totalScore,
          breakdown: {
            resolution: resolutionLabel,
            brightness: brightnessLabel,
            sharpness: sharpnessLabel,
            exposure: exposureLabel,
            averageLuminance: Math.round(avgLuminance),
            laplacianVariance: Math.round(laplacianVariance),
            width,
            height,
          },
          status: overallStatus,
          messages,
          warnings,
          errors,
        });
      } catch (e) {
        console.error("Canvas image quality evaluation error:", e);
        resolve({
          isValid: true,
          score: 75,
          breakdown: {
            resolution: "Sufficient",
            brightness: "Good",
            sharpness: "Acceptable",
            exposure: "Balanced",
          },
          status: "good",
          messages: ["Image loaded successfully"],
          warnings: [],
          errors: [],
        });
      }
    };

    img.onerror = () => {
      if (typeof fileOrUrl !== "string") {
        URL.revokeObjectURL(objectUrl);
      }
      resolve({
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
        errors: ["Corrupted or unsupported image file. Please upload another file."],
      });
    };

    img.src = objectUrl;
  });
}

