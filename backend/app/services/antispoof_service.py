from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import Setting

DEFAULT_SPOOFING_THRESHOLD = 0.35
MINIFASNET_V2_FILENAME = "2.7_80x80_MiniFASNetV2.onnx"
MINIFASNET_V1SE_FILENAME = "4_0_0_80x80_MiniFASNetV1SE.onnx"


class AntiSpoofModelNotFoundError(FileNotFoundError):
    """Dilempar ketika berkas bobot ONNX MiniFASNet belum tersedia di disk."""


@dataclass(frozen=True)
class AntiSpoofResult:
    """Hasil evaluasi passive anti-spoofing ensemble MiniFASNet (V2 + V1SE)."""

    spoofing_score: float
    real_score: float
    threshold: float
    is_spoof: bool
    v2_spoofing_score: float
    v1se_spoofing_score: float

    @property
    def spoofing_score_decimal(self) -> Decimal:
        return Decimal(f"{self.spoofing_score:.4f}")


class _MiniFASNetModel:
    """Wrapper sesi ONNX Runtime CPU untuk satu model MiniFASNet dengan faktor skala crop."""

    def __init__(self, model_path: Path, scale: float) -> None:
        self.model_path = model_path
        self.scale = scale
        self._session: ort.InferenceSession | None = None
        self._input_name: str = ""
        self._output_name: str = ""
        self._input_hw: tuple[int, int] = (80, 80)

    def _ensure_loaded(self) -> ort.InferenceSession:
        if self._session is not None:
            return self._session
        if not self.model_path.is_file():
            raise AntiSpoofModelNotFoundError(
                f"Model MiniFASNet ONNX tidak ditemukan di {self.model_path}. "
                "Jalankan `python scripts/download_models.py` di folder backend/."
            )
        sess_options = ort.SessionOptions()
        sess_options.graph_optimization_level = (
            ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        )
        session = ort.InferenceSession(
            str(self.model_path),
            sess_options=sess_options,
            providers=["CPUExecutionProvider"],
        )
        input_cfg = session.get_inputs()[0]
        output_cfg = session.get_outputs()[0]
        self._input_name = input_cfg.name
        self._output_name = output_cfg.name
        shape = input_cfg.shape
        if len(shape) >= 4 and isinstance(shape[2], int) and isinstance(shape[3], int):
            self._input_hw = (shape[2], shape[3])
        self._session = session
        return session

    def _crop_multiscale(
        self,
        image_bgr: np.ndarray,
        bbox_xyxy: tuple[float, float, float, float],
    ) -> np.ndarray:
        src_h, src_w = image_bgr.shape[:2]
        x1_raw, y1_raw, x2_raw, y2_raw = bbox_xyxy
        box_w = max(1.0, float(x2_raw - x1_raw))
        box_h = max(1.0, float(y2_raw - y1_raw))

        scale = min((src_h - 1) / box_h, (src_w - 1) / box_w, self.scale)
        new_w = box_w * scale
        new_h = box_h * scale

        center_x = x1_raw + box_w / 2.0
        center_y = y1_raw + box_h / 2.0

        left = max(0, int(center_x - new_w / 2.0))
        top = max(0, int(center_y - new_h / 2.0))
        right = min(src_w - 1, int(center_x + new_w / 2.0))
        bottom = min(src_h - 1, int(center_y + new_h / 2.0))

        cropped = image_bgr[top : bottom + 1, left : right + 1]
        if cropped.size == 0:
            cropped = image_bgr
        target_h, target_w = self._input_hw
        return cv2.resize(cropped, (target_w, target_h))

    @staticmethod
    def _softmax(logits: np.ndarray) -> np.ndarray:
        shifted = logits - np.max(logits, axis=1, keepdims=True)
        exp_vals = np.exp(shifted)
        return exp_vals / np.sum(exp_vals, axis=1, keepdims=True)

    def predict_probs(
        self,
        image_bgr: np.ndarray,
        bbox_xyxy: tuple[float, float, float, float],
    ) -> np.ndarray:
        """Menjalankan inferensi MiniFASNet dan mengembalikan vektor probabilitas softmax 3-kelas.

        Konvensi bobot Minivision Silent-Face-Anti-Spoofing:
        - Input: BGR float32 rentang [0, 255] NCHW (1, 3, 80, 80).
        - Output kelas 1 = Real (wajah asli), kelas 0 & 2 = Spoof (foto cetak / layar).
        """
        session = self._ensure_loaded()
        crop = self._crop_multiscale(image_bgr, bbox_xyxy)
        tensor = crop.astype(np.float32).transpose(2, 0, 1)[np.newaxis, ...]
        outputs = session.run([self._output_name], {self._input_name: tensor})
        probs = self._softmax(np.asarray(outputs[0], dtype=np.float32))
        return probs[0]


