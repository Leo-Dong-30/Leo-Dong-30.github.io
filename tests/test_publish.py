import tempfile
import json
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1] / 'tools/writing'))
import publish as p
from unittest.mock import patch

def must_fail(func, *args):
    try:
        func(*args)
    except ValueError:
        return
    raise AssertionError("Unexpected success")

with tempfile.TemporaryDirectory() as temp:
    root = Path(temp)
    p.BLOG = root / "repo"
    p.VAULT = root / "vault"
    for folder in (p.BLOG/"Article/image",p.BLOG/"data",p.VAULT/"写作",p.VAULT/"已发表",p.VAULT/"附件"):
        folder.mkdir(parents=True)
    (p.BLOG/"data/articles.json").write_text('{"nodes":[],"links":[]}')
    g = p.git
    g("init","-b","main")
    g("config","user.email","test@example.invalid")
    g("config","user.name","test")
    g("init","--bare",str(root/"remote"))
    g("remote","add","origin",str(root/"remote"))
    g("add","data")
    g("commit","-m","init")
    g("push","origin","main")
    note = p.VAULT/"写作/测试.md"
    (note.parent/"秘密.md").write_text("private")
    note.write_text("正文\n![图](../附件/a%20b.png)",encoding="utf8")
    must_fail(p.prepare,"写作/测试.md")
    (p.VAULT/"附件/a b.png").write_bytes(b"image")
    first = p.snapshot(p.VAULT)
    assert p.snapshot(p.VAULT) == first
    (note.parent/"秘密.md").write_text("private2")
    second = p.snapshot(p.VAULT)
    assert first != second and (first/"写作/秘密.md").read_text() == "private"
    meta = p.prepare("写作/测试.md")[0]
    assert "![图](image/" in meta["body"]
    must_fail(p.publish,"写作/测试.md","expired")
    def offline(*args):
        if args[0]=="push":
            raise ValueError("offline")
        return g(*args)
    with patch.object(p,"git",offline):
        assert "offline" in p.publish("写作/测试.md",meta["token"],use_model=False)["message"]
    p.retry()
    old = p.VAULT/"已发表"/meta["name"]
    note.rename(old)
    old.write_text("更新 #新文",encoding="utf8")
    rel = "已发表/"+old.name
    p.publish(rel,p.prepare(rel)[0]["token"],use_model=False)
    assert g("rev-parse","HEAD")==g("rev-parse","origin/main")
    assert "private" not in g("show","HEAD:data/articles.json")
    assert len(json.loads(g("show","HEAD:data/articles.json"))["nodes"])==1
    assert "private" not in g("show","HEAD:data/search.json")
    assert "fullContent" not in g("show","HEAD:data/articles.json")
    must_fail(lambda: p.publish(rel, p.prepare(rel)[0]["token"], use_model=False))
    assert not g("status","--porcelain")
    print("Local publish, isolation, missing file, stale preview, offline retry and update passed")
