"""Install and verify VITAL on a fresh, dedicated Android emulator only."""
import argparse
import json
import re
import subprocess
import tempfile
import time
import xml.etree.ElementTree as ET
from pathlib import Path

PACKAGE = "dev.vitalapp.vital"
DUMP = "/data/local/tmp/vital-ui.xml"


def adb(serial, *args, check=True):
    result = subprocess.run(
        ["adb", "-s", serial, *args],
        capture_output=True, timeout=180, check=check, text=True,
    )
    return result.stdout.strip()


def control_center(xml, label, packages=(PACKAGE,)):
    for node in ET.fromstring(xml).iter("node"):
        if node.get("package") not in packages:
            continue
        resource_id = node.get("resource-id", "").rsplit("/", 1)[-1]
        labels = {
            entry.strip()
            for key in ("content-desc", "text")
            for entry in node.get(key, "").splitlines()
        }
        if label != resource_id and label not in labels:
            continue
        coordinates = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.get("bounds", ""))
        if coordinates:
            left, top, right, bottom = map(int, coordinates.groups())
            if left < right and top < bottom:
                return (left + right) // 2, (top + bottom) // 2
    return None


def hierarchy_xml(output):
    try:
        return output if ET.fromstring(output).tag == "hierarchy" else ""
    except ET.ParseError:
        # uiautomator can miss an idle window while Android is still drawing.
        return ""


def ui_snapshot(serial):
    adb(serial, "shell", "rm", "-f", DUMP)
    adb(serial, "shell", "uiautomator", "dump", DUMP, check=False)
    return hierarchy_xml(adb(serial, "exec-out", "cat", DUMP, check=False))


def await_control(serial, label, *, packages=(PACKAGE,), seconds=75):
    deadline = time.monotonic() + seconds
    last_xml = ""
    while time.monotonic() < deadline:
        xml = ui_snapshot(serial)
        if xml:
            last_xml = xml
            pos = control_center(xml, label, packages)
            if pos:
                return pos
        time.sleep(1)
    if last_xml:
        # The runner accepts only a fresh, isolated emulator with synthetic test data.
        for node in list(ET.fromstring(last_xml).iter("node"))[:50]:
            print({key: node.get(key) for key in
                   ("package", "resource-id", "text", "content-desc", "focused")}, flush=True)
    activity = adb(serial, "shell", "dumpsys", "activity", "activities", check=False)
    print("\n".join(line for line in activity.splitlines() if "ResumedActivity" in line), flush=True)
    crash_log = adb(serial, "shell", "logcat", "-b", "crash", "-d", "-t", "80", check=False)
    if crash_log:
        print(crash_log, flush=True)
    raise RuntimeError(f"VITAL did not show the expected control {label!r}.")


def tap(serial, point):
    adb(serial, "shell", "input", "tap", *(str(value) for value in point))


