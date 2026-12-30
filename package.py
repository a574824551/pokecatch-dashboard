"""验证并打包桌面版。只收录用户需要的文件。"""
import argparse
import hashlib
import json
import re
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--check", action="store_true", help="只验证当前版本和发布包，不修改文件")
args = parser.parse_args()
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
checksum = target.with_suffix(".zip.sha256")
lock = json.loads((root / "package-lock.json").read_text(encoding="utf-8"))
source_manifest = json.loads((root / "src/manifest.json").read_text(encoding="utf-8"))
if any(v != version for v in [lock["version"], lock["packages"][""]["version"], source_manifest["version"]]):
    raise ValueError("锁文件、源码或发布版本不一致")
for page in ("src/index.html", "Chrome扩展/index.html", "挂机看板.html"):
    if "挂机看板 " + version + "</title>" not in (root / page).read_text(encoding="utf-8"):
        raise ValueError("页面版本不符 " + page)
for doc, expected in [("README.md", target.name), ("CHANGELOG.md", "## " + version + " "),
                      ("使用说明.md", version), ("资料来源.md", version)]:
    if expected not in (root / doc).read_text(encoding="utf-8"):
        raise ValueError("请同步更新 " + doc)


def digest_line():
    return hashlib.sha256(target.read_bytes()).hexdigest() + "  " + target.name + "\n"


if args.check:
    with ZipFile(target) as archive:
        expected_files = {"PokeCatch-" + version + "/" + name: data for name, data in files.items()}
        if sorted(archive.namelist()) != sorted(expected_files):
            raise ValueError("ZIP 文件清单不符")
        for name, data in expected_files.items():
            if archive.read(name) != data:
                raise ValueError("ZIP 内容和构建结果不同 " + name)
    if checksum.read_text(encoding="ascii") != digest_line():
        raise ValueError("ZIP 校验值不符")
    print("验证通过", version, "共", len(files), "份文件")
    raise SystemExit(0)

target.parent.mkdir(exist_ok=True)
with ZipFile(target, "w") as archive:
    for name, data in files.items():
        entry = ZipInfo("PokeCatch-" + version + "/" + name, (2026, 12, 23, 0, 0, 0))
        entry.external_attr = 0o100644 << 16
        entry.create_system = 3
        archive.writestr(entry, data, compress_type=ZIP_DEFLATED, compresslevel=9)
checksum.write_text(digest_line(), encoding="ascii")
print("已生成", target.name, "共", len(files), "份文件")
