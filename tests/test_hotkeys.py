import unittest

from src.cryotask.core.hotkeys import (
    MOD_ALT,
    MOD_CONTROL,
    MOD_SHIFT,
    MOD_WIN,
    parse_hotkey,
)


class TestParseHotkey(unittest.TestCase):
    def test_valid_modifier_and_letter(self):
        self.assertEqual(parse_hotkey("Ctrl+Alt+M"), (MOD_CONTROL | MOD_ALT, ord("M")))

    def test_valid_modifier_and_function_key(self):
        self.assertEqual(
            parse_hotkey("Ctrl+Shift+F9"),
            (MOD_CONTROL | MOD_SHIFT, 0x70 + 8),
        )

    def test_case_insensitivity_and_aliases(self):
        self.assertEqual(
            parse_hotkey("control + alt + shift + super + a"),
            (MOD_CONTROL | MOD_ALT | MOD_SHIFT | MOD_WIN, ord("A")),
        )
        self.assertEqual(
            parse_hotkey("win+9"),
            (MOD_WIN, ord("9")),
        )

    def test_digits_and_special_keys(self):
        self.assertEqual(parse_hotkey("Alt+0"), (MOD_ALT, ord("0")))
        self.assertEqual(parse_hotkey("Ctrl+Space"), (MOD_CONTROL, 0x20))
        self.assertEqual(parse_hotkey("Ctrl+Enter"), (MOD_CONTROL, 0x0D))
        self.assertEqual(parse_hotkey("Alt+Tab"), (MOD_ALT, 0x09))
        self.assertEqual(parse_hotkey("Ctrl+Home"), (MOD_CONTROL, 0x24))
        self.assertEqual(parse_hotkey("Ctrl+End"), (MOD_CONTROL, 0x23))
        self.assertEqual(parse_hotkey("Ctrl+PgUp"), (MOD_CONTROL, 0x21))
        self.assertEqual(parse_hotkey("Ctrl+PgDn"), (MOD_CONTROL, 0x22))
        self.assertEqual(parse_hotkey("Ctrl+Insert"), (MOD_CONTROL, 0x2D))
        self.assertEqual(parse_hotkey("Ctrl+Delete"), (MOD_CONTROL, 0x2E))

    def test_function_key_bounds(self):
        self.assertEqual(parse_hotkey("Ctrl+F1"), (MOD_CONTROL, 0x70))
        self.assertEqual(parse_hotkey("Ctrl+F24"), (MOD_CONTROL, 0x87))
        with self.assertRaises(ValueError):
            parse_hotkey("Ctrl+F0")
        with self.assertRaises(ValueError):
            parse_hotkey("Ctrl+F25")

    def test_invalid_inputs_raise_value_error(self):
        invalid_combos = [
            "",
            "   ",
            "Ctrl+Alt",
            "M",
            "Ctrl+Alt+M+N",
            "Ctrl+M+M",
            "Meta+M",
            "Ctrl+UnknownKey",
            "Ctrl++M",
            "Ctrl+",
        ]
        for combo in invalid_combos:
            with self.subTest(combo=combo):
                with self.assertRaises(ValueError):
                    parse_hotkey(combo)


if __name__ == "__main__":
    unittest.main()
