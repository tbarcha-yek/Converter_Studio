"""Build the portable HTML with Python 3. Compile edited TypeScript before bundling."""
from pathlib import Path
import re, hashlib,json
root = Path(__file__).resolve().parent
src = root/"src"
template = (src/"index.in").read_text(encoding="utf-8")
def include(m):
    if m[1]=="coils.json":
        return json.dumps(json.loads((root/"catalog/coilcraft.json").read_text(encoding="utf-8")),separators=(",",":")).replace("<",r"\u003c")
    if m[1]=="models.js":
        data={}
        for line in (root/"models/SHA256SUMS").read_text().splitlines():
            sha,file=line.split()
            path=root/file
            if hashlib.sha256(path.read_bytes()).hexdigest()!=sha:
                raise ValueError("Model revision mismatch for "+path.name)
            data[path.name]=path.read_text(encoding="ascii")
        return (src/"models.js").read_text(encoding="utf-8").replace("@@models.json@@",json.dumps(data,separators=(",",":")).replace("<", r"\u003c"))
    if m[1]=="examples.json":
        items=[json.loads(f.read_text(encoding="utf-8")) for f in sorted((root/"examples").glob("*.cstudio"))]
        if len(items)!=8:raise ValueError("Expected eight built-in projects")
        return json.dumps(items,separators=(",",":")).replace("<", r"\u003c")
    return (src / m[1]).read_text(encoding="utf-8")
html = re.sub(r"@@([a-z0-9_.-]+)@@", include, template)
if "@@" in html and re.search(r"@@[a-z0-9_.-]+@@",html):raise ValueError("Unresolved include")
licenses = ("KaTeX-MIT.txt","LatinModern-GUST.txt","SourceSans-OFL.txt")
notices = "\n\n".join(name+"\n"+(root/"Notices"/name).read_text(encoding="utf-8") for name in licenses)
if "-->" in notices or "--!>" in notices or "<!--" in notices:
    raise ValueError("Unexpected comment delimiter in notice")
html = html.replace("</head>", "<!-- Third-party notices\n"+notices+"\n-->\n</head>", 1)
path = root/"Converter_Studio.html"
path.write_bytes(html.encode("utf-8"))
print(path.name, hashlib.sha256(path.read_bytes()).hexdigest())
