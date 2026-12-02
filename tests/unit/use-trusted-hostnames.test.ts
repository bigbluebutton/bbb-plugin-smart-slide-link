import {
  describe, expect, it, vi,
} from 'vitest';
import { renderHook } from '@testing-library/react';
import { pluginLogger } from 'bigbluebutton-html-plugin-sdk';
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
});
