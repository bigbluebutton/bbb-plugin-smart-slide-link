import { defineMessage } from 'react-intl';

const intlMessages = {
  linkTooltip: defineMessage<{ label: string; url: string }>({
    id: 'smartSlideLink.button.tooltip',
    description: 'Tooltip of a presentation toolbar button that opens a link from the slide: '
      + 'the link label from the slide, then the url it opens',
    defaultMessage: '{label} \u2014 open {url} in a new tab',
  }, { typed: true }),
  moreLinks: defineMessage<{ count: number }>({
    id: 'smartSlideLink.moreButton.tooltip',
    description: 'Tooltip of the "+N" toolbar button, which opens a floating window with the links '
      + 'that do not fit on the toolbar',
    defaultMessage: 'Show {count, plural, one {# more link} other {# more links}}',
  }, { typed: true }),
  linksWindowLabel: defineMessage({
    id: 'smartSlideLink.linksWindow.label',
    description: 'Accessible name of the floating window that lists the links that do not fit on the '
      + 'toolbar',
    defaultMessage: 'More links from this slide',
  }),
};

export default intlMessages;
