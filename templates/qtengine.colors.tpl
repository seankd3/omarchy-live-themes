# {{ display_name }} for Qt apps through qtengine ({{ mode }}): generated from
# colors.toml by tools/theme-build.py. Window, view, and header planes are
# glass_base with glass_raised alternate rows; buttons and tooltips are solid
# surfaces >= 10/255 off every glass shade. Each set is written for the
# Inactive group too, since KColorScheme reads that subgroup instead of falling
# back to the normal one.

[General]
ColorScheme=Omarchy
Name=Omarchy

[KDE]
contrast=0

[ColorEffects:Disabled]
Enable=true
IntensityEffect=0
ColorEffect=0
ContrastEffect=1
ContrastAmount=0.55

[ColorEffects:Inactive]
Enable=false
ChangeSelectionColor=false

[Colors:Window]
BackgroundNormal={{ glass_base_rgb }}
BackgroundAlternate={{ glass_raised_rgb }}
ForegroundNormal={{ text_base_rgb }}
ForegroundInactive={{ text_muted_rgb }}
ForegroundActive={{ text_accent_rgb }}
ForegroundLink={{ text_accent_rgb }}
ForegroundVisited={{ syntax_magenta_rgb }}
ForegroundNegative={{ status_error_rgb }}
ForegroundNeutral={{ status_warning_rgb }}
ForegroundPositive={{ status_success_rgb }}
DecorationFocus={{ focus_rgb }}
DecorationHover={{ line_control_rgb }}

[Colors:Window][Inactive]
BackgroundNormal={{ glass_base_rgb }}
BackgroundAlternate={{ glass_raised_rgb }}
ForegroundNormal={{ text_base_rgb }}
ForegroundInactive={{ text_muted_rgb }}
ForegroundActive={{ text_accent_rgb }}
ForegroundLink={{ text_accent_rgb }}
ForegroundVisited={{ syntax_magenta_rgb }}
ForegroundNegative={{ status_error_rgb }}
ForegroundNeutral={{ status_warning_rgb }}
ForegroundPositive={{ status_success_rgb }}
DecorationFocus={{ focus_rgb }}
DecorationHover={{ line_control_rgb }}

[Colors:View]
BackgroundNormal={{ glass_base_rgb }}
BackgroundAlternate={{ glass_raised_rgb }}
ForegroundNormal={{ text_base_rgb }}
ForegroundInactive={{ text_muted_rgb }}
ForegroundActive={{ text_accent_rgb }}
ForegroundLink={{ text_accent_rgb }}
ForegroundVisited={{ syntax_magenta_rgb }}
ForegroundNegative={{ status_error_rgb }}
ForegroundNeutral={{ status_warning_rgb }}
ForegroundPositive={{ status_success_rgb }}
DecorationFocus={{ focus_rgb }}
DecorationHover={{ line_control_rgb }}

[Colors:View][Inactive]
BackgroundNormal={{ glass_base_rgb }}
BackgroundAlternate={{ glass_raised_rgb }}
ForegroundNormal={{ text_base_rgb }}
ForegroundInactive={{ text_muted_rgb }}
ForegroundActive={{ text_accent_rgb }}
ForegroundLink={{ text_accent_rgb }}
ForegroundVisited={{ syntax_magenta_rgb }}
ForegroundNegative={{ status_error_rgb }}
ForegroundNeutral={{ status_warning_rgb }}
ForegroundPositive={{ status_success_rgb }}
DecorationFocus={{ focus_rgb }}
DecorationHover={{ line_control_rgb }}

[Colors:Button]
BackgroundNormal={{ surface_base_rgb }}
BackgroundAlternate={{ surface_base_rgb }}
ForegroundNormal={{ text_base_rgb }}
ForegroundInactive={{ text_muted_rgb }}
ForegroundActive={{ text_accent_rgb }}
ForegroundLink={{ text_accent_rgb }}
ForegroundVisited={{ syntax_magenta_rgb }}
ForegroundNegative={{ status_error_rgb }}
ForegroundNeutral={{ status_warning_rgb }}
ForegroundPositive={{ status_success_rgb }}
DecorationFocus={{ focus_rgb }}
DecorationHover={{ line_control_rgb }}

[Colors:Button][Inactive]
BackgroundNormal={{ surface_base_rgb }}
BackgroundAlternate={{ surface_base_rgb }}
ForegroundNormal={{ text_base_rgb }}
ForegroundInactive={{ text_muted_rgb }}
ForegroundActive={{ text_accent_rgb }}
ForegroundLink={{ text_accent_rgb }}
ForegroundVisited={{ syntax_magenta_rgb }}
ForegroundNegative={{ status_error_rgb }}
ForegroundNeutral={{ status_warning_rgb }}
ForegroundPositive={{ status_success_rgb }}
DecorationFocus={{ focus_rgb }}
DecorationHover={{ line_control_rgb }}

[Colors:Tooltip]
BackgroundNormal={{ surface_overlay_rgb }}
BackgroundAlternate={{ surface_overlay_rgb }}
ForegroundNormal={{ text_base_rgb }}
ForegroundInactive={{ text_muted_rgb }}
ForegroundActive={{ text_accent_rgb }}
ForegroundLink={{ text_accent_rgb }}
ForegroundVisited={{ syntax_magenta_rgb }}
ForegroundNegative={{ status_error_rgb }}
ForegroundNeutral={{ status_warning_rgb }}
ForegroundPositive={{ status_success_rgb }}
DecorationFocus={{ focus_rgb }}
DecorationHover={{ line_control_rgb }}