class AntiSpoofService:
    """Layanan passive anti-spoofing berbasis ensemble MiniFASNet ONNX (V2 + V1SE).

    WAJIB dijalankan sebelum pencocokan wajah InsightFace sesuai AGENTS.md §4B.
    """

    def __init__(self, models_dir: Path | None = None) -> None:
        base_dir = (models_dir or settings.resolved_models_dir) / "minifasnet"
        self.models_dir = base_dir
        self._model_v2 = _MiniFASNetModel(
            model_path=base_dir / MINIFASNET_V2_FILENAME,
            scale=2.7,
        )
        self._model_v1se = _MiniFASNetModel(
            model_path=base_dir / MINIFASNET_V1SE_FILENAME,
            scale=4.0,
        )

    def warmup(self) -> None:
        """Memuat kedua sesi ONNX MiniFASNet (V2 & V1SE) ke memori."""
        self._model_v2._ensure_loaded()
        self._model_v1se._ensure_loaded()

    @staticmethod
    def get_threshold(db: Session | None = None) -> float:
        """Membaca nilai `spoofing_threshold` dari tabel `settings`."""
        if db is None:
            return DEFAULT_SPOOFING_THRESHOLD
        raw_value = db.scalar(
            select(Setting.value).where(Setting.key == "spoofing_threshold")
        )
        if raw_value is None:
            return DEFAULT_SPOOFING_THRESHOLD
        try:
            parsed = float(raw_value)
        except ValueError:
            return DEFAULT_SPOOFING_THRESHOLD
        return max(0.0, min(1.0, parsed))

    def evaluate(
        self,
        image_bgr: np.ndarray,
        bbox_xyxy: tuple[float, float, float, float],
        *,
        db: Session | None = None,
        threshold: float | None = None,
    ) -> AntiSpoofResult:
        """Mengevaluasi keaslian wajah memakai ensemble MiniFASNet V2 (2.7x) + V1SE (4.0x).

        `spoofing_score` berada pada rentang [0.0, 1.0] (probabilitas non-real = 1 - P(real)).
        Wajah dinyatakan indikasi spoofing bila `spoofing_score >= threshold`.
        """
        if image_bgr is None or image_bgr.size == 0:
            raise ValueError("Gambar input kosong atau tidak valid.")

        active_threshold = (
            float(threshold) if threshold is not None else self.get_threshold(db)
        )

        probs_v2 = self._model_v2.predict_probs(image_bgr, bbox_xyxy)
        probs_v1se = self._model_v1se.predict_probs(image_bgr, bbox_xyxy)

        avg_probs = (probs_v2 + probs_v1se) / 2.0
        real_score = float(np.clip(avg_probs[1], 0.0, 1.0))
        spoofing_score = float(np.clip(1.0 - real_score, 0.0, 1.0))
        v2_spoof = float(np.clip(1.0 - float(probs_v2[1]), 0.0, 1.0))
        v1se_spoof = float(np.clip(1.0 - float(probs_v1se[1]), 0.0, 1.0))

        return AntiSpoofResult(
            spoofing_score=round(spoofing_score, 4),
            real_score=round(real_score, 4),
            threshold=active_threshold,
            is_spoof=spoofing_score >= active_threshold,
            v2_spoofing_score=round(v2_spoof, 4),
            v1se_spoofing_score=round(v1se_spoof, 4),
        )


antispoof_service = AntiSpoofService()
