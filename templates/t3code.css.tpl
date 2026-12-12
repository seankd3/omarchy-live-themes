/* {{ display_name }} for T3 Code ({{ mode }}): generated from colors.toml by
   tools/theme-build.py. Respects Omarchy's live --omarchy-radius (Corners
   toggle), theme motion tokens, and keeps every solid surface >= 10/255 off
   all four glass shades. */

:root, .dark {
  --surface-grain: none;
  --glass-opacity: 100% !important;
  --font-mono: monospace, monospace;
  --radius: var(--omarchy-radius, {{ radius }}px);
  --omarchy-motion-fast: {{ motion_fast }};
  --omarchy-motion-normal: {{ motion_normal }};
  --omarchy-motion-slow: {{ motion_slow }};
  --omarchy-ease-standard: {{ ease_standard }};
  --omarchy-ease-enter: {{ ease_enter }};
  --omarchy-ease-exit: {{ ease_exit }};
  --message-surface: {{ accent_soft }} !important;
  --sidebar-row-active: {{ surface_selected }} !important;
  --sidebar-row-selected: {{ surface_selected }} !important;
}

@keyframes omarchy-enter {
  from { opacity: 0; transform: scale(0.97); }
  to { opacity: 1; transform: scale(1); }
}

[data-slot="composer-host"],
[data-slot="menu-popup"],
[data-slot="popover-popup"],
[data-slot="dialog-popup"],
[data-slot="tooltip-popup"],
[data-thread-item],
[data-thread-details-card],
[data-user-message-bubble],
.chat-markdown-codeblock {
  border-radius: var(--omarchy-radius, {{ radius }}px);
}

[data-slot="button"],
[data-slot="input"],
[data-slot="input-control"],
[data-slot="select-trigger"] {
  border-radius: {{ t3_control_radius }};
}

[data-slot="button"],
[data-slot="input"],
[data-slot="select-trigger"],
[data-slot="composer-host"],
[data-thread-item],
[data-slot="toggle-group"][data-variant="segmented"] [data-slot="toggle"] {
  transition:
    background-color var(--omarchy-motion-fast) var(--omarchy-ease-standard),
    border-color var(--omarchy-motion-fast) var(--omarchy-ease-standard),
    color var(--omarchy-motion-fast) var(--omarchy-ease-standard),
    box-shadow var(--omarchy-motion-fast) var(--omarchy-ease-standard),
    transform var(--omarchy-motion-fast) var(--omarchy-ease-standard);
}

[data-slot="button"]:active:not(:disabled) {
  transform: scale(0.98);
}

[data-slot="menu-popup"],
[data-slot="popover-popup"],
[data-slot="dialog-popup"],
[data-slot="tooltip-popup"] {
  background: {{ fill_raised }} !important;
  color: {{ text_base }} !important;
  border: {{ line_width }}px solid {{ line_control }} !important;
  box-shadow: {{ elev_overlay }} !important;
  animation: omarchy-enter var(--omarchy-motion-fast) var(--omarchy-ease-enter) both;
}

[data-slot="input"],
[data-slot="select-trigger"] {
  background: {{ surface_base }} !important;
  color: {{ text_base }} !important;
  border: {{ line_width }}px solid {{ line_control }} !important;
  box-shadow: none !important;
}
[data-slot="input"] {
  padding-inline: max(10px, min(var(--omarchy-radius, {{ radius }}px), 12px)) !important;
}
[data-slot="input"]:focus-within,
[data-slot="select-trigger"]:focus-visible {
  border-color: {{ focus }} !important;
}

[data-slot="composer-host"] {
  --chat-composer-glass-surface: {{ surface_base }};
  background: {{ fill_raised }} !important;
  border: {{ line_width }}px solid {{ line_control }} !important;
  box-shadow: {{ elev_raised }} !important;
}
[data-slot="composer-host"]:focus-within {
  border-color: {{ focus }} !important;
  box-shadow: inset 0 0 0 1px {{ focus }} !important;
}

