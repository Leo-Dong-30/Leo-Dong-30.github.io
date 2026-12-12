"""Versioned local copies outside the vault. Never invokes Git or a network API."""
from datetime import datetime
import hashlib
from pathlib import Path
import shutil
import tempfile


def snapshot(vault):
    store = vault.parent / "Writing-Backups"
    store.mkdir(exist_ok=True)
    if store.is_symlink() or store.resolve() != store:
        raise ValueError("备份目录不能使用链接")
    existing = sorted(d for d in store.glob("20*-*") if d.is_dir())
    previous = existing[-1] if existing else None
    files = []
    fingerprint = hashlib.sha256()
    for folder in ("写作", "已发表", "附件"):
        for src in sorted((vault / folder).rglob("*")):
            if not src.is_file() or src.resolve() != src:
                continue
            stat = src.stat()
            rel = src.relative_to(vault)
            fingerprint.update(repr((str(rel), stat.st_size, stat.st_mtime_ns)).encode())
            files.append((src, rel))
    key = fingerprint.hexdigest()
    if previous and (previous / ".snapshot").read_text() == key:
        return previous
    target = store / datetime.now().strftime("%Y%m%d-%H%M%S-%f")
    with tempfile.TemporaryDirectory(dir=store) as tmp:
        stage = Path(tmp) / "copy"
        stage.mkdir()
        for src, rel in files:
            dest = stage / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            old = previous / rel if previous else None
            if (old and old.is_file() and src.suffix.lower() != ".md"
                    and old.stat().st_mtime_ns == src.stat().st_mtime_ns
                    and old.stat().st_size == src.stat().st_size):
                try:
                    dest.hardlink_to(old)
                    continue
                except OSError:
                    pass
            shutil.copy2(src, dest)
        (stage / ".snapshot").write_text(key)
        stage.rename(target)
    return target
