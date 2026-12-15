import { NotFoundPanel } from '@/shell/NotFoundPanel';
import { RouteFallback } from '@/shell/RouteFallback';
import { ExtensionPageRoute } from './ExtensionPageRoute';

/** Pages contributed by installed extensions, `/ext/<pack-id>/...`. */
export default function ExtensionPage() {
  return <ExtensionPageRoute notFound={<NotFoundPanel />} loading={<RouteFallback />} />;
}
