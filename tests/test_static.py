import json
import re
import unittest
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"


class PageParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = []
        self.references = []
        self.inline_handlers = []

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if "id" in attributes:
            self.ids.append(attributes["id"])
        for name in ("src", "href"):
            if name in attributes:
                self.references.append(attributes[name])
        self.inline_handlers.extend(name for name, _ in attrs if name.startswith("on"))
        if "style" in attributes:
            self.inline_handlers.append("style")


class StaticAssetTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (PUBLIC / "index.html").read_text(encoding="utf-8")
        cls.parser = PageParser()
        cls.parser.feed(cls.html)

    def test_html_ids_are_unique_and_javascript_references_exist(self):
        self.assertEqual(len(self.parser.ids), len(set(self.parser.ids)))
        app = (PUBLIC / "js" / "app.js").read_text(encoding="utf-8")
        references = set(re.findall(r'byId\("([^"]+)"\)', app))
        self.assertFalse(references - set(self.parser.ids), references - set(self.parser.ids))
        self.assertTrue({"name-error", "vintage-error", "tastedAt-error", "rating-error", "location-error"}.issubset(self.parser.ids))

    def test_javascript_imports_resolve(self):
        for source_path in (PUBLIC / "js").glob("*.js"):
            source = source_path.read_text(encoding="utf-8")
            imports = re.findall(r'from\s+["\'](\.[^"\']+)["\']', source)
            for reference in imports:
                target = (source_path.parent / reference).resolve()
                self.assertTrue(target.is_file(), f"{source_path.name}: {reference}")

    def test_local_html_resources_exist(self):
        for reference in self.parser.references:
            if reference.startswith("#"):
                continue
            self.assertTrue(reference.startswith("./"), reference)
            path = PUBLIC / reference[2:]
            self.assertTrue(path.is_file(), reference)

    def test_manifest_icons_and_shortcuts_exist(self):
        manifest = json.loads((PUBLIC / "manifest.webmanifest").read_text(encoding="utf-8"))
        self.assertEqual(manifest["display"], "standalone")
        for icon in manifest["icons"]:
            self.assertTrue(icon["src"].startswith("./"), icon["src"])
            self.assertTrue((PUBLIC / icon["src"][2:]).is_file(), icon["src"])
        for shortcut in manifest["shortcuts"]:
            self.assertTrue(shortcut["url"].startswith("./#"))

    def test_manifest_accepts_android_text_shares(self):
        manifest = json.loads((PUBLIC / "manifest.webmanifest").read_text(encoding="utf-8"))
        target = manifest["share_target"]
        self.assertEqual(target["action"], "./share-target")
        self.assertEqual(target["method"], "POST")
        self.assertEqual(target["enctype"], "multipart/form-data")
        self.assertEqual(target["params"]["text"], "text")

    def test_service_worker_shell_is_complete_and_excludes_api(self):
        worker = (PUBLIC / "sw.js").read_text(encoding="utf-8")
        shell_block = re.search(r"const SHELL = \[(.*?)\];", worker, re.DOTALL).group(1)
        shell = re.findall(r'"([^"]+)"', shell_block)
        self.assertIn("./js/app.js", shell)
        self.assertIn("./js/backup.js", shell)
        self.assertIn("./js/catalog.js", shell)
        self.assertIn("./data/wines.json", shell)
        self.assertIn("./js/geo.js", shell)
        self.assertIn("./js/map.js", shell)
        self.assertIn("./js/share.js", shell)
        for reference in shell:
            self.assertTrue(reference.startswith("./"), reference)
            path = PUBLIC / (reference[2:] or "index.html")
            self.assertTrue(path.is_file(), reference)
        self.assertIn('url.pathname.startsWith("/api/")', worker)

    def test_html_has_no_inline_handlers_or_styles(self):
        self.assertEqual(self.parser.inline_handlers, [])


if __name__ == "__main__":
    unittest.main()
