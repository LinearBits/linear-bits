import { BookMarkedIcon, CpuIcon, DoorOpenIcon, KeyRoundIcon } from 'lucide-react';
import { type BlockComponentProps, type BlockPlugin, blockRegistry } from '@/hooks/blockEditor';
import { once } from '@/lib/utils/pureMemo';
import { ARTICLE_BLOCK, DEFAULT_CALLOUT_TITLES } from './articleDocFormat';
import { field, label, prop } from './articleBlockFields';
import { CalloutBlock, SourcesBlock } from './ArticleCalloutBlockEditor';
import { SceneBlock } from './ArticleSceneBlockEditor';
import { SimulatorUnitView } from './SimulatorUnitView';
import { DEFAULT_SIMULATOR_ID, getSimulatorSpec } from './simulatorStack';

/** Editors opened with this scope offer the article blocks in their slash menu. */
export const ARTICLE_EDITOR_SCOPE = 'article';

// ---------------------------------------------------------------------------
// Interactive Topic Simulator Block (works in Article Editor & General BlockEditor)
// ---------------------------------------------------------------------------

function SimulatorBlock({ block, onUpdate }: BlockComponentProps) {
  const simulatorId = prop(block, 'simulatorId').trim() || DEFAULT_SIMULATOR_ID;
  const spec = getSimulatorSpec(simulatorId);
  const title = prop(block, 'title');
  const caption = prop(block, 'caption');
  const setProps = (patch: Record<string, unknown>) =>
    onUpdate({ props: { ...block.props, ...patch } });

  return (
    <div
      className="my-3 rounded-xl border border-sky-500/30 bg-panel2 p-3"
      contentEditable={false}
      data-article-block="simulator"
    >
      <div className="mb-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className={label}>
          <span>Simulator Title Override (Optional)</span>
          <input
            className={field}
            value={title}
            placeholder={spec.title}
            onChange={(e) => setProps({ title: e.target.value })}
          />
        </label>
        <label className={label}>
          <span>Guidance Caption (Optional)</span>
          <input
            className={field}
            value={caption}
            placeholder={spec.subtitle}
            onChange={(e) =>
              onUpdate({
                content: e.target.value,
                props: { ...block.props, caption: e.target.value },
              })
            }
          />
        </label>
      </div>
      <SimulatorUnitView
        simulatorId={simulatorId}
        customTitle={title || undefined}
        caption={caption || undefined}
        surface="editor"
        onSelectSimulator={(nextId) => {
          const nextSpec = getSimulatorSpec(nextId);
          onUpdate({
            content: nextSpec.subtitle,
            props: {
              ...block.props,
              simulatorId: nextId,
              title: nextSpec.title,
              caption: nextSpec.subtitle,
            },
          });
        }}
      />
    </div>
  );
}

const PLUGINS: BlockPlugin[] = [
  {
    type: ARTICLE_BLOCK.SCENE,
    label: 'Memory room',
    desc: 'An illustrated room stop: cast, action, probe and meaning.',
    icon: DoorOpenIcon,
    category: 'Article',
    scope: ARTICLE_EDITOR_SCOPE,
    canTurnInto: false,
    Renderer: SceneBlock,
    // A stop number is the room's memory address: a copy takes the next free one.
    duplicateProps: ({ stop: _stop, locus: _locus, anchorId: _anchorId, ...rest }) => rest,
    createInitialData: () => ({
      room: '',
      setting: 'hall',
      cast: 'tya',
      art: '',
      beat: '',
      action: '',
      meaning: '',
      probe: '',
      connection: '',
    }),
  },
  {
    type: ARTICLE_BLOCK.HOUSE_CALLOUT,
    label: 'House callout',
    desc: 'Key idea, summary, try-it, myth, evidence or note.',
    icon: KeyRoundIcon,
    category: 'Article',
    scope: ARTICLE_EDITOR_SCOPE,
    canTurnInto: false,
    Renderer: CalloutBlock,
    createInitialData: () => ({ tone: 'key', title: DEFAULT_CALLOUT_TITLES.key, items: [] }),
  },
  {
    type: ARTICLE_BLOCK.SOURCES,
    label: 'Sources',
    desc: 'The numbered citation list that closes an article.',
    icon: BookMarkedIcon,
    category: 'Article',
    scope: ARTICLE_EDITOR_SCOPE,
    canTurnInto: false,
    Renderer: SourcesBlock,
    createInitialData: () => ({ items: [''] }),
  },
  {
    type: ARTICLE_BLOCK.SIMULATOR,
    label: 'Topic simulator',
    desc: 'Interactive math, ML, or memory simulator unit from the Simulator Stack.',
    icon: CpuIcon,
    category: 'Interactive',
    canTurnInto: false,
    Renderer: SimulatorBlock,
    createInitialData: () => ({
      simulatorId: DEFAULT_SIMULATOR_ID,
      title: '',
      caption: '',
    }),
  },
];

/** Registers the article blocks with the block editor, once. */
export const registerArticleBlocks: () => void = once(() => {
  for (const plugin of PLUGINS) blockRegistry.register(plugin);
});
