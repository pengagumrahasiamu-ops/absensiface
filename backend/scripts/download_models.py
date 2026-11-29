"""Utilitas pengunduh & verifikasi bobot ONNX untuk MiniFASNet (V2 + V1SE) dan InsightFace.

Penggunaan dari direktori `backend/`:
    python scripts/download_models.py
    python scripts/download_models.py --pack buffalo_s
    python scripts/download_models.py --verify-only
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass
from pathlib import Path
import sys
import tempfile
import zipfile

import httpx
import onnxruntime as ort

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import settings
from app.services.antispoof_service import (
    MINIFASNET_V1SE_FILENAME,
    MINIFASNET_V2_FILENAME,
)
from app.services.face_service import DETECTOR_FILENAME, RECOGNIZER_FILENAME


@dataclass(frozen=True)
class ModelDownloadSpec:
    name: str
    url: str
    relative_target: Path


MINIFASNET_SPECS: tuple[ModelDownloadSpec, ...] = (
    ModelDownloadSpec(
        name="MiniFASNetV2 (scale 2.7x)",
        url="https://github.com/yakhyo/face-anti-spoofing/releases/download/weights/MiniFASNetV2.onnx",
        relative_target=Path("minifasnet") / MINIFASNET_V2_FILENAME,
    ),
    ModelDownloadSpec(
        name="MiniFASNetV1SE (scale 4.0x)",
        url="https://github.com/yakhyo/face-anti-spoofing/releases/download/weights/MiniFASNetV1SE.onnx",
        relative_target=Path("minifasnet") / MINIFASNET_V1SE_FILENAME,
    ),
)

INSIGHTFACE_PACK_URLS: dict[str, str] = {
    "buffalo_sc": "https://github.com/deepinsight/insightface/releases/download/v0.7/buffalo_sc.zip",
    "buffalo_s": "https://github.com/deepinsight/insightface/releases/download/v0.7/buffalo_s.zip",
}

REQUIRED_INSIGHTFACE_FILES: tuple[str, ...] = (
    DETECTOR_FILENAME,
    RECOGNIZER_FILENAME,
)


def _download_file(url: str, destination: Path) -> None:
    destination.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = destination.with_suffix(destination.suffix + ".part")
    print(f"Mengunduh {url} -> {destination} ...")
    with httpx.stream("GET", url, follow_redirects=True, timeout=180.0) as response:
        response.raise_for_status()
        total = int(response.headers.get("content-length", "0"))
        downloaded = 0
        with tmp_path.open("wb") as file_obj:
            for chunk in response.iter_bytes(chunk_size=1024 * 256):
                if chunk:
                    file_obj.write(chunk)
                    downloaded += len(chunk)
    tmp_path.replace(destination)
    size_mb = downloaded / (1024 * 1024)
    if total > 0:
        print(f"  Selesai ({size_mb:.2f} MB)")
    else:
        print(f"  Selesai ({size_mb:.2f} MB)")


def _download_and_extract_insightface_pack(
    pack: str,
    models_dir: Path,
    force: bool = False,
) -> None:
    pack_dir = models_dir / "insightface" / pack
    pack_dir.mkdir(parents=True, exist_ok=True)

    required_targets = [pack_dir / name for name in REQUIRED_INSIGHTFACE_FILES]
    if not force and all(
        target.is_file() and target.stat().st_size > 0 for target in required_targets
    ):
        print(f"[SKIP] InsightFace pack `{pack}` sudah tersedia di {pack_dir}")
        return

    url = INSIGHTFACE_PACK_URLS[pack]
    with tempfile.TemporaryDirectory() as tmp_dir:
        zip_path = Path(tmp_dir) / f"{pack}.zip"
        _download_file(url, zip_path)

        with zipfile.ZipFile(zip_path, "r") as zf:
            extracted_count = 0
            for member in zf.infolist():
                if member.is_dir():
                    continue
                member_name = Path(member.filename).name
                if not member_name.endswith(".onnx"):
                    continue
                target_path = (pack_dir / member_name).resolve()
                if not target_path.is_relative_to(pack_dir.resolve()):
                    raise ValueError(f"Entri ZIP tidak aman: {member.filename}")
                with zf.open(member, "r") as src, target_path.open("wb") as dst:
                    dst.write(src.read())
                extracted_count += 1
            print(f"  Diekstrak {extracted_count} berkas .onnx ke {pack_dir}")


def _verify_onnx_file(model_path: Path) -> None:
    if not model_path.is_file() or model_path.stat().st_size == 0:
        raise FileNotFoundError(f"Berkas model ONNX tidak ditemukan/kosong: {model_path}")
    session = ort.InferenceSession(
        str(model_path),
        providers=["CPUExecutionProvider"],
    )
    inputs = [(inp.name, inp.shape) for inp in session.get_inputs()]
    outputs = [(out.name, out.shape) for out in session.get_outputs()]
    size_mb = model_path.stat().st_size / (1024 * 1024)
    print(
        f"[OK] {model_path.name} ({size_mb:.2f} MB) | "
        f"inputs={inputs} | outputs={len(outputs)}"
    )


def verify_all_models(models_dir: Path, pack: str) -> None:
    print(f"\nMemverifikasi sesi ONNX Runtime CPU di {models_dir} (pack={pack})...")
    for spec in MINIFASNET_SPECS:
        _verify_onnx_file(models_dir / spec.relative_target)
    for filename in REQUIRED_INSIGHTFACE_FILES:
        _verify_onnx_file(models_dir / "insightface" / pack / filename)
    print("Seluruh model MiniFASNet (V2 + V1SE) dan InsightFace berhasil dimuat di ONNX Runtime CPU.")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Unduh & verifikasi bobot ONNX MiniFASNet (V2+V1SE) dan InsightFace."
    )
    parser.add_argument(
        "--pack",
        choices=("buffalo_sc", "buffalo_s"),
        default=settings.INSIGHTFACE_MODEL_PACK,
        help="Paket model InsightFace ONNX (default: nilai INSIGHTFACE_MODEL_PACK di .env / buffalo_sc).",
    )
    parser.add_argument(
        "--models-dir",
        type=Path,
        default=settings.resolved_models_dir,
        help="Direktori tujuan penyimpanan model ONNX (default: backend/models).",
    )
    parser.add_argument(
        "--verify-only",
        action="store_true",
        help="Hanya memverifikasi berkas model yang sudah ada tanpa mengunduh.",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Unduh ulang seluruh bobot model meskipun berkas sudah tersedia.",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    models_dir: Path = args.models_dir.resolve()
    pack: str = args.pack

    if not args.verify_only:
        for spec in MINIFASNET_SPECS:
            target = models_dir / spec.relative_target
            if not args.force and target.is_file() and target.stat().st_size > 0:
                print(f"[SKIP] {spec.name} sudah tersedia di {target}")
            else:
                _download_file(spec.url, target)

        _download_and_extract_insightface_pack(pack, models_dir, force=args.force)

    verify_all_models(models_dir, pack)


if __name__ == "__main__":
    main()
