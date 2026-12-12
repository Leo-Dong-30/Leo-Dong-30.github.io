from pathlib import Path
import json
import shutil
import hashlib
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from backup import snapshot

root = Path(__file__).resolve().parent
vault = Path.home() / "Writing"
article = root.parents[1] / "Article"
config = vault / ".obsidian"
plugin = config / "plugins" / "chuanxing"
update = sys.argv[1:] == ["--update"]
if update:
    if not (plugin / "manifest.json").is_file() or (vault / ".pending-blog").exists():
        raise SystemExit("请先确认已安装插件且没有待推送文章")
    print("本地备份", snapshot(vault))
else:
    vault.mkdir(exist_ok=True)
    if any(vault.iterdir()):
        raise SystemExit("非空仓库请用 --update")
    (vault / "写作").mkdir()
    (vault / "附件").mkdir()
    archive = vault / "已发表"
    archive.mkdir()
    files = [*article.glob("*.md"), *[p for p in (article/"image").rglob("*") if p.is_file()]]
    for source in files:
        dest = archive / source.relative_to(article)
        dest.parent.mkdir(exist_ok=True, parents=True)
        shutil.copy2(source, dest)
        assert hashlib.sha256(source.read_bytes()).digest() == hashlib.sha256(dest.read_bytes()).digest()

plugin.mkdir(parents=True, exist_ok=True)
(config / "snippets").mkdir(exist_ok=True)

def save(name, value):
    (config / (name+".json")).write_text(json.dumps(value,ensure_ascii=False,indent=2),encoding="utf8")

if not update:
    save("app",dict(newFileLocation="folder",newFileFolderPath="写作",
        attachmentFolderPath="附件",useMarkdownLinks=True,newLinkFormat="relative",
        alwaysUpdateLinks=True,livePreview=True,readableLineLength=True))
    save("appearance",dict(enabledCssSnippets=["studio"],baseFontSize=18,theme="system"))
    save("community-plugins",["chuanxing"])
    save("hotkeys",{"chuanxing:publish":[dict(modifiers=["Mod","Alt"],key="P")]})

# Runtime files are release copies. Never load arbitrary code from a Git pull.
for name in ["backup.py", "semantic.py", "catalog.py", "publish.py", "main.js", "studio.css"]:
    dest = config / "snippets" / name if name == "studio.css" else plugin / name
    tmp = dest.with_suffix(dest.suffix + ".tmp")
    shutil.copyfile(root / name, tmp)
    tmp.replace(dest)
    assert dest.read_bytes() == (root / name).read_bytes()
save("plugins/chuanxing/manifest",dict(id="chuanxing",name="穿行",version="1.1.0",
    minAppVersion="1.5.0",description="本地备份、确认发表与重试推送。",author="穿行",isDesktopOnly=True))
print("穿行 1.1.0", vault)
