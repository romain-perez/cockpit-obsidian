#!/usr/bin/env python3
"""Cockpit widget for the Caelestia bar, installed as an overlay of the packaged shell.

Quickshell loads ~/.config/quickshell/caelestia before /etc/xdg/quickshell/caelestia. The overlay is a mirror
of the packaged shell made of symbolic links, except:
  - modules/bar/Bar.qml and modules/bar/popouts/Content.qml: copies with a few lines inserted (the "cockpit"
    bar entry, its popout);
  - services/CockpitData.qml, modules/bar/components/CockpitWidget.qml, modules/bar/popouts/CockpitPopout.qml:
    added from this folder.
Every other file stays the packaged one, so updates of caelestia-shell apply as usual. After an update,
`check` rebuilds the overlay (run by the systemd path unit when pacman changes packages).

Extensions: other projects can add their own files and insertions to the same overlay. Each extension is a
folder (or a link to one) in ~/.config/caelestia-overlay.d/ holding an `overlay.json` manifest and a `shell/`
folder with its files:
  {
    "name": "jarvis",                         lowercase letters, digits, dashes
    "label": "Jarvis",                        shown in notifications
    "added": ["services/JarvisData.qml"],     files copied from shell/, must not exist in the packaged shell
    "patches": {"modules/x.qml": [{"anchor": "text found once", "insert": "text inserted before it"}]},
    "replacements": {"@PLACEHOLDER@": "value"},   applied to the added files
    "logPatterns": ["Jarvis"]                 shell log lines that count as errors of this extension
  }
An extension that is invalid, or whose insertion point disappeared, is left out (with a notification): the
Cockpit widget and the other extensions keep working. `check` notices a new, changed or removed extension.

Safety: the overlay folder is only replaced if it carries our marker; if an insertion point of the Cockpit is
missing (the packaged shell changed too much) or the restarted shell logs an error, the overlay is removed and
the packaged shell is restarted, with a desktop notification.

Usage:
  caelestia-overlay.py install [--url URL] [--open-command CMD] [--no-restart]
                                                             build the overlay, restart and verify the shell
  caelestia-overlay.py check                                 rebuild only if the packaged shell, our files or
                                                             the extensions changed
  caelestia-overlay.py extensions                            list the extensions and their state
  caelestia-overlay.py remove                                back to the packaged shell
"""

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path

CONFIG_HOME = Path(os.environ.get("XDG_CONFIG_HOME", Path.home() / ".config"))
SOURCE = Path(os.environ.get("CAELESTIA_SHELL_SOURCE", "/etc/xdg/quickshell/caelestia"))
TARGET = CONFIG_HOME / "quickshell" / "caelestia"
EXTRA = Path(__file__).resolve().parent / "shell"
EXTENSIONS = Path(os.environ.get("CAELESTIA_OVERLAY_EXTENSIONS", CONFIG_HOME / "caelestia-overlay.d"))
MARKER = ".cockpit-overlay.json"
MANIFEST = "overlay.json"
DEFAULT_URL = "http://127.0.0.1:4321"
VERIFY_SECONDS = 6
SHELL_CONFIG = CONFIG_HOME / "caelestia" / "shell.json"
UNITS = CONFIG_HOME / "systemd" / "user"
UNIT_NAME = "cockpit-caelestia"
ENTRY = {"enabled": True, "id": "cockpit"}
NAME_PATTERN = re.compile(r"^[a-z0-9][a-z0-9-]{0,40}$")

ADDED = [
    "services/CockpitData.qml",
    "modules/bar/components/CockpitWidget.qml",
    "modules/bar/popouts/CockpitPopout.qml",
]

