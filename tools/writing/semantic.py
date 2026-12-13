"""Optional offline MiniLM worker. Only reads published text from stdin."""
import hashlib
import json
import os
from pathlib import Path
import re
import sys

os.environ["HF_HUB_OFFLINE"] = "1"
MODEL_NAME = "paraphrase-multilingual-MiniLM-L12-v2"
ENCODING_VERSION = "full-windows-v1"  # 旧向量可能丢失每个分块的后半段
CHUNK_SIZE = 450    # 每个 Block 的理想最大字数
CHUNK_OVERLAP = 50  # 块之间重叠的字数，保持上下文连贯

def get_semantic_chunks(article):
    """
    语义化分段算法：注入标题元数据增强检索质量
    """
    title = article['title']
    tags_str = " ".join(article.get('tags', []))
    content = article.get('fullContent', '')

    paragraphs = content.split('\n')
    chunks = []
    header_info = f"{title} {tags_str} "
    current_chunk = header_info

    for para in paragraphs:
        para = para.strip()
        if not para: continue

        if len(para) > CHUNK_SIZE:
            sub_units = re.split(r'(?<=[。！？])', para)
        else:
            sub_units = [para]

        for unit in sub_units:
            unit = unit.strip()
            if not unit: continue

            if current_chunk != header_info and len(current_chunk) + len(unit) > CHUNK_SIZE:
                chunks.append(current_chunk.lower())
                overlap_text = current_chunk[-CHUNK_OVERLAP:] if len(current_chunk) > CHUNK_OVERLAP else ""
                current_chunk = header_info + overlap_text + unit
            else:
                current_chunk += " " + unit

    if current_chunk != header_info:
        chunks.append(current_chunk.lower())

    return chunks if chunks else [f"{title} {tags_str}".lower()]


def encode_chunks(model, chunks):
    """Read every token while keeping the original chunks equally weighted."""
    import torch

    batch = model.tokenizer(
        chunks, max_length=model.max_seq_length, truncation=True, padding=True,
        return_overflowing_tokens=True, return_special_tokens_mask=True, return_tensors="pt",
    )
    source = batch.pop("overflow_to_sample_mapping")
    content = batch["attention_mask"] * (1 - batch.pop("special_tokens_mask"))
    lengths = content.sum(dim=1).float().clamp_min(1)
    # 块内按有效词元数加权，避免末尾几个字和一个完整窗口占同样的分量。
    weights = lengths / torch.bincount(source, weights=lengths)[source]
    with torch.inference_mode():
        windows = []
        for start in range(0, len(source), 32):
            inputs = {k: v[start:start + 32] for k, v in batch.items()}
            windows.append(model(inputs)["sentence_embedding"])
        vector = (torch.cat(windows) * weights[:, None]).sum(dim=0) / len(chunks)
    return vector.tolist()


def encode(nodes, directory):
    path = directory / "vectors.json"
    try:
        cache = json.loads(path.read_text(encoding="utf8"))
    except (OSError, ValueError):
        cache = {}
    vectors = {}
    model = None
    for node in nodes:
        chunks = get_semantic_chunks(node)
        key = hashlib.sha256(json.dumps([MODEL_NAME, ENCODING_VERSION, chunks]).encode()).hexdigest()
        if key not in cache:
            if model is None:
                from sentence_transformers import SentenceTransformer
                model = SentenceTransformer(MODEL_NAME, local_files_only=True, device="cpu")
                model.eval()
            vector = encode_chunks(model, chunks)
            norm = sum(float(x)**2 for x in vector)**0.5 or 1
            cache[key] = [float(x)/norm for x in vector]
        vectors[node["file"]] = cache[key]
    if model is None:
        return vectors
    directory.mkdir(exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(cache), encoding="utf8")
    tmp.replace(path)
    return vectors


if __name__ == "__main__":
    print(json.dumps(encode(json.load(sys.stdin), Path(sys.argv[1]))))
