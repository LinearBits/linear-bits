import React, { memo, useCallback, useMemo, useState } from 'react';
import { countLabel } from '@/lib/utils/plural';
import {
  type LucideIcon,
  ActivityIcon as ObservabilityIcon,
  BellIcon as NotificationIcon,
  BotIcon as AiAgentIcon,
  BoxIcon as ContainerIcon,
  BoxesIcon as MicroserviceIcon,
  BrainCircuitIcon as MlServiceIcon,
  CloudCogIcon as ServerlessIcon,
  CpuIcon as WorkerIcon,
  CreditCardIcon as PaymentLedgerIcon,
  DatabaseIcon as DatabaseIcon,
  FileArchiveIcon as BlobStorageIcon,
  FlameIcon as StreamProcessorIcon,
  FolderKanbanIcon as DataWarehouseIcon,
  GaugeIcon as RateLimiterIcon,
  GitCompareArrowsIcon as CdcStreamIcon,
  GitForkIcon as PubSubIcon,
  GlobeIcon as CdnIcon,
  HardDriveIcon as NoSqlIcon,
  KeyRoundIcon as AuthIcon,
  LayersIcon as QueueIcon,
  LayoutTemplateIcon as ZoneBoxIcon,
  LineChartIcon as TimeSeriesIcon,
  LockKeyholeIcon as KmsVaultIcon,
  MonitorIcon as ClientIcon,
  NetworkIcon as LoadBalancerIcon,
  OrbitIcon as VectorDbIcon,
  RadioIcon as EventStreamIcon,
  RadioTowerIcon as IotGatewayIcon,
  RouterIcon as ApiGatewayIcon,
  SearchIcon as SearchEngineIcon,
  ServerIcon as ServerIcon,
  Share2Icon as GraphDbIcon,
  ShieldAlertIcon as WafIcon,
  ShieldCheckIcon as ConsensusLockIcon,
  ShuffleIcon as ReverseProxyIcon,
  SignpostIcon as DnsIcon,
  SmartphoneIcon as MobileAppIcon,
  UnplugIcon as CircuitBreakerIcon,
  WaypointsIcon as ServiceMeshIcon,
  ZapIcon as CacheIcon,
} from 'lucide-react';
import {
  DEFAULT_PRIMITIVE_CONFIGS,
  SYSTEM_PRIMITIVE_GROUPS,
  SYSTEM_PRIMITIVE_TYPES,
  type SystemPrimitiveGroupId,
  type SystemPrimitiveType,
} from './ideaSystemModel';
import { SYSTEM_DESIGN_TEMPLATES, type SystemDesignTemplateVersionId } from './ideaSystemTemplates';

const h = React.createElement;

/* =========================================================================
   System Architecture Left Panel Component (Compact 2-Column Micro-Grid)
   ========================================================================= */

const PRIMITIVE_ICONS: Record<SystemPrimitiveType, LucideIcon> = {
  client: ClientIcon,
  'mobile-app': MobileAppIcon,
  cdn: CdnIcon,
  dns: DnsIcon,
  waf: WafIcon,
  'load-balancer': LoadBalancerIcon,
  'api-gateway': ApiGatewayIcon,
  'reverse-proxy': ReverseProxyIcon,
  'service-mesh': ServiceMeshIcon,
  server: ServerIcon,
  microservice: MicroserviceIcon,
  worker: WorkerIcon,
  serverless: ServerlessIcon,
  container: ContainerIcon,
  database: DatabaseIcon,
  'nosql-db': NoSqlIcon,
  'blob-storage': BlobStorageIcon,
  'graph-db': GraphDbIcon,
  'timeseries-db': TimeSeriesIcon,
  'data-warehouse': DataWarehouseIcon,
  cache: CacheIcon,
  'search-engine': SearchEngineIcon,
  'vector-db': VectorDbIcon,
  queue: QueueIcon,
  'event-stream': EventStreamIcon,
  pubsub: PubSubIcon,
  notification: NotificationIcon,
  'auth-service': AuthIcon,
  'rate-limiter': RateLimiterIcon,
  observability: ObservabilityIcon,
  'ml-service': MlServiceIcon,
  'zone-box': ZoneBoxIcon,
  'cdc-stream': CdcStreamIcon,
  'stream-processor': StreamProcessorIcon,
  'consensus-lock': ConsensusLockIcon,
  'kms-vault': KmsVaultIcon,
  'circuit-breaker': CircuitBreakerIcon,
  'iot-gateway': IotGatewayIcon,
  'payment-ledger': PaymentLedgerIcon,
  'ai-agent': AiAgentIcon,
};