# file → [(anchor that must appear exactly once, text inserted just before it)]
PATCHES = {
    "modules/bar/Bar.qml": [
        (
            '            DelegateChoice {\n                roleValue: "clock"',
            '            DelegateChoice {\n'
            '                roleValue: "cockpit"\n'
            "                delegate: EntryWrapper {\n"
            "                    CockpitWidget {\n"
            '                        objectName: "taskbarCockpit"\n'
            "                    }\n"
            "                }\n"
            "            }\n",
        ),
        (
            '        } else if (id === "activeWindow"',
            '        } else if (id === "cockpit") {\n'
            '            popouts.currentName = "cockpit";\n'
            "            popouts.currentCenter = (ch.item as Item).mapToItem(root, 0, (ch.item as Item).implicitHeight / 2).y ?? 0;\n"
            "            popouts.hasCurrent = true;\n",
        ),
    ],
    "modules/bar/popouts/Content.qml": [
        (
            '        Popout {\n            name: "activewindow"',
            '        Popout {\n            name: "cockpit"\n            sourceComponent: CockpitPopout {}\n        }\n\n',
        ),
    ],
}

COCKPIT_LOG_PATTERNS = ["Cockpit", "bar/Bar.qml", "popouts/Content.qml"]


class OverlayError(Exception):
    pass


@dataclass
class Extension:
    """Files added and insertions made by one contributor to the overlay (the Cockpit itself, or an extension)."""

    name: str
    label: str
    root: Path  # folder holding the added files
    added: list[str]
    patches: dict[str, list[tuple[str, str]]]
    replacements: dict[str, str] = field(default_factory=dict)
    log_patterns: list[str] = field(default_factory=list)
    manifest: Path | None = None


def notify(message: str) -> None:
    subprocess.run(["notify-send", "-a", "Cockpit", "Widget Cockpit", message], check=False)


def open_command(url: str, command: str | None) -> list[str]:
    """Command run when the widget is clicked: a custom one through sh, or the browser."""
    return ["sh", "-c", command] if command else ["xdg-open", url]


def cockpit_extension(url: str, command: str | None) -> Extension:
    return Extension(
        name="cockpit",
        label="Cockpit",
        root=EXTRA,
        added=list(ADDED),
        patches={relative: list(pairs) for relative, pairs in PATCHES.items()},
        replacements={
            "@COCKPIT_URL@": url,
            "@COCKPIT_OPEN_COMMAND@": json.dumps(open_command(url, command), ensure_ascii=False),
        },
        log_patterns=list(COCKPIT_LOG_PATTERNS),
    )


def safe_relative(path: object) -> str:
    """A path inside the shell folder: relative, no `..`, no hidden part."""
    if not isinstance(path, str) or not path or path.startswith("/") or "\\" in path:
        raise OverlayError(f"chemin invalide : {path!r}")
    parts = path.split("/")
    if any(part in ("", ".", "..") or part.startswith(".") for part in parts):
        raise OverlayError(f"chemin invalide : {path!r}")
    return path


def string_list(value: object, what: str) -> list[str]:
    if not isinstance(value, list) or not all(isinstance(item, str) and item for item in value):
        raise OverlayError(f"« {what} » doit être une liste de textes")
    return value


def parse_extension(folder: Path) -> Extension:
    """Reads and validates folder/overlay.json; raises OverlayError with a French message if anything is wrong."""
    manifest = folder / MANIFEST
    try:
        data = json.loads(manifest.read_text())
    except (OSError, json.JSONDecodeError) as error:
        raise OverlayError(f"{MANIFEST} illisible ({error})") from error
    if not isinstance(data, dict):
        raise OverlayError(f"{MANIFEST} doit contenir un objet")

    name = data.get("name")
    if not isinstance(name, str) or not NAME_PATTERN.match(name) or name == "cockpit":
        raise OverlayError(f"nom invalide : {name!r}")
    label = data.get("label", name)
    if not isinstance(label, str) or not label:
        raise OverlayError("« label » doit être un texte")

    root = folder / "shell"
    added = [safe_relative(path) for path in string_list(data.get("added", []), "added")]
    for relative in added:
        if not (root / relative).is_file():
            raise OverlayError(f"fichier ajouté introuvable : shell/{relative}")

    raw_patches = data.get("patches", {})
    if not isinstance(raw_patches, dict):
        raise OverlayError("« patches » doit être un objet")
    patches: dict[str, list[tuple[str, str]]] = {}
    for relative, items in raw_patches.items():
        relative = safe_relative(relative)
        if not isinstance(items, list) or not items:
            raise OverlayError(f"« patches » de {relative} : liste attendue")
        pairs = []
        for item in items:
            if not isinstance(item, dict) or not isinstance(item.get("anchor"), str) or not isinstance(item.get("insert"), str) or not item["anchor"]:
                raise OverlayError(f"« patches » de {relative} : objets {{anchor, insert}} attendus")
            pairs.append((item["anchor"], item["insert"]))
        patches[relative] = pairs

    replacements = data.get("replacements", {})
    if not isinstance(replacements, dict) or not all(isinstance(k, str) and k and isinstance(v, str) for k, v in replacements.items()):
        raise OverlayError("« replacements » doit associer des textes à des textes")
    log_patterns = string_list(data.get("logPatterns", [label]), "logPatterns")

    return Extension(name, label, root, added, patches, replacements, log_patterns, manifest)


