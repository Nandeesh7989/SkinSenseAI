"use client";

import React, { useRef, useState, useEffect } from "react";
import { Camera, X, RefreshCw, AlertCircle, Check } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface CameraCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  isOpen,
  onClose,
  onCapture,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const fileFallbackRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) {
      stopCameraStream();
      return;
    }

    startCameraStream();

    return () => {
      stopCameraStream();
    };
  }, [isOpen, facingMode]);

  const startCameraStream = async () => {
    setCameraError(null);
    setIsInitializing(true);
    stopCameraStream();

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("Camera API is not supported in this browser environment.");
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: facingMode,
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
      setIsInitializing(false);
    } catch (err: any) {
      console.warn("Camera access notice:", err);
      setIsInitializing(false);
      setCameraError(
        err.message ||
          "Could not access camera. Please allow camera permissions or upload an image from your device."
      );
    }
  };

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const handleFlipCamera = () => {
    setFacingMode((prev) => (prev === "user" ? "environment" : "user"));
  };

  const handleTakePhoto = () => {
    if (!videoRef.current) return;

    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // If front camera, mirror image for natural selfie orientation
    if (facingMode === "user") {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const capturedFile = new File([blob], `skinsense_capture_${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        stopCameraStream();
        onCapture(capturedFile);
      },
      "image/jpeg",
      0.95
    );
  };

  const handleFallbackFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      stopCameraStream();
      onCapture(files[0]);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/80 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50/80">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-teal-600" />
            <h3 className="font-bold text-sm text-navy-900">Live Camera Skin Capture</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Video Preview Container */}
        <div className="relative aspect-[4/3] bg-black flex items-center justify-center overflow-hidden">
          {cameraError ? (
            <div className="p-6 text-center text-white space-y-4 max-w-sm">
              <AlertCircle className="w-10 h-10 text-amber-400 mx-auto" />
              <p className="text-xs text-slate-300">{cameraError}</p>
              <div>
                <Button
                  variant="teal"
                  size="sm"
                  onClick={() => fileFallbackRef.current?.click()}
                >
                  Use Device File / Camera
                </Button>
                <input
                  type="file"
                  ref={fileFallbackRef}
                  accept="image/*"
                  capture="user"
                  onChange={handleFallbackFileInput}
                  className="hidden"
                />
              </div>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${facingMode === "user" ? "scale-x-[-1]" : ""}`}
              />

              {/* Facial Alignment Overlay Guide */}
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-48 h-60 sm:w-56 sm:h-72 border-2 border-dashed border-teal-400/70 rounded-full shadow-soft opacity-80" />
                <span className="absolute bottom-4 text-[11px] font-medium text-white/90 bg-black/60 px-3 py-1 rounded-full backdrop-blur-xs">
                  Center face within the oval guide
                </span>
              </div>
            </>
          )}

          {isInitializing && (
            <div className="absolute inset-0 bg-navy-950/70 flex items-center justify-center text-white gap-2 text-xs">
              <RefreshCw className="w-4 h-4 animate-spin text-teal-400" />
              <span>Activating camera...</span>
            </div>
          )}
        </div>

        {/* Controls Bar */}
        <div className="p-4 bg-white flex items-center justify-between border-t border-slate-100">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleFlipCamera}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            disabled={!!cameraError}
          >
            Flip Camera
          </Button>

          <Button
            variant="teal"
            size="md"
            className="rounded-full px-6 shadow-md"
            onClick={handleTakePhoto}
            disabled={isInitializing || !!cameraError}
            leftIcon={<Camera className="w-4 h-4" />}
          >
            Take Photo
          </Button>

          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
};