const SHORT_GROUP_LABELS: Record<SystemPrimitiveGroupId, string> = {
  'clients-edge': 'Edge',
  networking: 'Net',
  compute: 'Comp',
  storage: 'Data',
  'caching-search': 'Cache',
  messaging: 'Msg',
  'platform-ai': 'AI',
  'reliability-ops': 'Ops',
};

interface SystemPanelProps {
  onAddPrimitive: (type: SystemPrimitiveType) => void;
  onApplyTemplate?:
    ((templateId: string, versionId?: SystemDesignTemplateVersionId) => void) | undefined;
  activeTemplateId?: string | null | undefined;
  activeTemplateVersion?: SystemDesignTemplateVersionId | undefined;
  readOnly?: boolean;
}

export const SystemPanel = memo(function SystemPanel({
  onAddPrimitive,
  onApplyTemplate,
  activeTemplateId,
  activeTemplateVersion = 'v3',
  readOnly = false,
}: SystemPanelProps) {
  const [activeTab, setActiveTab] = useState<'shapes' | 'templates'>('shapes');
  const [searchQuery, setSearchQuery] = useState('');
  const [templateSearchQuery, setTemplateSearchQuery] = useState('');
  const [templateCategoryFilter, setTemplateCategoryFilter] = useState<string>('all');
  const [activeGroupFilter, setActiveGroupFilter] = useState<SystemPrimitiveGroupId | 'all'>('all');
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<SystemPrimitiveGroupId>>(
    () => new Set(),
  );

  const handleDragStart = useCallback(
    (e: React.DragEvent, type: SystemPrimitiveType) => {
      if (readOnly) return;
      e.dataTransfer.setData('application/x-idea-primitive', type);
      e.dataTransfer.setData('text/plain', type);
      e.dataTransfer.effectAllowed = 'copy';
    },
    [readOnly],
  );

  const toggleGroup = useCallback((groupId: SystemPrimitiveGroupId) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  }, []);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredGroups = useMemo(() => {
    const base =
      activeGroupFilter === 'all'
        ? SYSTEM_PRIMITIVE_GROUPS
        : SYSTEM_PRIMITIVE_GROUPS.filter((g) => g.id === activeGroupFilter);
    if (!normalizedQuery) return base;
    return base
      .map((group) => ({
        ...group,
        types: group.types.filter((type) => {
          const cfg = DEFAULT_PRIMITIVE_CONFIGS[type];
          return (
            cfg.label.toLowerCase().includes(normalizedQuery) ||
            cfg.category.toLowerCase().includes(normalizedQuery) ||
            cfg.type.toLowerCase().includes(normalizedQuery) ||
            group.label.toLowerCase().includes(normalizedQuery)
          );
        }),
      }))
      .filter((group) => group.types.length > 0);
  }, [normalizedQuery, activeGroupFilter]);

  const templateCategories = useMemo(() => {
    const seen = new Set<string>();
    for (const tpl of SYSTEM_DESIGN_TEMPLATES) {
      if (tpl.category) seen.add(tpl.category);
    }
    return ['all', ...Array.from(seen)];
  }, []);

  const filteredTemplates = useMemo(() => {
    const q = templateSearchQuery.trim().toLowerCase();
    return SYSTEM_DESIGN_TEMPLATES.filter((tpl) => {
      if (templateCategoryFilter !== 'all' && tpl.category !== templateCategoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.subtitle.toLowerCase().includes(q) ||
        tpl.category.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q)
      );
    });
  }, [templateSearchQuery, templateCategoryFilter]);

  if (panelCollapsed) {
    return h(
      'div',
      {
        className: 'idea-sketch__system-panel idea-sketch__system-panel--collapsed nodrag',
        'data-testid': 'system-design-panel',
        'data-collapsed': 'true',
        role: 'region',
        'aria-label': 'System Architecture Primitives',
      },
      h(
        'div',
        {
          role: 'button',
          tabIndex: 0,
          className: 'idea-sketch__system-collapse-btn nodrag',
          'data-testid': 'system-panel-collapse-btn',
          'aria-label': 'Expand component library',
          title: 'Expand component library',
          onClick: () => setPanelCollapsed(false),
          onKeyDown: (e: React.KeyboardEvent) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setPanelCollapsed(false);
            }
          },
        },
        '»',
      ),
      h('span', { className: 'idea-sketch__system-collapsed-label' }, 'Nodes'),
    );
  }

  return h(
    'div',
    {
      className: 'idea-sketch__system-panel nodrag',
      'data-testid': 'system-design-panel',
      role: 'region',
      'aria-label': 'System Architecture Primitives',
    },
    h(
      'div',
      { className: 'idea-sketch__system-header' },
      h(
        'div',
        { className: 'idea-sketch__system-toprow' },
        h(
          'div',
          { className: 'idea-sketch__system-tabs', role: 'tablist' },
          h(
            'div',
            {
              role: 'tab',
              tabIndex: 0,
              'aria-selected': activeTab === 'shapes',
              'data-testid': 'system-panel-tab-shapes',
              className: `idea-sketch__system-tab ${activeTab === 'shapes' ? 'idea-sketch__system-tab--active' : ''}`,
              onClick: () => setActiveTab('shapes'),
              onKeyDown: (e: React.KeyboardEvent) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActiveTab('shapes');
                }
              },
            },
            'Shapes',
          ),
          onApplyTemplate
            ? h(
                'div',
                {
                  role: 'tab',
                  tabIndex: 0,
                  'aria-selected': activeTab === 'templates',
                  'data-testid': 'system-panel-tab-templates',
                  className: `idea-sketch__system-tab ${activeTab === 'templates' ? 'idea-sketch__system-tab--active' : ''}`,
                  onClick: () => setActiveTab('templates'),
                  onKeyDown: (e: React.KeyboardEvent) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveTab('templates');
                    }
                  },
                },
                `Templates (${SYSTEM_DESIGN_TEMPLATES.length})`,
              )
            : null,
        ),
        h(
          'div',
          {
            role: 'button',
            tabIndex: 0,
            className: 'idea-sketch__system-collapse-btn nodrag',
            'data-testid': 'system-panel-collapse-btn',
            'aria-label': 'Collapse component library',
            title: 'Collapse component library',
            onClick: () => setPanelCollapsed(true),
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setPanelCollapsed(true);
              }
            },
          },
          '«',
        ),
      ),
      activeTab === 'shapes'
        ? h(
            React.Fragment,
            null,
            h('input', {
              type: 'search',
              className: 'idea-sketch__system-search nodrag',
              placeholder: `Filter ${countLabel(SYSTEM_PRIMITIVE_TYPES.length, 'node')}...`,
              'aria-label': 'Search system shapes',
              value: searchQuery,
              onChange: (e: React.ChangeEvent<HTMLInputElement>) => setSearchQuery(e.target.value),
            }),
            h(
              'div',
              {
                className: 'idea-sketch__system-filters',
                role: 'group',
                'aria-label': 'Filter by category',
              },
              h(
                'div',
                {
                  role: 'button',
                  tabIndex: 0,
                  'data-testid': 'system-panel-filter-all',
                  className: `idea-sketch__filter-pill ${activeGroupFilter === 'all' ? 'idea-sketch__filter-pill--active' : ''}`,
                  onClick: () => setActiveGroupFilter('all'),
                  onKeyDown: (e: React.KeyboardEvent) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveGroupFilter('all');
                    }
                  },
                },
                'All',
              ),
              SYSTEM_PRIMITIVE_GROUPS.map((g) =>
                h(
                  'div',
                  {
                    key: g.id,
                    role: 'button',
                    tabIndex: 0,
                    'data-testid': `system-panel-filter-${g.id}`,
                    className: `idea-sketch__filter-pill ${activeGroupFilter === g.id ? 'idea-sketch__filter-pill--active' : ''}`,
                    title: g.label,
                    onClick: () => setActiveGroupFilter((curr) => (curr === g.id ? 'all' : g.id)),
                    onKeyDown: (e: React.KeyboardEvent) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setActiveGroupFilter((curr) => (curr === g.id ? 'all' : g.id));
                      }
                    },
                  },
                  SHORT_GROUP_LABELS[g.id],
                ),
              ),
            ),
          )
        : h(
            React.Fragment,
            null,
            h('input', {
              type: 'search',
              className: 'idea-sketch__system-search nodrag',
              placeholder: `Search ${SYSTEM_DESIGN_TEMPLATES.length} architectures...`,
              'aria-label': 'Search architecture templates',
              'data-testid': 'system-templates-search',
              value: templateSearchQuery,
              onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                setTemplateSearchQuery(e.target.value),
            }),
            h(
              'div',
              {
                className: 'idea-sketch__system-filters',
                role: 'group',
                'aria-label': 'Filter templates by domain',
              },
              templateCategories.map((cat) =>
                h(
                  'div',
                  {
                    key: cat,
                    role: 'button',
                    tabIndex: 0,
                    'data-testid': `system-template-cat-${cat.toLowerCase()}`,
                    className: `idea-sketch__filter-pill ${templateCategoryFilter === cat ? 'idea-sketch__filter-pill--active' : ''}`,
                    onClick: () =>
                      setTemplateCategoryFilter((curr) =>
                        curr === cat && cat !== 'all' ? 'all' : cat,
                      ),
                  },
                  cat === 'all' ? 'All' : cat,
                ),
              ),
            ),
          ),
    ),
    activeTab === 'shapes'
      ? h(
          'div',
          { className: 'idea-sketch__system-list' },
          filteredGroups.map((group) => {
            const isCollapsed = !normalizedQuery && collapsedGroups.has(group.id);
            return h(
              'div',
              {
                key: group.id,
                className: 'idea-sketch__system-group',
                'data-group-id': group.id,
              },
              h(
                'div',
                {
                  role: 'button',
                  tabIndex: 0,
                  'aria-expanded': !isCollapsed,
                  className: 'idea-sketch__group-header nodrag',
                  onClick: () => toggleGroup(group.id),
                  onKeyDown: (e: React.KeyboardEvent) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleGroup(group.id);
                    }
                  },
                },
                h('span', { className: 'idea-sketch__group-title' }, group.label),
                h(
                  'span',
                  { className: 'idea-sketch__group-count' },
                  `${isCollapsed ? '+' : '−'}${group.types.length}`,
                ),
              ),
              !isCollapsed
                ? h(
                    'div',
                    { className: 'idea-sketch__group-items' },
                    group.types.map((type) => {
                      const config = DEFAULT_PRIMITIVE_CONFIGS[type];
                      const Icon = PRIMITIVE_ICONS[type];
                      return h(
                        'button',
                        {
                          key: type,
                          type: 'button',
                          className: 'idea-sketch__primitive-btn nodrag',
                          'data-primitive-type': type,
                          draggable: !readOnly,
                          onDragStart: (e: React.DragEvent) => handleDragStart(e, type),
                          onClick: () => onAddPrimitive(type),
                          disabled: readOnly,
                          title: `${config.label} (${config.category}) — ${config.description}`,
                        },
                        h(
                          'span',
                          {
                            className: 'idea-sketch__primitive-icon-box',
                            style: { color: config.accentColor },
                          },
                          Icon ? h(Icon, { size: 13 }) : null,
                        ),
                        h(
                          'span',
                          { className: 'idea-sketch__primitive-info' },
                          h('span', { className: 'idea-sketch__primitive-name' }, config.label),
                          h('span', { className: 'idea-sketch__primitive-tag' }, config.category),
                        ),
                      );
                    }),
                  )
                : null,
            );
          }),
        )
      : h(
          'div',
          {
            className: 'idea-sketch__system-list idea-sketch__templates-list',
            'data-testid': 'system-templates-list',
          },
          filteredTemplates.map((tpl) => {
            const isSelectedTpl = activeTemplateId === tpl.id;
            return h(
              'button',
              {
                key: tpl.id,
                type: 'button',
                className: `idea-sketch__template-btn nodrag ${isSelectedTpl ? 'idea-sketch__template-btn--active' : ''}`,
                'data-template-id': tpl.id,
                disabled: readOnly,
                onClick: () => onApplyTemplate?.(tpl.id),
                title: `${tpl.name} (${tpl.category}) — ${tpl.description}`,
              },
              h(
                'span',
                {
                  className: 'idea-sketch__template-dot',
                  style: { backgroundColor: tpl.accentColor },
                },
                null,
              ),
              h(
                'span',
                { className: 'idea-sketch__primitive-info' },
                h(
                  'span',
                  { className: 'idea-sketch__template-head-row' },
                  h('span', { className: 'idea-sketch__primitive-name' }, tpl.name),
                  h('span', { className: 'idea-sketch__template-cat-badge' }, tpl.category),
                ),
                h('span', { className: 'idea-sketch__primitive-tag' }, tpl.subtitle),
                tpl.versions && tpl.versions.length > 0
                  ? h(
                      'span',
                      {
                        className: 'idea-sketch__template-versions',
                        onClick: (e: React.MouseEvent) => e.stopPropagation(),
                      },
                      tpl.versions.map((ver) =>
                        h(
                          'span',
                          {
                            key: ver.id,
                            role: 'button',
                            tabIndex: 0,
                            'data-testid': `system-template-ver-${tpl.id}-${ver.id}`,
                            className: `idea-sketch__template-ver-pill ${isSelectedTpl && activeTemplateVersion === ver.id ? 'idea-sketch__template-ver-pill--active' : ''}`,
                            title: `Load ${tpl.name} ${ver.id.toUpperCase()} (${ver.label} — ${ver.scaleTarget})`,
                            onClick: (e: React.MouseEvent) => {
                              e.stopPropagation();
                              if (!readOnly) onApplyTemplate?.(tpl.id, ver.id);
                            },
                            onKeyDown: (e: React.KeyboardEvent) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                e.stopPropagation();
                                if (!readOnly) onApplyTemplate?.(tpl.id, ver.id);
                              }
                            },
                          },
                          ver.id.toUpperCase(),
                        ),
                      ),
                    )
                  : null,
              ),
            );
          }),
        ),
  );
});
