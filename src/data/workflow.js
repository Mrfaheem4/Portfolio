// How I work: the Workflow's stops, in order. `a` [icon] `b` is the big line; `line` the note under
// it and `more` its second sentence; `notes` a few words on what comes of it. `meta` the small spec
// tags floating by it (as the hero's), in groups, `top` how far down the stop they sit and `inset`
// how far in from the side away from the words.
export const STEPS = [
  {
    a: 'Listen',
    b: 'closely',
    icon: 'listen',
    line: 'Before any code: what the problem really is, and who it is for.',
    more: 'Questions first, then a one-page brief so we agree on what done looks like.',
    notes: ['Questions', 'User notes', 'A short brief'],
    meta: { lines: [['DISCOVERY', 'USER_RESEARCH', 'PROBLEM_FIRST'], ['BRIEF_V1']], top: '74%', inset: '4%' },
  },
  {
    a: 'Sketch',
    b: 'loosely',
    icon: 'sketch',
    line: 'Rough shapes on paper or in Figma, cheap enough to throw away.',
    more: 'Lots of bad ideas quickly, so the good one has something to beat.',
    notes: ['Paper', 'Figma', 'User flows'],
    meta: { lines: [['LOW_FIDELITY', 'WIREFRAMES'], ['IDEAS_OVER_PIXELS']], top: '70%', inset: '1%' },
  },
  {
    a: 'Prototype',
    b: 'fast',
    icon: 'bolt',
    line: 'The quickest thing that proves the idea actually works.',
    more: 'Ugly is fine here. If it clicks, it has earned being built properly.',
    notes: ['Throwaway code', 'Clickable mocks'],
    meta: { lines: [['PROOF_OF_CONCEPT', 'FAST_FEEDBACK'], ['THROWAWAY_OK']], top: '76%', inset: '8%' },
  },
  {
    a: 'Build',
    b: 'properly',
    icon: 'build',
    line: 'The real thing: structured, typed and tested.',
    more: 'Small commits, clear names and pieces that can be reused.',
    notes: ['React', 'TypeScript', 'Tests'],
    meta: { lines: [['TYPE_SAFE', 'COMPONENT_DRIVEN', 'TESTED'], ['CLEAN_ARCHITECTURE']], top: '68%', inset: '2%' },
  },
  {
    a: 'Polish',
    b: 'endlessly',
    icon: 'polish',
    line: 'Motion, edge cases, and the small details nobody asks for.',
    more: 'Timing, easing, empty and loading states: the second pass that makes it feel right.',
    notes: ['Motion', 'Accessibility', 'Edge cases'],
    meta: { lines: [['MICRO_INTERACTIONS', 'A11Y_PASS'], ['60_FPS']], top: '74%', inset: '5%' },
  },
  {
    a: 'Ship',
    b: 'often',
    icon: 'ship',
    line: 'Out in the world, watched, and a little better every week.',
    more: 'Deploy early, watch how people use it, fix what they actually run into.',
    notes: ['Vercel', 'Feedback', 'Iterate'],
    meta: {
      lines: [
        ['CI_CD', 'MONITORED', 'ITERATE'],
        ['BUILD', 'TEST', 'DEPLOY'],
      ],
      top: '70%',
      inset: '3%',
    },
  },
]

// The same, by the title.
export const INTRO_META = [['HOW_I_WORK', 'SIX_STEPS', 'ITERATIVE'], ['NOT_A_RULEBOOK']]
