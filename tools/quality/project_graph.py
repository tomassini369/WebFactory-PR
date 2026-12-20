"""Analyze a clean snapshot of a separately authorized GitHub checkout, offline."""
import argparse
import json
import re
import subprocess
import tempfile
from pathlib import Path

def git(*args):
    return subprocess.check_output(["git", *args], stderr=subprocess.DEVNULL)

def snapshot(repository, revision, root):
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,38}/[a-z0-9_][a-z0-9_.-]{0,99}", repository) or repository == "tomassini369/webfactory-pr":
        raise ValueError("Select an independent GitHub repository")
    if not re.fullmatch("[a-f0-9]{40}", revision):
        raise ValueError("Full commit required")
    origin = git("config", "--get", "remote.origin.url").decode().strip().lower()
    if origin.removesuffix(".git") not in ("https://github.com/"+repository, "git@github.com:"+repository):
        raise ValueError("Repository mismatch")
    if git("rev-parse", "HEAD").decode().strip() != revision:
        raise ValueError("Revision mismatch")
    files, total = [], 0
    for record in git("ls-tree", "-rz", revision).split(b"\0"):
        if not record:
            continue
        header, name = record.split(b"\t", 1)
        mode, kind, oid = header.split()
        if kind != b"blob" or mode not in (b"100644", b"100755"):
            continue
        path = Path(name.decode())
        if path.is_absolute() or any(p.startswith(".") or p in ("node_modules", "dist", "build", "vendor", "coverage") for p in path.parts):
            continue
        if path.suffix.lower() not in (".ts", ".tsx", ".js", ".jsx", ".mjs", ".py", ".go", ".rb", ".rs", ".java", ".php", ".vue", ".svelte", ".css"):
            continue
        size = int(git("cat-file", "-s", oid))
        total += size
        if len(files) >= 4000 or size > 3000000 or total > 50000000:
            raise ValueError("Snapshot exceeds local analysis limits")
        target = root / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(git("cat-file", "blob", oid))
        files.append(target)
    if not files:
        raise ValueError("No supported tracked source files")
    return files

def inspect(repository, revision, symbol):
    from graphify.extract import extract
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp) / "code"
        files = snapshot(repository, revision, root)
        graph = extract(files, root=root, cache_root=Path(tmp)/"cache", parallel=False)
        labels = {n["id"]: n.get("label", n["id"]) for n in graph["nodes"]}
        hits = {key for key, label in labels.items() if symbol.casefold() in label.casefold()}
        edges = [[labels.get(e["source"], e["source"]), e["relation"], labels.get(e["target"], e["target"])]
                 for e in graph["edges"] if hits.intersection((e["source"], e["target"]))]
        return dict(repository=repository, revision=revision, files=len(files), nodes=len(labels),
                    failed=len(graph.get("failed_sources") or []), skipped=len(graph.get("skipped_sources") or []),
                    matches=sorted(labels[k] for k in hits)[:25], edges=edges[:60], totalEdgesMatched=len(edges))

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for field in ("repository", "revision", "symbol"):
        parser.add_argument(field)
    args = parser.parse_args()
    print(json.dumps(inspect(args.repository.lower(), args.revision, args.symbol)))
