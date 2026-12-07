#!/usr/bin/env python3
"""Generate icon art with the OpenAI image API. Usage: gen.py list | gen.py <out.png> <prompt file>"""
import os, sys, json, base64, urllib.request

base = os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
key = os.environ["OPENAI_API_KEY"]


def call(path, body=None):
    req = urllib.request.Request(base + path, data=json.dumps(body).encode() if body else None,
                                 headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=280) as r:
        return json.load(r)


if sys.argv[1] == "list":
    ids = [m["id"] for m in call("/models")["data"]]
    print([i for i in ids if "image" in i or "dall" in i or "gpt" in i][:40])
else:
    out, pf = sys.argv[1], sys.argv[2]
    model = sys.argv[3] if len(sys.argv) > 3 else "image"
    body = {"model": model, "prompt": open(pf).read(), "size": "1024x1024", "n": 1}
    if True:
        pass
        body["quality"] = "high"
    d = call("/images/generations", body)["data"][0]
    if d.get("b64_json"):
        open(out, "wb").write(base64.b64decode(d["b64_json"]))
    else:
        open(out, "wb").write(urllib.request.urlopen(d["url"]).read())
    print("saved", out)