def swipe_up(serial):
    size = adb(serial, "shell", "wm", "size")
    screens = re.findall(r"(\d+)x(\d+)", size)
    if not screens:
        raise RuntimeError("Could not determine emulator display bounds.")
    width, height = map(int, screens[-1])
    center = str(width // 2)
    adb(serial, "shell", "input", "swipe", center, str(height * 68 // 100),
        center, str(height * 38 // 100), "350")


def fill_field(serial, identifier, value):
    for _ in range(8):
        xml = ui_snapshot(serial)
        point = control_center(xml, identifier) if xml else None
        if point:
            tap(serial, point)
            time.sleep(0.5)
            adb(serial, "shell", "input", "text", value)
            time.sleep(0.3)
            ime = adb(serial, "shell", "dumpsys", "input_method")
            if "mInputShown=true" in ime or "mIsInputViewShown=true" in ime:
                adb(serial, "shell", "input", "keyevent", "KEYCODE_BACK")
            return
        swipe_up(serial)
    raise RuntimeError(f"VITAL did not show test field {identifier!r}.")


def enter_weight(serial):
    # Synthetic values exist only in this disposable test emulator.
    tap(serial, await_control(serial, "GET STARTED"))
    for key, value in {
        "name": "RuntimeTest", "age": "30", "metabolic": "1", "height": "175",
        "start": "75", "goal": "75", "activity": "1.2",
        "aim": "maintenance", "protein": "80",
    }.items():
        fill_field(serial, "vital-profile-" + key, value)
    tap(serial, await_control(serial, "Save"))
    tap(serial, await_control(serial, "vital-nav-progress"))
    log_weight(serial, "73.4")


def log_weight(serial, value):
    tap(serial, await_control(serial, "LOG WEIGHT"))
    fill_field(serial, "vital-weight-kg", value)
    tap(serial, await_control(serial, "Save"))
    await_control(serial, f"{value} kg → 75 kg")


def launch(serial):
    # am start -W can time out before Flutter draws on a cold CI emulator.
    # The caller must still prove launch by waiting for a visible VITAL control.
    output = adb(serial, "shell", "am", "start", "-n", f"{PACKAGE}/.MainActivity")
    if "Starting: Intent" not in output or re.search(r"(?im)^error\b", output):
        raise RuntimeError(f"Android declined to start VITAL: {output}")


def read_version_code(package_dump):
    match = re.search(r"(?m)^\s*versionCode=(\d+)\b", package_dump)
    if not match:
        raise RuntimeError("Could not verify the installed VITAL version code.")
    return int(match[1])


def installed_version(serial):
    return read_version_code(adb(serial, "shell", "dumpsys", "package", PACKAGE))


def observable_boot(serial):
    boot_id = adb(serial, "shell", "cat", "/proc/sys/kernel/random/boot_id", check=False)
    if re.fullmatch(r"[0-9a-fA-F-]{36}", boot_id):
        return boot_id
    init_time = adb(serial, "shell", "getprop", "ro.boottime.init", check=False)
    return init_time if init_time.isdecimal() else ""


DOCUMENTS_UI = ("com.android.documentsui", "com.google.android.documentsui")


def open_menu(serial, entry):
    tap(serial, await_control(serial, "Show menu"))
    tap(serial, await_control(serial, entry))


def choose_download(serial, name):
    open_menu(serial, "Restore backup")
    navigation = await_control(serial, "Show roots", packages=DOCUMENTS_UI)
    tap(serial, navigation)
    tap(serial, await_control(serial, "Downloads", packages=DOCUMENTS_UI))
    tap(serial, await_control(serial, name, packages=DOCUMENTS_UI))


def assert_backup_weight(contents):
    records = json.loads(contents)["records"]
    weights = [row["data"]["kg"] for row in records if row["kind"] == "Weight"]
    if weights != [73.4]:
        raise RuntimeError("The VITAL export did not contain the recorded weigh-in.")


def assert_backup_round_trip(serial):
    # Export through VITAL. Read the resulting private cache only via the debug
    # package sandbox on this disposable emulator; no external share target.
    open_menu(serial, "Full backup")
    deadline = time.monotonic() + 30
    contents = ""
    while time.monotonic() < deadline:
        contents = adb(serial, "shell", "run-as", PACKAGE, "cat",
                       "cache/vital_backup.json", check=False)
        if contents.startswith("{"):
            break
        time.sleep(1)
    assert_backup_weight(contents)
    print("Android created a VITAL backup containing the real test weigh-in.", flush=True)

    adb(serial, "shell", "input", "keyevent", "KEYCODE_BACK")
    adb(serial, "shell", "am", "force-stop", PACKAGE)
    launch(serial)
    tap(serial, await_control(serial, "vital-nav-progress"))
    log_weight(serial, "76.2")
    valid_name = "vital_round_trip.json"
    invalid_name = "vital_invalid_round_trip.json"
    with tempfile.TemporaryDirectory() as directory:
        valid = Path(directory, valid_name)
        invalid = Path(directory, invalid_name)
        valid.write_text(contents, encoding="utf-8")
        malformed = json.loads(contents)
        malformed["records"].append({"kind": "Weight", "day": "2025-02-29", "data": {"kg": 85}})
        invalid.write_text(json.dumps(malformed), encoding="utf-8")
        adb(serial, "push", str(valid), f"/sdcard/Download/{valid_name}")
        adb(serial, "push", str(invalid), f"/sdcard/Download/{invalid_name}")

    choose_download(serial, invalid_name)
    await_control(serial, "Restore failed: A record contains an invalid date.")
    await_control(serial, "76.2 kg → 75 kg")
    print("Android rejected an invalid backup without replacing existing records.", flush=True)

    choose_download(serial, valid_name)
    await_control(serial, "Replace all records?")
    tap(serial, await_control(serial, "Restore"))
    await_control(serial, "73.4 kg → 75 kg")
    adb(serial, "shell", "am", "force-stop", PACKAGE)
    launch(serial)
    tap(serial, await_control(serial, "vital-nav-progress"))
    await_control(serial, "73.4 kg → 75 kg")
    print("An exported weigh-in was restored offline and survived a VITAL restart.", flush=True)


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

    # Keep the long first-run form visible in this emulator test viewport.
    adb(serial, "shell", "wm", "size", "1080x2400")
    adb(serial, "shell", "wm", "density", "240")
    await_control(serial, "GET STARTED")
    enter_weight(serial)
    before = installed_version(serial)
    adb(serial, "shell", "am", "force-stop", PACKAGE)
    adb(serial, "install", "-r", upgrade)
    after = installed_version(serial)
    if after != before + 1:
        raise RuntimeError(f"Expected a version upgrade, but observed {before} → {after}.")
    launch(serial)
    await_control(serial, "Switch to light theme")
    print(f"The saved theme survived the offline APK upgrade {before} → {after}.", flush=True)
    tap(serial, await_control(serial, "vital-nav-progress"))
    await_control(serial, "73.4 kg → 75 kg")
    print("A weigh-in entered through VITAL survived the offline Android upgrade.", flush=True)

    previous_boot = observable_boot(serial)
    if not previous_boot:
        raise RuntimeError("Could not read a boot marker on the test emulator.")
    adb(serial, "reboot")
    adb(serial, "wait-for-device")
    deadline = time.monotonic() + 150
    while time.monotonic() < deadline:
        boot = observable_boot(serial)
        completed = adb(serial, "shell", "getprop", "sys.boot_completed", check=False)
        if boot and boot != previous_boot and completed == "1":
            break
        time.sleep(2)
    else:
        raise RuntimeError("Could not verify a complete Android device reboot.")
    adb(serial, "shell", "input", "keyevent", "KEYCODE_WAKEUP")
    adb(serial, "shell", "wm", "dismiss-keyguard")
    if adb(serial, "shell", "settings", "get", "global", "airplane_mode_on") != "1":
        raise RuntimeError("Airplane mode did not persist through the Android reboot.")
    launch(serial)
    await_control(serial, "Switch to light theme")
    tap(serial, await_control(serial, "vital-nav-progress"))
    await_control(serial, "73.4 kg → 75 kg")
    print("The recorded weigh-in survived a full Android device reboot offline.", flush=True)
    if adb(serial, "shell", "pm", "path", "com.android.chrome", check=False):
        print("The emulator image includes Android Chrome for PWA verification.", flush=True)

    assert_backup_round_trip(serial)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("serial")
    parser.add_argument("apk")
    parser.add_argument("upgrade")
    options = parser.parse_args()
    run(options.serial, options.apk, options.upgrade)