def check_against_source(extension: Extension, taken: set[str]) -> None:
    """The extension's files must be new, not already added by another one, and its anchors present once."""
    for relative in extension.added:
        if (SOURCE / relative).exists():
            raise OverlayError(f"{relative} existe déjà dans Caelestia (il serait masqué)")
        if relative in taken:
            raise OverlayError(f"{relative} est déjà ajouté par une autre extension")
    for relative, pairs in extension.patches.items():
        source = SOURCE / relative
        if not source.is_file():
            raise OverlayError(f"{relative} n'existe pas dans Caelestia")
        text = source.read_text()
        for anchor, _ in pairs:
            if text.count(anchor) != 1:
                raise OverlayError(f"point d'insertion introuvable dans {relative} (caelestia-shell a changé)")


def extension_folders() -> list[Path]:
    if not EXTENSIONS.is_dir():
        return []
    return sorted(path for path in EXTENSIONS.iterdir() if (path / MANIFEST).is_file())


def load_extensions(report: bool = True) -> tuple[list[Extension], list[str]]:
    """Valid extensions (sorted by folder name) and the messages about the ones left out."""
    extensions: list[Extension] = []
    problems: list[str] = []
    taken = set(ADDED)
    for folder in extension_folders():
        try:
            extension = parse_extension(folder)
            check_against_source(extension, taken)
        except OverlayError as error:
            problems.append(f"extension {folder.name} écartée : {error}")
            continue
        taken.update(extension.added)
        extensions.append(extension)
    if report:
        for problem in problems:
            print(problem, file=sys.stderr)
    return extensions, problems


def all_patches(contributors: list[Extension]) -> dict[str, list[tuple[str, str]]]:
    patches: dict[str, list[tuple[str, str]]] = {}
    for contributor in contributors:
        for relative, pairs in contributor.patches.items():
            patches.setdefault(relative, []).extend(pairs)
    return patches


def touched(contributors: list[Extension]) -> set[str]:
    return {relative for c in contributors for relative in c.added} | set(all_patches(contributors))


def fingerprint(url: str, command: str | None = None, contributors: list[Extension] | None = None) -> str:
    """Changes when the packaged shell (files we patch, listing of mirrored folders), our files or the extensions change."""
    if contributors is None:
        contributors = [cockpit_extension(url, command), *load_extensions(report=False)[0]]
    digest = hashlib.sha256(f"{url}\n{command or ''}".encode())
    patches = all_patches(contributors)
    for relative in sorted(patches):
        digest.update((SOURCE / relative).read_bytes())
    for folder in sorted({str(Path(p).parent) for p in touched(contributors)} | {"."}):
        digest.update("\n".join(sorted(os.listdir(SOURCE / folder))).encode())
    for contributor in contributors:
        digest.update(f"\n[{contributor.name}]\n".encode())
        if contributor.manifest:
            digest.update(contributor.manifest.read_bytes())
        for relative in contributor.added:
            digest.update((contributor.root / relative).read_bytes())
    # Folders that are not valid extensions also count: fixing one must trigger a rebuild
    digest.update("\n".join(path.name for path in extension_folders()).encode())
    digest.update(Path(__file__).read_bytes())
    return digest.hexdigest()


