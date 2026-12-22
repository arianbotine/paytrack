import { lazy, type ComponentProps, type ComponentType } from 'react';
import { createModuleLoader, type ModuleLoaderOptions } from './moduleLoader';

export interface LazyRouteComponent<T extends ComponentType<any>> {
  (props: ComponentProps<T>): JSX.Element;
  preload: () => Promise<{ default: T } | undefined>;
  isLoaded: () => boolean;
}

/**
 * Envolve `React.lazy` com retentativa automática, timeout e renovação da instância
 * lazy após falhas, permitindo recuperação in-place sem recarregar a página inteira.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  options?: ModuleLoaderOptions
): LazyRouteComponent<T> {
  const loader = createModuleLoader(factory, options);

  const createLazyInstance = () =>
    lazy(() =>
      loader.load().catch(error => {
        currentLazy = createLazyInstance();
        throw error;
      })
    );

  let currentLazy = createLazyInstance();

  function RouteComponent(props: ComponentProps<T>) {
    const Component = currentLazy;
    return <Component {...props} />;
  }

  RouteComponent.preload = loader.preload;
  RouteComponent.isLoaded = loader.isLoaded;

  return RouteComponent;
}
