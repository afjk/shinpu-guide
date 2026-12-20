"""Pack cl-nagoya/ruri-v3-30m tokenizer.json for the browser, preserving all vocabulary IDs."""
import argparse
import json
from pathlib import Path
import struct

parser = argparse.ArgumentParser()
parser.add_argument('source', type=Path)
parser.add_argument('output', type=Path)
args = parser.parse_args()
config = json.loads(args.source.read_text(encoding='utf-8'))
model = config['model']
assert model['type'] == 'Unigram' and model['unk_id'] == 0 and model['byte_fallback']
assert config['normalizer'] is None
assert config['pre_tokenizer'] == dict(type='Metaspace', replacement='▁', prepend_scheme='never', split=False)
assert config['post_processor']['single'] == [
    {'SpecialToken': {'id': '<s>', 'type_id': 0}}, {'Sequence': {'id': 'A', 'type_id': 0}},
    {'SpecialToken': {'id': '</s>', 'type_id': 0}}]
words, scores = zip(*model['vocab'])
assert len(words) == len(set(words)) == 102400
assert all(word and '\n' not in word for word in words)
assert words[1:3] == ('<s>', '</s>')
assert all(words[15+b] == f'<0x{b:02X}>' for b in range(256))
assert {t['id'] for t in config['added_tokens']} == {*range(15), *range(102397,102400)}
assert all(not any(t[k] for k in ('single_word', 'lstrip', 'rstrip', 'normalized')) and words[t['id']] == t['content'] for t in config['added_tokens'])
packed = struct.pack('<102400f', *scores)
assert struct.unpack('<102400f', packed) == scores
args.output.write_bytes(packed + '\n'.join(words).encode('utf-8'))