def patched(relative: str, patches: dict[str, list[tuple[str, str]]]) -> str:
    text = (SOURCE / relative).read_text()
    for anchor, insertion in patches[relative]:
        if text.count(anchor) != 1:
            raise OverlayError(f"point d'insertion introuvable dans {relative} (caelestia-shell a changé)")
        text = text.replace(anchor, insertion + anchor)
    return text


def mirror(source: Path, target: Path, relative: str, patches: dict[str, list[tuple[str, str]]], touched_paths: set[str]) -> None:
    """Real folders on the way to touched files, symbolic links everywhere else."""
    target.mkdir()
    for entry in sorted(os.listdir(source)):
        path = f"{relative}/{entry}" if relative else entry
        if path in patches:
            (target / entry).write_text(patched(path, patches))
        elif any(t.startswith(path + "/") for t in touched_paths):
            mirror(source / entry, target / entry, path, patches, touched_paths)
        elif path not in touched_paths:
            (target / entry).symlink_to(source / entry)


def add_files(staging: Path, contributor: Extension) -> None:
    for relative in contributor.added:
        text = (contributor.root / relative).read_text()
        for placeholder, value in contributor.replacements.items():
            text = text.replace(placeholder, value)
        destination = staging / relative
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_text(text)


def owned(path: Path) -> bool:
    return (path / MARKER).is_file()


def build(url: str, command: str | None = None) -> list[Extension]:
    """Builds the overlay with the Cockpit and the valid extensions; returns the extensions used."""
    if not (SOURCE / "shell.qml").is_file():
        raise OverlayError(f"shell Caelestia introuvable dans {SOURCE}")
    if TARGET.exists() and not owned(TARGET):
        raise OverlayError(f"{TARGET} existe et n'a pas été créé par le Cockpit : rien n'est touché")
    extensions, problems = load_extensions()
    for problem in problems:
        notify(problem)
    contributors = [cockpit_extension(url, command), *extensions]
    patches = all_patches(contributors)
    touched_paths = touched(contributors)
    staging = TARGET.with_name(TARGET.name + ".cockpit-new")
    shutil.rmtree(staging, ignore_errors=True)
    staging.parent.mkdir(parents=True, exist_ok=True)
    try:
        mirror(SOURCE, staging, "", patches, touched_paths)
        for contributor in contributors:
            add_files(staging, contributor)
        state = {
            "fingerprint": fingerprint(url, command, contributors),
            "url": url,
            "openCommand": command,
            "extensions": [extension.name for extension in extensions],
            "built": time.strftime("%Y-%m-%d %H:%M"),
        }
        (staging / MARKER).write_text(json.dumps(state, indent=2, ensure_ascii=False))
    except Exception:
        shutil.rmtree(staging, ignore_errors=True)
        raise
    # Swap: the previous overlay (ours) is replaced in one rename
    previous = TARGET.with_name(TARGET.name + ".cockpit-old")
    shutil.rmtree(previous, ignore_errors=True)
    if TARGET.exists():
        TARGET.rename(previous)
    staging.rename(TARGET)
    shutil.rmtree(previous, ignore_errors=True)
    return extensions


def write_json(path: Path, data: dict) -> None:
    """Same layout as caelestia (4 spaces, characters kept as is); temporary file then rename."""
    temporary = path.with_name(path.name + ".cockpit-tmp")
    temporary.write_text(json.dumps(data, indent=4, ensure_ascii=False) + "\n")
    os.replace(temporary, path)


