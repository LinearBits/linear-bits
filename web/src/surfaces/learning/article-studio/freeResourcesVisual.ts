import type { FreeResource } from './freeResourcesTypes';

/** Pre-production, editing, and visual asset free resources. */
export const FREE_RESOURCES_VISUAL: readonly FreeResource[] = [
  {
    id: 'youtube-creators',
    name: 'YouTube Creators',
    url: 'https://www.youtube.com/creators/',
    lane: 'ideas',
    summary:
      'Official lessons on topics, filming, editing, thumbnails, and channel setup. Short courses, no fee.',
    license:
      'Course material is for learning. Do not republish YouTube’s own lesson videos as your content.',
  },
  {
    id: 'youtube-studio',
    name: 'YouTube Studio',
    url: 'https://studio.youtube.com/',
    lane: 'ideas',
    summary:
      'Analytics, the Research tab, and audience searches for a channel you own. Also where end screens, cards, and captions are finished.',
    license:
      'Free with the Google account that owns the channel. Stats are yours; they are not a license to copy someone else’s videos.',
  },
  {
    id: 'google-trends',
    name: 'Google Trends',
    url: 'https://trends.google.com/trends/explore?gprop=youtube',
    lane: 'ideas',
    summary:
      'Compares how often people search a phrase. This link opens the YouTube Search filter so you can see interest over time, by region.',
    license: 'Free. The score is relative interest from 0 to 100, not a forecast of views.',
  },
  {
    id: 'keyword-tool-youtube',
    name: 'Keyword Tool for YouTube',
    url: 'https://keywordtool.io/youtube',
    lane: 'ideas',
    summary:
      'Turns one seed phrase into YouTube autocomplete suggestions, which is a practical way to title the next video.',
    license: 'The suggestion list is free. Search volume and the full export sit on a paid plan.',
  },
  {
    id: 'vidiq',
    name: 'vidIQ',
    url: 'https://vidiq.com/',
    lane: 'ideas',
    summary:
      'Browser extension that shows a keyword score and view velocity beside YouTube search results.',
    license:
      'Free account. Daily lookups and the deeper keyword reports are capped; the rest is paid.',
  },
  {
    id: 'tubebuddy',
    name: 'TubeBuddy',
    url: 'https://www.tubebuddy.com/',
    lane: 'ideas',
    summary: 'Browser extension for tags, title ideas, and a keyword explorer inside YouTube.',
    license: 'Free plan. Most SEO actions beyond a small daily allowance are paid.',
  },
  {
    id: 'social-blade',
    name: 'Social Blade',
    url: 'https://socialblade.com/',
    lane: 'ideas',
    summary:
      'Public estimates of subscribers and views for channels you want to study before you pick a format.',
    license: 'Basic pages are free. Figures are estimates, not the numbers inside YouTube Studio.',
  },
  {
    id: 'exploding-topics',
    name: 'Exploding Topics',
    url: 'https://explodingtopics.com/',
    lane: 'ideas',
    summary: 'A browsable list of rising topics you can turn into a video before the search peaks.',
    license: 'A slice of the catalog is free to read. Full trend charts and exports are paid.',
  },
  {
    id: 'google-docs',
    name: 'Google Docs',
    url: 'https://docs.google.com/',
    lane: 'script',
    summary: 'Free script document. Share it and comment on a line before the recording day.',
    license: 'Free with a Google account. Your script stays yours.',
  },
  {
    id: 'hemingway',
    name: 'Hemingway Editor',
    url: 'https://hemingwayapp.com/',
    lane: 'script',
    summary:
      'Pastes a script and marks long sentences, passive voice, and dense lines so the spoken draft is easier to say aloud.',
    license: 'The browser editor is free. The desktop app is paid.',
  },
  {
    id: 'languagetool',
    name: 'LanguageTool',
    url: 'https://languagetool.org/',
    lane: 'script',
    summary: 'Grammar and spelling pass for a script, in a lot of languages.',
    license: 'Free checks with a daily limit. Longer documents and the style guide are paid.',
  },
  {
    id: 'obs-studio',
    name: 'OBS Studio',
    url: 'https://obsproject.com/',
    lane: 'record',
    summary:
      'Records the screen, a camera, and separate audio tracks, and can stream at the same time. The usual desk for a tutorial or a talking-head setup.',
    license: 'GPL-2.0-or-later. No account and no watermark.',
    source: { url: 'https://github.com/obsproject/obs-studio', forge: 'github' },
  },
  {
    id: 'sharex',
    name: 'ShareX',
    url: 'https://getsharex.com/',
    lane: 'record',
    summary: 'Windows tool for screenshots, short screen recordings, and GIFs of a single window.',
    license: 'GPL-3.0. Windows only. No account.',
    source: { url: 'https://github.com/ShareX/ShareX', forge: 'github' },
  },
  {
    id: 'davinci-resolve',
    name: 'DaVinci Resolve',
    url: 'https://www.blackmagicdesign.com/products/davinciresolve',
    lane: 'edit',
    summary:
      'Desktop editor with color, Fairlight audio, and Fusion in the same app. The usual free step up from a simple cutter.',
    license:
      'Proprietary free download. A Blackmagic account is required. Neural tools and a few delivery options are sold as Resolve Studio.',
  },
  {
    id: 'capcut',
    name: 'CapCut',
    url: 'https://www.capcut.com/',
    lane: 'edit',
    summary:
      'Free editor for desktop and phone, with captions, templates, and a stock library inside the app.',
    license:
      'Free account. Use only music and effects the app marks as cleared for commercial use when the video is monetized.',
  },
  {
    id: 'clipchamp',
    name: 'Clipchamp',
    url: 'https://clipchamp.com/',
    lane: 'edit',
    summary: 'Browser editor from Microsoft, enough for a straightforward YouTube cut and export.',
    license: 'Free with a Microsoft account. The stock library and brand kit are paid.',
  },
  {
    id: 'shotcut',
    name: 'Shotcut',
    url: 'https://shotcut.org/',
    lane: 'edit',
    summary:
      'Open-source timeline editor for Windows, macOS, and Linux. Proxy editing and a wide format list.',
    license: 'GPLv3. No account and no watermark.',
    source: { url: 'https://github.com/mltframework/shotcut', forge: 'github' },
  },
  {
    id: 'kdenlive',
    name: 'Kdenlive',
    url: 'https://kdenlive.org/',
    lane: 'edit',
    summary:
      'Open-source editor from KDE, with proxy clips, color tools, and a local Whisper path for captions.',
    license: 'GPL-2.0-or-later. No account.',
    source: { url: 'https://invent.kde.org/multimedia/kdenlive', forge: 'gitlab' },
  },
  {
    id: 'openshot',
    name: 'OpenShot',
    url: 'https://www.openshot.org/',
    lane: 'edit',
    summary:
      'Open-source editor with a simpler timeline, useful when Resolve is more than the video needs.',
    license: 'GPLv3. No account.',
    source: { url: 'https://github.com/OpenShot/openshot-qt', forge: 'github' },
  },
  {
    id: 'blender',
    name: 'Blender',
    url: 'https://www.blender.org/',
    lane: 'edit',
    summary:
      '3D and motion graphics, plus a video sequence editor for cuts that need titles, camera moves, or a simple composite.',
    license: 'GPL-2.0-or-later. No account.',
    source: { url: 'https://projects.blender.org/blender/blender', forge: 'other' },
  },
  {
    id: 'avidemux',
    name: 'Avidemux',
    url: 'https://avidemux.sourceforge.net/',
    lane: 'edit',
    summary: 'Small tool for cutting a clip and re-encoding it. It is not a full timeline editor.',
    license: 'GPL-2.0. No account.',
    source: { url: 'https://github.com/mean00/avidemux2', forge: 'github' },
  },
  {
    id: 'unsplash',
    name: 'Unsplash',
    url: 'https://unsplash.com/',
    lane: 'images',
    summary: 'Photographs for thumbnails, end cards, and B-roll stills.',
    license:
      'Unsplash License: free for commercial use, and a credit is optional. Do not resell the photos unchanged or collect them into a stock library.',
  },
  {
    id: 'pexels',
    name: 'Pexels',
    url: 'https://www.pexels.com/',
    lane: 'images',
    summary:
      'Photos and video clips in one library. A practical first stop for a thumbnail and a cutaway.',
    license:
      'Pexels License: free for commercial use, and a credit is optional. Do not resell the files unchanged.',
  },
  {
    id: 'pixabay',
    name: 'Pixabay',
    url: 'https://pixabay.com/',
    lane: 'images',
    summary: 'Photos, illustrations, video, and music under one account.',
    license:
      'Pixabay Content License: free, and a credit is optional. Read the item page when a photo shows a person, a logo, or a private place.',
  },
  {
    id: 'openverse',
    name: 'Openverse',
    url: 'https://openverse.org/',
    lane: 'images',
    summary:
      'Search across openly licensed images and audio from many collections, with the license printed on each result.',
    license:
      'There is no single license. Attribution is often required. Use the license named on the result you download.',
  },
  {
    id: 'wikimedia-commons',
    name: 'Wikimedia Commons',
    url: 'https://commons.wikimedia.org/',
    lane: 'images',
    summary:
      'Diagrams, historical photos, maps, and short clips. Strong for explainers that need a real object.',
    license:
      'Each file page states the license. Many are CC BY or CC BY-SA, so keep the credit, and share adaptations under the same license when the file says SA.',
  },
  {
    id: 'nasa-images',
    name: 'NASA Image and Video Library',
    url: 'https://images.nasa.gov/',
    lane: 'images',
    summary: 'Stills and footage of missions, Earth, and hardware.',
    license:
      'Most NASA media is in the public domain. Some items are third-party and marked as such. Read the item page.',
  },
  {
    id: 'canva',
    name: 'Canva',
    url: 'https://www.canva.com/',
    lane: 'images',
    summary:
      'Thumbnail and end-screen layouts, with free photos, shapes, and templates mixed in with paid ones.',
    license:
      'Free account. Elements marked Pro are paid. Check that badge before you download a thumbnail.',
  },
  {
    id: 'photopea',
    name: 'Photopea',
    url: 'https://www.photopea.com/',
    lane: 'images',
    summary: 'Photoshop-style editor in the browser. Opens PSD, and exports a PNG thumbnail.',
    license: 'Free to use in the browser. No account. The author funds it with ads.',
  },
  {
    id: 'figma',
    name: 'Figma',
    url: 'https://www.figma.com/',
    lane: 'images',
    summary:
      'Free Starter plan for laying out a thumbnail, a lower third, or a title card at 1280×720.',
    license: 'Free for a small number of files. Dev Mode and some libraries are paid.',
  },
  {
    id: 'gimp',
    name: 'GIMP',
    url: 'https://www.gimp.org/',
    lane: 'images',
    summary: 'Desktop photo editor for crops, masks, and thumbnail retouching.',
    license: 'GPL-3.0-or-later. No account.',
    source: { url: 'https://gitlab.gnome.org/GNOME/gimp', forge: 'gitlab' },
  },
  {
    id: 'inkscape',
    name: 'Inkscape',
    url: 'https://inkscape.org/',
    lane: 'images',
    summary: 'Desktop vector editor for logos, icons, and title art that stays sharp at any size.',
    license: 'GPL-2.0-or-later. No account.',
    source: { url: 'https://gitlab.com/inkscape/inkscape', forge: 'gitlab' },
  },
  {
    id: 'krita',
    name: 'Krita',
    url: 'https://krita.org/',
    lane: 'images',
    summary: 'Desktop painting app for illustrated thumbnails and hand-drawn overlays.',
    license: 'GPL-3.0. No account.',
    source: { url: 'https://invent.kde.org/graphics/krita', forge: 'gitlab' },
  },
  {
    id: 'google-fonts',
    name: 'Google Fonts',
    url: 'https://fonts.google.com/',
    lane: 'images',
    summary: 'Families for titles, captions, and thumbnails, with a zip of the font files.',
    license:
      'Most families use the SIL Open Font License. You can use them in a video without a credit line. Keep the license with the font files if you redistribute the files themselves.',
    source: { url: 'https://github.com/google/fonts', forge: 'github' },
  },
  {
    id: 'fontshare',
    name: 'Fontshare',
    url: 'https://www.fontshare.com/',
    lane: 'images',
    summary: 'A smaller catalog of display and text families aimed at posters and titles.',
    license:
      'ITF Fontshare license: free for personal and commercial work. Do not resell the font files.',
  },
  {
    id: 'font-squirrel',
    name: 'Font Squirrel',
    url: 'https://www.fontsquirrel.com/',
    lane: 'images',
    summary: 'Desktop fonts that are free for commercial work, plus a webfont generator.',
    license:
      'Each family has its own license. Read the license file in the zip before you ship a title.',
  },
  {
    id: 'undraw',
    name: 'unDraw',
    url: 'https://undraw.co/',
    lane: 'images',
    summary: 'Flat illustrations you can recolor and drop into an explainer or a thumbnail.',
    license:
      'unDraw license: free for commercial use, and a credit is optional. Do not resell the illustrations as a product.',
  },
  {
    id: 'storyset',
    name: 'Storyset',
    url: 'https://storyset.com/',
    lane: 'images',
    summary:
      'Animated and still illustrations from Freepik, useful for a concept the camera cannot film.',
    license:
      'The free download requires an attribution to Storyset / Freepik. A paid plan removes the credit.',
  },
  {
    id: 'lucide',
    name: 'Lucide',
    url: 'https://lucide.dev/',
    lane: 'images',
    summary: 'A large set of simple stroke icons for lower thirds, chapters, and end screens.',
    license: 'ISC. Free for commercial use, including a video.',
    source: { url: 'https://github.com/lucide-icons/lucide', forge: 'github' },
  },
  {
    id: 'heroicons',
    name: 'Heroicons',
    url: 'https://heroicons.com/',
    lane: 'images',
    summary: 'Outline and solid icons, small enough for a chapter card.',
    license: 'MIT. Free for commercial use.',
    source: { url: 'https://github.com/tailwindlabs/heroicons', forge: 'github' },
  },
  {
    id: 'svg-repo',
    name: 'SVG Repo',
    url: 'https://www.svgrepo.com/',
    lane: 'images',
    summary: 'Searchable SVG icons and illustrations.',
    license:
      'Licenses differ by file (CC0, MIT, CC BY, and others). Open the icon page and follow that license.',
  },
  {
    id: 'noun-project',
    name: 'The Noun Project',
    url: 'https://thenounproject.com/',
    lane: 'images',
    summary: 'A large icon library. Useful when a thumbnail needs one clear symbol.',
    license:
      'Free downloads require attribution to the creator and The Noun Project. A paid plan removes the credit.',
  },
  {
    id: 'haikei',
    name: 'Haikei',
    url: 'https://haikei.app/',
    lane: 'images',
    summary: 'Generates SVG blobs, waves, and grids you can put behind a title or a thumbnail.',
    license: 'Free generator. Exports are yours to use in a video or a thumbnail.',
  },
  {
    id: 'squoosh',
    name: 'Squoosh',
    url: 'https://squoosh.app/',
    lane: 'images',
    summary:
      'Compresses a thumbnail in the browser before you upload it, with a before-and-after view.',
    license: 'Free. Apache-2.0.',
    source: { url: 'https://github.com/GoogleChromeLabs/squoosh', forge: 'github' },
  },
  {
    id: 'carbon',
    name: 'Carbon',
    url: 'https://carbon.now.sh/',
    lane: 'images',
    summary: 'Turns a code snippet into a PNG for a tutorial frame or a thumbnail.',
    license: 'Free to use. The app is MIT.',
    source: { url: 'https://github.com/carbon-app/carbon', forge: 'github' },
  },
  {
    id: 'ray-so',
    name: 'Ray.so',
    url: 'https://ray.so/',
    lane: 'images',
    summary: 'Code screenshots with a few themes. Fast for a programming video.',
    license: 'Free in the browser. No account.',
  },
  {
    id: 'excalidraw',
    name: 'Excalidraw',
    url: 'https://excalidraw.com/',
    lane: 'images',
    summary: 'Hand-drawn whiteboard for an algorithm diagram you can export as PNG or SVG.',
    license: 'MIT. Free, and no account is required for a local drawing.',
    source: { url: 'https://github.com/excalidraw/excalidraw', forge: 'github' },
  },
  {
    id: 'diagrams-net',
    name: 'diagrams.net',
    url: 'https://app.diagrams.net/',
    lane: 'images',
    summary: 'Flowcharts and architecture diagrams in the browser or as a desktop app.',
    license: 'Apache-2.0. Free for commercial use.',
    source: { url: 'https://github.com/jgraph/drawio', forge: 'github' },
  },
  {
    id: 'mermaid-live',
    name: 'Mermaid Live',
    url: 'https://mermaid.live/',
    lane: 'images',
    summary:
      'Text-to-diagram editor for sequence, class, and flow charts you can export into a lesson.',
    license: 'The editor is free. Mermaid is MIT.',
    source: { url: 'https://github.com/mermaid-js/mermaid', forge: 'github' },
  },
];
