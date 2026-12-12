// Emberwick Saga, the page: its modules, one flat list. demo/saga.js makes each ready in this order (installPage, where a
// module has one: the frame's steps, lights, taps and tellers it registers with hub.js, and the objects it lays in the
// scene); saga.html preloads every one of them, so that however they import one another the page is never more than
// three imports deep (saga.html, demo/saga.js, a page module).
// The order of those that lay objects in the scene is build 24's: the bubbles (folk), the ring and the aim (fx), the rain
// (weatherview). The rest only register, each step, light, picker and teller with its own order.
//   news        the page's own copy of the people and the animals, kept from the simulation's messages (build 35): what
//               folk, beasts, the ring and the camera draw and follow; and the strokes from the sky, for fx and weatherview
//   ahead       the world run ahead in a worker (build 36, demo/saga/runahead.js): skips and catching up, while the page
//               goes on drawing; each moment handed back is shown
//   camera      the camera's place each frame, and what is in view
//   sheets      sprites and the sheets they are drawn from
//   groundview  the ground's maps, kept up to date; what a tap on a path says
//   statics     what stands still: trees, buildings, heaps and stores, graves, fires, lamps; a tree felled; a tree thinned
//               (work's sprites, the beds of a field, stooks, heaps at a site and a village's stores, are made here too: the
//               plan's 'workview' would hold them once work draws more than syncStatics does)
//   houseview   doors and the steps of a building, flames, the lights and the six that shine, a building's line
//   folk        the people: looks, sheets, actions, animations, doorways, bubbles, a tap on somebody
//   beasts      the animals, and what a tap on one says
//   fx          the ring under whoever is chosen, the aim of a power; a falling star's streak, its ring of light and scorch,
//               and a bloom (build 35)
//   weatherview the wind, the sky's light, rain and snow, lightning: a bolt from the cloud, its flash and afterglow (build 35)
//   look, chip  build 20's picture step and its button (the plan's 'keys'; demo/saga.js makes them before the stage)
//   acts, props, stages   the actions, the models, the buildings' steps
//   cards       every kind's card in the shell's grammar, the gathering slot (12) and the village's green (85), the renderer
//   book_village, book_people, book_chronicle, book_lore   the four books (UI-1), each a question: how are we doing, who's
//               who, what happened and why, what do they believe (build 25's five tabs, panel.js, carried into them)
//   lives       a life, a family, a family's name and a grave: four cards opened from a person's card or a grave (build 31)
//   clockpane   what lies behind the clock: speed, letting time pass, your clock, turning back, the loom, worlds, comfort;
//               and the weather's powers, a book of their own until UI-2's belt
//   map         the whole land, small on a wide window and big from the rail; its names open their cards
//   coach       the first visit, in three steps, once
//   inview      pick from what is in view (the skip link, Enter on the picture): every picker's list, and what is visible
//   furniture   the three layouts: the strip, the bar, the rail, the board or sheet, the book frame, the camera rule, the
//               text step, the catch-up card
//   (the shell itself, shell.js with refs, links, stack and settings, is made by hub.js: UI)
// Modules the plan adds later join this list when they are written (none is made empty ahead of time: each file is a
// request): bridgeview and overview (render); talkview, gathercard and acts_talk (CV3), faithcard (FA-0), acts_faith
// (FA-0b), bubbles and acts_gesture (CV3b), acts_play (CV6), acts_ghost (CV9); sound/engine, sound/synth, sound/beds,
// sound/ui (SND-1), sound/events and sound/voice (SND-2), seasoncard (SE1), bearing (EX2), thoughtview (EX6), feelcard
// (EX10), riverview (RV6) and sound/river_bank (RV7).
import * as news from './news.js?b=36';
import * as ahead from './ahead.js?b=36';
import * as camera from './camera.js?b=36';
import * as sheets from './sheets.js?b=36';
import * as groundview from './groundview.js?b=36';
import * as statics from './statics.js?b=36';
import * as houseview from './houseview.js?b=36';
import * as folk from './folk.js?b=36';
import * as beasts from './beasts.js?b=36';
import * as fx from './fx.js?b=36';
import * as weatherview from './weatherview.js?b=36';
import * as look from './look.js?b=36';
import * as chip from './chip.js?b=36';
import * as acts from './acts.js?b=36';
import * as props from './props.js?b=36';
import * as stages from './stages.js?b=36';
import * as cards from './cards.js?b=36';
import * as bookVillage from './book_village.js?b=36';
import * as bookPeople from './book_people.js?b=36';
import * as bookChronicle from './book_chronicle.js?b=36';
import * as bookLore from './book_lore.js?b=36';
import * as lives from './lives.js?b=36';
import * as clockpane from './clockpane.js?b=36';
import * as map from './map.js?b=36';
import * as coach from './coach.js?b=36';
import * as inview from './inview.js?b=36';
import * as furniture from './furniture.js?b=36';

export const PAGE_MODULES = [news, ahead, camera, sheets, groundview, statics, houseview, folk, beasts, fx, weatherview, look, chip, acts, props, stages, cards, bookVillage, bookPeople, bookChronicle, bookLore, lives, clockpane, map, coach, inview, furniture];