[Colors:Tooltip][Inactive]
BackgroundNormal={{ surface_overlay_rgb }}
BackgroundAlternate={{ surface_overlay_rgb }}
ForegroundNormal={{ text_base_rgb }}
ForegroundInactive={{ text_muted_rgb }}
ForegroundActive={{ text_accent_rgb }}
ForegroundLink={{ text_accent_rgb }}
ForegroundVisited={{ syntax_magenta_rgb }}
ForegroundNegative={{ status_error_rgb }}
ForegroundNeutral={{ status_warning_rgb }}
ForegroundPositive={{ status_success_rgb }}
DecorationFocus={{ focus_rgb }}
DecorationHover={{ line_control_rgb }}

[Colors:Header]
BackgroundNormal={{ glass_base_rgb }}
BackgroundAlternate={{ glass_raised_rgb }}
ForegroundNormal={{ text_base_rgb }}
ForegroundInactive={{ text_muted_rgb }}
ForegroundActive={{ text_accent_rgb }}
ForegroundLink={{ text_accent_rgb }}
ForegroundVisited={{ syntax_magenta_rgb }}
ForegroundNegative={{ status_error_rgb }}
ForegroundNeutral={{ status_warning_rgb }}
ForegroundPositive={{ status_success_rgb }}
DecorationFocus={{ focus_rgb }}
DecorationHover={{ line_control_rgb }}

[Colors:Header][Inactive]
BackgroundNormal={{ glass_base_rgb }}
BackgroundAlternate={{ glass_raised_rgb }}
ForegroundNormal={{ text_base_rgb }}
ForegroundInactive={{ text_muted_rgb }}
ForegroundActive={{ text_accent_rgb }}
ForegroundLink={{ text_accent_rgb }}
ForegroundVisited={{ syntax_magenta_rgb }}
ForegroundNegative={{ status_error_rgb }}
ForegroundNeutral={{ status_warning_rgb }}
ForegroundPositive={{ status_success_rgb }}
DecorationFocus={{ focus_rgb }}
DecorationHover={{ line_control_rgb }}

[Colors:Complementary]
BackgroundNormal={{ glass_base_rgb }}
BackgroundAlternate={{ glass_raised_rgb }}
ForegroundNormal={{ text_base_rgb }}
ForegroundInactive={{ text_muted_rgb }}
ForegroundActive={{ text_accent_rgb }}
ForegroundLink={{ text_accent_rgb }}
ForegroundVisited={{ syntax_magenta_rgb }}
ForegroundNegative={{ status_error_rgb }}
ForegroundNeutral={{ status_warning_rgb }}
ForegroundPositive={{ status_success_rgb }}
DecorationFocus={{ focus_rgb }}
DecorationHover={{ line_control_rgb }}

[Colors:Complementary][Inactive]
BackgroundNormal={{ glass_base_rgb }}
BackgroundAlternate={{ glass_raised_rgb }}
ForegroundNormal={{ text_base_rgb }}
ForegroundInactive={{ text_muted_rgb }}
ForegroundActive={{ text_accent_rgb }}
ForegroundLink={{ text_accent_rgb }}
ForegroundVisited={{ syntax_magenta_rgb }}
ForegroundNegative={{ status_error_rgb }}
ForegroundNeutral={{ status_warning_rgb }}
ForegroundPositive={{ status_success_rgb }}
DecorationFocus={{ focus_rgb }}
DecorationHover={{ line_control_rgb }}

[Colors:Selection]
BackgroundNormal={{ accent_fill_rgb }}
BackgroundAlternate={{ accent_fill_rgb }}
ForegroundNormal={{ text_on_accent_rgb }}
ForegroundInactive={{ text_on_accent_rgb }}
ForegroundActive={{ text_on_accent_rgb }}
ForegroundLink={{ text_on_accent_rgb }}
ForegroundVisited={{ text_on_accent_rgb }}
ForegroundNegative={{ text_on_accent_rgb }}
ForegroundNeutral={{ text_on_accent_rgb }}
ForegroundPositive={{ text_on_accent_rgb }}
DecorationFocus={{ text_on_accent_rgb }}
DecorationHover={{ text_on_accent_rgb }}

[Colors:Selection][Inactive]
BackgroundNormal={{ accent_fill_rgb }}
BackgroundAlternate={{ accent_fill_rgb }}
ForegroundNormal={{ text_on_accent_rgb }}
ForegroundInactive={{ text_on_accent_rgb }}
ForegroundActive={{ text_on_accent_rgb }}
ForegroundLink={{ text_on_accent_rgb }}
ForegroundVisited={{ text_on_accent_rgb }}
ForegroundNegative={{ text_on_accent_rgb }}
ForegroundNeutral={{ text_on_accent_rgb }}
ForegroundPositive={{ text_on_accent_rgb }}
DecorationFocus={{ text_on_accent_rgb }}
DecorationHover={{ text_on_accent_rgb }}

[WM]
activeBackground={{ bar_bg_rgb }}
activeBlend={{ bar_bg_rgb }}
activeForeground={{ text_base_rgb }}
inactiveBackground={{ bar_bg_rgb }}
inactiveBlend={{ bar_bg_rgb }}
inactiveForeground={{ text_muted_rgb }}
frame={{ line_control_rgb }}
inactiveFrame={{ line_base_rgb }}
