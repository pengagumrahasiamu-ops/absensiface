from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path
from uuid import UUID

import cv2
import numpy as np
import onnxruntime as ort
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import FaceData, Student

DETECTOR_FILENAME = "det_500m.onnx"
RECOGNIZER_FILENAME = "w600k_mbf.onnx"

# Koordinat 5 landmark kanonik InsightFace ArcFace (112x112)
ARCFACE_DST = np.array(
    [
        [38.2946, 51.6963],
        [73.5318, 51.5014],
        [56.0252, 71.7366],
        [41.5493, 92.3655],
        [70.7299, 92.2041],
    ],
    dtype=np.float32,
)


class FaceModelNotFoundError(FileNotFoundError):
    """Dilempar ketika berkas bobot ONNX InsightFace belum tersedia di disk."""


@dataclass(frozen=True)
class DetectedFace:
    bbox: tuple[float, float, float, float]
    det_score: float
    landmarks: np.ndarray  # shape (5, 2), float32

    @property
    def area(self) -> float:
        x1, y1, x2, y2 = self.bbox
        return max(0.0, x2 - x1) * max(0.0, y2 - y1)


@dataclass(frozen=True)
class FaceEmbeddingResult:
    face: DetectedFace
    embedding: list[float]
    quality_score: Decimal


@dataclass(frozen=True)
class FaceMatchResult:
    matched: bool
    student_id: UUID | None
    student_name: str | None
    face_data_id: UUID | None
    cosine_distance: float | None
    similarity: float | None
    threshold: float


def decode_image_bytes(image_bytes: bytes) -> np.ndarray:
    """Mendekode byte gambar (JPEG/PNG/WEBP) menjadi matriks BGR OpenCV."""
    if not image_bytes:
        raise ValueError("Data gambar kosong.")
    arr = np.frombuffer(image_bytes, dtype=np.uint8)
    image_bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if image_bgr is None or image_bgr.size == 0:
        raise ValueError("Format gambar tidak valid atau korup.")
    return image_bgr


def _nms_xyxy(
    boxes: np.ndarray,
    scores: np.ndarray,
    iou_threshold: float = 0.4,
) -> list[int]:
    if boxes.shape[0] == 0:
        return []
    x1 = boxes[:, 0]
    y1 = boxes[:, 1]
    x2 = boxes[:, 2]
    y2 = boxes[:, 3]
    areas = np.maximum(0.0, x2 - x1 + 1.0) * np.maximum(0.0, y2 - y1 + 1.0)
    order = scores.argsort()[::-1]

    keep: list[int] = []
    while order.size > 0:
        idx = int(order[0])
        keep.append(idx)
        if order.size == 1:
            break
        rest = order[1:]
        xx1 = np.maximum(x1[idx], x1[rest])
        yy1 = np.maximum(y1[idx], y1[rest])
        xx2 = np.minimum(x2[idx], x2[rest])
        yy2 = np.minimum(y2[idx], y2[rest])

        inter_w = np.maximum(0.0, xx2 - xx1 + 1.0)
        inter_h = np.maximum(0.0, yy2 - yy1 + 1.0)
        inter = inter_w * inter_h
        iou = inter / np.maximum(1e-6, areas[idx] + areas[rest] - inter)
        order = rest[iou <= iou_threshold]
    return keep