[data-slot="toggle-group"][data-variant="segmented"] {
  background: transparent !important;
  border: 0 !important;
  box-shadow: none !important;
  padding: 0 !important;
  gap: 6px !important;
}
[data-slot="toggle-group"][data-variant="segmented"] [data-slot="separator"] {
  display: none !important;
}
[data-slot="toggle-group"][data-variant="segmented"] [data-slot="toggle"] {
  background: {{ fill_raised }} !important;
  color: {{ text_base }} !important;
  border: {{ line_width }}px solid {{ line_control }} !important;
  border-radius: {{ t3_control_radius }};
  box-shadow: {{ elev_raised }} !important;
}
[data-slot="toggle-group"][data-variant="segmented"] [data-slot="toggle"]::before {
  box-shadow: none !important;
}
[data-slot="toggle-group"][data-variant="segmented"] [data-slot="toggle"]:hover:not([data-pressed]) {
  background: {{ surface_hover }} !important;
  border-color: {{ focus }} !important;
}
[data-slot="toggle-group"][data-variant="segmented"] [data-slot="toggle"][data-pressed] {
  background: {{ fill_accent }} !important;
  box-shadow: {{ elev_accent }} !important;
  border-color: {{ accent_fill }} !important;
  color: {{ text_on_accent }} !important;
  font-weight: 700;
}

[data-user-message-bubble] {
  background: {{ fill_soft }} !important;
  color: {{ text_base }} !important;
  border: {{ line_width }}px solid {{ line_control }} !important;
}

.bg-sidebar-row-active,
.bg-sidebar-row-selected {
  background: {{ fill_selected }} !important;
  color: {{ text_base }} !important;
  box-shadow: inset 3px 0 0 {{ focus }}, inset 0 0 0 {{ line_width }}px {{ line_selected }} !important;
}
.hover\:bg-sidebar-row-hover:hover {
  box-shadow: inset 0 0 0 {{ line_width }}px {{ line_base }} !important;
}

[data-slot="button"].border-input {
  background: {{ fill_raised }} !important;
  border-color: {{ line_control }} !important;
  box-shadow: {{ elev_raised }} !important;
}
[data-slot="button"].border-input:hover:not(:disabled) {
  background: {{ surface_hover }} !important;
}
[data-slot="button"].bg-primary {
  background: {{ fill_accent }} !important;
  color: {{ text_on_accent }} !important;
  box-shadow: {{ elev_accent }} !important;
  border-color: {{ accent_fill }} !important;
}
[data-slot="button"].bg-primary:hover:not(:disabled) {
  background: {{ accent_hover }} !important;
}

span.size-6.rounded-full.bg-muted.ring-background {
  background: transparent !important;
  border-color: transparent !important;
  box-shadow: none !important;
}
[data-subagent-group] span[class*="-space-x-"] {
  gap: 2px;
}
[data-subagent-group] span[class*="-space-x-"] > * {
  margin-inline: 0 !important;
}

.chat-markdown-codeblock {
  background: {{ surface_base }} !important;
  border: {{ line_width }}px solid {{ line_base }} !important;
  box-shadow: none !important;
}
[data-thread-details-card] {
  background: {{ fill_raised }} !important;
  border: {{ line_width }}px solid {{ line_base }} !important;
  box-shadow: {{ elev_raised }} !important;
}

::-webkit-scrollbar { width: 8px; height: 8px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: {{ line_control }}; border-radius: var(--omarchy-radius, {{ radius }}px); }
::-webkit-scrollbar-thumb:hover { background: {{ text_muted }}; }
[data-slot="scroll-area-thumb"] { background: {{ line_control }} !important; }

::selection { background: {{ selection }}; color: {{ text_bright }}; }

@media (prefers-reduced-motion: reduce) {
  :root, .dark {
    --omarchy-motion-fast: 0ms;
    --omarchy-motion-normal: 0ms;
    --omarchy-motion-slow: 0ms;
  }
  [data-slot="menu-popup"],
  [data-slot="popover-popup"],
  [data-slot="dialog-popup"],
  [data-slot="tooltip-popup"] {
    animation: none !important;
  }
}

*, ::before, ::after {
  --tw-shadow: 0 0 #0000 !important;
  -webkit-backdrop-filter: none !important;
  backdrop-filter: none !important;
}

svg.lucide {
  stroke-width: {{ t3_icon_stroke }};
}

[data-slot$="-popup"] {
  --background: {{ surface_overlay }};
  --popup-edge: {{ line_control }};
  border-color: {{ line_control }} !important;
}

[data-slot=select-popup]>* {
  border-color: {{ line_base }} !important;
}

[data-slot$="dialog-footer"], [data-slot=command-footer] {
  background: none !important;
  border-color: {{ line_base }} !important;
}

[data-slot$="-backdrop"] {
  background: none !important;
}

[class*="backdrop-blur"][class*="bg-background/"]:not([data-slot$="-backdrop"]) {
  background-color: var(--background) !important;
}

[class*="backdrop-blur"][class*="bg-popover/"] {
  background-color: {{ surface_overlay }} !important;
}

[class*="backdrop-blur"][class*="bg-muted/"] {
  background-color: {{ surface_muted }} !important;
}
