import { ImageOff } from "lucide-react";
import { useEffect, useState } from "react";
import { fetchProtectedMediaBlobUrl } from "@/lib/apiClient";
import { cn } from "@/lib/utils";

interface ProtectedImageProps {
  src: string | null;
  alt: string;
  emptyLabel?: string;
  className?: string;
}

/**
 * Menampilkan gambar dari endpoint media terproteksi JWT (`/api/v1/media/...`)
 * dengan pembersihan Object URL otomatis saat unmount.
 */
export default function ProtectedImage({
  src,
  alt,
  emptyLabel = "Foto tidak tersedia",
  className,
}: ProtectedImageProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">(
    src ? "loading" : "idle"
  );

  useEffect(() => {
    if (!src) {
      setObjectUrl(null);
      setStatus("idle");
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;
    setStatus("loading");

    fetchProtectedMediaBlobUrl(src)
      .then((blobUrl) => {
        if (cancelled) {
          URL.revokeObjectURL(blobUrl);
          return;
        }
        createdUrl = blobUrl;
        setObjectUrl(blobUrl);
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) {
          setObjectUrl(null);
          setStatus("error");
        }
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [src]);

  if (!src || status === "idle" || status === "error") {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted/60 p-4 text-center text-xs text-muted-foreground",
          className
        )}
      >
        <ImageOff className="h-6 w-6 opacity-60" />
        <span>{status === "error" ? "Gagal memuat foto" : emptyLabel}</span>
      </div>
    );
  }

  if (status === "loading" || !objectUrl) {
    return (
      <div
        className={cn(
          "flex items-center justify-center rounded-lg border bg-muted/50 text-xs text-muted-foreground animate-pulse",
          className
        )}
      >
        Memuat foto...
      </div>
    );
  }

  return (
    <img
      src={objectUrl}
      alt={alt}
      className={cn("rounded-lg border bg-slate-950 object-cover", className)}
    />
  );
}
