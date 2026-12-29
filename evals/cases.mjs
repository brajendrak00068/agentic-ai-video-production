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
