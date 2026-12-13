"""Offline checks for the optional local semantic worker."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools/writing"))
import semantic


class SemanticTests(unittest.TestCase):
    def test_short_post_and_unbroken_first_sentence(self):
        for text in ("风", "再想想。", "长" * 900):
            with self.subTest(text=text[:8]):
                chunks = semantic.get_semantic_chunks(dict(title="随笔", fullContent=text))
                self.assertEqual(len(chunks), 1)
                self.assertTrue(chunks[0].endswith(text))

    def test_windows(self):
        try:
            import numpy as np
            from sentence_transformers import SentenceTransformer
            model = SentenceTransformer(semantic.MODEL_NAME, local_files_only=True, device="cpu")
        except (ImportError, OSError) as exc:
            self.skipTest(str(exc))
        model.eval()
        short = ["很短的一句话。", "换个地方，看看风景。"]
        expected = model.encode(short, show_progress_bar=False).mean(axis=0)
        np.testing.assert_allclose(semantic.encode_chunks(model, short), expected, atol=1e-5)

        # Observe the actual token IDs passed to the encoder, excluding padding and framing.
        tok = model.tokenizer
        chunks = ["从头读到尾。" * 80 + "结尾不能丢", "另一个段落。"]
        original = tok(chunks, add_special_tokens=False, truncation=False, verbose=False)["input_ids"]
        seen = []

        def observe(module, args):
            inputs = args[0]
            for ids, mask in zip(inputs["input_ids"], inputs["attention_mask"]):
                self.assertLessEqual(len(ids), model.max_seq_length)
                seen.extend(ids[mask.bool()][1:-1].tolist())

        hook = model.register_forward_pre_hook(observe)
        try:
            semantic.encode_chunks(model, chunks)
        finally:
            hook.remove()
        self.assertGreater(len(original[0]), model.max_seq_length)
        self.assertEqual(seen, original[0] + original[1])


if __name__ == "__main__":
    unittest.main()
