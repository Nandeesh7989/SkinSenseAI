"use client";

import React, { useState } from "react";
import {
  History,
  Trash2,
  Calendar,
  Gauge,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  ChevronRight,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { SkinImageRecord } from "@/types/image";

interface ImageHistoryListProps {
  images: SkinImageRecord[];
  onDeleteImage: (id: string) => Promise<void>;
  onSelectImage?: (record: SkinImageRecord) => void;
  isLoading?: boolean;
}

export const ImageHistoryList: React.FC<ImageHistoryListProps> = ({
  images,
  onDeleteImage,
  onSelectImage,
  isLoading = false,
}) => {
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm("Are you sure you want to delete this scan from your history?")) {
      return;
    }
    setDeletingId(id);
    try {
      await onDeleteImage(id);
    } finally {
      setDeletingId(null);
    }
  };

  const formatDate = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } catch {
      return "Recent";
    }
  };

  return (
    <div className="space-y-4 pt-4 border-t border-slate-200/90">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <History className="w-5 h-5 text-teal-600" />
          <h3 className="text-base font-bold text-navy-900">
            Previous Analysis Images
          </h3>
        </div>
        <span className="text-xs text-slate-400 font-medium">
          {images.length} {images.length === 1 ? "Scan Saved" : "Scans Saved"}
        </span>
      </div>

      {isLoading ? (
        <div className="p-8 text-center text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">
          Loading scan records...
        </div>
      ) : images.length === 0 ? (
        <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 text-xs text-slate-500 space-y-1">
          <p className="font-semibold text-slate-700">No previous images uploaded</p>
          <p className="text-slate-400">
            Uploaded and preprocessed skin scans will appear here with quality scores.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {images.map((img) => (
            <Card
              key={img.id}
              className="p-4 bg-white hover:shadow-card transition-all flex flex-col justify-between space-y-3 cursor-pointer group"
              onClick={() => onSelectImage && onSelectImage(img)}
            >
              <div className="space-y-3">
                {/* Thumbnail & Badges */}
                <div className="relative aspect-video rounded-xl bg-slate-900 overflow-hidden border border-slate-100">
                  <img
                    src={img.processedImageUrl || img.originalImageUrl}
                    alt={img.fileName}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute top-2 left-2">
                    <span className="px-2 py-0.5 rounded-md bg-navy-950/80 text-white text-[10px] font-bold backdrop-blur-xs flex items-center gap-1">
                      <Gauge className="w-3 h-3 text-teal-400" />
                      <span>Score: {img.qualityScore}</span>
                    </span>
                  </div>
                  <div className="absolute top-2 right-2">
                    <button
                      onClick={(e) => handleDelete(img.id, e)}
                      disabled={deletingId === img.id}
                      title="Delete Image"
                      className="p-1.5 rounded-lg bg-navy-950/80 text-slate-300 hover:text-rose-400 hover:bg-rose-950/90 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Details */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-navy-900 truncate max-w-[180px]">
                      {img.fileName}
                    </span>
                    <span className="text-[11px] text-slate-400 flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-slate-400" />
                      <span>{formatDate(img.createdAt)}</span>
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                    <span>Status:</span>
                    <span className="font-semibold text-teal-700 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-teal-600" />
                      <span>Ready for Analysis</span>
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>Quality Index:</span>
                    <span className="font-bold text-navy-900">{img.qualityScore} / 100</span>
                  </div>
                </div>
              </div>

              {/* Card Footer */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-teal-600 font-semibold group-hover:text-teal-700">
                <span>View Preprocessed Scan</span>
                <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

