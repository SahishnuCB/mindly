"""Install the pinned English Tesseract data during setup, never during extraction."""

import hashlib
from pathlib import Path
import sys
from tempfile import NamedTemporaryFile
from urllib.request import urlopen

URL = "https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/4.1.0/eng.traineddata"
SHA256 = "7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2"
TARGET = Path(sys.prefix) / "share" / "tessdata" / "eng.traineddata"


def install():
    if sys.prefix == sys.base_prefix:
        raise SystemExit("Run with the worker virtual environment's Python.")
    if TARGET.is_file() and hashlib.sha256(TARGET.read_bytes()).hexdigest() == SHA256:
        return
    with urlopen(URL, timeout=60) as response:
        model = response.read(8 * 1024 * 1024)
    if hashlib.sha256(model).hexdigest() != SHA256:
        raise SystemExit("English language data checksum mismatch.")
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=TARGET.parent, delete=False) as stream:
        stream.write(model)
    Path(stream.name).replace(TARGET)


if __name__ == "__main__":
    install()
    print("English OCR data verified.")
