import { IntlShape } from 'react-intl';
import { SmartSlideLink } from '../smart-slide-link/types';

export interface LinksWindowProps {
  links: SmartSlideLink[];
  intl: IntlShape | null;
  /** Closes the window; `returnFocus` gives the focus back to the "+N" button. */
  onClose: (returnFocus: boolean) => void;
}
