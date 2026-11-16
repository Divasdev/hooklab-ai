import { useEffect } from 'react';

import { site } from '../config/site';

/** Sets the tab title and canonical link for the current page. */
export function usePageMeta(title: string, path: string): void {
  useEffect(() => {
    document.title = title;
    document
      .querySelector('link[rel="canonical"]')
      ?.setAttribute('href', `${site.url}${path}`);
  }, [title, path]);
}