def set_bar_entry(present: bool) -> None:
    """Adds the "cockpit" entry after "workspaces" in shell.json bar.entries (or removes it)."""
    if not SHELL_CONFIG.is_file():
        return
    config = json.loads(SHELL_CONFIG.read_text())
    entries = config.setdefault("bar", {}).setdefault("entries", [])
    has = any(e.get("id") == ENTRY["id"] for e in entries)
    if present == has:
        return
    shutil.copy2(SHELL_CONFIG, SHELL_CONFIG.with_name(SHELL_CONFIG.name + ".bak-cockpit"))
    if present:
        after = next((i for i, e in enumerate(entries) if e.get("id") == "workspaces"), len(entries) - 1)
        entries.insert(after + 1, dict(ENTRY))
    else:
        config["bar"]["entries"] = [e for e in entries if e.get("id") != ENTRY["id"]]
    write_json(SHELL_CONFIG, config)


def set_units(present: bool) -> None:
    """systemd user units: after each pacman transaction, `check` rebuilds the overlay if caelestia-shell changed."""
    path_unit, service_unit = UNITS / f"{UNIT_NAME}.path", UNITS / f"{UNIT_NAME}.service"
    if present:
        UNITS.mkdir(parents=True, exist_ok=True)
        path_unit.write_text(
            "[Unit]\nDescription=Widget Cockpit : surveille les mises à jour de paquets\n\n"
            "[Path]\nPathChanged=/var/lib/pacman/local\n\n[Install]\nWantedBy=default.target\n"
        )
        service_unit.write_text(
            "[Unit]\nDescription=Widget Cockpit : reconstruit la surcouche de Caelestia si besoin\n\n"
            f"[Service]\nType=oneshot\nExecStart=/usr/bin/python3 {Path(__file__).resolve()} check\n"
        )
        subprocess.run(["systemctl", "--user", "daemon-reload"], check=False)
        subprocess.run(["systemctl", "--user", "enable", "--now", f"{UNIT_NAME}.path"], check=False, capture_output=True)
    else:
        subprocess.run(["systemctl", "--user", "disable", "--now", f"{UNIT_NAME}.path"], check=False, capture_output=True)
        for unit in (path_unit, service_unit):
            unit.unlink(missing_ok=True)
        subprocess.run(["systemctl", "--user", "daemon-reload"], check=False)


def remove_overlay() -> bool:
    if TARGET.exists() and owned(TARGET):
        shutil.rmtree(TARGET)
        return True
    return False


def session_locked() -> bool:
    """The lock screen is part of the shell: restarting the shell while locked kills the lock screen."""
    result = subprocess.run(["caelestia", "shell", "lock", "isLocked"], capture_output=True, text=True, timeout=10)
    return result.returncode != 0 or result.stdout.strip().lower() != "false"


def shell_instances() -> list[str]:
    result = subprocess.run(["pgrep", "-f", "^qs -c caelestia"], capture_output=True, text=True)
    return result.stdout.split()


def restart_shell() -> bool:
    """Stops every instance of the shell, then starts one through Hyprland (graphical session environment).
    Never while the session is locked: returns False, the overlay is then used at the next start of the shell."""
    if session_locked():
        print("Session verrouillée (ou état inconnu) : le shell n'est pas redémarré.")
        return False
    # `caelestia shell -r` only stops the instance of the same config path: stop them all
    subprocess.run(["pkill", "-f", "^qs -c caelestia"], check=False)
    for _ in range(20):
        if not shell_instances():
            break
        time.sleep(0.25)
    if os.environ.get("HYPRLAND_INSTANCE_SIGNATURE"):
        subprocess.run(["hyprctl", "dispatch", 'hl.dsp.exec_cmd("caelestia shell -d")'], check=False, capture_output=True)
    else:
        subprocess.Popen(["caelestia", "shell", "-d"], start_new_session=True)
    return True


def log_errors(log: str, patterns: list[str]) -> list[str]:
    """Error lines of the shell log that concern one of the patterns (or any file that failed to load)."""
    lines = [line for line in log.splitlines() if "ERROR" in line or "Failed to load" in line]
    return [line for line in lines if "Failed to load" in line or any(pattern in line for pattern in patterns)]


