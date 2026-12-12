import tempfile
import json
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1] / 'tools/writing'))
import publish as p
from catalog import excerpt_for
from unittest.mock import patch

def must_fail(func, *args):
    try:
        func(*args)
    except ValueError:
        return
    raise AssertionError("Unexpected success")

prose = "这是一段很长的正文，可以用来测试摘录能否跳过标题、代码和公式，直接展示自然段。"
assert excerpt_for("# 标题\nPart 1\n```\n"+prose+"示例\n```\n$$abc$$\n"+prose) == prose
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
    choices = dict(pin=True, excerpt="正文")
    must_fail(p.prepare, "写作/测试.md", dict(excerpt="private"))
    meta = p.prepare("写作/测试.md", choices)[0]
    must_fail(p.publish, "写作/测试.md", meta["token"])
    assert "![图](image/" in meta["body"]
    must_fail(p.publish,"写作/测试.md","expired")
    def offline(*args):
        if args[0]=="push":
            raise ValueError("offline")
        return g(*args)
    with patch.object(p,"git",offline):
        assert "offline" in p.publish("写作/测试.md",meta["token"],use_model=False,choices=choices)["message"]
    deployed = p.retry()["deployment"]
    assert deployed["name"] == meta["name"] and deployed["commit"] == g("rev-parse","HEAD")
    assert deployed["sha256"] == p.digest(meta["body"].encode()) and deployed["selected"] == "正文"
    home=json.loads(g("show","HEAD:data/home.json"))
    assert home == dict(pinned=meta["name"],excerpts={meta["name"]:"正文"})
    old = p.VAULT/"已发表"/meta["name"]
    note.rename(old)
    old.write_text("更新 #新文",encoding="utf8")
    rel = "已发表/"+old.name
    updated = p.publish(rel,p.prepare(rel)[0]["token"],use_model=False)["deployment"]
    assert updated["sha256"] != deployed["sha256"] and updated["selected"] is None
    assert json.loads(g("show","HEAD:data/home.json"))["excerpts"] == {}
    unpin = dict(pin=False)
    unpinned = p.publish(rel,p.prepare(rel,unpin)[0]["token"],use_model=False,choices=unpin)["deployment"]
    assert not unpinned["pinned"] and unpinned["sha256"] == updated["sha256"]
    assert "pinned" not in json.loads(g("show","HEAD:data/home.json"))
    assert g("rev-parse","HEAD")==g("rev-parse","origin/main")
    assert "private" not in g("show","HEAD:data/articles.json")
    assert len(json.loads(g("show","HEAD:data/articles.json"))["nodes"])==1
    assert "private" not in g("show","HEAD:data/search.json")
    assert "fullContent" not in g("show","HEAD:data/articles.json")
    must_fail(lambda: p.publish(rel, p.prepare(rel)[0]["token"], use_model=False))
    assert not g("status","--porcelain")
    print("Local publish, isolation, missing file, stale preview, offline retry and update passed")
