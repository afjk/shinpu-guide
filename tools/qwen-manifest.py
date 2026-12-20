"""Build the client verification manifest from the exact Q4_K_M model. No questions are sent."""
from pathlib import Path
import hashlib, json, sys

sha='ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a'
src='https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/50968a4468ef4233ed78cd7c3de230dd1d61a56b/Qwen3-0.6B-Q4_K_M.gguf'
directory=Path(__file__).resolve().parent.parent/'dist/qwen'
manifest=directory/'model.json'
size=16*1024*1024
with open(sys.argv[1],'rb') as model:
    if hashlib.file_digest(model,'sha256').hexdigest()!=sha:raise ValueError('Wrong GGUF')
    model.seek(0)
    entries=[[len(b),hashlib.sha256(b).hexdigest()] for b in iter(lambda:model.read(size),b'')]
    manifest.write_text(json.dumps(entries,indent=1)+'\n')