def shell_errors(patterns: list[str]) -> list[str]:
    time.sleep(VERIFY_SECONDS)
    log = subprocess.run(["caelestia", "shell", "-l"], capture_output=True, text=True, timeout=10).stdout
    errors = log_errors(log, patterns)
    if len(shell_instances()) != 1:
        errors.append(f"{len(shell_instances())} instances du shell au lieu d'une")
    return errors


def install(url: str, restart: bool, command: str | None = None) -> int:
    try:
        extensions = build(url, command)
    except OverlayError as error:
        removed = remove_overlay()
        if removed and restart:
            restart_shell()
        notify(f"Widget désactivé : {error}.")
        print(f"Erreur : {error}", file=sys.stderr)
        return 1
    set_bar_entry(True)
    set_units(True)
    names = ", ".join(e.label for e in extensions)
    if not restart:
        print(f"Surcouche prête dans {TARGET}{f' (extensions : {names})' if names else ''} (redémarrer le shell : caelestia shell -r)")
        return 0
    if not restart_shell():
        notify("Widget prêt : il apparaîtra au prochain démarrage du shell (session verrouillée).")
        return 0
    patterns = [p for c in [cockpit_extension(url, command), *extensions] for p in c.log_patterns]
    errors = shell_errors(patterns)
    if errors:
        remove_overlay()
        restart_shell()
        notify("Le widget a provoqué une erreur : retour au shell d'origine.")
        print("Erreurs du shell, surcouche retirée :\n" + "\n".join(errors), file=sys.stderr)
        return 1
    print(f"Widget Cockpit installé ({TARGET}){f', extensions : {names}' if names else ''}, shell redémarré sans erreur.")
    return 0


def check() -> int:
    """For the systemd path unit (and after adding an extension): rebuild only if something changed."""
    if not owned(TARGET):
        return 0
    state = json.loads((TARGET / MARKER).read_text())
    url, command = state.get("url", DEFAULT_URL), state.get("openCommand")
    try:
        if state.get("fingerprint") == fingerprint(url, command):
            return 0
    except FileNotFoundError:
        pass  # a patched file disappeared: rebuild fails below and falls back to the packaged shell
    return install(url, restart=True, command=command)


def list_extensions() -> int:
    """Prints the extensions found, and whether the current overlay uses them."""
    used = json.loads((TARGET / MARKER).read_text()).get("extensions", []) if owned(TARGET) else []
    extensions, problems = load_extensions(report=False)
    if not extensions and not problems:
        print(f"Aucune extension dans {EXTENSIONS}")
    for extension in extensions:
        state = "active" if extension.name in used else "pas encore dans la surcouche (lancer : check)"
        print(f"{extension.name} ({extension.label}) : {state}")
    for problem in problems:
        print(problem)
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Widget Cockpit dans la barre Caelestia")
    sub = parser.add_subparsers(dest="command", required=True)
    install_parser = sub.add_parser("install", help="construire la surcouche, redémarrer et vérifier le shell")
    install_parser.add_argument("--url", default=DEFAULT_URL, help=f"adresse du Cockpit (défaut : {DEFAULT_URL})")
    install_parser.add_argument("--open-command", help="commande lancée au clic (par défaut : ouvrir l'adresse dans le navigateur)")
    install_parser.add_argument("--no-restart", action="store_true", help="ne pas redémarrer le shell")
    sub.add_parser("check", help="reconstruire seulement si caelestia-shell, nos fichiers ou les extensions ont changé")
    sub.add_parser("extensions", help=f"lister les extensions de {EXTENSIONS}")
    sub.add_parser("remove", help="retirer la surcouche et revenir au shell d'origine")
    args = parser.parse_args()

    if args.command == "install":
        return install(args.url, restart=not args.no_restart, command=args.open_command)
    if args.command == "check":
        return check()
    if args.command == "extensions":
        return list_extensions()
    set_units(False)
    set_bar_entry(False)
    if remove_overlay():
        restart_shell()
        print("Surcouche retirée, shell d'origine redémarré.")
    else:
        print("Aucune surcouche du Cockpit à retirer.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
