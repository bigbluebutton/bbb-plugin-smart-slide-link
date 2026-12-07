import {
  describe, expect, it, vi,
} from 'vitest';
import { renderHook } from '@testing-library/react';
import { pluginLogger } from 'bigbluebutton-html-plugin-sdk';
import { PluginSettingsState } from '../../src/commons/types';
import { useTrustedHostnames } from '../../src/components/smart-slide-link/hooks';

vi.mock('bigbluebutton-html-plugin-sdk', async () => (await import('./helpers/sdk-mock')).createSdkMock());

const render = (initial: PluginSettingsState) => renderHook(
  (state: PluginSettingsState) => useTrustedHostnames(state),
  { initialProps: initial },
);

describe('useTrustedHostnames', () => {
  it.each<[string, PluginSettingsState, string[]]>([
    ['the default list when the setting is absent', { loading: false, settings: {} },
      ['bigbluebutton.com', 'bigbluebutton.org', 'blindsidenetworks.com']],
    ['the configured list, normalized, instead of the default', { loading: false, settings: { trustedHostnames: ['Example.org.'] } },
      ['example.org']],
    ['no host with an empty list', { loading: false, settings: { trustedHostnames: [] } }, []],
    ['no host while the settings load', { loading: true }, []],
    ['no host when the settings cannot be read', { loading: false, error: { message: 'boom' } }, []],
  ])('trusts %s', (_case, state, expected) => {
    expect(render(state).result.current).toEqual(expected);
  });

  it('trusts no host, and logs an error, when the setting is not a list', () => {
    expect(render({ loading: false, settings: { trustedHostnames: 'bigbluebutton.com' } }).result.current)
      .toEqual([]);
    expect(pluginLogger.error).toHaveBeenCalledWith(
      expect.objectContaining({ logCode: 'smart_slide_link_settings_error' }),
      expect.any(String),
    );
  });

  it('reports the entries it ignores once, at debug level', () => {
    const settings = { trustedHostnames: ['example.com', 'https://x.y', 7] };
    const { result, rerender } = render({ loading: false, settings });
    rerender({ loading: false, settings });
    expect(result.current).toEqual(['example.com']);
    expect(pluginLogger.debug).toHaveBeenCalledTimes(1);
    expect(pluginLogger.debug).toHaveBeenCalledWith(
      { logCode: 'smart_slide_link_settings_error', setting: 'trustedHostnames', ignored: 2 },
      'Ignored trustedHostnames entries that are not hostnames',
    );
  });

  it('follows a changed setting, and an absent one that becomes null trusts no host', () => {
    const { result, rerender } = render({ loading: false, settings: { trustedHostnames: ['example.com'] } });
    rerender({ loading: false, settings: { trustedHostnames: ['Example.org'] } });
    expect(result.current).toEqual(['example.org']);
    rerender({ loading: false, settings: {} });
    rerender({ loading: false, settings: { trustedHostnames: null } });
    expect(result.current).toEqual([]);
  });
});
