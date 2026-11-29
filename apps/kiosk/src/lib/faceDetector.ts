import { FaceDetector, FilesetResolver } from "@mediapipe/tasks-vision";

export interface LocalFaceBox {
  originX: number;
  originY: number;
  width: number;
  height: number;
  score: number;
}

/**
 * Detektor wajah ringan sisi browser berbasis berkas lokal `public/models/`.
 * HANYA dipakai sebagai pemicu (trigger) saat wajah stabil ~0.5 detik sebelum
 * mengirim frame tunggal via HTTP POST ke backend. Tidak pernah melakukan
 * pengenalan identitas di browser.
 */
export class LocalFaceTriggerDetector {
  private detector: FaceDetector | null = null;
  private initializing: Promise<void> | null = null;

  private getModelsBaseUrl(): string {
    const base = import.meta.env.BASE_URL || "/";
    return `${base.replace(/\/+$/, "")}/models`;
  }

  async init(): Promise<void> {
    if (this.detector) {
      return;
    }
    if (this.initializing) {
      return this.initializing;
    }

    this.initializing = (async () => {
      const modelsBase = this.getModelsBaseUrl();
      const vision = await FilesetResolver.forVisionTasks(`${modelsBase}/wasm`);
      const modelAssetPath = `${modelsBase}/blaze_face_short_range.tflite`;

      try {
        this.detector = await FaceDetector.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath,
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          minDetectionConfidence: 0.6,
        });
      } catch {
        this.detector = await FaceDetector.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath,
            delegate: "CPU",
          },
          runningMode: "VIDEO",
          minDetectionConfidence: 0.6,
        });
      }
    })();

    try {
      await this.initializing;
    } catch (error) {
      this.initializing = null;
      throw error;
    }
  }

  detectPrimaryFace(
    video: HTMLVideoElement,
    timestampMs: number
  ): LocalFaceBox | null {
    if (!this.detector || video.readyState < 2 || video.videoWidth === 0) {
      return null;
    }

    const result = this.detector.detectForVideo(video, timestampMs);
    if (!result.detections.length) {
      return null;
    }

    let best: LocalFaceBox | null = null;
    let bestArea = 0;

    for (const det of result.detections) {
      const box = det.boundingBox;
      if (!box) {
        continue;
      }
      const area = box.width * box.height;
      const score = det.categories[0]?.score ?? 0;
      if (area > bestArea) {
        bestArea = area;
        best = {
          originX: box.originX,
          originY: box.originY,
          width: box.width,
          height: box.height,
          score,
        };
      }
    }

    return best;
  }

  close(): void {
    if (this.detector) {
      this.detector.close();
      this.detector = null;
    }
    this.initializing = null;
  }
}
