export type ResourceLaneId =
  | 'ideas'
  | 'script'
  | 'record'
  | 'edit'
  | 'images'
  | 'footage'
  | 'sound'
  | 'post';

export const RESOURCE_LANES: readonly { id: ResourceLaneId; label: string }[] = [
  { id: 'ideas', label: 'Ideas' },
  { id: 'script', label: 'Script' },
  { id: 'record', label: 'Record' },
  { id: 'edit', label: 'Edit' },
  { id: 'images', label: 'Images' },
  { id: 'footage', label: 'Footage' },
  { id: 'sound', label: 'Sound' },
  { id: 'post', label: 'Post' },
];

export interface FreeResourceSource {
  url: string;
  forge: 'github' | 'gitlab' | 'other';
}

export interface FreeResource {
  id: string;
  name: string;
  url: string;
  lane: ResourceLaneId;
  /** What the site gives you, and what stays paid. */
  summary: string;
  /** How the free assets may be used. Confirm the live terms before you publish. */
  license: string;
  source?: FreeResourceSource;
  /** Archived links leave the shelves and stay readable under Archived. */
  archived?: boolean;
  archivedAt?: string;
}

export const FREE_RESOURCES: readonly FreeResource[] = [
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
  {
    id: 'pexels-video',
    name: 'Pexels Videos',
    url: 'https://www.pexels.com/videos/',
    lane: 'footage',
    summary: 'Short stock clips for cutaways, openings, and B-roll under a talking head.',
    license:
      'Pexels License: free for commercial use, and a credit is optional. Do not resell the clips unchanged.',
  },
  {
    id: 'pixabay-video',
    name: 'Pixabay Videos',
    url: 'https://pixabay.com/videos/',
    lane: 'footage',
    summary: 'Stock video next to the Pixabay photo and music catalogs.',
    license:
      'Pixabay Content License: free, and a credit is optional. Check the clip page for people and brands.',
  },
  {
    id: 'mixkit',
    name: 'Mixkit',
    url: 'https://mixkit.co/',
    lane: 'footage',
    summary: 'Stock video, music, and a few video templates. Clips are short and ready to cut in.',
    license:
      'Mixkit License: free for commercial use, including YouTube, and a credit is optional. Do not resell the files or use a clip as a logo.',
  },
  {
    id: 'coverr',
    name: 'Coverr',
    url: 'https://coverr.co/',
    lane: 'footage',
    summary: 'Short cinematic clips, mostly backgrounds and establishing shots.',
    license:
      'Coverr License: free for commercial use, and a credit is optional. Read the clip page if the terms shown there differ.',
  },
  {
    id: 'internet-archive',
    name: 'Internet Archive',
    url: 'https://archive.org/details/movies',
    lane: 'footage',
    summary:
      'Feature films, Prelinger shorts, newsreels, and other moving images. Useful when a video needs a historical shot.',
    license:
      'Rights are on the item page, not on the collection. Prefer items marked public domain, and keep any credit the page asks for.',
  },
  {
    id: 'manim',
    name: 'Manim',
    url: 'https://www.manim.community/',
    lane: 'footage',
    summary:
      'Code-driven math and algorithm animations, the style associated with 3Blue1Brown. You write a scene in Python and render a clip.',
    license: 'MIT. Free for commercial use.',
    source: { url: 'https://github.com/ManimCommunity/manim', forge: 'github' },
  },
  {
    id: 'motion-canvas',
    name: 'Motion Canvas',
    url: 'https://motioncanvas.io/',
    lane: 'footage',
    summary: 'Program motion graphics in TypeScript, preview them, and render a video file.',
    license: 'MIT. Free for commercial use.',
    source: { url: 'https://github.com/motion-canvas/motion-canvas', forge: 'github' },
  },
  {
    id: 'lottiefiles',
    name: 'LottieFiles',
    url: 'https://lottiefiles.com/',
    lane: 'footage',
    summary: 'A catalog of small animations you can preview and download as Lottie, GIF, or MP4.',
    license:
      'Free files are a mixed catalog. Open the license on the animation; a lot of them are not cleared for a monetized video.',
  },
  {
    id: 'youtube-audio-library',
    name: 'YouTube Audio Library',
    url: 'https://www.youtube.com/audiolibrary',
    lane: 'sound',
    summary:
      'Production music and sound effects inside YouTube Studio. Built for videos you upload to YouTube.',
    license:
      'Cleared for YouTube videos, including monetized ones. If a track shows an attribution line, put that line in the description. Check the track before you use it anywhere other than YouTube.',
  },
  {
    id: 'pixabay-music',
    name: 'Pixabay Music',
    url: 'https://pixabay.com/music/',
    lane: 'sound',
    summary:
      'Music beds and a smaller set of sound effects, under the same account as Pixabay photos.',
    license: 'Pixabay Content License: free for YouTube, and a credit is optional.',
  },
  {
    id: 'mixkit-music',
    name: 'Mixkit Music',
    url: 'https://mixkit.co/free-stock-music/',
    lane: 'sound',
    summary: 'Short music tracks sorted by mood, next to the Mixkit video catalog.',
    license:
      'Mixkit License: free for commercial use, and a credit is optional. Do not resell the audio files.',
  },
  {
    id: 'freepd',
    name: 'FreePD',
    url: 'https://freepd.com/',
    lane: 'sound',
    summary: 'Public-domain music beds, grouped by mood. No account.',
    license: 'Public domain. A credit is not required.',
  },
  {
    id: 'incompetech',
    name: 'Incompetech',
    url: 'https://incompetech.com/music/royalty-free/',
    lane: 'sound',
    summary: 'Kevin MacLeod’s catalog. A large set of beds used in explainers and podcasts.',
    license:
      'Creative Commons BY 4.0. Credit the track title, Kevin MacLeod, incompetech.com, and the CC BY 4.0 license in the description.',
  },
  {
    id: 'freesound',
    name: 'Freesound',
    url: 'https://freesound.org/',
    lane: 'sound',
    summary: 'A large community library of effects: clicks, rooms, UI, crowds, weather.',
    license:
      'Each sound has its own Creative Commons license. A free account is required to download. Attribution is common.',
  },
  {
    id: 'ccmixter',
    name: 'ccMixter',
    url: 'https://ccmixter.org/',
    lane: 'sound',
    summary: 'Community remixes and instrumentals other creators have released for reuse.',
    license: 'Mostly Creative Commons. Read the track page; attribution is the usual requirement.',
  },
  {
    id: 'musopen',
    name: 'Musopen',
    url: 'https://musopen.org/',
    lane: 'sound',
    summary:
      'Classical scores and recordings whose underlying compositions are in the public domain.',
    license:
      'Public-domain performances are free to use. Some download buttons ask for a supporter contribution. Confirm the recording, not only the composition.',
  },
  {
    id: 'audacity',
    name: 'Audacity',
    url: 'https://www.audacityteam.org/',
    lane: 'sound',
    summary:
      'Desktop editor for noise reduction, loudness, and a clean voice track before you lay the picture.',
    license: 'GPL-2.0-or-later. No account.',
    source: { url: 'https://github.com/audacity/audacity', forge: 'github' },
  },
  {
    id: 'ardour',
    name: 'Ardour',
    url: 'https://ardour.org/',
    lane: 'sound',
    summary:
      'A full digital audio workstation for a session that has outgrown a single voice track.',
    license:
      'GPL-2.0. The official binary is pay-what-you-want, and zero is allowed. Linux distribution packages are free.',
  },
  {
    id: 'lmms',
    name: 'LMMS',
    url: 'https://lmms.io/',
    lane: 'sound',
    summary:
      'Desktop app for making your own beds and stingers when a stock track is not the right fit.',
    license: 'GPL-2.0. No account.',
    source: { url: 'https://github.com/LMMS/lmms', forge: 'github' },
  },
  {
    id: 'piper',
    name: 'Piper',
    url: 'https://github.com/OHF-Voice/piper1-gpl',
    lane: 'sound',
    summary:
      'Offline text-to-speech you run on your own machine, for a scratch narration or an accessibility track.',
    license:
      'GPL-3.0. If a synthetic voice is the speaker, say so in the description. YouTube asks for an altered-content label on realistic synthetic speech.',
    source: { url: 'https://github.com/OHF-Voice/piper1-gpl', forge: 'github' },
  },
  {
    id: 'subtitle-edit',
    name: 'Subtitle Edit',
    url: 'https://www.nikse.dk/subtitleedit',
    lane: 'post',
    summary:
      'Waveform caption editor with a YouTube export. The practical desktop tool after you have a transcript.',
    license: 'GPL-3.0. No account.',
    source: { url: 'https://github.com/SubtitleEdit/subtitleedit', forge: 'github' },
  },
  {
    id: 'aegisub',
    name: 'Aegisub',
    url: 'https://github.com/Aegisub/Aegisub',
    lane: 'post',
    summary: 'Advanced subtitle timing and styling, including karaoke-style lines.',
    license: 'Open source. Read the repository license before you ship a modified build.',
    source: { url: 'https://github.com/Aegisub/Aegisub', forge: 'github' },
  },
  {
    id: 'whisper',
    name: 'Whisper',
    url: 'https://github.com/openai/whisper',
    lane: 'post',
    summary:
      'OpenAI’s speech-to-text model. Runs locally and writes a transcript you can turn into captions.',
    license: 'MIT. The model can mis-hear words, so read the captions before you publish them.',
    source: { url: 'https://github.com/openai/whisper', forge: 'github' },
  },
  {
    id: 'whisper-cpp',
    name: 'whisper.cpp',
    url: 'https://github.com/ggerganov/whisper.cpp',
    lane: 'post',
    summary:
      'A local Whisper build that runs on a laptop, including Apple silicon, without a Python stack.',
    license: 'MIT. Same caption-review caution as Whisper.',
    source: { url: 'https://github.com/ggerganov/whisper.cpp', forge: 'github' },
  },
  {
    id: 'buzz',
    name: 'Buzz',
    url: 'https://github.com/chidiwilliams/buzz',
    lane: 'post',
    summary:
      'A desktop app around Whisper. Transcribe a file and export captions without using the command line.',
    license: 'MIT. No account, and the audio stays on the machine.',
    source: { url: 'https://github.com/chidiwilliams/buzz', forge: 'github' },
  },
  {
    id: 'auto-editor',
    name: 'auto-editor',
    url: 'https://github.com/WyattBlue/auto-editor',
    lane: 'post',
    summary: 'Command-line tool that cuts silent gaps out of a talking-head recording.',
    license:
      'Open source under the license in the repository. Review the cut; it can clip a quiet word.',
    source: { url: 'https://github.com/WyattBlue/auto-editor', forge: 'github' },
  },
  {
    id: 'lossless-cut',
    name: 'LosslessCut',
    url: 'https://github.com/mifi/lossless-cut',
    lane: 'post',
    summary:
      'Trims and remuxes a file without re-encoding, so a long recording can be split before the edit.',
    license: 'GPL-2.0. Free to trim your own recordings. No account.',
    source: { url: 'https://github.com/mifi/lossless-cut', forge: 'github' },
  },
  {
    id: 'handbrake',
    name: 'HandBrake',
    url: 'https://handbrake.fr/',
    lane: 'post',
    summary: 'Compresses a master file into an upload-sized MP4.',
    license: 'GPL-2.0. No account.',
    source: { url: 'https://github.com/HandBrake/HandBrake', forge: 'github' },
  },
  {
    id: 'ffmpeg',
    name: 'FFmpeg',
    url: 'https://ffmpeg.org/',
    lane: 'post',
    summary:
      'Command-line tool under most of the editors on this page. Cuts, transcodes, extracts audio, and draws a waveform.',
    license: 'LGPL or GPL, depending on how the binary was built. Read the build you download.',
    source: { url: 'https://github.com/FFmpeg/FFmpeg', forge: 'github' },
  },
  {
    id: 'moviepy',
    name: 'MoviePy',
    url: 'https://zulko.github.io/moviepy/',
    lane: 'post',
    summary:
      'Python library for scripted cuts, titles, and composites when the same edit repeats across videos.',
    license: 'MIT. Free to use in a published video and in scripts you keep.',
    source: { url: 'https://github.com/Zulko/moviepy', forge: 'github' },
  },
  {
    id: 'editly',
    name: 'Editly',
    url: 'https://github.com/mifi/editly',
    lane: 'post',
    summary: 'Node library that renders a video from a JSON edit list: clips, titles, and music.',
    license: 'MIT. It needs FFmpeg installed.',
    source: { url: 'https://github.com/mifi/editly', forge: 'github' },
  },
];

const laneLabel = new Map(RESOURCE_LANES.map((lane) => [lane.id, lane.label]));

export function isGithubResource(item: FreeResource): boolean {
  if (item.source?.forge === 'github') return true;
  try {
    return new URL(item.url).hostname === 'github.com';
  } catch {
    return false;
  }
}

export function filterFreeResources(
  query: string,
  lane: ResourceLaneId | 'all',
  githubOnly: boolean,
  items: readonly FreeResource[] = FREE_RESOURCES,
): FreeResource[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    if (lane !== 'all' && item.lane !== lane) return false;
    if (githubOnly && !isGithubResource(item)) return false;
    if (!q) return true;
    const haystack = [
      item.name,
      item.summary,
      item.license,
      item.url,
      item.source?.url ?? '',
      laneLabel.get(item.lane) ?? '',
    ]
      .join('\n')
      .toLowerCase();
    return haystack.includes(q);
  });
}
