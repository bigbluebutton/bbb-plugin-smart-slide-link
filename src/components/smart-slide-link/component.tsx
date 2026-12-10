import * as React from 'react';
import { useCallback, useEffect, useState } from 'react';
import * as ReactDOM from 'react-dom/client';
import {
  BbbPluginSdk,
  FloatingWindow,
  PluginApi,
  PresentationDropdownOption,
  PresentationToolbarButton,
} from 'bigbluebutton-html-plugin-sdk';
import { useDebugSetting, usePluginIntl, useUsageLogging } from '../../commons/hooks';
import LinksWindow from '../links-window/component';
import { useCurrentSlideText, useSmartSlideLinks } from './hooks';
import {
  LINKS_WINDOW_DATA_TEST,
  MENU_ITEM_ICON,
  MORE_LINKS_BUTTON_DATA_TEST,
} from './constants';
import {
  buildLinkTooltip,
  buildMenuItemDataTest,
  buildMoreLinksLabel,
  buildMoreLinksText,
  buildToolbarButtonDataTest,
  buildToolbarButtonLabel,
  getLinksWindowPosition,
  openSmartSlideLink,
  splitToolbarLinks,
} from './service';
import { SmartSlideLinkProps } from './types';

const moreLinksButton = (): HTMLElement | null => document.querySelector(
  `[data-test="${MORE_LINKS_BUTTON_DATA_TEST}"]`,
);

/**
 * Whether part of the page is in fullscreen, like the presentation. Floating windows are drawn
 * outside of it, so they cannot be seen; the whole page in fullscreen does not count.
 */
const isPartInFullscreen = (): boolean => {
  const element = document.fullscreenElement;
  return !!element && element !== document.documentElement;
};

function useIsPartInFullscreen(): boolean {
  const [inFullscreen, setInFullscreen] = useState(isPartInFullscreen);
  useEffect(() => {
    const update = () => setInFullscreen(isPartInFullscreen());
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);
  return inFullscreen;
}

function SmartSlideLink({ pluginUuid }: SmartSlideLinkProps): React.ReactElement | null {
  BbbPluginSdk.initialize(pluginUuid);
  const pluginApi: PluginApi = BbbPluginSdk.getPluginApi(pluginUuid);

  useUsageLogging(pluginApi);
  useDebugSetting(pluginApi);
  const intl = usePluginIntl(pluginApi);

  const slideText = useCurrentSlideText(pluginApi);
  const links = useSmartSlideLinks(slideText);
  const inFullscreen = useIsPartInFullscreen();

  const [isWindowOpen, setWindowOpen] = useState(false);
  const closeWindow = useCallback((returnFocus: boolean) => {
    setWindowOpen(false);
    if (returnFocus) moreLinksButton()?.focus();
  }, []);

  // A new slide (or new links on it) closes the window, and so does entering or leaving
  // fullscreen.
  useEffect(() => setWindowOpen(false), [links, inFullscreen]);

  // Its position is worked out when it opens, so resizing the page closes it.
  useEffect(() => {
    if (!isWindowOpen) return undefined;
    const close = () => setWindowOpen(false);
    window.addEventListener('resize', close);
    return () => window.removeEventListener('resize', close);
  }, [isWindowOpen]);

  useEffect(() => {
    // Only the first links fit on the toolbar; the rest are listed in the floating window
    // opened by the "+N" button.
    const { toolbar, overflow } = splitToolbarLinks(links);
    const toolbarButtons = toolbar.map((link, index) => (
      new PresentationToolbarButton({
        label: buildToolbarButtonLabel(link),
        tooltip: buildLinkTooltip(link, intl),
        dataTest: buildToolbarButtonDataTest(index),
        onClick: () => openSmartSlideLink(link),
        style: {},
      })));
    if (overflow.length > 0 && !inFullscreen) {
      toolbarButtons.push(new PresentationToolbarButton({
        label: buildMoreLinksLabel(overflow.length),
        tooltip: buildMoreLinksText(overflow.length, intl),
        dataTest: MORE_LINKS_BUTTON_DATA_TEST,
        onClick: () => setWindowOpen((open) => !open),
        style: {},
      }));
    }
    pluginApi.setPresentationToolbarItems(toolbarButtons);
    // In presentation fullscreen the floating window cannot be seen, so the links that do not
    // fit on the toolbar are listed in the presentation options menu, which still opens there.
    // Otherwise the menu is kept empty (earlier versions always listed them there).
    pluginApi.setPresentationDropdownItems(inFullscreen ? overflow.map((link, index) => (
      new PresentationDropdownOption({
        label: buildToolbarButtonLabel(link),
        icon: MENU_ITEM_ICON,
        dataTest: buildMenuItemDataTest(index),
        onClick: () => openSmartSlideLink(link),
      }))) : []);
  }, [links, intl, pluginApi, inFullscreen]);

  useEffect(() => {
    const { overflow } = splitToolbarLinks(links);
    if (!isWindowOpen || overflow.length === 0 || inFullscreen) {
      pluginApi.setFloatingWindows([]);
      return undefined;
    }
    // TODO: replace this floating window with a native presentation toolbar dropdown once the
    // plugin SDK offers one. That dropdown should also give "+N" aria-haspopup and aria-expanded:
    // the SDK's toolbar button cannot set them today, so screen readers are not told that "+N"
    // opens a menu.
    const anchor = moreLinksButton()?.getBoundingClientRect();
    if (!anchor) {
      setWindowOpen(false);
      return undefined;
    }
    const { top, left } = getLinksWindowPosition(anchor, overflow.length);
    pluginApi.setFloatingWindows([new FloatingWindow({
      top,
      left,
      // The client only applies top and left to movable windows; the window's content keeps
      // it from being dragged.
      movable: true,
      backgroundColor: 'transparent',
      boxShadow: 'none',
      dataTest: LINKS_WINDOW_DATA_TEST,
      contentFunction: (element: HTMLElement) => {
        // The client moves the window by top and left from where it would sit with no offset,
        // which is the right edge of the page in a right-to-left language: pin it to the top left.
        Object.assign(element.style, { top: '0', left: '0' });
        const root = ReactDOM.createRoot(element);
        root.render(<LinksWindow links={overflow} intl={intl} onClose={closeWindow} />);
        return root;
      },
    })]);
    return () => pluginApi.setFloatingWindows([]);
  }, [isWindowOpen, links, intl, pluginApi, closeWindow, inFullscreen]);

  return null;
}

export default SmartSlideLink;
