import { useEffect, useMemo, useState } from 'react';
import { PluginApi, pluginLogger } from 'bigbluebutton-html-plugin-sdk';
import { LOG_CODES } from '../../commons/constants';
import { PluginSettingsState } from '../../commons/types';
import { DEFAULT_TRUSTED_HOSTNAMES, MAX_SLIDE_TEXT_LENGTH } from './constants';
import { authenticateUrl, extractSmartSlideLinks, normalizeTrustedHostnames } from './service';
import { SmartSlideLink } from './types';

/**
 * Returns the extracted text of the slide currently shown, or null while there is none, while
 * it loads, or when it could not be read. Only the presenter sees the presentation toolbar, so
 * only the presenter's client fetches and parses the (untrusted) slide text.
 */
export function useCurrentSlideText(pluginApi: PluginApi): string | null {
  const [slideText, setSlideText] = useState<string | null>(null);
  const { data: currentPresentation, loading, error } = pluginApi.useCurrentPresentation?.()
    ?? { loading: true };
  const isPresenter = pluginApi.useCurrentUser?.()?.data?.presenter === true;
  const rawTextUri = !isPresenter || loading || error
    ? undefined
    : currentPresentation?.currentPage?.urlsJson?.text;
  const textUri = rawTextUri
    ? authenticateUrl(rawTextUri, pluginApi.getSessionToken?.())
    : undefined;

  useEffect(() => {
    if (!error) return;
    pluginLogger.error(
      { logCode: LOG_CODES.PRESENTATION_ERROR, error },
      'Could not read the current presentation',
    );
  }, [error]);

  useEffect(() => {
    setSlideText(null);
    if (!textUri) return undefined;

    // A slower response for a previous slide must not overwrite the current slide's text.
    const controller = new AbortController();
    fetch(textUri, { signal: controller.signal, credentials: 'include' })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.text();
      })
      .then((text) => {
        if (!controller.signal.aborted) setSlideText(text.slice(0, MAX_SLIDE_TEXT_LENGTH));
      })
      .catch((fetchError: unknown) => {
        if (controller.signal.aborted) return;
        pluginLogger.error(
          { logCode: LOG_CODES.SLIDE_TEXT_FETCH_FAILED, error: String(fetchError) },
          'Could not fetch the current slide text',
        );
      });

    return () => controller.abort();
  }, [textUri]);

  return slideText;
}

export function useSmartSlideLinks(slideText: string | null): SmartSlideLink[] {
  const links = useMemo(() => extractSmartSlideLinks(slideText), [slideText]);

  useEffect(() => {
    if (links.length === 0) return;
    pluginLogger.debug(
      { logCode: LOG_CODES.LINKS_DETECTED, count: links.length },
      'Smart slide links detected on the current slide',
    );
  }, [links]);

  return links;
}

/**
 * Returns the hostnames whose links show no site, only their label and `↗` (the
 * `trustedHostnames` setting, normalized). Absent: the default list. A list: replaces the
 * default, even when empty. Any other value, or settings still loading or unreadable: no
 * trusted hostname, so every button keeps showing the site it opens.
 */
export function useTrustedHostnames({ settings, loading, error }: PluginSettingsState): string[] {
  const configured = settings?.trustedHostnames;
  const isInvalid = !loading && !error && configured !== undefined && !Array.isArray(configured);
  // The settings arrive as a new object on every update: compare the value, not the object.
  // An absent setting keys as undefined and `null` as "null", so the two never collide.
  const configuredKey = JSON.stringify(configured);

  const trustedHostnames = useMemo(() => {
    if (loading || error) return [];
    if (configured === undefined) return normalizeTrustedHostnames(DEFAULT_TRUSTED_HOSTNAMES);
    return Array.isArray(configured) ? normalizeTrustedHostnames(configured) : [];
  }, [loading, error, configuredKey]);

  useEffect(() => {
    if (!isInvalid) return;
    pluginLogger.error(
      { logCode: LOG_CODES.SETTINGS_ERROR, setting: 'trustedHostnames' },
      'The trustedHostnames setting is not a list; no hostname is trusted',
    );
  }, [isInvalid]);

  const ignored = Array.isArray(configured) ? configured.length - trustedHostnames.length : 0;
  useEffect(() => {
    if (loading || error || ignored === 0) return;
    pluginLogger.debug(
      { logCode: LOG_CODES.SETTINGS_ERROR, setting: 'trustedHostnames', ignored },
      'Ignored trustedHostnames entries that are not hostnames',
    );
  }, [loading, error, configuredKey, ignored]);

  return trustedHostnames;
}