class _SCRFDDetectorONNX:
    """Detektor wajah InsightFace SCRFD (`det_500m.onnx`) di atas ONNX Runtime CPU."""

    def __init__(
        self,
        model_path: Path,
        input_size: tuple[int, int] = (640, 640),
        score_threshold: float = 0.5,
        nms_threshold: float = 0.4,
    ) -> None:
        self.model_path = model_path
        self.input_size = input_size
        self.score_threshold = score_threshold
        self.nms_threshold = nms_threshold
        self._session: ort.InferenceSession | None = None
        self._input_name: str = ""
        self._output_names: list[str] = []
        self._feat_stride_fpn: tuple[int, ...] = (8, 16, 32)
        self._num_anchors: int = 2
        self._anchor_cache: dict[tuple[int, int, int], np.ndarray] = {}

    def _ensure_loaded(self) -> ort.InferenceSession:
        if self._session is not None:
            return self._session
        if not self.model_path.is_file():
            raise FaceModelNotFoundError(
                f"Model detektor InsightFace tidak ditemukan di {self.model_path}. "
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
        self._input_name = session.get_inputs()[0].name
        self._output_names = [out.name for out in session.get_outputs()]
        if len(self._output_names) in (6, 9):
            self._feat_stride_fpn = (8, 16, 32)
            self._num_anchors = 2
        elif len(self._output_names) in (10, 15):
            self._feat_stride_fpn = (8, 16, 32, 64, 128)
            self._num_anchors = 1
        self._session = session
        return session

    def _get_anchor_centers(self, height: int, width: int, stride: int) -> np.ndarray:
        key = (height, width, stride)
        cached = self._anchor_cache.get(key)
        if cached is not None:
            return cached
        grid_y, grid_x = np.mgrid[:height, :width]
        centers = np.stack((grid_x, grid_y), axis=-1).astype(np.float32)
        centers = (centers * stride).reshape((-1, 2))
        if self._num_anchors > 1:
            centers = np.stack([centers] * self._num_anchors, axis=1).reshape((-1, 2))
        self._anchor_cache[key] = centers
        return centers

    def detect(self, image_bgr: np.ndarray) -> list[DetectedFace]:
        session = self._ensure_loaded()
        img_h, img_w = image_bgr.shape[:2]
        input_w, input_h = self.input_size

        im_ratio = float(img_h) / float(img_w)
        model_ratio = float(input_h) / float(input_w)
        if im_ratio > model_ratio:
            new_h = input_h
            new_w = max(1, int(new_h / im_ratio))
        else:
            new_w = input_w
            new_h = max(1, int(new_w * im_ratio))

        det_scale = float(new_h) / float(img_h)
        resized = cv2.resize(image_bgr, (new_w, new_h))
        canvas = np.zeros((input_h, input_w, 3), dtype=np.uint8)
        canvas[:new_h, :new_w, :] = resized

        blob = cv2.dnn.blobFromImage(
            canvas,
            scalefactor=1.0 / 128.0,
            size=(input_w, input_h),
            mean=(127.5, 127.5, 127.5),
            swapRB=True,
        )
        net_outs = session.run(self._output_names, {self._input_name: blob})

        fmc = len(self._feat_stride_fpn)
        has_kps = len(net_outs) >= fmc * 3

        scores_list: list[np.ndarray] = []
        bboxes_list: list[np.ndarray] = []
        kpss_list: list[np.ndarray] = []

        for idx, stride in enumerate(self._feat_stride_fpn):
            scores = np.asarray(net_outs[idx]).reshape(-1)
            bbox_preds = np.asarray(net_outs[idx + fmc]).reshape(-1, 4) * stride
            feat_h = input_h // stride
            feat_w = input_w // stride
            anchor_centers = self._get_anchor_centers(feat_h, feat_w, stride)

            pos_inds = np.where(scores >= self.score_threshold)[0]
            if pos_inds.size == 0:
                continue

            pos_scores = scores[pos_inds]
            pos_centers = anchor_centers[pos_inds]
            pos_bbox_preds = bbox_preds[pos_inds]

            x1 = pos_centers[:, 0] - pos_bbox_preds[:, 0]
            y1 = pos_centers[:, 1] - pos_bbox_preds[:, 1]
            x2 = pos_centers[:, 0] + pos_bbox_preds[:, 2]
            y2 = pos_centers[:, 1] + pos_bbox_preds[:, 3]
            pos_bboxes = np.stack([x1, y1, x2, y2], axis=-1)

            scores_list.append(pos_scores)
            bboxes_list.append(pos_bboxes)

            if has_kps:
                kps_preds = np.asarray(net_outs[idx + fmc * 2]).reshape(-1, 10) * stride
                pos_kps_preds = kps_preds[pos_inds]
                kps_x = pos_centers[:, 0:1] + pos_kps_preds[:, 0::2]
                kps_y = pos_centers[:, 1:2] + pos_kps_preds[:, 1::2]
                pos_kps = np.stack([kps_x, kps_y], axis=-1)  # (N, 5, 2)
                kpss_list.append(pos_kps)

        if not scores_list:
            return []

        all_scores = np.concatenate(scores_list, axis=0)
        all_bboxes = np.concatenate(bboxes_list, axis=0) / det_scale
        all_kpss = (
            np.concatenate(kpss_list, axis=0) / det_scale
            if kpss_list
            else np.zeros((all_bboxes.shape[0], 5, 2), dtype=np.float32)
        )

        keep = _nms_xyxy(all_bboxes, all_scores, iou_threshold=self.nms_threshold)
        faces: list[DetectedFace] = []
        for k in keep:
            bx1, by1, bx2, by2 = all_bboxes[k]
            clipped_bbox = (
                float(np.clip(bx1, 0.0, img_w - 1.0)),
                float(np.clip(by1, 0.0, img_h - 1.0)),
                float(np.clip(bx2, 0.0, img_w - 1.0)),
                float(np.clip(by2, 0.0, img_h - 1.0)),
            )
            faces.append(
                DetectedFace(
                    bbox=clipped_bbox,
                    det_score=float(all_scores[k]),
                    landmarks=all_kpss[k].astype(np.float32),
                )
            )

        # Urutkan wajah terbesar terlebih dahulu (siswa terdekat di depan kiosk)
        faces.sort(key=lambda item: (item.area, item.det_score), reverse=True)
        return faces


class _ArcFaceRecognizerONNX:
    """Ekstraktor embedding 512-dimensi InsightFace ArcFace (`w600k_mbf.onnx`)."""

    def __init__(self, model_path: Path) -> None:
        self.model_path = model_path
        self._session: ort.InferenceSession | None = None
        self._input_name: str = ""
        self._output_name: str = ""

    def _ensure_loaded(self) -> ort.InferenceSession:
        if self._session is not None:
            return self._session
        if not self.model_path.is_file():
            raise FaceModelNotFoundError(
                f"Model rekognisi InsightFace tidak ditemukan di {self.model_path}. "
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
        self._input_name = session.get_inputs()[0].name
        self._output_name = session.get_outputs()[0].name
        self._session = session
        return session

    @staticmethod
    def align_face(image_bgr: np.ndarray, face: DetectedFace) -> np.ndarray:
        """Menyelaraskan wajah ke kanvas 112x112 menggunakan 5 titik landmark ArcFace."""
        if face.landmarks is not None and np.any(face.landmarks > 0):
            matrix, _ = cv2.estimateAffinePartial2D(
                face.landmarks.astype(np.float32),
                ARCFACE_DST,
                method=cv2.LMEDS,
            )
            if matrix is not None:
                return cv2.warpAffine(
                    image_bgr,
                    matrix,
                    (112, 112),
                    borderValue=(0, 0, 0),
                )

        x1, y1, x2, y2 = (int(v) for v in face.bbox)
        crop = image_bgr[max(0, y1) : max(1, y2), max(0, x1) : max(1, x2)]
        if crop.size == 0:
            crop = image_bgr
        return cv2.resize(crop, (112, 112))

    def extract_embedding(
        self,
        image_bgr: np.ndarray,
        face: DetectedFace,
    ) -> tuple[np.ndarray, np.ndarray]:
        """Mengembalikan tuple (embedding_512_normalized, aligned_face_112)."""
        session = self._ensure_loaded()
        aligned = self.align_face(image_bgr, face)
        blob = cv2.dnn.blobFromImage(
            aligned,
            scalefactor=1.0 / 127.5,
            size=(112, 112),
            mean=(127.5, 127.5, 127.5),
            swapRB=True,
        )
        raw_embedding = np.asarray(
            session.run([self._output_name], {self._input_name: blob})[0],
            dtype=np.float32,
        ).reshape(-1)
        if raw_embedding.shape[0] != 512:
            raise ValueError(
                f"Dimensi embedding diharapkan 512, diterima {raw_embedding.shape[0]}."
            )
        norm = float(np.linalg.norm(raw_embedding))
        if norm <= 1e-12:
            raise ValueError("Norma vektor embedding wajah nol.")
        normalized = raw_embedding / norm
        return normalized, aligned


class FaceService:
    """Layanan deteksi wajah, ekstraksi embedding 512-d InsightFace ONNX, & pencarian pgvector."""

    def __init__(
        self,
        models_dir: Path | None = None,
        model_pack: str | None = None,
        max_cosine_distance: float | None = None,
    ) -> None:
        self.model_pack = (model_pack or settings.INSIGHTFACE_MODEL_PACK).strip().lower()
        if self.model_pack not in {"buffalo_sc", "buffalo_s"}:
            raise ValueError(
                "model_pack hanya mendukung 'buffalo_sc' atau 'buffalo_s'."
            )
        base_dir = (
            (models_dir or settings.resolved_models_dir)
            / "insightface"
            / self.model_pack
        )
        self.models_dir = base_dir
        self.max_cosine_distance = (
            max_cosine_distance
            if max_cosine_distance is not None
            else settings.FACE_MATCH_MAX_COSINE_DISTANCE
        )
        self._detector = _SCRFDDetectorONNX(base_dir / DETECTOR_FILENAME)
        self._recognizer = _ArcFaceRecognizerONNX(base_dir / RECOGNIZER_FILENAME)

    def warmup(self) -> None:
        """Memuat sesi ONNX detektor & rekognisi InsightFace ke memori."""
        self._detector._ensure_loaded()
        self._recognizer._ensure_loaded()

    def detect_faces(self, image_bgr: np.ndarray) -> list[DetectedFace]:
        if image_bgr is None or image_bgr.size == 0:
            raise ValueError("Gambar input kosong atau tidak valid.")
        return self._detector.detect(image_bgr)

    def detect_primary_face(self, image_bgr: np.ndarray) -> DetectedFace | None:
        faces = self.detect_faces(image_bgr)
        return faces[0] if faces else None

    @staticmethod
    def compute_quality_score(face: DetectedFace, aligned_face: np.ndarray) -> Decimal:
        """Menghitung skor kualitas sampel wajah pada rentang 0.00 - 100.00."""
        gray = cv2.cvtColor(aligned_face, cv2.COLOR_BGR2GRAY)
        sharpness_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
        sharpness_norm = min(1.0, sharpness_var / 250.0)

        x1, y1, x2, y2 = face.bbox
        min_side = min(max(0.0, x2 - x1), max(0.0, y2 - y1))
        size_norm = min(1.0, min_side / 160.0)

        det_norm = min(1.0, max(0.0, face.det_score))
        score = (0.50 * det_norm + 0.30 * sharpness_norm + 0.20 * size_norm) * 100.0
        return Decimal(f"{min(100.0, max(0.0, score)):.2f}")

    def extract_embedding(
        self,
        image_bgr: np.ndarray,
        face: DetectedFace | None = None,
    ) -> FaceEmbeddingResult | None:
        """Mengekstrak embedding 512-dimensi + skor kualitas untuk wajah utama pada gambar."""
        target_face = face or self.detect_primary_face(image_bgr)
        if target_face is None:
            return None
        embedding_vec, aligned = self._recognizer.extract_embedding(
            image_bgr, target_face
        )
        quality = self.compute_quality_score(target_face, aligned)
        return FaceEmbeddingResult(
            face=target_face,
            embedding=embedding_vec.astype(float).tolist(),
            quality_score=quality,
        )

    def match_embedding(
        self,
        db: Session,
        embedding: list[float] | np.ndarray,
        *,
        max_cosine_distance: float | None = None,
    ) -> FaceMatchResult:
        """Mencocokkan vektor 512-d langsung di PostgreSQL pgvector (jarak kosinus).

        Hanya membandingkan baris `face_data.is_active = true` milik siswa
        dengan `students.status_aktif = true`.
        """
        threshold = (
            float(max_cosine_distance)
            if max_cosine_distance is not None
            else self.max_cosine_distance
        )
        vector_list = (
            embedding.astype(float).tolist()
            if isinstance(embedding, np.ndarray)
            else [float(v) for v in embedding]
        )
        if len(vector_list) != 512:
            raise ValueError(
                f"Panjang vektor embedding harus 512, diterima {len(vector_list)}."
            )

        distance_expr = FaceData.face_embedding.cosine_distance(vector_list).label(
            "cosine_distance"
        )
        stmt = (
            select(Student, FaceData, distance_expr)
            .join(FaceData, FaceData.student_id == Student.id)
            .where(
                Student.status_aktif.is_(True),
                FaceData.is_active.is_(True),
            )
            .order_by(distance_expr.asc())
            .limit(1)
        )
        row = db.execute(stmt).first()
        if row is None:
            return FaceMatchResult(
                matched=False,
                student_id=None,
                student_name=None,
                face_data_id=None,
                cosine_distance=None,
                similarity=None,
                threshold=threshold,
            )

        student, face_data, raw_distance = row
        distance = float(raw_distance)
        similarity = float(max(0.0, min(1.0, 1.0 - distance)))
        is_matched = distance <= threshold

        return FaceMatchResult(
            matched=is_matched,
            student_id=student.id if is_matched else None,
            student_name=student.nama if is_matched else None,
            face_data_id=face_data.id if is_matched else None,
            cosine_distance=round(distance, 6),
            similarity=round(similarity, 6),
            threshold=threshold,
        )


face_service = FaceService()
