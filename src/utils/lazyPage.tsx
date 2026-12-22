import { lazy, useState, type ComponentType } from 'react';

type Load<P> = () => Promise<{ default: ComponentType<P> }>;

/**
 * A page that loads on demand, but can be loaded before the first render. The
 * page is already on screen as plain HTML by then, so it must not be replaced
 * by a loading message while its code arrives.
 */
export const lazyPage = <P extends object>(load: Load<P>) => {
  let loaded: ComponentType<P> | undefined;
  const Lazy = lazy(load) as unknown as ComponentType<P>;

  const Page = (props: P) => {
    // Chosen once: switching later would throw away what the page holds.
    const [Component] = useState<ComponentType<P>>(() => loaded ?? Lazy);
    return <Component {...props} />;
  };
  const preload = async (): Promise<void> => {
    loaded = (await load()).default;
  };
  return Object.assign(Page, { preload });
};
