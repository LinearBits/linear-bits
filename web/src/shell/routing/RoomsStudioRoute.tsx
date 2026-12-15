import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { RoomsStudio } from '@/surfaces/learning/rooms-studio/RoomsStudio';

export function RoomsStudioRoute() {
  useDocumentTitle('3D Rooms Studio');
  return <RoomsStudio />;
}
