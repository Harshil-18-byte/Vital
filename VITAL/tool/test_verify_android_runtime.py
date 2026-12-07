import unittest

from verify_android_runtime import control_center, PACKAGE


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
