"""Local publisher. Only a confirmed snapshot may enter the public repository."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from datetime import datetime
from urllib.parse import unquote

sys.path.insert(0, str(Path(__file__).resolve().parent))
from catalog import build
from backup import snapshot

BLOG = Path(r"D:\Blog")
VAULT = Path.home() / "Writing"


def check(ok, message):
    if not ok:
        raise ValueError(message)


def git(*args):
    result = subprocess.run([r"D:\Git\cmd\git.exe", *args], cwd=BLOG, capture_output=True,
                            timeout=60, env={**os.environ, "GIT_TERMINAL_PROMPT": "0"})
    check(not result.returncode, result.stderr.decode("utf8", "replace")[-600:])
    return result.stdout.decode("utf8").strip()


def digest(content):
    return hashlib.sha256(content).hexdigest()


def prepare(relative):
    note = VAULT / relative
    fresh = note.parent == VAULT / "写作"
    check((fresh or note.parent == VAULT / "已发表") and note.suffix == ".md"
          and note.resolve() == note, "请选择写作或已发表目录中的 Markdown 文件")
    name = datetime.now().strftime("%y%m%d") + note.name if fresh else note.name
    check(re.fullmatch(r"\d{6}.+\.md", name) and not re.search(r"[#%&\[\]]", name),
          "请检查标题，旧文需保留日期前缀")
    title = name[6:-3]
    check(not re.fullmatch(r"(未命名|Untitled)( \d+)?", title), "请先为文章命名")
    dest = BLOG / "Article" / name
    check(dest.is_file() != fresh, "同名文章已存在，或原文已改名。请核对文件名")
    if fresh:
        check(not (VAULT / "已发表" / name).exists(), "归档目录已有同名文件")
    text = note.read_text(encoding="utf-8-sig")
    check(text.strip() and not text.startswith("---\n") and "%%" not in text,
          "请检查空稿、私密注释或文首属性，移除后再发表")
    images = {}
    refs = []

    def image(match):
        raw = match[1] or match[4]
        alt = (match[2] or "") if match[1] else match[3]
        if raw.startswith(("https://", "http://")):
            return match[0]
        path = unquote(raw.strip("<>"))
        source = (note.parent / path).resolve()
        if not source.is_file():
            source = (VAULT / path).resolve()
        legacy = VAULT / "已发表" / "image"
        check(source.is_file() and (source.is_relative_to(VAULT / "附件")
              or source.is_relative_to(legacy)) and source.suffix.lower() in
              {".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif"},
              f"图片缺失或不在附件目录中：{raw}")
        data = source.read_bytes()
        key = digest(data)
        target = "image/" + key[:24] + source.suffix.lower()
        if source.is_relative_to(legacy):
            old = source.relative_to(legacy.parent).as_posix()
            original = BLOG / "Article" / old
            if original.is_file() and digest(original.read_bytes()) == key:
                target = old
        refs.append((source.relative_to(VAULT).as_posix(), key))
        images[target] = data
        return f"![{alt}](%s)" % target

    pattern = r"!\[\[([^|\]\n]+)(?:\|([^\]\n]*))?\]\]|!\[(?P<alt>[^\]\n]*)\]\((<[^>\n]+>|[^)\n]+)\)"
    body = re.sub(pattern, image, text)
    check("![[" not in body, "存在未解析的嵌入内容，请检查")
    token = digest(json.dumps([name, body, refs]).encode())
    return dict(name=name, title=title, token=token, fresh=fresh, body=body,
                images=[x[0] for x in refs], count=len(re.sub(r"\s", "", body))), images


def retry():
    pending = VAULT / ".pending-blog"
    check(pending.exists(), "没有待推送的文章")
    commit, remote = pending.read_text().splitlines()
    check(git("rev-parse", "HEAD") == commit and
          digest(git("remote", "get-url", "--push", "origin").encode()) == remote,
          "仓库或远程地址已更改，请检查后再推送")
    git("push", "origin", commit + ":refs/heads/main")
    pending.unlink()
    return dict(message="已推送到 GitHub，网站部署可能需要一点时间")


def publish(relative, token, *, use_model=True):
    pending = VAULT / ".pending-blog"
    check(not pending.exists(), "请先运行「重试推送」")
    meta, images = prepare(relative)
    check(token == meta["token"], "预览后内容已变化，请重新确认")
    check(git("branch", "--show-current") == "main" and
          git("rev-parse", "HEAD") == git("rev-parse", "origin/main"),
          "请先同步 main 分支，避免推送其他提交")
    check(not git("status", "--porcelain", "--ignored", "--", "Article", "data/articles.json", "data/search.json")
          and not git("diff", "--cached", "--name-only"), "博客有未完成的修改，请先检查")
    remote = digest(git("remote", "get-url", "--push", "origin").encode())
    dest = BLOG / "Article" / meta["name"]
    saved = {}
    def write(path, content):
        check(path.resolve() == path, "目标路径异常")
        saved[path] = path.read_bytes() if path.exists() else None
        path.write_bytes(content)
    try:
        for key, content in images.items():
            path = BLOG / "Article" / key
            if path.exists():
                check(path.read_bytes() == content, "图片冲突")
            else:
                write(path, content)
        write(dest, meta["body"].encode())
        outputs, warning = build(BLOG, semantic=use_model)
        for path, content in outputs.items():
            write(path, content)
        paths = [p.relative_to(BLOG).as_posix() for p in saved]
        git("--literal-pathspecs", "add", "--", *paths)
        check(git("diff", "--cached", "--name-only"), "文章内容没有变化，无需重复推送")
        git("--literal-pathspecs", "commit", "--only", "-m", "发表 " + meta["title"], "--", *paths)
    except Exception:
        for path, old in saved.items():
            if old is None:
                path.unlink(missing_ok=True)
            else:
                path.write_bytes(old)
        if saved:
            git("--literal-pathspecs", "restore", "--staged", "--",
                *(p.relative_to(BLOG).as_posix() for p in saved))
        raise
    pending.write_text(git("rev-parse", "HEAD") + "\n" + remote)
    try:
        result = retry()
        if warning:
            result["message"] += "\n" + warning
        return result
    except Exception as exc:
        return dict(message="已在本地提交，尚未确认推送。联网后运行「重试推送」。\n" + str(exc))


if __name__ == "__main__":
    try:
        action, *args = sys.argv[1:]
        if action == "backup":
            result = dict(message=str(snapshot(VAULT)))
        elif action == "preview":
            result = prepare(*args)[0]
            try:
                snapshot(VAULT)
            except OSError:
                result["backupWarning"] = "此次备份未完成，请检查磁盘空间与权限。"
        elif action == "publish":
            result = publish(*args)
        elif action == "retry":
            result = retry()
        else:
            raise ValueError("未知操作")
    except Exception as error:
        result = dict(error=str(error))
    print(json.dumps(result))
