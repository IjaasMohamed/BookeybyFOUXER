"""Check local Markdown targets, rendered screen dimensions and the sprint evidence budget."""
from pathlib import Path
from urllib.parse import unquote, urlsplit
import re
import struct
import subprocess
import hashlib
import json

ROOT = Path(__file__).resolve().parents[1]
EVIDENCE = ROOT / "ops/evidence/S-01"


def heading_ids(document):
    ids = set()
    for heading in re.findall(r"^#{1,6}\s+(.+?)\s*$", document, re.MULTILINE):
        slug = "".join(c for c in heading.lower() if c.isalnum() or c in " -_").replace(" ", "-")
        anchor = slug
        index = 0
        while anchor in ids:
            index += 1
            anchor = f"{slug}-{index}"
        ids.add(anchor)
    return ids


def check_links():
    names = subprocess.check_output(["git", "ls-files", "-coz", "--exclude-standard"], cwd=ROOT).decode().split("\0")
    count = 0
    for name in sorted(set(names)):
        if not name.endswith(".md"):
            continue
        source = ROOT / name
        text = source.read_text(encoding="utf-8")
        for raw in re.findall(r"\[[^\]\n]+\]\(([^)\n ]+)\)", text):
            target = urlsplit(raw)
            if target.scheme or target.netloc:
                continue
            dest = (source.parent / unquote(target.path)).resolve() if target.path else source
            if not dest.is_relative_to(ROOT) or not dest.exists():
                raise ValueError(f"{name} has a missing or external local target {raw}")
            if target.fragment and dest.suffix == ".md" and unquote(target.fragment) not in heading_ids(dest.read_text(encoding="utf-8")):
                raise ValueError(f"{name} has an unknown heading {raw}")
            count += 1
    print(f"{count} internal Markdown links resolved")


def jpeg_size(path):
    with path.open("rb") as handle:
        if handle.read(2) != b"\xff\xd8":
            raise ValueError(f"{path.name} is not JPEG")
        while handle.read(1) == b"\xff":
            marker = handle.read(1)
            while marker == b"\xff":
                marker = handle.read(1)
            length = struct.unpack(">H", handle.read(2))[0]
            if marker in (b"\xc0", b"\xc1", b"\xc2"):
                _, height, width = struct.unpack(">BHH", handle.read(5))
                return width, height
            handle.seek(length - 2, 1)
    raise ValueError(f"No image dimensions in {path.name}")


def webp_size(path):
    # The S-04 evidence uses opaque, lossy WebP (RIFF/VP8 key frames).
    with path.open("rb") as handle:
        header = handle.read(30)
    if header[:4] != b"RIFF" or header[8:16] != b"WEBPVP8 " or header[23:26] != bytes.fromhex("9d012a"):
        raise ValueError(f"Unexpected WebP format in {path.name}")
    return tuple(n & 0x3fff for n in struct.unpack("<HH", header[26:30]))


