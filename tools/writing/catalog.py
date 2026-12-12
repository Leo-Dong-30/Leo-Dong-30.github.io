"""Build the public catalog from public Markdown. No model required."""
from pathlib import Path
import json
import re
import subprocess
import sys


def serialize(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()


def articles(root):
    for path in sorted((root / "Article").glob("*.md")):
        if path.is_symlink() or not re.fullmatch(r"\d{6}.+\.md", path.name):
            raise ValueError(f"请检查文章路径 {path.name}")
        body = path.read_text(encoding="utf-8-sig")
        name = path.name
        tags = list(dict.fromkeys(re.findall(r"#([\u4e00-\u9fa5a-zA-Z0-9_-]+)", body)))
        excerpt = next((line.strip()[:100] + "..." for line in body.splitlines()
                        if line.strip() and not line.strip().startswith("#")), "")
        yield dict(file=name, title=name[6:-3], date=f"20{name[:2]}-{name[2:4]}-{name[4:6]}",
                   tags=tags or ["未分类"], excerpt=excerpt, fullContent=body,
                   char_count=len(re.sub(r"\s", "", body)))


def rank(nodes, vectors):
    links = []
    for i, node in enumerate(nodes):
        scores = []
        for j, other in enumerate(nodes):
            if i == j:
                continue
            a, b = node["file"], other["file"]
            score = sum(x*y for x, y in zip(vectors[a], vectors[b]))
            if i < j and score > 0.6:
                links.append(dict(source=a, target=b, weight=round(score, 3)))
            scores.append(dict(file=b, weight=round(score, 3)))
        scores.sort(key=lambda r: -r["weight"])
        node["recommendations"] = scores[:4] + scores[4:][-2:]
    return links


def build(root, semantic=True):
    nodes = sorted(articles(root), key=lambda n: n["date"], reverse=True)
    data = root / "data"
    search = {n["file"]: n["fullContent"] for n in nodes}
    warning = ""
    try:
        if not semantic:
            raise RuntimeError("未启用模型")
        result = subprocess.run(
            [sys.executable, "-I", Path(__file__).with_name("semantic.py"), root / ".cache"],
            input=json.dumps(nodes).encode(), capture_output=True, timeout=60, check=True)
        links = rank(nodes, json.loads(result.stdout))
    except (OSError, RuntimeError, subprocess.SubprocessError, ValueError, KeyError, TypeError):
        warning = "语义推荐暂未更新，已保留旧关联。"
        old = json.loads((data / "articles.json").read_text(encoding="utf8"))
        previous = {n["file"]: n.get("recommendations", []) for n in old["nodes"]}
        for node in nodes:
            node["recommendations"] = [dict(file=r["file"], weight=r["weight"])
                                       for r in previous.get(node["file"], []) if r["file"] in search]
        links = [link for link in old.get("links", [])
                 if link["source"] in search and link["target"] in search]
    for node in nodes:
        del node["fullContent"]
    return {data / "articles.json": serialize(dict(nodes=nodes, links=links)),
            data / "search.json": serialize(search)}, warning


if __name__ == "__main__":
    outputs, warning = build(Path(__file__).resolve().parents[2])
    for dest, content in outputs.items():
        dest.write_bytes(content)
    print(warning or "索引与推荐已更新")
