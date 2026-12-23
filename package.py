"""验证并打包桌面版。只收录用户需要的文件。"""
import json
import re
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parent
ext = root / "Chrome扩展"
manifest = json.loads((ext / "manifest.json").read_text(encoding="utf-8"))
version = manifest["version"]
if version != json.loads((root / "package.json").read_text(encoding="utf-8"))["version"]:
    raise ValueError("看板与扩展版本不符，请重新构建")
files = {"挂机看板.html": (root / "挂机看板.html").read_bytes()}
for name in ("manifest.json", "worker.js", "index.html", "app.js", "read.js", "ui.css"):
    files["Chrome扩展/" + name] = (ext / name).read_bytes()
for name in ("使用说明", "资料来源"):
    text = (root / (name + ".md")).read_text(encoding="utf-8")
    text = re.sub(r"(?m)^#{1,3} ", "", text).replace("**", "")
    text = re.sub(r"\[([^\]]+)\]\((https?://[^)]+)\)", r"\1  \2", text)
    files[name + ".txt"] = text.replace("\n", "\r\n").encode("utf-8-sig")
for name, data in files.items():
    if re.search(r'\bbaseline\b|/Users/|PokeCatch-\d{13}|历史摘录|私人历史', data.decode("utf-8")):
        raise ValueError("检测到非发行内容，请检查 " + name)
if b'href="javascript:' not in files["挂机看板.html"]:
    raise ValueError("缺少可用书签，请先执行 npm run build")

target = root / "downloads" / ("PokeCatch-" + version + "-zh-CN.zip")
target.parent.mkdir(exist_ok=True)
with ZipFile(target, "w") as archive:
    for name, data in files.items():
        entry = ZipInfo("PokeCatch-" + version + "/" + name, (2026, 12, 23, 0, 0, 0))
        entry.external_attr = 0o100644 << 16
        entry.create_system = 3
        archive.writestr(entry, data, compress_type=ZIP_DEFLATED, compresslevel=9)
print("已生成", target.name, "共", len(files), "份文件")
