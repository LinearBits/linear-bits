/**
 * Public surface of the app chrome.
 *
 * The header and sidebar components themselves are mounted by the app shell,
 * not by sibling features, so they stay out of this barrel: exporting them
 * would hand every consumer the nav tree and search graph.
 */
export { useAppHeader } from '@/shell/AppHeaderContext';
export {
  hasExplicitAppSidebarBehavior,
  readAppSidebarBehavior,
  resetAppSidebarPrefsForTests,
  setAppSidebarBehavior,
  useAppSidebarBehavior,
} from '@/store/user-prefs/appSidebarPrefs';
