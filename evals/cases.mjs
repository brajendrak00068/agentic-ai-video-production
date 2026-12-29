// What a user asks for, and the actions that do it. An agent must find one of them with the Levea tools.
export const CASES = [
  { id: 'burned-captions', ask: 'put word-by-word captions on a talking video', accept: ['GENERATE_CAPTIONS'] },
  { id: 'vertical', ask: 'turn a wide interview into a vertical video that keeps the speaker in frame', accept: ['VERTICAL_REFRAME'] },
  { id: 'title', ask: 'put a title with the speaker\'s name and job at the bottom left', accept: ['TITLE_CARD'] },
  { id: 'pick-best', ask: 'keep only the best ten seconds of a long clip, in one cut', accept: ['TRIM_LAYER', 'ASSEMBLE_PICTURE_EDIT', 'PLAN_EDITORIAL_CUT', 'SET_SOURCE_RANGE', 'CREATE_SUBCLIP'] },
  { id: 'duck-music', ask: 'make the background music quieter whenever someone speaks', accept: ['AUTO_DUCK'] },
  { id: 'loudness', ask: 'bring the final sound to the loudness YouTube expects', accept: ['MASTER_AUDIO'] },
  { id: 'move-layer', ask: 'move a text that is already on screen 200 pixels up', accept: ['UPDATE_LAYER'] },
  { id: 'grade', ask: 'make the footage warmer with a bit more contrast', accept: ['COLOR_GRADE'] },
  { id: 'check', ask: 'check a finished edit for problems before exporting it', accept: ['VERIFY_EDIT'] },
  { id: 'slow-motion', ask: 'play one moment in slow motion', accept: ['SCENE_TIMING'] },
];

// Only these reviewed search terms can be proposed. Never interpolate model output or answer keys.
export const TERMS = {
  'burned-captions': 'word timing', vertical: 'speaker tracking', title: 'lower third',
  'pick-best': 'source range', 'duck-music': 'sidechain', loudness: 'LUFS',
  'move-layer': 'position', grade: 'temperature', check: 'preflight', 'slow-motion': 'speed',
};

// Separate prompts for paired evaluation. Keep them out of proposal generation.
const prompts = {
  'burned-captions': 'show each spoken word in sync with a presenter',
  vertical: 'deliver the landscape podcast as a 9:16 story following whoever talks',
  title: 'introduce the guest with a lower third showing their role',
  'pick-best': 'extract a single uninterrupted highlight from a lecture',
  'duck-music': 'dip the backing track during dialogue and restore it in the pauses',
  loudness: 'master the programme to a delivery target in LUFS',
  'move-layer': 'shift an existing heading towards the left without changing its size',
  grade: 'cool the image and lift its contrast',
  check: 'run a quality inspection before delivery without fixing anything',
  'slow-motion': 'stretch a brief part of the shot to half speed',
};
export const HOLDOUT = CASES.map(({ id, accept }) => ({ id: 'unseen-' + id, ask: prompts[id], accept }));
