// Whole edits a user asks for. The agent makes one, then the result is judged by Levea's own checks (VERIFY_EDIT) on
// the saved project, not by what the agent says about it.
//
// clean:    checks that must not have failed.
// measured: checks that must have passed: the job is about them, so "not measured" is not good enough.
// canvas / seconds: the shape and length asked for. setup: steps run before the agent starts, on a project it is given.
// captions / title: what the saved project must hold (score.mjs askedProblems): title.text its words, title.until when it
// leaves, title.top that it sits in the top third. keepsRest: nothing but the title may differ from the project it was given.
export const SAMPLE = 'https://assets.livecore.ai/landing/gallery-v2/gallery-01-source.mp4?v=20261105a';

const TEXT = ['on_screen_text_legible', 'on_screen_text_legible.picture', 'text_glyphs_covered', 'text_reading_time_short'];
const SPEECH = ['story_continuity', 'speech_cut_on_word_boundary'];

export const JOBS = [
  {
    id: 'captioned-reel',
    ask: 'make a vertical 9:16 reel of its best 10 seconds, with captions and a short title at the top',
    canvas: 'vertical', seconds: [7, 13], clean: [...TEXT, ...SPEECH, 'face_cut_by_crop'], measured: ['faces_unobstructed'],
    captions: true, title: { top: true },
  },
  {
    id: 'highlight',
    ask: 'keep only its strongest 8 to 15 seconds, still wide, starting and ending on a finished sentence',
    canvas: 'wide', seconds: [7, 16], clean: ['picture_not_frozen'], measured: SPEECH,
  },
  {
    id: 'title-on-face',
    ask: 'keep the whole video and add the title "Focus in 8 weeks" for the first 4 seconds, clear of the speaker\'s head',
    canvas: 'wide', seconds: [25, 27], clean: TEXT, measured: ['faces_unobstructed'],
    title: { text: 'Focus in 8 weeks', until: 4 },
  },
  {
    id: 'music-under-speech',
    ask: 'keep the whole video and add quiet background music that never competes with the voice',
    canvas: 'wide', seconds: [25, 27], clean: ['dialogue_audible'], measured: ['speech_over_music', 'dialogue_not_masked'],
  },
  {
    id: 'fix-existing',
    ask: 'the title covers the speaker\'s face: move it so his whole head is clear, and change nothing else',
    canvas: 'wide', seconds: [25, 27], clean: TEXT, measured: ['faces_unobstructed'],
    title: { text: 'Focus in 8 weeks', until: 4 }, keepsRest: true,
    setup: [{ action: 'CREATE_LAYER', params: { type: 'text', role: 'title', text: 'Focus in 8 weeks', start_time: 0, end_time: 4, x: 960, y: 330, width: 900, height: 160, font_size: 90, color: '#FFFFFF', lock_rect: true } }],
  },
];
