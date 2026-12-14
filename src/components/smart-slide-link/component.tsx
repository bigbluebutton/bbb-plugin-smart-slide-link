import * as React from 'react';
import {
  useCallback, useEffect, useRef, useState,
} from 'react';
import * as ReactDOM from 'react-dom/client';
import {
  BbbPluginSdk,
  FloatingWindow,
  PluginApi,
  PresentationDropdownOption,
  PresentationToolbarButton,
} from 'bigbluebutton-html-plugin-sdk';
import {
  useDebugSetting, usePluginIntl, usePluginSettingsState, useUsageLogging,
} from '../../commons/hooks';
import LinksWindow from '../links-window/component';
import { useCurrentSlideText, useSmartSlideLinks, useTrustedHostnames } from './hooks';
import {
  LINKS_WINDOW_DATA_TEST,
  MENU_ITEM_ICON,
  MORE_LINKS_BUTTON_DATA_TEST,
  MORE_LINKS_BUTTON_FOCUS_MAX_FRAMES,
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

// Whether the focus is in the links window, or nowhere: when the client removes the window,
// the focus that was in it falls to the body.
const isFocusInLinksWindow = (): boolean => {
  const active = document.activeElement;
  return !active || active === document.body
    || !!document.querySelector(`[data-test="${LINKS_WINDOW_DATA_TEST}"]`)?.contains(active);
};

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
  const pluginSettings = usePluginSettingsState(pluginApi);
  useDebugSetting(pluginSettings);
  const trustedHostnames = useTrustedHostnames(pluginSettings);
  const intl = usePluginIntl(pluginApi);

  const slideText = useCurrentSlideText(pluginApi);
  const links = useSmartSlideLinks(slideText);
  const inFullscreen = useIsPartInFullscreen();

  const [isWindowOpen, setWindowOpen] = useState(false);
  const isWindowOpenRef = useRef(isWindowOpen);
  isWindowOpenRef.current = isWindowOpen;
  const closeWindow = useCallback((returnFocus: boolean) => {
    setWindowOpen(false);
    if (returnFocus) moreLinksButton()?.focus();
  }, []);

  // When the window closes on its own with the focus in it, on a resize or a new slide, the focus
  // goes back to "+N", so keyboard users keep their place: on a new slide, once its text has
  // loaded and only if it has a "+N" (see the effect below). Presentation fullscreen has no "+N".
  const focusReturnPending = useRef(false);
  const closeOnItsOwn = useCallback(() => {
    if (isWindowOpenRef.current && isFocusInLinksWindow()) focusReturnPending.current = true;
    setWindowOpen(false);
  }, []);

  // A new slide (or new links on it) closes the window, and so does entering or leaving
  // fullscreen.
  useEffect(closeOnItsOwn, [links, inFullscreen, closeOnItsOwn]);

  // Its position is worked out when it opens, so resizing the page closes it.
  useEffect(() => {
    if (!isWindowOpen) return undefined;
    window.addEventListener('resize', closeOnItsOwn);
    return () => window.removeEventListener('resize', closeOnItsOwn);
  }, [isWindowOpen, closeOnItsOwn]);

  useEffect(() => {
    // A new slide's text is still loading: its "+N", if any, comes with it.
    if (!focusReturnPending.current || isWindowOpen || slideText === null) return undefined;
    focusReturnPending.current = false;
    const { overflow } = splitToolbarLinks(links, trustedHostnames);
    if (overflow.length === 0 || inFullscreen) return undefined;
    // The client draws "+N" a few frames after it is registered. The focus moves only if it is
    // still where the window left it.
    let frame = 0;
    let framesLeft = MORE_LINKS_BUTTON_FOCUS_MAX_FRAMES;
    const focusMoreLinksButton = () => {
      const button = moreLinksButton();
      if (button) {
        if (isFocusInLinksWindow()) button.focus();
      } else if (framesLeft > 0) {
        framesLeft -= 1;
        frame = requestAnimationFrame(focusMoreLinksButton);
      }
    };
    focusMoreLinksButton();
    return () => cancelAnimationFrame(frame);
  }, [isWindowOpen, slideText, links, inFullscreen, trustedHostnames]);

  useEffect(() => {
    // Only the first links fit on the toolbar; the rest are listed in the floating window
    // opened by the "+N" button.
    const { toolbar, overflow } = splitToolbarLinks(links, trustedHostnames);
    const toolbarButtons = toolbar.map((link, index) => (
      new PresentationToolbarButton({
        label: buildToolbarButtonLabel(link, trustedHostnames),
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
        onClick: () => {
          // Opening the window again cancels a focus return left by an earlier close.
          focusReturnPending.current = false;
          setWindowOpen((open) => !open);
        },
        style: {},
      }));
    }
    pluginApi.setPresentationToolbarItems(toolbarButtons);
    // In presentation fullscreen the floating window cannot be seen, so the links that do not
    // fit on the toolbar are listed in the presentation options menu, which still opens there.
    // Otherwise the menu is kept empty (earlier versions always listed them there).
    pluginApi.setPresentationDropdownItems(inFullscreen ? overflow.map((link, index) => (
      new PresentationDropdownOption({
        label: buildToolbarButtonLabel(link, trustedHostnames),
        icon: MENU_ITEM_ICON,
        dataTest: buildMenuItemDataTest(index),
        onClick: () => openSmartSlideLink(link),
      }))) : []);
  }, [links, intl, pluginApi, inFullscreen, trustedHostnames]);

  useEffect(() => {
    const { overflow } = splitToolbarLinks(links, trustedHostnames);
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
      closeOnItsOwn();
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
        root.render(<LinksWindow
          links={overflow}
          trustedHostnames={trustedHostnames}
          intl={intl}
          onClose={closeWindow}
        />);
        return root;
      },
    })]);
    return () => pluginApi.setFloatingWindows([]);
  }, [isWindowOpen, links, intl, pluginApi, closeWindow, closeOnItsOwn, inFullscreen,
    trustedHostnames]);

  return null;
}

export default SmartSlideLink;
