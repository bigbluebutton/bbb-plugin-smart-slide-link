import {
  describe, expect, it, vi,
} from 'vitest';
import { renderHook } from '@testing-library/react';
import { pluginLogger } from 'bigbluebutton-html-plugin-sdk';
import { PluginSettingsState } from '../../src/commons/types';
import { useTrustedHostnames } from '../../src/components/smart-slide-link/hooks';

vi.mock('bigbluebutton-html-plugin-sdk', async () => (await import('./helpers/sdk-mock')).createSdkMock());

const trustedFor = (state: Parameters<typeof useTrustedHostnames>[0]) => (
  renderHook(() => useTrustedHostnames(state)).result.current
);

describe('useTrustedHostnames', () => {
  it('trusts the default domains when the setting is absent', () => {
    expect(trustedFor({ loading: false, settings: {} }))
      .toEqual(['bigbluebutton.com', 'bigbluebutton.org', 'blindsidenetworks.com']);
  });

  it('replaces the default list with the configured one', () => {
    expect(trustedFor({ loading: false, settings: { trustedHostnames: ['*.example.com', 'Example.org.'] } }))
      .toEqual(['example.com', 'example.org']);
  });

  it('trusts no host with an empty list', () => {
    expect(trustedFor({ loading: false, settings: { trustedHostnames: [] } })).toEqual([]);
  });

  it('trusts no host, and logs an error, when the setting is not a list', () => {
    expect(trustedFor({ loading: false, settings: { trustedHostnames: 'bigbluebutton.com' } })).toEqual([]);
    expect(pluginLogger.error).toHaveBeenCalledWith(
      expect.objectContaining({ logCode: 'smart_slide_link_settings_error' }),
      expect.any(String),
    );
  });

  it('trusts no host while the settings load or when they cannot be read', () => {
    expect(trustedFor({ loading: true })).toEqual([]);
    expect(trustedFor({ loading: false, error: { message: 'boom' } })).toEqual([]);
  });

  it('reports the entries it ignores once, at debug level', () => {
    const settings = { trustedHostnames: ['example.com', 'https://x.y', 7] };
    const { result, rerender } = renderHook(
      () => useTrustedHostnames({ loading: false, settings }),
    );
    rerender();
    expect(result.current).toEqual(['example.com']);
    expect(pluginLogger.debug).toHaveBeenCalledTimes(1);
    expect(pluginLogger.debug).toHaveBeenCalledWith(
      { logCode: 'smart_slide_link_settings_error', setting: 'trustedHostnames', ignored: 2 },
      'Ignored trustedHostnames entries that are not hostnames',
    );
  });

  it.each([
    ['a valid list', { trustedHostnames: ['example.com', '*.example.org'] }],
    ['an absent setting', {}],
  ])('reports nothing for %s', (_case, settings) => {
    trustedFor({ loading: false, settings });
    expect(pluginLogger.debug).not.toHaveBeenCalled();
  });

  describe('when the settings change', () => {
    const render = (initial: PluginSettingsState) => renderHook(
      (state: PluginSettingsState) => useTrustedHostnames(state),
      { initialProps: initial },
    );

    it('trusts no host when an absent setting becomes null', () => {
      const { result, rerender } = render({ loading: false, settings: {} });
      rerender({ loading: false, settings: { trustedHostnames: null } });
      expect(result.current).toEqual([]);
    });

    it('keeps the same list when new settings hold an equal list', () => {
      const { result, rerender } = render({ loading: false, settings: { trustedHostnames: ['example.com'] } });
      const first = result.current;
      rerender({ loading: false, settings: { trustedHostnames: ['example.com'] } });
      expect(result.current).toBe(first);
    });

    it('follows a changed list', () => {
      const { result, rerender } = render({ loading: false, settings: { trustedHostnames: ['example.com'] } });
      rerender({ loading: false, settings: { trustedHostnames: ['*.Example.org'] } });
      expect(result.current).toEqual(['example.org']);
    });
  });
});
