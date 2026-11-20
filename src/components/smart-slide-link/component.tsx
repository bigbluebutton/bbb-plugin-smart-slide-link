import * as React from 'react';
import { useCallback, useEffect, useState } from 'react';
import * as ReactDOM from 'react-dom/client';
import {
  BbbPluginSdk,
  FloatingWindow,
  PluginApi,
  PresentationToolbarButton,
} from 'bigbluebutton-html-plugin-sdk';
import { useDebugSetting, usePluginIntl, useUsageLogging } from '../../commons/hooks';
import LinksWindow from '../links-window/component';
import { useCurrentSlideText, useSmartSlideLinks } from './hooks';
import { LINKS_WINDOW_DATA_TEST, MORE_LINKS_BUTTON_DATA_TEST } from './constants';
import {
  buildLinkTooltip,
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

function SmartSlideLink({ pluginUuid }: SmartSlideLinkProps): React.ReactElement | null {
  BbbPluginSdk.initialize(pluginUuid);
  const pluginApi: PluginApi = BbbPluginSdk.getPluginApi(pluginUuid);

  useUsageLogging(pluginApi);
  useDebugSetting(pluginApi);
  const intl = usePluginIntl(pluginApi);

  const slideText = useCurrentSlideText(pluginApi);
  const links = useSmartSlideLinks(slideText);

  const [isWindowOpen, setWindowOpen] = useState(false);
  const closeWindow = useCallback((returnFocus: boolean) => {
    setWindowOpen(false);
    if (returnFocus) moreLinksButton()?.focus();
  }, []);

  // A new slide (or new links on it) closes the window.
  useEffect(() => setWindowOpen(false), [links]);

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
    if (overflow.length > 0) {
      toolbarButtons.push(new PresentationToolbarButton({
        label: buildMoreLinksLabel(overflow.length),
        tooltip: buildMoreLinksText(overflow.length, intl),
        dataTest: MORE_LINKS_BUTTON_DATA_TEST,
        onClick: () => setWindowOpen((open) => !open),
        style: {},
      }));
    }
    pluginApi.setPresentationToolbarItems(toolbarButtons);
    // Earlier versions listed the extra links in the presentation menu: keep it empty.
    pluginApi.setPresentationDropdownItems([]);
  }, [links, intl, pluginApi]);

  useEffect(() => {
    const { overflow } = splitToolbarLinks(links);
    if (!isWindowOpen || overflow.length === 0) {
      pluginApi.setFloatingWindows([]);
      return undefined;
    }
    // TODO: replace this floating window with a native presentation toolbar dropdown once the
    // plugin SDK offers one.
    const { top, left } = getLinksWindowPosition(
      moreLinksButton()?.getBoundingClientRect() ?? null,
      overflow.length,
      { width: window.innerWidth, height: window.innerHeight },
    );
    pluginApi.setFloatingWindows([new FloatingWindow({
      top,
      left,
      // The client only applies top and left to movable windows, so the window can be dragged.
      movable: true,
      backgroundColor: 'transparent',
      boxShadow: 'none',
      dataTest: LINKS_WINDOW_DATA_TEST,
      contentFunction: (element: HTMLElement) => {
        const root = ReactDOM.createRoot(element);
        root.render(<LinksWindow links={overflow} intl={intl} onClose={closeWindow} />);
        return root;
      },
    })]);
    return () => pluginApi.setFloatingWindows([]);
  }, [isWindowOpen, links, intl, pluginApi, closeWindow]);

  return null;
}

export default SmartSlideLink;
