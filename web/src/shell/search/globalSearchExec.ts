import { getBrowseItemsForCategory, trackForCategory } from '@/content/browse';
import type { Catalog } from '@/content/catalog';
import type { TrackId } from '@/content/taxonomy';
import { withPendingRecordingConfirmation } from '@/lib/navigation/pendingRecordingGuard';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { armKeepPlansHash, writePlansHash } from '@/lib/navigation/plansRoute';
import type { SearchHit } from '@/lib/search';
import { requestResume } from '@/store/navigation/resumeHandoff';

export interface GlobalSearchExecActions {
  catalog: Catalog;
  enterBrowse: (track: TrackId, category: string) => boolean | void;
  enterCanvas: () => boolean | void;
  enterCourseMap: (id?: string | null) => boolean | void;
  enterDojo: (id?: string) => boolean | void;
  enterPlans: () => boolean | void;
  enterTech: (id?: string) => boolean | void;
  navigateToAppUrl: (url: string) => void;
  onClose: () => void;
  openProblem: (id: string) => boolean | void;
  runtime: AppRuntime;
}

export function executeSearchHit(hit: SearchHit, actions: GlobalSearchExecActions): void {
  const {
    catalog,
    enterBrowse,
    enterCanvas,
    enterCourseMap,
    enterDojo,
    enterPlans,
    enterTech,
    navigateToAppUrl,
    onClose,
    openProblem,
    runtime,
  } = actions;

  if (hit.run) {
    if ((hit.run as () => boolean | void)() === false) return;
    onClose();
    return;
  }

  let navigated: boolean | void = true;
  switch (hit.kind) {
    case 'course':
      navigated = enterCourseMap(hit.id);
      break;
    case 'problem':
      navigated = openProblem(hit.id);
      break;
    case 'category': {
      // The category board is where every other surface lands; only fall
      // back to a problem when no track claims the category.
      const track = trackForCategory(hit.id);
      if (track) {
        navigated = enterBrowse(track.id as TrackId, hit.id);
      } else {
        const first = getBrowseItemsForCategory(hit.id, catalog)[0];
        if (first) navigated = openProblem(first.id);
      }
      break;
    }
    case 'skill':
      navigated = enterTech(hit.id);
      break;
    case 'game':
      navigated = enterDojo(hit.id);
      break;
    case 'plan':
      navigated = withPendingRecordingConfirmation(() => {
        armKeepPlansHash();
        writePlansHash(hit.id);
        enterPlans();
        return true;
      });
      break;
    case 'interview':
      navigated = withPendingRecordingConfirmation(() => {
        requestResume(
          {
            id: hit.id,
            title: hit.title,
            brief: null,
            status: 'active',
            roomCode: null,
            guestLinkEnabled: false,
            canvasLocked: false,
            updatedAt: '',
          },
          runtime,
        );
        enterCanvas();
        return true;
      });
      break;
    default:
      if (hit.href) {
        navigateToAppUrl(hit.href);
      }
      break;
  }
  if (navigated === false) return;
  onClose();
}
