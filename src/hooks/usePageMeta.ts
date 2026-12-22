import { useEffect } from 'react';

import { site } from '../config/site';

const setAttribute = (selector: string, name: string, value: string): void =>
  document.querySelector(selector)?.setAttribute(name, value);

/** Sets the tab title, canonical link and description for the current page. */
export function usePageMeta(
  title: string,
  path: string,
  description?: string,
): void {
  useEffect(() => {
    document.title = title;
    setAttribute('link[rel="canonical"]', 'href', `${site.url}${path}`);
    if (description) {
      setAttribute('meta[name="description"]', 'content', description);
    }
  }, [title, path, description]);
}
