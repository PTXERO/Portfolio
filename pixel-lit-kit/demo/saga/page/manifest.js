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
//   groundview  the ground's maps, kept up to date
//   statics     what stands still: trees, buildings, heaps and stores, graves, fires, lamps; a tree felled; a tree thinned
//               (work's sprites, the beds of a field, stooks, heaps at a site and a village's stores, are made here too: the
//               plan's 'workview' would hold them once work draws more than syncStatics does)
//   houseview   doors and the steps of a building, flames, the lights and the six that shine, a building's line
//   folk        the people: looks, sheets, actions, animations, doorways, bubbles, a tap on somebody
//   beasts      the animals
//   fx          the ring under whoever is chosen, the aim of a power; a falling star's streak, its ring of light and scorch,
//               and a bloom (build 35)
//   beyond      the land past the valley's rim (build 53): its ground, painted from position alone near the picture; what
//               a tap there says, and in the valley what a tap on sleeping land says
//   clouds      the clouds over land nobody living knows (build 54): one sheet, a map of the known pieces round the
//               picture; what a tap on cloud says
//   weatherview the wind, the sky's light, rain and snow, lightning: a bolt from the cloud, its flash and afterglow (build 35)
//   look, chip  build 20's picture step and its button (the plan's 'keys'; demo/saga.js makes them before the stage)
//   acts, props, stages   the actions, the models, the buildings' steps
//   route       the one route by which the page asks the world (build 37): a card, a book's page, what a tap finds, a
//               ref, asked of the teller beside the simulation (demo/saga/tell.js), in the page or in the worker
//   cards       the card renderer: a card asked for by ref and drawn from the answer (the cards themselves, the books and
//               the pages of a life are the teller's since build 37: demo/saga/tell/cards.js, book_*.js, lives.js)
//   books       the four books (UI-1) as the page holds them, each a question: how are we doing, who's who, what happened
//               and why, what do they believe; their pages asked for
//   clockpane   what lies behind the clock: speed, letting time pass, your clock, turning back, the loom, worlds, comfort;
//               and a way to the weather's powers
//   belt        the weather's powers on a belt over the picture (build 39): each with its allowance, and what the last
//               press came to (tell.js belt); a press's own sign is fx.js's
//   map         the whole land, small on a wide window and big from the rail; its names open their cards
//   coach       the first visit, in three steps, once
//   inview      pick from what is in view (the skip link, Enter on the picture): every picker's list, and what is visible
//   furniture   the three layouts: the strip, the bar, the rail, the board or sheet, the book frame, the camera rule, the
//               text step, the catch-up card
//   (the shell itself, shell.js with refs, links, stack and settings, is made here and handed to hub.js: UI)
// Modules the plan adds later join this list when they are written (none is made empty ahead of time: each file is a
// request): bridgeview and overview (render); talkview, gathercard and acts_talk (CV3), faithcard (FA-0), acts_faith
// (FA-0b), bubbles and acts_gesture (CV3b), acts_play (CV6), acts_ghost (CV9); sound/engine, sound/synth, sound/beds,
// sound/ui (SND-1), sound/events and sound/voice (SND-2), seasoncard (SE1), bearing (EX2), thoughtview (EX6), feelcard
// (EX10), riverview (RV6) and sound/river_bank (RV7).
import * as news from './news.js?b=61';
import * as ahead from './ahead.js?b=61';
import * as camera from './camera.js?b=61';
import * as sheets from './sheets.js?b=61';
import * as groundview from './groundview.js?b=61';
import * as statics from './statics.js?b=61';
import * as houseview from './houseview.js?b=61';
import * as folk from './folk.js?b=61';
import * as beasts from './beasts.js?b=61';
import * as fx from './fx.js?b=61';
import * as weatherview from './weatherview.js?b=61';
import * as beyond from './beyond.js?b=61';
import * as clouds from './clouds.js?b=61';
import * as look from './look.js?b=61';
import * as chip from './chip.js?b=61';
import * as acts from './acts.js?b=61';
import * as props from './props.js?b=61';
import * as stages from './stages.js?b=61';
import * as route from './route.js?b=61';
import * as cards from './cards.js?b=61';
import * as books from './books.js?b=61';
import * as clockpane from './clockpane.js?b=61';
import * as belt from './belt.js?b=61';
import * as map from './map.js?b=61';
import * as coach from './coach.js?b=61';
import * as inview from './inview.js?b=61';
import * as furniture from './furniture.js?b=61';
import { createShell } from './shell.js?b=61';
import { setShell } from './hub.js?b=61';

setShell(createShell({ refs: route.askedRefs }), route.askNow);

export const PAGE_MODULES = [news, ahead, camera, sheets, groundview, statics, houseview, folk, beasts, fx, weatherview, beyond, clouds, look, chip, acts, props, stages, route, cards, books, clockpane, belt, map, coach, inview, furniture];
