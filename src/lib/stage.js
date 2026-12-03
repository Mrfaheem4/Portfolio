// The pinned stage's scroll, in viewport heights: the hero's dive into the laptop, then About.
export const HERO_RUN = 2.6
export const ABOUT_RUN = 5

// Shared between the hero and About: while the last of the dive plays on its own (the scroll held),
// About stays out of it, wherever a fast scroll had already got to.
export const stageState = { diving: false }
