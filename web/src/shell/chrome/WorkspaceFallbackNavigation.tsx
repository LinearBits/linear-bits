import { useNavRegistry } from '@/shell/navRegistryContext';
import { MoonIcon, SunIcon } from 'lucide-react';
import { useWorkspaceAppearance } from '@/store/workspace';

export function WorkspaceThemeAction() {
  const { theme, setTheme } = useWorkspaceAppearance();
  const dark = theme === 'dark';
  const Icon = dark ? SunIcon : MoonIcon;
  return (
    <button
      tabIndex={0}
      type="button"
      className="app-header-drawer__utility"
      onClick={() => setTheme(dark ? 'light' : 'dark')}
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      <span>{dark ? 'Light theme' : 'Dark theme'}</span>
    </button>
  );
}

export function WorkspaceFallbackNavigation({ onNavigate }: { onNavigate?: () => void }) {
  const { primary } = useNavRegistry();
  return (
    <nav aria-label="Apps" className="app-workspace-fallback__links">
      {primary
        .flatMap((item) => {
          if (!item.menu?.length) return [item];
          if (!item.href) return item.menu;
          return [item, ...item.menu.filter((sub) => !sub.sameAsParent)];
        })
        .map((item) => {
          const Icon = item.icon;
          const onSelect = () => {
            onNavigate?.();
            item.onSelect();
          };
          const props = {
            className: 'app-header-drawer__item',
            'aria-current': item.active ? ('page' as const) : undefined,
            'data-active': item.active || item.activeArea ? '' : undefined,
            title: item.label,
          };
          const content = (
            <>
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span className="app-header-drawer__item-label">{item.label}</span>
            </>
          );
          return item.href ? (
            <a
              key={item.id}
              {...props}
              href={item.href}
              onClick={(event) => {
                if (
                  event.button !== 0 ||
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                ) {
                  return;
                }
                event.preventDefault();
                onSelect();
              }}
            >
              {content}
            </a>
          ) : (
            <button key={item.id} type="button" tabIndex={0} {...props} onClick={onSelect}>
              {content}
            </button>
          );
        })}
    </nav>
  );
}
