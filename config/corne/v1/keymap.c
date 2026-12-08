/*
 * Corne (crkbd/rev1) — "jim"
 *
 * Rewritten for modern QMK, mirroring the Lily58 ZMK layout (lily58-config):
 *   base  = letters + mods + thumb (Lily58 default, minus its number row)
 *   lower = symbols + F-keys (Lily58 lower, minus Bluetooth)
 *   raise = numbers + arrows + F-keys (Lily58 raise)
 *   adjust = reset + RGB (reached by holding lower + raise)
 *
 * LAYOUT_split_3x6_3 (42 keys). Thumb order: left-outer, left-mid, left-inner,
 * right-inner, right-mid, right-outer.
 */

#include QMK_KEYBOARD_H

enum layer_names {
    _QWERTY,
    _LOWER,
    _RAISE,
    _ADJUST,
};

const uint16_t PROGMEM keymaps[][MATRIX_ROWS][MATRIX_COLS] = {
    /* Base — QWERTY (mirrors Lily58 default, number row moved to RAISE) */
    [_QWERTY] = LAYOUT_split_3x6_3(
        KC_TAB    , KC_Q      , KC_W      , KC_E      , KC_R      , KC_T      , KC_Y      , KC_U      , KC_I      , KC_O      , KC_P      , KC_MINS   ,
        KC_LCTL   , KC_A      , KC_S      , KC_D      , KC_F      , KC_G      , KC_H      , KC_J      , KC_K      , KC_L      , KC_SCLN   , KC_QUOT   ,
        KC_LSFT   , KC_Z      , KC_X      , KC_C      , KC_V      , KC_B      , KC_N      , KC_M      , KC_COMM   , KC_DOT    , KC_SLSH   , KC_RSFT   ,
                          KC_LALT   , MO(_RAISE), KC_LGUI   , KC_SPC    , MO(_LOWER), KC_ENT    
    ),

    /* Lower — symbols + F-keys (mirrors Lily58 lower, Bluetooth dropped) */
    [_LOWER] = LAYOUT_split_3x6_3(
        KC_F1   , KC_F2   , KC_F3   , KC_F4   , KC_F5   , KC_F6   , KC_F7   , KC_F8   , KC_F9   , KC_F10  , KC_F11  , KC_F12  ,
        KC_GRV  , KC_EXLM , KC_AT   , KC_HASH , KC_DLR  , KC_PERC , KC_CIRC , KC_AMPR , KC_ASTR , KC_LPRN , KC_RPRN , KC_TILD ,
        KC_ESC  , XXXXXXX , XXXXXXX , XXXXXXX , XXXXXXX , XXXXXXX , KC_MINS , KC_PLUS , KC_LBRC , KC_RBRC , KC_BSLS , KC_PIPE ,
                          _______ , _______ , _______ , _______ , _______ , _______ 
    ),

    /* Raise — numbers + arrows + F-keys (mirrors Lily58 raise) */
    [_RAISE] = LAYOUT_split_3x6_3(
        KC_GRV  , KC_1    , KC_2    , KC_3    , KC_4    , KC_5    , KC_6    , KC_7    , KC_8    , KC_9    , KC_0    , KC_BSPC ,
        KC_F1   , KC_F2   , KC_F3   , KC_F4   , KC_F5   , KC_F6   , XXXXXXX , KC_LEFT , KC_RGHT , KC_UP   , KC_DOWN , XXXXXXX ,
        KC_F7   , KC_F8   , KC_F9   , KC_F10  , KC_F11  , KC_F12  , KC_PLUS , KC_MINS , KC_EQL  , KC_LBRC , KC_RBRC , KC_BSLS ,
                          _______ , _______ , _______ , _______ , _______ , _______ 
    ),

    /* Adjust — reset + RGB Matrix (hold lower + raise together) */
    [_ADJUST] = LAYOUT_split_3x6_3(
        QK_BOOT , XXXXXXX , XXXXXXX , XXXXXXX , XXXXXXX , XXXXXXX , XXXXXXX , XXXXXXX , XXXXXXX , XXXXXXX , XXXXXXX , XXXXXXX ,
        RM_TOGG , RM_NEXT , RM_HUEU , RM_SATU , RM_VALU , XXXXXXX , XXXXXXX , XXXXXXX , XXXXXXX , XXXXXXX , XXXXXXX , XXXXXXX ,
        RM_PREV , RM_HUED , RM_SATD , RM_VALD , XXXXXXX , XXXXXXX , XXXXXXX , XXXXXXX , XXXXXXX , XXXXXXX , XXXXXXX , XXXXXXX ,
                          _______ , _______ , _______ , _______ , _______ , _______ 
    ),
};

/* Lower + Raise together = Adjust */
layer_state_t layer_state_set_user(layer_state_t state) {
    return update_tri_layer_state(state, _LOWER, _RAISE, _ADJUST);
}

#ifdef OLED_ENABLE

static char keylog_str[24] = {};
static uint8_t keylog_str_idx = 0;

/* keycode -> character for KC_A (0x04) .. KC_SLASH (0x38) */
const char code_to_name[53] = {
    'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm',
    'n', 'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z',
    '1', '2', '3', '4', '5', '6', '7', '8', '9', '0',
    'R', 'E', 'B', 'T', ' ', '-', '=', '[', ']', '\\',
    '#', ';', '\'', '`', ',', '.', '/'
};

void add_keylog(uint16_t keycode, keyrecord_t *record) {
    if (!record->event.pressed) {
        return;
    }
    uint16_t base = keycode;
    if (base >= QK_MOD_TAP && base <= QK_MOD_TAP_MAX) {
        base &= 0xFF;
    } else if (base >= QK_LAYER_TAP && base <= QK_LAYER_TAP_MAX) {
        base &= 0xFF;
    }
    if (base >= KC_A && base <= KC_SLASH) {
        keylog_str[keylog_str_idx] = code_to_name[base - KC_A];
        keylog_str_idx              = (keylog_str_idx + 1) % (sizeof(keylog_str) - 1);
        keylog_str[keylog_str_idx]  = '\0';
    }
}

const char *read_layer_name(void) {
    switch (get_highest_layer(layer_state)) {
        case _QWERTY:
            return "Qwerty";
        case _LOWER:
            return "Lower";
        case _RAISE:
            return "Raise";
        case _ADJUST:
            return "Adjust";
        default:
            return "?";
    }
}

bool oled_task_user(void) {
    if (is_keyboard_master()) {
        oled_write_ln(read_layer_name(), false);
        oled_write(keylog_str, false);
    } else {
        oled_write_ln(read_layer_name(), false);
    }
    return false;
}
#endif /* OLED_ENABLE */

bool process_record_user(uint16_t keycode, keyrecord_t *record) {
#ifdef OLED_ENABLE
    add_keylog(keycode, record);
#else
    (void)keycode;
    (void)record;
#endif
    return true;
}
