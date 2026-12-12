{{ theme_css }}

/* {{ display_name }} for Obsidian ({{ mode }}): generated from colors.toml by
   tools/theme-build.py. The contract above is theme.css as any Electron app
   injects it; below, Obsidian's variables map onto it. Panes are exact glass
   shades, everything interactive is a solid surface, and every ink keeps
   4.5:1 on the plane it sits on. */

body.theme-dark,
body.theme-light {
  --background-primary: var(--omarchy-glass-base);
  --background-primary-alt: var(--omarchy-glass-raised);
  --background-secondary: var(--omarchy-glass-sunken);
  --background-secondary-alt: var(--omarchy-glass-deep);
  --titlebar-background: var(--omarchy-glass-sunken);
  --titlebar-background-focused: var(--omarchy-glass-sunken);
  --tab-container-background: var(--omarchy-glass-sunken);
  --ribbon-background: var(--omarchy-glass-deep);
  --ribbon-background-collapsed: var(--omarchy-glass-deep);

  --background-modifier-hover: var(--omarchy-surface-hover);
  --background-modifier-active-hover: var(--omarchy-surface-selected);
  --background-modifier-form-field: var(--omarchy-surface-base);
  --background-modifier-form-field-highlighted: var(--omarchy-surface-hover);
  --background-modifier-message: var(--omarchy-surface-overlay);
  --background-modifier-error: var(--omarchy-status-error-surface);
  --background-modifier-error-hover: var(--omarchy-status-error-surface);
  --background-modifier-success: var(--omarchy-status-success-surface);
  --background-modifier-border: var(--omarchy-line-base);
  --background-modifier-border-hover: var(--omarchy-line-control);
  --background-modifier-border-focus: var(--omarchy-focus);
  --modal-background: var(--omarchy-surface-overlay);
  --menu-background: var(--omarchy-surface-overlay);
  --prompt-background: var(--omarchy-surface-overlay);
  --tooltip-background: var(--omarchy-surface-overlay);
  --tooltip-color: var(--omarchy-text-base);
  --code-background: var(--omarchy-surface-base);

  --interactive-normal: var(--omarchy-surface-base);
  --interactive-hover: var(--omarchy-surface-hover);
  --interactive-accent: var(--omarchy-accent-fill);
  --interactive-accent-hover: var(--omarchy-accent-hover);

  --text-normal: var(--omarchy-text-base);
  --text-muted: var(--omarchy-text-muted);
  --text-faint: var(--omarchy-text-muted);
  --text-on-accent: var(--omarchy-text-on-accent);
  --text-on-accent-inverted: var(--omarchy-text-on-accent);
  --text-accent: var(--omarchy-text-accent);
  --text-accent-hover: var(--omarchy-text-accent);
  --text-error: var(--omarchy-status-error);
  --text-warning: var(--omarchy-status-warning);
  --text-success: var(--omarchy-status-success);
  --text-selection: var(--omarchy-selection);
  --text-highlight-bg: var(--omarchy-status-warning-surface);
  --link-color: var(--omarchy-text-accent);
  --link-external-color: var(--omarchy-text-accent);
  --link-unresolved-color: var(--omarchy-text-muted);
  --icon-color: var(--omarchy-text-muted);
  --icon-color-hover: var(--omarchy-text-base);
  --icon-color-active: var(--omarchy-text-accent);
  --icon-color-focused: var(--omarchy-text-base);

  --h1-color: var(--omarchy-syntax-red);
  --h2-color: var(--omarchy-syntax-orange);
  --h3-color: var(--omarchy-syntax-yellow);
  --h4-color: var(--omarchy-syntax-green);
  --h5-color: var(--omarchy-syntax-blue);
  --h6-color: var(--omarchy-syntax-magenta);

  --code-normal: var(--omarchy-text-base);
  --code-comment: var(--omarchy-text-muted);
  --code-keyword: var(--omarchy-syntax-magenta);
  --code-function: var(--omarchy-syntax-blue);
  --code-string: var(--omarchy-syntax-green);
  --code-value: var(--omarchy-syntax-orange);
  --code-property: var(--omarchy-syntax-cyan);
  --code-tag: var(--omarchy-syntax-red);
  --code-important: var(--omarchy-syntax-yellow);
  --code-operator: var(--omarchy-syntax-cyan);
  --code-punctuation: var(--omarchy-text-muted);

  --tag-color: var(--omarchy-text-accent);
  --tag-color-hover: var(--omarchy-text-accent);
  --tag-background: var(--omarchy-accent-soft);
  --tag-background-hover: var(--omarchy-accent-soft);
  --blockquote-border-color: var(--omarchy-focus);
  --checkbox-color: var(--omarchy-accent-fill);
  --checkbox-marker-color: var(--omarchy-text-on-accent);
  --checkbox-border-color: var(--omarchy-line-control);

  --graph-line: var(--omarchy-line-base);
  --graph-node: var(--omarchy-text-muted);
  --graph-node-unresolved: var(--omarchy-line-control);
  --graph-node-focused: var(--omarchy-text-accent);
  --graph-node-tag: var(--omarchy-syntax-cyan);
  --graph-node-attachment: var(--omarchy-syntax-green);

  --border-width: var(--omarchy-line-width);
  --radius-s: var(--omarchy-radius-control);
  --radius-m: var(--omarchy-radius);
  --radius-l: var(--omarchy-radius);
  --radius-xl: var(--omarchy-radius);
  --input-radius: var(--omarchy-radius-control);
  --button-radius: var(--omarchy-radius-control);
  --checkbox-radius: var(--omarchy-radius-control);
  --anim-duration-fast: var(--omarchy-motion-fast);
  --anim-duration-moderate: var(--omarchy-motion-normal);
  --anim-duration-slow: var(--omarchy-motion-slow);
  --anim-motion-smooth: var(--omarchy-ease-standard);
  --shadow-s: var(--omarchy-elev-raised);
  --shadow-l: var(--omarchy-elev-overlay);
}

.workspace-tab-header-inner-title,
.nav-folder-title,
.view-header-title {
  font-family: var(--omarchy-label-font);
  font-weight: var(--omarchy-label-weight);
  text-transform: var(--omarchy-label-transform);
  letter-spacing: var(--omarchy-label-tracking);
}

.menu,
.modal,
.prompt,
.suggestion-container,
.tooltip {
  background: var(--omarchy-elev-fill);
  box-shadow: var(--omarchy-elev-overlay);
}
