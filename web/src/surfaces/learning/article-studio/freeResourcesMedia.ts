import type { FreeResource } from './freeResourcesTypes';

/** Footage, sound, and post-production free resources. */
export const FREE_RESOURCES_MEDIA: readonly FreeResource[] = [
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
