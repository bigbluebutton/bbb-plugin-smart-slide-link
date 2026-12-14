import { coreElements } from './core/coreElements';

export const elements = {
  ...coreElements,

  // Presentation toolbar buttons registered by the plugin. The data-test comes from
  // buildToolbarButtonDataTest() in src/components/smart-slide-link/service.ts.
  smartSlideLinkButtons: 'button[data-test^="smartSlideLinkButton-"]',
  smartSlideLinkButton: (index: number) => `button[data-test="smartSlideLinkButton-${index}"]`,
  // The "+N" button and the floating window it opens with the links that do not fit.
  moreLinksButton: 'button[data-test="smartSlideLinkMoreButton"]',
  linksWindowItems: 'button[data-test^="smartSlideLinkWindowItem-"]',
  linksWindowItem: (index: number) => `button[data-test="smartSlideLinkWindowItem-${index}"]`,
  // In presentation fullscreen those links are in the presentation options menu instead.
  presentationOptionsButton: 'button[data-test="whiteboardOptionsButton"]',
  presentationFullscreen: '[data-test="presentationFullscreen"]',
  smartSlideLinkMenuItems: '[data-test^="smartSlideLinkMenuItem-"]',
  // The client's tooltips (tippy.js) are added to the page while a button is hovered.
  tooltip: '[data-tippy-root]',
};