def check_text_index(folder, label, screens, *, invoice_pdfs=False):
    directory = EVIDENCE.parent / folder
    if {path.name for path in directory.iterdir()} != {"README.md", "manifest.json"}:
        raise ValueError(f"{label} evidence directory must contain its two text files")
    manifest = json.loads((directory / "manifest.json").read_text(encoding="utf-8"))
    if not re.fullmatch(r"[0-9a-f]{40}", manifest["source_sha"]):
        raise ValueError(f"{label} capture source revision is missing")
    expected = {f"{layout}-{theme}-{screen}.jpg" for layout in ("mobile", "desktop")
                for theme in ("dark", "light") for screen in screens}
    captures = manifest["captures"]
    if len(captures) != len(expected) or {item["file"] for item in captures} != expected:
        raise ValueError(f"{label} needs every screen at both viewport sizes in both themes")
    for item in captures:
        layout, theme, _ = item["file"].split("-", 2)
        viewport = {"width": 360, "height": 800} if layout == "mobile" else {"width": 1440, "height": 1000}
        if item["viewport"] != viewport or item["theme"] != theme:
            raise ValueError(f"Incorrect {label} viewport or theme for {item['file']}")
        if not (0 < item["width"] <= viewport["width"] and item["height"] > 0 and item["bytes"] > 0):
            raise ValueError(f"Incorrect {label} dimensions or size for {item['file']}")
        if not re.fullmatch(r"[0-9a-f]{64}", item["sha256"]) or not item["region"]:
            raise ValueError(f"Missing {label} provenance for {item['file']}")
    image_bytes = sum(item["bytes"] for item in captures)
    index_bytes = sum(path.stat().st_size for path in directory.iterdir())
    pdf_bytes = 0
    if invoice_pdfs:
        manifest_fields = {
            "source_sha", "run_id", "browser_job_id", "artifact_id", "run_url", "browser_job_url", "artifact_url",
            "artifact_retention_days", "artifact_archive_bytes", "artifact_archive_sha256", "fixture",
            "image_bytes", "pdf_bytes", "archive_bytes", "captures", "pdfs",
        }
        if set(manifest) != manifest_fields or not re.fullmatch(r"[0-9a-f]{64}", manifest["artifact_archive_sha256"]):
            raise ValueError("Invoice index must identify the original CI archive with text metadata")
        if manifest["artifact_archive_bytes"] <= 0 or manifest["artifact_retention_days"] <= 0:
            raise ValueError("Invalid invoice archive size or retention")
        expected_pdfs = {f"{layout}-{theme}-print-review.pdf" for layout in ("mobile", "desktop") for theme in ("dark", "light")}
        pdfs = manifest["pdfs"]
        if len(pdfs) != 4 or {item["file"] for item in pdfs} != expected_pdfs:
            raise ValueError("Invoice evidence needs four redacted PDF review copies")
        image_fields = {"file", "viewport", "theme", "region", "width", "height", "bytes", "sha256"}
        if any(set(item) != image_fields for item in captures):
            raise ValueError("Invoice images must contain only provenance metadata")
        by_name = {item["file"]: item["sha256"] for item in captures}
        for layout in ("mobile", "desktop"):
            for screen in screens:
                if by_name[f"{layout}-dark-{screen}.jpg"] == by_name[f"{layout}-light-{screen}.jpg"]:
                    raise ValueError(f"Both invoice themes must render distinctly for {layout} {screen}")
        pdf_fields = {"file", "viewport", "theme", "region", "bytes", "sha256", "originalBytes", "originalSha256"}
        for item in pdfs:
            layout, theme, _ = item["file"].split("-", 2)
            viewport = {"width": 360, "height": 800} if layout == "mobile" else {"width": 1440, "height": 1000}
            if set(item) != pdf_fields or item["viewport"] != viewport or item["theme"] != theme or not item["region"]:
                raise ValueError(f"Invalid PDF metadata for {item['file']}")
            if min(item["bytes"], item["originalBytes"]) < 100 or item["sha256"] == item["originalSha256"]:
                raise ValueError(f"Missing separate original and redacted PDF evidence for {item['file']}")
            if not all(re.fullmatch(r"[0-9a-f]{64}", item[key]) for key in ("sha256", "originalSha256")):
                raise ValueError(f"Missing PDF content digest for {item['file']}")
        pdf_bytes = sum(item["bytes"] for item in pdfs)
        if pdf_bytes != manifest["pdf_bytes"] or pdf_bytes + image_bytes != manifest["archive_bytes"]:
            raise ValueError("Invoice PDF and archive byte totals do not reconcile")
    if image_bytes != manifest["image_bytes"] or image_bytes + pdf_bytes + index_bytes > 2_000_000:
        raise ValueError(f"{label} archived evidence and text-index byte totals must fit the sprint budget")
    print(f"{len(captures)} {label} image records validated. CI images {image_bytes:,} + PDFs {pdf_bytes:,} + text {index_bytes:,} bytes")


