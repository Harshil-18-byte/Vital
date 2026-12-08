import unittest
from unittest.mock import patch

from verify_android_runtime import control_center, launch, PACKAGE, read_version_code


class UiHierarchyTest(unittest.TestCase):
    def test_target_is_in_vital_and_has_visible_bounds(self):
        label = "Switch to dark theme"
        xml = f"""<hierarchy>
          <node package="other.app" text="{label}" bounds="[5,5][20,20]" />
          <node package="{PACKAGE}" content-desc="{label}" bounds="[0,0][0,0]" />
          <node package="{PACKAGE}" content-desc="{label}" bounds="[10,20][30,60]" />
        </hierarchy>"""
        self.assertEqual(control_center(xml, label), (20, 40))
        self.assertIsNone(control_center(xml, "Switch to light theme"))


    def test_version_is_read_from_android_package_metadata(self):
        self.assertEqual(read_version_code("  versionCode=12 minSdk=24 targetSdk=36"), 12)
        with self.assertRaisesRegex(RuntimeError, "verify the installed"):
            read_version_code("  versionName=1.2.3")

    def test_target_matches_native_field_ids_and_multiline_accessibility(self):
        xml = f"""<hierarchy>
          <node package="{PACKAGE}" resource-id="{PACKAGE}:id/vital-weight-kg"
            bounds="[12,20][28,80]" />
          <node package="{PACKAGE}" content-desc="Progress&#10;Tab 4 of 5"
            bounds="[20,40][60,80]" />
        </hierarchy>"""
        self.assertEqual(control_center(xml, "vital-weight-kg"), (20, 50))
        self.assertEqual(control_center(xml, "Progress"), (40, 60))
        self.assertIsNone(control_center(xml, "Pro"))


class LaunchTest(unittest.TestCase):
    @patch("verify_android_runtime.adb")
    def test_start_does_not_depend_on_android_draw_timeout(self, adb):
        adb.return_value = f"Starting: Intent {{ cmp={PACKAGE}/.MainActivity }}"
        launch("emulator-5554")
        adb.assert_called_once_with(
            "emulator-5554", "shell", "am", "start", "-n", f"{PACKAGE}/.MainActivity"
        )

    @patch("verify_android_runtime.adb")
    def test_rejected_start_still_fails(self, adb):
        adb.return_value = "Starting: Intent {}\nError type 3"
        with self.assertRaisesRegex(RuntimeError, "declined to start"):
            launch("emulator-5554")
