
import json
import base64
import os
import re
from urllib.parse import urlparse

HAR_FILE = r"tierlist.beastvault.app.har"
OUTPUT_DIR = "monster_images"

os.makedirs(OUTPUT_DIR, exist_ok=True)

with open(HAR_FILE, "r", encoding="utf-8") as f:
    har = json.load(f)

entries = har["log"]["entries"]
count = 0

for entry in entries:
    response = entry.get("response", {})
    content = response.get("content", {})
    mime = content.get("mimeType", "")

    if not mime.startswith("image/"):
        continue

    data = content.get("text")
    if not data:
        continue

    if content.get("encoding") == "base64":
        image_data = base64.b64decode(data)
    else:
        image_data = data.encode("utf-8")

    url = entry.get("request", {}).get("url", "")
    path = urlparse(url).path
    filename = os.path.basename(path)

    if not filename:
        filename = f"monster-image-{count}.png"

    filename = re.sub(r"[^a-zA-Z0-9._-]", "_", filename)

    filepath = os.path.join(OUTPUT_DIR, filename)

    # Avoid overwriting duplicate filenames
    if os.path.exists(filepath):
        name, ext = os.path.splitext(filename)
        filename = f"{name}-{count}{ext}"
        filepath = os.path.join(OUTPUT_DIR, filename)

    with open(filepath, "wb") as image_file:
        image_file.write(image_data)

    count += 1
    print("Saved:", filename)

print(f"\nExtracted {count} images.")