if __name__ == "__main__":
    check_links()
    screens = ["dark", "light"]
    for route in ("contact", "about", "404", "500"):
        screens.extend([route, f"{route}-light"])
    for layout, width, min_height in [("mobile", 360, 800), ("desktop", 1440, 1000)]:
        for screen_id in screens:
            screen = EVIDENCE / f"{layout}-{screen_id}.jpg"
            actual = jpeg_size(screen)
            if actual[0] != width or actual[1] < min_height:
                raise ValueError(f"{screen.name} dimensions {actual} do not cover the viewport")
            print(f"{screen.name} {actual[0]}x{actual[1]}")
    size = sum(f.stat().st_size for f in EVIDENCE.rglob("*") if f.is_file())
    print(f"Evidence size {size:,} / 2,000,000 bytes")
    if size > 2_000_000:
        raise ValueError("Evidence exceeds the sprint budget")

    portal_screens = ("admin-login", "administration", "business-registration", "handover",
                      "business-login", "forced-change", "expired", "inactive", "venue-setup",
                      "calendar-day", "calendar-week", "calendar-list")
    portal_dir = EVIDENCE.parent / "S-03"
    for layout, expected in [("mobile", (360, 800)), ("desktop", (1440, 1000))]:
        for screen_id in portal_screens:
            screen = portal_dir / f"{layout}-{screen_id}.jpg"
            if jpeg_size(screen) != expected:
                raise ValueError(f"Unexpected dimensions for {screen.name}")
    portal_size = sum(f.stat().st_size for f in portal_dir.rglob("*") if f.is_file())
    discovery_dir = EVIDENCE.parent / "S-04"
    for layout, expected in [("mobile", (360, 800)), ("desktop", (1440, 1000))]:
        for screen in ("assignment", "search"):
            for theme in ("light", "dark"):
                path = discovery_dir / f"{layout}-{screen}-{theme}.webp"
                if webp_size(path) != expected:
                    raise ValueError(f"Unexpected dimensions for {path.name}")
    print("8 S-04 owner and guest screenshots verified")
    manifest = json.loads((discovery_dir / "wo03-manifest.json").read_text(encoding="utf-8"))
    if not re.fullmatch(r"[0-9a-f]{40}", manifest["source_sha"]):
        raise ValueError("WO03 evidence needs its exact source revision")
    expected_captures = {f"{layout}-{screen}.jpg" for layout in ("mobile", "desktop")
                         for screen in ("ticket", "manage", "owner-payment", "cancelled")}
    if {item["file"] for item in manifest["captures"]} != expected_captures or len(manifest["captures"]) != 8:
        raise ValueError("WO03 requires eight ticket, management, owner-payment and cancellation captures")
    for item in manifest["captures"]:
        path = discovery_dir / item["file"]
        contents = path.read_bytes()
        dimensions = jpeg_size(path)
        viewport = (360, 800) if item["file"].startswith("mobile-") else (1440, 1000)
        if item["viewport"] != {"width": viewport[0], "height": viewport[1]}:
            raise ValueError(f"Unexpected capture viewport for {path.name}")
        if dimensions != (item["width"], item["height"]) or not (240 <= dimensions[0] <= viewport[0] and dimensions[1] >= 200):
            raise ValueError(f"Unexpected rendered region dimensions for {path.name}")
        region = "payment records section" if "owner-payment" in path.name else "main content"
        if item["region"] != region or not item["fixture"].startswith("synthetic non-demo business"):
            raise ValueError(f"Missing region/fixture provenance for {path.name}")
        if len(contents) != item["bytes"] or hashlib.sha256(contents).hexdigest() != item["sha256"]:
            raise ValueError(f"WO03 evidence hash mismatch for {path.name}")
    print("8 WO03 rendered regions, viewports, synthetic provenance and SHA256 hashes verified")

    calendar_dir = EVIDENCE.parent / "S-04-calendar"
    calendar_manifest = json.loads((calendar_dir / "manifest.json").read_text(encoding="utf-8"))
    if not re.fullmatch(r"[0-9a-f]{40}", calendar_manifest["source_sha"]):
        raise ValueError("WO04 evidence needs its exact source revision")
    expected_calendar = {f"{layout}-{screen}.jpg" for layout in ("mobile", "desktop")
                         for screen in ("month", "day", "drawer", "drawer-history")}
    if {item["file"] for item in calendar_manifest["captures"]} != expected_calendar or len(calendar_manifest["captures"]) != 8:
        raise ValueError("WO04 requires eight month, day and drawer captures")
    for item in calendar_manifest["captures"]:
        path = calendar_dir / item["file"]
        contents = path.read_bytes()
        dimensions = jpeg_size(path)
        viewport = (360, 800) if item["file"].startswith("mobile-") else (1440, 1000)
        if item["viewport"] != {"width": viewport[0], "height": viewport[1]}:
            raise ValueError(f"Unexpected WO04 viewport for {path.name}")
        if dimensions != (item["width"], item["height"]) or not (220 <= dimensions[0] <= viewport[0] and dimensions[1] >= 200):
            raise ValueError(f"Unexpected WO04 rendered region for {path.name}")
        if not item["region"] or not item["fixture"].startswith("DEMO two-tenant calendar"):
            raise ValueError(f"Missing WO04 region/fixture provenance for {path.name}")
        if len(contents) != item["bytes"] or hashlib.sha256(contents).hexdigest() != item["sha256"]:
            raise ValueError(f"WO04 evidence hash mismatch for {path.name}")
    print("8 WO04 calendar regions, viewports, synthetic provenance and SHA256 hashes verified")

    check_text_index("S-04-configuration", "WO05B", (
        "booking-rules", "profile", "resource", "hours", "pricing", "addons", "deposit",
        "gallery", "public-profile", "owner-quote", "saved-booking", "guest-choices",
        "guest-hold", "guest-ticket", "move-refund",
    ))
    check_text_index("S-05-venue-activation", "WO06A-1", (
        "owner-setup-needed", "missing-fee", "zero-fee", "positive-fee",
        "search-result", "held-quote", "issued-ticket", "desk-check-in",
    ))

    check_text_index("S-05-invoices", "WO06A-2", (
        "plan", "partial-month", "assignment", "draft", "issued", "statement", "owner-invoice", "print",
    ), invoice_pdfs=True)

    check_text_index("S-05-settlement", "WO06A-3", (
        "entry", "partial", "paid", "reversed", "statement", "print", "grace", "suspended", "reinstated",
    ), invoice_pdfs=True)

    total = sum(f.stat().st_size for f in EVIDENCE.parent.rglob("*") if f.is_file())
    print(f"{2 * len(portal_screens)} S-03 screenshots, {portal_size:,} bytes. All sprint evidence {total:,} bytes")
    # PROTOCOL.md step 5 places evidence in each sprint's directory and caps that directory.
    # New work must not require deleting previously accepted evidence from other sprints.
    for sprint in sorted(EVIDENCE.parent.glob("S-*")):
        if not sprint.is_dir():
            continue
        sprint_size = sum(f.stat().st_size for f in sprint.rglob("*") if f.is_file())
        print(f"{sprint.name} evidence {sprint_size:,} / 2,000,000 bytes")
        if sprint_size > 2_000_000:
            raise ValueError(f"{sprint.name} evidence exceeds sprint budget")

