export interface PluginSettings {
  debug?: boolean;
  // A list of hostnames from bbb-html5.yml; the plugin checks its shape (see useTrustedHostnames).
  trustedHostnames?: unknown;
}

/** The plugin settings, read once and shared by every hook that needs a setting. */
export interface PluginSettingsState {
  settings?: PluginSettings;
  loading: boolean;
  error?: unknown;
}
