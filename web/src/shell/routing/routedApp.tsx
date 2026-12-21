import type { ComponentProps, ComponentType } from 'react';
import { preloadableLazy } from '../preloadableLazy';

type AppModule = { default: ComponentType<any> };

/**
 * A React Router app root, loaded together with the `AppRouter` it mounts
 * under so `react-router` stays off every Learn route and the boot graph.
 */
export function routedApp<M extends AppModule>(load: () => Promise<M>) {
  type P = ComponentProps<M['default']>;
  return preloadableLazy<P>(async () => {
    const [{ AppRouter }, { default: App }] = await Promise.all([import('./AppRouter'), load()]);
    function RoutedApp(props: P) {
      return (
        <AppRouter>
          <App {...props} />
        </AppRouter>
      );
    }
    return RoutedApp;
  });
}
