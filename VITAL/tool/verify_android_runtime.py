"""Install and verify VITAL on a fresh, dedicated Android emulator only."""
import argparse
import re
import subprocess
import time
import xml.etree.ElementTree as ET

PACKAGE = "dev.vitalapp.vital"
DUMP = "/data/local/tmp/vital-ui.xml"


def adb(serial, *args, check=True):
    result = subprocess.run(
        ["adb", "-s", serial, *args],
        capture_output=True, timeout=180, check=check, text=True,
    )
    return result.stdout.strip()


def control_center(xml, label):
    for node in ET.fromstring(xml).iter("node"):
        if node.get("package") != PACKAGE:
            continue
        if label not in (node.get("content-desc"), node.get("text")):
            continue
        coordinates = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.get("bounds", ""))
        if coordinates:
            left, top, right, bottom = map(int, coordinates.groups())
            if left < right and top < bottom:
                return (left + right) // 2, (top + bottom) // 2
    return None


def await_control(serial, label):
    deadline = time.monotonic() + 40
    while time.monotonic() < deadline:
        adb(serial, "shell", "rm", "-f", DUMP)
        adb(serial, "shell", "uiautomator", "dump", DUMP, check=False)
        xml = adb(serial, "exec-out", "cat", DUMP, check=False)
        if xml:
            pos = control_center(xml, label)
            if pos:
                return pos
        time.sleep(1)
    raise RuntimeError(f"VITAL did not show {label!r} after launch.")


def launch(serial):
    output = adb(serial, "shell", "am", "start", "-W", "-n", f"{PACKAGE}/.MainActivity")
    if "Status: ok" not in output:
        raise RuntimeError(f"VITAL failed to launch: {output}")


def read_version_code(package_dump):
    match = re.search(r"(?m)^\s*versionCode=(\d+)\b", package_dump)
    if not match:
        raise RuntimeError("Could not verify the installed VITAL version code.")
    return int(match[1])


def installed_version(serial):
    return read_version_code(adb(serial, "shell", "dumpsys", "package", PACKAGE))


def run(serial, apk, upgrade):
    if not re.fullmatch(r"emulator-\d+", serial) or adb(
        serial, "shell", "getprop", "ro.kernel.qemu"
    ) != "1":
        raise RuntimeError("Use an isolated Android emulator, not a physical device.")
    if adb(serial, "shell", "pm", "path", PACKAGE, check=False):
        raise RuntimeError("Start a fresh emulator; existing VITAL records were not changed.")

    adb(serial, "shell", "cmd", "connectivity", "airplane-mode", "enable")
    adb(serial, "shell", "svc", "wifi", "disable")
    if adb(serial, "shell", "settings", "get", "global", "airplane_mode_on") != "1":
        raise RuntimeError("The emulator could not be placed offline.")
    adb(serial, "install", apk)
    launch(serial)
    await_control(serial, "GET STARTED")
    x, y = await_control(serial, "Switch to dark theme")
    adb(serial, "shell", "input", "tap", str(x), str(y))
    await_control(serial, "Switch to light theme")
    print("VITAL APK installed, opened offline, and saved the dark theme.", flush=True)

    adb(serial, "shell", "am", "force-stop", PACKAGE)
    launch(serial)
    await_control(serial, "Switch to light theme")
    print("The saved theme survived a full VITAL process stop and offline relaunch.", flush=True)

    adb(serial, "shell", "am", "force-stop", PACKAGE)
    adb(serial, "install", "-r", apk)
    launch(serial)
    await_control(serial, "Switch to light theme")
    print("The saved theme survived reinstalling the same signed APK in place.", flush=True)

    before = installed_version(serial)
    adb(serial, "shell", "am", "force-stop", PACKAGE)
    adb(serial, "install", "-r", upgrade)
    after = installed_version(serial)
    if after != before + 1:
        raise RuntimeError(f"Expected a version upgrade, but observed {before} → {after}.")
    launch(serial)
    await_control(serial, "Switch to light theme")
    print(f"The saved theme survived the offline APK upgrade {before} → {after}.", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("serial")
    parser.add_argument("apk")
    parser.add_argument("upgrade")
    options = parser.parse_args()
    run(options.serial, options.apk, options.upgrade)
