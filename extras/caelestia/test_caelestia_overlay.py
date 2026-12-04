"""Tests of caelestia-overlay.py on a fake packaged shell (temporary folders, no shell restart, no notification).

Run: python3 -m unittest discover -s extras/caelestia -p "test_*.py"
"""

import importlib.util
import json
import os
import shutil
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent

BAR = (
    "Item {\n"
    "    function check(id) {\n"
    '        if (id === "tray") {\n'
    '        } else if (id === "activeWindow") {\n'
    "        }\n"
    "    }\n"
    "            DelegateChoice {\n"
    '                roleValue: "clock"\n'
    "            }\n"
    "}\n"
)
POPOUTS = 'Item {\n        Popout {\n            name: "activewindow"\n        }\n}\n'
DASHBOARD = "Item {\n    tabs: [\n        dash\n    ]\n    // TABS END\n}\n"


class OverlayTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = Path(tempfile.mkdtemp(prefix="overlay-test-"))
        self.source = self.tmp / "source"
        self.config = self.tmp / "config"
        self.extensions = self.config / "caelestia-overlay.d"
        files = {
            "shell.qml": "ShellRoot {}\n",
            "modules/bar/Bar.qml": BAR,
            "modules/bar/popouts/Content.qml": POPOUTS,
            "modules/bar/components/Clock.qml": "Item {}\n",
            "modules/dashboard/Content.qml": DASHBOARD,
            "services/Time.qml": "Item {}\n",
        }
        for relative, text in files.items():
            path = self.source / relative
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text)
        self.extensions.mkdir(parents=True)

        os.environ["CAELESTIA_SHELL_SOURCE"] = str(self.source)
        os.environ["XDG_CONFIG_HOME"] = str(self.config)
        os.environ.pop("CAELESTIA_OVERLAY_EXTENSIONS", None)
        spec = importlib.util.spec_from_file_location("overlay", HERE / "caelestia-overlay.py")
        self.overlay = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.overlay)
        self.notifications: list[str] = []
        self.overlay.notify = self.notifications.append
        self.target = self.overlay.TARGET

    def tearDown(self) -> None:
        shutil.rmtree(self.tmp, ignore_errors=True)
        for name in ("CAELESTIA_SHELL_SOURCE", "XDG_CONFIG_HOME"):
            os.environ.pop(name, None)

    def add_extension(self, folder: str, manifest: dict, files: dict[str, str] | None = None) -> Path:
        root = self.extensions / folder
        (root / "shell").mkdir(parents=True)
        (root / "overlay.json").write_text(json.dumps(manifest))
        for relative, text in (files or {}).items():
            path = root / "shell" / relative
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text)
        return root

    def jarvis(self, **overrides) -> dict:
        manifest = {
            "name": "jarvis",
            "label": "Jarvis",
            "added": ["services/JarvisData.qml"],
            "patches": {"modules/dashboard/Content.qml": [{"anchor": "    // TABS END", "insert": "    // JARVIS TAB\n"}]},
            "replacements": {"@PORT@": "4322"},
        }
        manifest.update(overrides)
        return manifest

    def test_builds_the_cockpit_overlay_without_extensions(self) -> None:
        self.assertEqual(self.overlay.build("http://127.0.0.1:4321"), [])
        bar = (self.target / "modules/bar/Bar.qml").read_text()
        self.assertIn('roleValue: "cockpit"', bar)
        self.assertIn('} else if (id === "cockpit") {', bar)
        self.assertIn('name: "cockpit"', (self.target / "modules/bar/popouts/Content.qml").read_text())
        self.assertIn("http://127.0.0.1:4321", (self.target / "services/CockpitData.qml").read_text())
        self.assertTrue((self.target / "shell.qml").is_symlink())
        self.assertTrue((self.target / "modules/dashboard").is_symlink())  # untouched folder: one link
        marker = json.loads((self.target / ".cockpit-overlay.json").read_text())
        self.assertEqual(marker["extensions"], [])

    def test_adds_an_extension_files_patches_and_replacements(self) -> None:
        self.add_extension("jarvis", self.jarvis(), {"services/JarvisData.qml": 'url: "http://127.0.0.1:@PORT@"\n'})
        extensions = self.overlay.build(self.overlay.DEFAULT_URL)
        self.assertEqual([e.name for e in extensions], ["jarvis"])
        self.assertEqual((self.target / "services/JarvisData.qml").read_text(), 'url: "http://127.0.0.1:4322"\n')
        self.assertIn("    // JARVIS TAB\n    // TABS END", (self.target / "modules/dashboard/Content.qml").read_text())
        self.assertFalse((self.target / "modules/dashboard/Content.qml").is_symlink())
        self.assertTrue((self.target / "services/Time.qml").is_symlink())
        self.assertIn('roleValue: "cockpit"', (self.target / "modules/bar/Bar.qml").read_text())  # Cockpit still there
        self.assertEqual(json.loads((self.target / ".cockpit-overlay.json").read_text())["extensions"], ["jarvis"])

    def test_leaves_out_invalid_extensions_but_keeps_the_rest(self) -> None:
        cases = {
            "a-bad-name": (self.jarvis(name="Jarvis!"), {}),
            "b-traversal": (self.jarvis(name="b", added=["../../etc/passwd"]), {}),
            "c-missing-file": (self.jarvis(name="c"), {}),
            "d-no-anchor": (self.jarvis(name="d", added=[], patches={"modules/dashboard/Content.qml": [{"anchor": "NOPE", "insert": "x"}]}), {}),
            "e-masks-packaged": (self.jarvis(name="e", added=["services/Time.qml"], patches={}), {"services/Time.qml": "x"}),
            "f-reserved-name": (self.jarvis(name="cockpit", added=[], patches={}), {}),
        }
        for folder, (manifest, files) in cases.items():
            self.add_extension(folder, manifest, files)
        (self.extensions / "g-broken-json").mkdir()
        (self.extensions / "g-broken-json" / "overlay.json").write_text("{")
        self.add_extension("z-good", self.jarvis(name="good"), {"services/JarvisData.qml": "ok\n"})

        extensions = self.overlay.build(self.overlay.DEFAULT_URL)
        self.assertEqual([e.name for e in extensions], ["good"])
        self.assertEqual(len(self.notifications), 7)
        self.assertTrue(all("écartée" in n for n in self.notifications))
        self.assertEqual((self.target / "services/Time.qml").resolve(), (self.source / "services/Time.qml").resolve())
        self.assertFalse((self.tmp / "etc").exists())

    def test_a_file_added_twice_keeps_the_first_extension(self) -> None:
        self.add_extension("a", self.jarvis(name="a", patches={}), {"services/JarvisData.qml": "a\n"})
        self.add_extension("b", self.jarvis(name="b", patches={}), {"services/JarvisData.qml": "b\n"})
        self.assertEqual([e.name for e in self.overlay.build(self.overlay.DEFAULT_URL)], ["a"])
        self.assertEqual((self.target / "services/JarvisData.qml").read_text(), "a\n")

    def test_fingerprint_follows_the_extensions(self) -> None:
        url = self.overlay.DEFAULT_URL
        before = self.overlay.fingerprint(url)
        root = self.add_extension("jarvis", self.jarvis(), {"services/JarvisData.qml": "v1\n"})
        with_extension = self.overlay.fingerprint(url)
        self.assertNotEqual(before, with_extension)
        (root / "shell/services/JarvisData.qml").write_text("v2\n")
        self.assertNotEqual(with_extension, self.overlay.fingerprint(url))
        shutil.rmtree(root)
        self.assertEqual(before, self.overlay.fingerprint(url))

    def test_never_replaces_a_folder_it_did_not_create(self) -> None:
        self.target.mkdir(parents=True)
        (self.target / "mine.qml").write_text("keep\n")
        with self.assertRaises(self.overlay.OverlayError):
            self.overlay.build(self.overlay.DEFAULT_URL)
        self.assertEqual((self.target / "mine.qml").read_text(), "keep\n")

    def test_log_errors_keep_only_lines_about_contributors(self) -> None:
        log = "\n".join(
            [
                "INFO all good",
                "ERROR qml: JarvisTab.qml:12: TypeError",
                "ERROR qml: Network.qml: unrelated",
                "WARN Failed to load component X",
            ]
        )
        self.assertEqual(
            self.overlay.log_errors(log, ["Jarvis"]),
            ["ERROR qml: JarvisTab.qml:12: TypeError", "WARN Failed to load component X"],
        )


if __name__ == "__main__":
    unittest.main()
