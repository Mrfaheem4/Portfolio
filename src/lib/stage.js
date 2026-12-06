// The pinned stage's scroll, in viewport heights: the hero's dive into the laptop, then About.
export const HERO_RUN = 2.6
export const ABOUT_RUN = 5
// Then About turns out to be a card and slips behind Work's (lib/aboutOutro.js, played on its own,
// not on the scroll): the stage stays pinned this much longer, Work over it.
export const OUTRO_RUN = 0.5

// Shared between the hero and About: while the last of the dive plays on its own (the scroll held),
// About stays out of it, wherever a fast scroll had already got to.
export const stageState = { diving: false }
