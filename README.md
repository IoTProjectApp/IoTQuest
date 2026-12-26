# IoT Quest: Connected World

**Play online:** https://iotprojectapp.github.io/IoTQuest/ · [![Test and deploy](https://github.com/IoTProjectApp/IoTQuest/actions/workflows/pages.yml/badge.svg)](https://github.com/IoTProjectApp/IoTQuest/actions/workflows/pages.yml)

A 3D educational RPG. Travel on a geographically mapped globe, explore regional houses and gardens, install and wire components, and use Arduino C++ or MicroPython to control simulated devices. Mission completion depends on executing the student's program against repeatable tests.

## Run and build

Requires Node.js 20 or newer. The game itself has no dependencies.

```sh
npm run dev
npm test
npm run build
npm run format   # Prettier (fetched with npx)
```

For development, run `npm install` once. It installs Playwright (a dev dependency) and turns on a pre-commit hook (`.githooks/pre-commit`) that runs the same Prettier check as CI on staged files; skip it once with `git commit --no-verify`. Browser tests drive the real game in headless Chromium to catch overlapping labels, clipped dialogs, theme contrast and reduced-motion problems that the DOM-free unit tests cannot see:

```sh
npx playwright install chromium   # once
npm run test:browser
```

Open http://127.0.0.1:5173.

Every push and pull request runs the formatting check, tests and build on Node 22 and 24, plus the browser tests in a separate job (`.github/workflows/pages.yml`). A change to saved editor data only (`public/data/`) gets a quick check instead: formatting, the unit tests that read the changed files (`node scripts/affected-tests.mjs <files>` lists them) and the build, in a few minutes. A browser test that fails gets one more try (`scripts/run-browser-tests.mjs`); if it passes then, the run passes with a "Flaky test" warning to look into. When `main` passes, `dist/client` is published to GitHub Pages. All asset paths are relative, so the same build works at a domain root or under `/IoTQuest/`. Pages has no weather proxy; after one 404 the game calls Open-Meteo directly for the rest of the session.

Players keep a whole offline copy of each deploy (`public/sw.js`). A new deploy downloads in the background, and the game checks for one every 30 minutes and whenever its tab comes back into view. On the destination screen (the globe) it switches to the new version by itself; inside a city it shows "A new version of IoT Quest is ready" with an **Update** button, so open work is never interrupted. Settings shows which copy is running ("This copy: c43482d0e742"), and `?fresh` in the address, or Settings → Get the latest version, forgets the saved copy. On learniotquest.com, set the Cloudflare zone's **Caching → Configuration → Browser Cache TTL** to **Respect Existing Headers**, or browsers may keep files for hours after a deploy. Use `npm run dev -- 5174` for another port. Restart an existing server after changes to `scripts/`.

### The three.js renderer and character models

The world is drawn with three.js (`public/world/world-renderer-three.js`), which adds rigged, motion-captured people: the technician, residents, background people and the judo class (`public/people/three-characters.js`, `public/people/people-cast.js`, `public/people/judo-characters.js`). Children are the same kind of model, smaller. The game's own WebGL renderer (`public/world/world-renderer-webgl.js`) draws the same world with jointed figures for everyone; it is used with `?renderer=webgl`, and whenever three.js cannot start (it needs WebGL 2). `RENDERER=webgl npm run test:browser` runs the browser tests on it (they run on three.js by default); CI runs each renderer in three parts side by side, and a final `browser` check (the one branch protection requires) passes only when all of them did.

#### Detailed graphics

On a real graphics chip the world is drawn by `public/world/world-renderer-detailed.js`, which extends the three.js renderer: sun and moon shadows, sky light, reflections, corner shading, glow, leaves on trees and hedges, grass blades, planted flower beds, clouds, stars, rain, puddles and settled snow. Its shaders are in `detail-shaders.js`, and its surface and leaf textures are painted by the GPU when the game starts (`detail-textures.js`), so there is nothing to download. It reads the same objects as the other renderers, so quests, collisions and layouts are unaffected. If frames are slow it steps down through `LEVELS` (resolution, shadows, grass) by itself.

It also draws some things its own way, in place of the plain ones or beside them:

- **Vehicles** (`vehicle-shapes.js`, `vehicle-fleet.js`): cars, vans, trucks, buses and the emergency vehicles have shaped bodies, seats and a driver. Wheels roll as far as the vehicle has gone and steer into bends; brake lights, indicators, headlights at night, bus doors and beacons follow what the simulation is doing.
- **Roofs** (`open-roofs.js`): with roofs cut away, only the building in view and any in front of it open up. The rest of the town keeps its roofs.
- **Small movement** (`ambient-life.js`): washing tumbles, a pan and a cup steam, factory fans turn, wall clocks tell the city's time, curtains and house plants stir, butterflies visit the flower beds and leaves fall, near the camera only. Screens show moving pictures (`SCREEN` in `detail-shaders.js`; tag a mesh with `screen: 'code'`, `'chart'`, `'tv'` or `'pulse'`).
- **Animals** (`animal-shapes.js`, `animal-motion.js`, `animal-herd.js`, `animal-shaders.js`): eleven kinds, each one sculpted body over a skeleton, with fur, wool or feathers. They follow the game's own animals: feet stay where they are put, and heads go down to graze.
- **Water** (`water.js`, `water-shaders.js`): pools, basins, ponds, streams, tanks and baths each show their own depth, bed and waves; fountains throw drops that ring the water below; at the best setting still water mirrors what stands around it. Waterfalls and the realm's streams are in `realm/`.
- **Furniture** (`soft-shapes.js`): cushions, pillows, bed covers, curtains and rugs. Anything flat and made of `fabric` is shaped as a cushion or a curtain; tag a mesh with `soft: 'pillow'` (or `cushion`, `cover`, `fold`, `curtain`, `rug`; `false` for none) to choose, and a floor with `flooring: 'boards'` or `'tiles'`. The other renderers go on drawing plain boxes.

All of it stops with reduced motion. Every renderer moves vehicles, people and the clock evenly between the simulation's steps (`drawnAt` in `community-sim.js`, `steadyClock` in `world3d.js`).

Round the town lies scenery of its own (`public/world/realm/`), different in every city. It is only to look at, apart from the landmark (below): the town's objects, routes, collisions and devices stay where they are.

- `landmarks.js` and `castles.js` hold one great building per city, each with parts that move. A city without one gets the gothic citadel, so add one here with a new city (`tests/realm.test.mjs` checks).
- `scenes.js` gives each city its sky (violet, gold, blue or rose), its country (islands above the clouds, or an open valley) and what its garden is built round.
- `country.js` makes the valleys: hills, river, woods, houses, skyline, boats, and the people or tram on the bridge. `realm-scene.js` makes the cliffs, bridge, islands and gardens.
- `sculpt.js` builds the shapes, `realm-shaders.js` draws them, and `realm-view.js` adds them a few milliseconds at a time so that travelling does not stall.

The **Landscape** view looks over the garden to the city's building.

#### The landmark

Each city's great building is also somewhere to work. Click it, or its name in the world or landscape view, and the technician goes to the forecourt before it, at the top of the bridge. Devices installed there work the building's lamps, its gate and its fountains. Its keeper has four quests (154–157, `public/quests/landmark-quests.js`), worded for that city's building; going back after passing one starts the next.

`public/world/landmark-places.js` holds each building's name, keeper and lamps, and where the bridge and forecourt are; `landmark-court.js` builds the forecourt. Devices that cannot draw the detailed look get a simpler building in the same place, with the same quests. A new city needs an entry in `landmark-places.js` as well as in `landmarks.js` and `scenes.js` (`tests/town-life.test.mjs` checks).

#### Work areas all over town

Every city has 18 outdoor work areas (`public/world/iot-site-list.js`), from footpath lights and a storm drain to a frog pond and a town clock. Each has a board for the devices, a beacon that shows how the work is going (grey: nothing installed, orange: installed, green: running) and equipment that does what the program says. Each also has a quest (158–175, `public/quests/site-quests.js`). `iot-sites.js` finds free, level ground within reach on foot for every one of them, whatever the city's layout, and builds the pad; `iot-site-fixtures.js` builds what stands on it. To add one, give it an entry in the list, a fixture and a quest at the end of the site quests (`tests/iot-sites.test.mjs` checks all three in every city).

On open ground the technician can also put down areas of their own, up to eight per city: walk there and press E, or choose **Set up devices here**.

Each place in the town has a controller of its own, with its own devices, wiring, program and readings. What is installed there stays, and a program left running goes on running when the technician walks on, after a reload too (`public/game/town-work.js`, run by `public/sim/town-worker.js`). Motion sensors there notice whoever walks past. The home is one place with one controller for all its rooms. **Places** lists everywhere devices can go, how the work there is going and how far it is.

The destination globe has the same two looks: `public/ui/earth.js` draws the Earth from space, with coasts and borders from `countries.json`, painted deserts, mountains, forests and ice, made-up drifting cloud and the real bright stars.

Software WebGL (some Chromebooks, and CI) and drivers that cannot run these shaders keep the plainer look, and players can choose it with **Settings → Detailed graphics**. `tests/browser/detailed-graphics.browser.mjs` draws both detailed looks, and three of the places, on CI's software WebGL, so a shader that does not compile fails the tests.

Everyone is dressed for who they are (`public/people/character-outfits.js`, drawn by `public/people/three-outfits.js` and `three-gear.js`). There are three technicians to choose from in **Settings → Character appearance**, each with a uniform, gloves, tool pack, tool belt and toolbox, and two of them with a tablet (`TECHNICIANS`). Background people are cast by `public/people/townsfolk.js`: each gets a model, a skin tone and hair the model suits, clothes of their own colours and often some borrowed from another model, and it is worked out from who they are, so they look the same on every visit. Children are only ever played by young faces; teams wear kits and swimmers swimwear. The household and people in uniform keep the look they were made with (`HAND_CAST` in `people-cast.js`), as do factory and loading-bay workers their orange vests, and the judo class their white gis. Outfits are worked out from each model's pieces, bones and skin weights, so they also fit a character imported in the Character Editor. `hair-cards.js` draws hair; for an imported character whose hair picture cannot be clear, it works out the gaps between strands from how dark they are.

#### Houses and getting about

- **House fronts** (`public/world/house-front.js`): every home has full outside walls, windows, front doors and a garage door, made from the same wall and doorway list as its rooms, so they cannot drift apart. Doors swing open for whoever comes near and the garage door lifts. The front goes with the roof while the rooms are looked into. A style chooses its materials with `model.front` (`regional-assets.js`, `regions.js`, `farm-assets.js`).
- **Rooms off a courtyard** are in `court-annex.js`, the round homes in `round-homes.js`, and `settle-furniture.js` stands wall furniture against its wall.
- **Town doors** (`town-doors.js`): the shop, office, works, civic buildings, gym, dojo, post office and homes have doors made for them (glass, steel, paper screens or timber), which open for the technician and for people about. The shop's follow the program that drives them.
- **The way to the quest** is worked out in `public/ui/quest-way.js`.

#### Sensors and wiring

- **Bodies** (`device-inputs.js`, `device-outputs.js`, built with `device-kit.js`): each component is modelled on the actual part and moves or glows with what it reads or does. A new component needs an entry in one of the two, or `tests/devices.test.mjs` fails.
- **Places** (`device-mounts.js`): a device hangs on a free stretch of wall, stands on a post or the floor, or is pushed into a bed's soil, whichever suits it.
- **Controller and cables** (`device-wiring.js`): the student's own board, pin for pin, with a cable to every device. A wire that is missing hangs loose with a red light on it. The rules are the Wiring tab's (`public/sim/pins.js`).
- **Close-up** (`close-up.js`, `public/ui/device-card.js`): choosing a device in the world moves the camera to it and shows its reading, its purpose and its pins.
- **Results** (`living-results.js`): soil darkens when it is watered, thirsty plants lift their leaves again, and curtains blow in the wind of a fan.
- **Walking** (`walk-ground.js`): what can be stepped onto and what is in the way are read off the pieces the world is drawn from, so something new needs no list. `tests/free-walking.test.mjs` walks from the garden to every place in seven cities, and `tests/houses.test.mjs` checks the doors, driveways and furniture of all of them.

#### Physics

- **The technician** (`public/world/technician-body.js`) sets off at a walk, breaks into a run if the key is held, and takes a moment to stop, slides along walls, climbs steps, falls and can jump. Top speed is what it always was, and distances do not depend on the frame rate.
- **Bodies** (`public/people/body-motion.js` for the sums, `three-body.js` for the bones): people lean into a run and out of a turn, rock when walked into, bend at the knees on landing, keep their feet where they stand while they turn, and look at whoever is near. Packs bounce. The nearest fifteen people have this; everyone else only plays their clips.
- **What they carry** (`public/people/three-hands.js`): the technician's toolbox hangs from a closed fist on a straight arm, which its weight keeps nearly still. A tablet lies on the fingers with the thumb over its edge: up to read once they have stood a moment, down at their side on the move and while they talk.
- **Loose things** (`public/world/loose-things.js`): balls, boxes, parcels, cones and buckets can be kicked, pushed and knocked over. They fall, roll, bounce and stack, and sleep once they lie still. `loose-spots.js` says where they are put, always on free floor away from doors' and rooms' standing places. They never block the technician and no quest depends on them.
- **People walked into** step aside and come back (`GivingWay`). This only moves how they are drawn: routes and the traffic simulation are unchanged.

With reduced motion there is no lean, swing or gathering of speed; people simply move and stop. `tests/body-physics.test.mjs` and `tests/townsfolk.test.mjs` cover all this.

three.js is vendored in `public/vendor/` (pinned in `package.json`; refresh with `node scripts/vendor-three.mjs`).

#### The people

The seventeen people are the game's own, made by `scripts/people` from MakeHuman's CC0 bodies, clothes and hair; they are in `public/models/people`, packed (`packed-model.js`), in this repository, so nothing has to be downloaded and no key is needed. [`scripts/people/README.md`](scripts/people/README.md) says how to change or add one, and holds the credits. How they move and behave is in `public/people/`:

- **Walking** (`gait.js`): every movement was recorded from a real person (the Carnegie Mellon motion capture library). A stroll has short, slow steps and a hurry long, quick ones, a brisk walk turns into a jog in step, and long legs take longer strides. A foot that is down stays where it is until it is lifted (`Feet` in `body-motion.js`). Nobody glides: whoever moves takes steps, also with reduced motion, and their legs keep up when the clock is sped up. The technician walks on while the clock is stopped.
- **Posture**: a recording holds the actor's body, not ours, so `scripts/people/clips.py` levels the head (`poise`), lets the arms hang and swing at the sides (`hang`) and rests the fingers together (`hands`). `tests/people-posture.test.mjs` measures the result on the real skeletons, and how the technician holds the toolbox and the tablet.
- **Standing** (`liveliness.js`): nobody stands the same way for long, or the same way as the person beside them.
- **Faces** (`liveliness.js`, `three-face.js`): they blink, their eyes move from point to point and find whoever they are with, their lips move while they speak, and they breathe.
- **Being with others** (`company.js`): two people standing together turn to each other and talk, one at a time. In a chat the resident talks and the technician listens, then the other way round, for as long as the words take to say. Residents wave when the technician comes by, and it shows in their faces when a quest went well or badly.

`tests/people-life.test.mjs` covers this and checks the files. Players on the pitch and the court gather speed, curve round and slow down to stop (`runTo` in `public/world/figures.js`).

`public/` contains the source. The pages (`game.html`, `teacher.html`, `world-play.html`), their entry scripts (`game.js`, `teacher.js`, `world-play.js`), the offline worker (`sw.js`, which must stay at the top to cover the whole site, with `offline.js`, `channel.js` and `theme-init.js`) and the stylesheets stay at the top of `public/`. Modules are grouped by what they do:

| Folder           | What is in it                                                                                      |
| ---------------- | -------------------------------------------------------------------------------------------------- |
| `world/`         | Building and drawing the 3D world: regions, the house, gardens, farms, the town, nature, renderers |
| `people/`        | The game's people: characters, models, outfits, routines, households and what they say             |
| `quests/`        | Missions, the quest catalogue, challenges, quest rules and "Check your understanding"              |
| `sim/`           | The Arduino/MicroPython simulator (in a worker), the code editor's tools, the lab and the plotter  |
| `ui/`            | Screens and views: the globe and travel, the board, dashboard, day log and chats                   |
| `game/`          | Shared game state and services: locations, weather, saving, projects and play-test links           |
| `world-builder/` | Custom worlds made in the World Builder                                                            |
| `data/`          | Files saved by the world editor, plus maps and sky data                                            |
| `vendor/`        | Pinned three.js and astronomy-engine                                                               |

The build produces static assets in `dist/client/` and a Cloudflare-compatible asset/weather Worker in `dist/server/index.js`. Serve assets over HTTP; module workers do not work from a file URL.

### World editor (development only)

`./scripts/world-editor.sh` opens the IoT Quest Editor, a desktop tool (Electron) for correcting the generated world by hand. It has these workspaces:

- **Map Editor** moves, adds and removes furniture, garden features and town buildings per city, edits the house's walls, and shapes the land: hills, painted ground, trees, long grass, ponds, streams and pools. It saves to `public/data/world-layout.js`.
- **Street Editor** lays out the town's roads, junction controls and crossings, and the traffic follows. It saves to `public/data/street-layout.js`.
- **Character Editor** sets who plays each of the game's people, what they wear and how they move, adds people of your own, and draws routines for them to walk. It saves to `public/data/characters.js` and `public/data/people.js`.
- **Quest Editor** writes new quests (story, devices, rules and tests), each checked against a worked solution on both boards before it can be saved. It saves to `public/data/quests.js`.
- **Conversation Editor** writes what the game's people say in chats, for everyone or one person in one city, and how each resident asks for their quests. It saves to `public/data/conversations.js`.
- **World Builder** builds whole 3D worlds (terrain, buildings, roads, IoT devices). It saves to `public/data/worlds.js`, and saved worlds are playable in the game from **Custom worlds** on the destination screen (`world.html`).
- **City Editor** words each city: what it calls the household, how residents open their requests, and the home quests' titles and requests. It saves to `public/data/cities.js`.

The game applies both when it builds each city. With no changes saved, every world is built exactly as before. The editor is never built or deployed; see `editor/README.md`.

## Explore, install, wire, program, test

Choose a country and city using the rotating, zoomable globe or accessible 2D map. View regional inspiration, sources, weather and progress before travelling. WASD, arrows and on-screen controls move the technician and Space jumps; E interacts (at a room or garden installation point it installs devices) and T talks to the nearest resident. The technician can walk anywhere in the city: out through the garden gate, along the streets, into every building and over the bridge to the landmark. The camera looks over or through walls that would hide them, and away from home the small map shows the town round them. While they walk, an arrow and a distance lead to the active quest (choosing them goes straight there), the small map marks its place, only nearby places are named or dotted, and the world takes most of the page until the workbench is used again. Select rooms or garden areas for detailed views. Device labels select their live circuit entries and related code. Every installed device gets its own spot in its room: on that room's floor (never through a doorway into the next), clear of furniture, away from where the resident and the technician stand, and about a metre from other devices (closer only in the smallest rooms). Adding a device never moves the others, and crowded labels fan out so each stays readable.

Install components, connect signal/power/ground and required resistors, then edit the starter program. Run, change conditions and watch outputs affect lights, fans, gates, irrigation, tanks and plants. Test checks normal conditions, thresholds and safety failures. Students write every line of code themselves, helped by the **Guide** beside the editor:

- The editor starts with no code: only the quest's title and goal as comments.
- The Guide goes step by step through the whole program. MicroPython: bring in the tools (imports), name your pins, repeat forever (`while True:`). Arduino C++: name your pins, write `setup()`, write `loop()`. Then, in both: read each sensor, write an if/else for each output, and run and test.
- Each step explains what the code does and why (GPIO pins and `const int`, `setup()` and `pinMode`, the loop and `delay`, analogue vs digital reads, variables, comparison operators at the exact threshold, AND/OR, why an `else` is needed) and shows a pattern with blanks to fill in, using the student's own wiring.
- Each step is checked as students type, and explains mistakes: a pin on the wrong GPIO, the wrong read function, a reading outside the loop. Commented-out code does not count. A decision step runs the student's program against the quest scenarios and names any scenario it gets wrong, with the readings (for example, "In At threshold (light 1800) the path lights should be OFF").
- Hints are revealed one at a time. The last hint for a decision is the condition itself, never the full if/else.
- Activities that start from finished code (Try a debugging challenge, Spot the bugs and the fault workshop) unlock only after the student has passed that quest with their own program. Changing language preserves wiring; changing controller remaps pins and reloads starters.

### Code suggestions

As students type, the editor suggests what can come next: Arduino and MicroPython functions the simulator runs (`digitalWrite`, `analogRead`, `Serial.println`, `Pin`, `ADC`, `time.sleep_ms`, the MQTT functions), keywords and constants (`OUTPUT`, `HIGH`, `Pin.OUT`), the student's own variables and functions, and the installed devices' pin names (`lightPin`, `light_sensor`). Each suggestion has a one-line explanation. After a dot it offers methods such as `led.value()` and `sensor.read()`. Inside a call, a hint shows the function's parameters with the current one highlighted.

↑/↓ choose, Enter or Tab accept, Escape closes, and Ctrl+Space opens the list on demand. Enter and Tab keep their usual meaning (new indented line, indent) when the list is closed. Suggestions complete names only and never write statements, so students still write every line. Nothing is suggested inside comments or strings. **Settings → Code suggestions** turns them off, for example for an assessment.

### Resident conversations

The home is a household of five: Maya, Alex and Sam (renamed at some destinations), Nina, who looks after the bedroom, and Jordan, who looks after the living room. Each room's and garden area's requests come from whoever looks after it (the kitchen, bathroom and water tank are Sam's; the utility room, garage, entrance and garden path Alex's; the greenhouse and plant beds Maya's). Nobody waits about the house: walking into a room or garden area with an unfinished request brings whoever asked for it over to the technician (in the 3D world they walk in from a few metres away), and the chat opens on that room's request, urgent ones first; they leave when the technician walks on. With reduced motion they are simply there. Community residents stand at their buildings and greet the technician as they come near. Press **T** beside someone, click their name, or use the **Talk to …** button beside the world tip to talk again. At an installation point **E** installs devices rather than starting a chat. After a request is passed, its resident thanks the technician once and describes what now works. Ask typed questions or use the suggested replies to learn what the resident wants, which components to install, when outputs should start and stop, and which objects will animate. Choose another request in the conversation, then select **Start this request** to begin building it. Residents stop walking, face the technician and gesture during chat; reduced motion keeps gestures still.

Replies are locally authored and based on the selected quest, regional names, weather mode and relevant failed tests. No chat service or network connection is required. Conversations do not generate finished programs, award XP or complete quests; students still write and test their own code.

### Landscapes and wildlife

Plants use curved leaf blades, side stems, calyxes and fruit clusters; every part follows raised-bed height changes and the existing moisture/wilting feedback. Trees use tapered trunks, roots and branches with irregular foliage, with separate broadleaf, eucalyptus-inspired, conifer, palm-inspired and orchard forms. Detailed leaves are used nearby, while distant forests and orchards use small shared crowns. Livestock have curved bodies, eyes, muzzles, ears, hoof/paw details, contact shadows, wool, manes and feathers, plus walking-leg and tail motion. These are lightweight stylised models with more natural proportions, rather than photorealistic scans.

Every destination includes a seeded scenic landscape outside its house, street and farm paddocks: mountain ridges, foothills forming a river valley, tributaries, a lake with rocky shores, forest edges and roaming wildlife. Alpine, arid, tropical and woodland palettes give destinations different surroundings. These are stylised teaching landscapes, not surveyed terrain or exact habitat maps.

Select **Landscape** for the wider camera view; House and Garden return to the working areas. Seven birds fly overhead with flapping wings and winding flight paths, while water currents and lake ripples move below. Scenery pauses with the game and holds still with reduced motion. Wildlife stays separate from farm animals and their quests, and scenery does not change circuits, sensor readings or movement collision footprints.

### Astronomical sky

Open **Sky** or **Look at the sky** to look above the horizon. Drag to change direction and elevation; scroll to zoom. **Find the moon** centres it when above the horizon. The Night sky panel shows the destination's local date/time, lunar phase and illumination, altitude and azimuth, and visible catalogue stars.

**Real time** uses the current UTC instant at the selected destination. **Simulated time** uses the selected local date plus the game's clock, including accelerated time and date rollover. The original home uses Melbourne as its observer location. Clouds and precipitation obscure celestial objects, and astronomical twilight determines when stars become visible. The sky clock is independent of weather readings, so using practice sliders does not move the moon or stars.

Positions use a locally bundled [Astronomy Engine](https://github.com/cosinekitty/astronomy), with topocentric Sun/Moon positions, refraction and lunar illumination. The 179 stars of magnitude 3 or brighter come from [HYG v4.1](https://github.com/astronexus/HYG-Database/blob/main/hyg/README.md), with J2000 coordinates, proper motion and precession/nutation to the observation date. Ephemerides refresh each minute of the selected clock. Brightness and weather occlusion are stylised for the game; this is not a telescope simulator. Sky calculations need no runtime network requests. See `public/data/SKY-ATTRIBUTION.txt` and the bundled MIT licence for data/library attribution.

### Unique homes and farms

Every destination has its own architectural style, garden combination and interior design. Furniture arrangements, floor finishes and material palettes are derived from the destination ID, so adding destinations does not reshuffle existing interiors. Melbourne neighbours vary their building proportions and entry/window details. The four farms have different animals and working facilities: milk silos at the dairy, open sorting pens at the sheep farm, fruit crates and a packing station at the orchard, and tack racks at the horse property. Automated checks compare actual house geometry without counting colours or labels and verify safe quest installation points across every destination.

### Weather quests

Five additional quests use the destination's live local weather: **Storm Watch**, **Garden Frost Alert**, **Heat & Humidity Response**, **Rain-Smart Sprinklers**, and **Cloudy-Day Grow Lights**. Each destination has beginner and advanced versions. Wind reads km/h and cloud cover reads 0–100%; outdoor temperature and humidity retain their calibrated units. The rain sensor uses the existing simulated 0–4095 scale, derived from the weather service's precipitation data.

Choose **Use live weather** in a weather quest to run your program against local readings, or use Practice Weather to explore conditions. With live weather, **Predict, then check** asks whether each output will be on with today's readings; while the program runs, **Check with my running program** compares each prediction with what the program actually did. The existing weather panel identifies cached or fallback data. Assessment always uses fixed scenarios with boundaries, interlocks and changing weather, so students never need to wait for a storm or cold night. The original eight quest indices and saved progress remain intact; with the component, logic and catalogue quests below there are now 89 home quests in the original home and 178 across both levels at each destination.

### Component quests

Eight more quests (18–25) together use all 26 components, including seven that no earlier quest needed: the servo, air-conditioning, ultrasonic distance sensor, motorised gate, potentiometer, pond level probe and resident presence sensor.

| Quest                          | Area         | Rule                                                                         |
| ------------------------------ | ------------ | ---------------------------------------------------------------------------- |
| Bedroom Sun Blinds             | Bedroom      | Blinds (servo) down when light > 3000                                        |
| Cool Only When Someone Is Home | Living room  | AC on when temp > 26 °C and someone is home                                  |
| Driveway Gate                  | Entrance     | Gate opens when a car is closer than 50 cm                                   |
| Mood Light Dial                | Utility room | RGB light on when the dial reads 2048 or more                                |
| Garden Water Manager           | Water tank   | Pump for dry soil and valve for a low pond, both protecting the tank reserve |
| Storm Lockdown                 | Garden path  | Gate open below 40 km/h wind; buzzer on in heavy rain                        |
| Greenhouse Climate Control     | Greenhouse   | Fan for humidity (never venting freezing air); grow lights on cloudy days    |
| Night Watch                    | Garage       | Porch light on motion; buzzer when the door opens while armed                |

Each is offered by the resident of its area and installs there. Tests check the exact boundaries, and every worked example passes on ESP32 and Pico in both languages. The air-conditioning quest has its own energy budget: the AC draws 800 W, so cooling an empty home fails the budget as well as the test. Temperatures such as 26.5 °C are tested, which is why the Guide stores calibrated readings in a `float`.

### Logic quests

Eight quests (26–33) teach logic patterns the earlier quests do not. Each is offered by the resident of its area.

| Quest                 | Area        | Pattern                            | Rule                                                        |
| --------------------- | ----------- | ---------------------------------- | ----------------------------------------------------------- |
| Comfort Zone          | Living room | Range, both ends included          | Light on from 18 °C to 24 °C                                |
| Welcome Either Way    | Entrance    | OR, two digital inputs             | Porch light on for motion or the door                       |
| Kitchen Fume Fan      | Kitchen     | OR, calibrated units               | Fan on above 60 % humidity or above 30 °C                   |
| Bathroom Night Path   | Bathroom    | AND, digital + analogue            | Light on for motion only when it is dark                    |
| Pond Overflow Warning | Water tank  | Escalating thresholds              | Drain valve above 3500, buzzer above 3900                   |
| Frost or Flood        | Plant beds  | OR, negative and inclusive bounds  | Buzzer at 0 °C or below, or rain of 3000 or more            |
| Safe Garage Door      | Garage      | Safety interlock, checking for LOW | Door opens for a car under 40 cm only when the alarm is off |
| Reading Lamp          | Bedroom     | Two analogue inputs                | Lamp on when the dial is up and the room is dim             |

The tests sit on every boundary, so typical mistakes fail the quest that teaches them: AND instead of OR, leaving out a range's end points, ignoring the alarm, or swapping the two pond thresholds.

### Catalogue quests

Quests 63–153 come from the IoT Quest catalogue (Q001–Q100), appended after the community quests in catalogue order (`public/quests/catalogue-quests.js` and its three parts; each quest keeps its catalogue number in `catalogue`). Nine catalogue quests were already in the game and are not repeated: the Victorian farm quests (Q021–Q025), Garden Frost Alert (Q026) and the weather quests (Q056–Q058). Home quests are offered by whoever looks after their room; shop, warehouse, factory, road, parking and public-building quests are at those community buildings, offered by their contact or the community technician. Like the weather quests, each has a beginner level and an advanced level that replaces it at destinations played on advanced.

Many need more than one condition per output, so the game gained:

- **Timeline tests** (`public/quests/quest-timeline.js`): ordered steps with durations, run on one program so its variables carry over, checked at the end of each step, exactly at the limits (a 30 s hold is ON at 29.8 s and OFF at 30 s). Steps can restart the controller (a power cut), drop and restore the network, send MQTT messages, and check what the program printed, published or retried. Delays are honoured as on hardware. Test your solution runs timelines after the scenarios and limit checks.
- **Brightness tests**: a step can expect a PWM level (0–255, within 1) instead of ON or OFF.
- **New devices** (`public/quests/catalogue-devices.js`): leak sensor, local clock (2200 means 22:00), second soil probe, backup tank level, second motion sensor, flow meter, dust sensor, motor temperature probe, speed radar, two queue counters, battery monitor, solar and household load meters, turbidity and pH probes, sound level, rain forecast, data age and a data valid flag, push, reset and emergency buttons, entry and exit beams, a bike dock contact; heater, machine motor and charger relays, a second valve, red, amber, green and blue indicators, a second signal head, walk and don’t-walk lamps, a fault lamp and a second light zone. Each has practice controls, a reading range for diagnostics and a power draw. Bigger circuits get more pins after the original ones, so existing pins never move.
- **Runtime additions**: Arduino `String`, `memoryWrite`/`memoryRead` (values that survive a restart), and `jsonFieldCount`/`jsonField` for checking untrusted messages.
- **The Guide** explains the pattern each quest needs (hold timer, continuous-duration timer, latch, hysteresis, button edges, counting, PWM, time windows, phases, MQTT, restart memory, validation, averaging, logging) with a pattern in both languages, then checks the student’s program against the timelines. Check your understanding asks a timed prediction and a question about the pattern. Spot the bugs plants bugs in timers, counters, comparisons and outputs, kept only when the timelines catch them.
- **Repair quests**: Find the Wrong Pin and Threshold Detective start from a program with a fault; Repair the Missing Ground starts with the devices installed and a missing ground (and, on advanced, pin conflicts).
- **Predict Then Test** (advanced) asks for a prediction of every output before the results are shown, and scores it separately from the tests.
- **World Technician Final Expedition** is passed by saved work: a lighting, an irrigation and a climate quest passed at three destinations (advanced also needs a wiring repair, a stale-data quest and a resource-limit quest).

Every level of every catalogue quest has a worked program that passes its own tests on ESP32 and Pico in both languages (`tests/catalogue-quests.test.mjs`).

| Q   | Quest                             | Where                           | Beginner tests | Advanced tests            |
| --- | --------------------------------- | ------------------------------- | -------------- | ------------------------- |
| 1   | Keep the Harvest Cool             | Utility room (Alex)             | Conditions     | Conditions                |
| 2   | The Shop's Evening Sign           | Shop floor                      | Conditions     | Conditions                |
| 3   | Reading Corner                    | Living room (Jordan)            | Conditions     | Timeline                  |
| 4   | Curtains for a Hot Afternoon      | Living room (Jordan)            | Conditions     | Conditions                |
| 5   | Stop the Fan Flicker              | Living room (Jordan)            | Timeline       | Timeline                  |
| 6   | After-Shower Extractor            | Bathroom (Sam)                  | Conditions     | Timeline                  |
| 7   | Kitchen Heat Watch                | Kitchen (Sam)                   | Conditions     | Timeline                  |
| 8   | Washing-Machine Leak              | Utility room (Alex)             | Conditions     | Timeline                  |
| 9   | Utility Door Reminder             | Utility room (Alex)             | Conditions     | Timeline                  |
| 10  | Hands-Free Tap                    | Kitchen (Sam)                   | Conditions     | Timeline                  |
| 11  | Light the Walk Home               | Garden path (Alex)              | Timeline       | Timeline                  |
| 12  | Quiet-Hours Doorbell              | Entrance (Alex)                 | Conditions     | Conditions                |
| 13  | Help Button                       | Bathroom (Sam)                  | Conditions     | Timeline                  |
| 14  | Bedside Brightness                | Bedroom (Nina)                  | Timeline       | Timeline                  |
| 15  | Room Comfort Indicator            | Kitchen (Sam)                   | Conditions     | Conditions                |
| 16  | Rescue the Washing                | Garden path (Alex)              | Conditions     | Conditions                |
| 17  | Water at the Right Time           | Greenhouse (Maya)               | Conditions     | Conditions                |
| 18  | Two Garden Beds                   | Greenhouse (Maya)               | Conditions     | Timeline                  |
| 19  | Rain Barrel Overflow              | Water tank (Sam)                | Conditions     | Timeline                  |
| 20  | Greenhouse Water Reserve          | Greenhouse (Maya)               | Conditions     | Conditions                |
| 27  | Grain Shed Ventilation            | Garage (Alex)                   | Conditions     | Conditions                |
| 28  | Orchard Shade Screen              | Plant beds (Maya)               | Conditions     | Conditions                |
| 29  | Remote Tank Trend                 | Water tank (Sam)                | Conditions     | Timeline                  |
| 30  | Irrigation Pipe Fault             | Greenhouse (Maya)               | Conditions     | Timeline                  |
| 31  | Market Fridge Reminder            | Shop floor                      | Conditions     | Timeline                  |
| 32  | Bakery Proofing Cabinet           | Shop floor                      | Conditions     | Timeline                  |
| 33  | Cafe Queue Counter                | Shop floor                      | Timeline       | Timeline                  |
| 34  | Cold-Drink Vending Demo           | Shop floor                      | Timeline       | Timeline                  |
| 35  | Shop Shutter Weather Guard        | Shop floor                      | Conditions     | Conditions                |
| 36  | Loading-Bay Parking Guide         | Loading bay                     | Conditions     | Conditions                |
| 37  | Parcel Locker Demonstration       | Loading bay                     | Timeline       | Timeline                  |
| 38  | Warehouse Aisle Lights            | Loading bay                     | Conditions     | Timeline                  |
| 39  | Conveyor Box Stop                 | Factory floor                   | Conditions     | Timeline                  |
| 40  | Warehouse Inventory Alert         | Loading bay                     | Timeline       | Timeline                  |
| 41  | Machine Guard Interlock           | Factory floor                   | Conditions     | Timeline                  |
| 42  | Workshop Extraction               | Factory floor                   | Conditions     | Timeline                  |
| 43  | Motor Overheat Lockout            | Factory floor                   | Conditions     | Timeline                  |
| 44  | Parts Counter                     | Factory floor                   | Timeline       | Timeline                  |
| 45  | Two-Hand Start Demonstration      | Factory floor                   | Conditions     | Timeline                  |
| 46  | Timed Junction                    | Community roads                 | Timeline       | Timeline                  |
| 47  | Pedestrian Request Crossing       | Community roads                 | Timeline       | Timeline                  |
| 48  | Emergency Vehicle Priority        | Community roads                 | Timeline       | Timeline                  |
| 49  | School-Zone Speed Sign            | Neighbourhood school            | Conditions     | Conditions                |
| 50  | Traffic Queue Detector            | Community roads                 | Timeline       | Timeline                  |
| 51  | Car-Park Availability             | Parking area                    | Timeline       | Timeline                  |
| 52  | Bicycle Dock Check-In             | Parking area                    | Conditions     | Timeline                  |
| 53  | Bus Shelter Lighting              | Riverside bus depot             | Conditions     | Conditions                |
| 54  | Charging-Bay Demonstration        | Parking area                    | Conditions     | Timeline                  |
| 55  | Railway-Crossing Model            | Community roads                 | Timeline       | Timeline                  |
| 59  | Weather Data Goes Missing         | Greenhouse (Maya)               | Conditions     | Conditions                |
| 60  | Forecast-Aware Garden Plan        | Greenhouse (Maya)               | Conditions     | Conditions                |
| 61  | Flood-Level Beacon                | Water tank (Sam)                | Conditions     | Timeline                  |
| 62  | Pond Refill and Drain             | Water tank (Sam)                | Conditions     | Timeline                  |
| 63  | Rainwater First                   | Water tank (Sam)                | Conditions     | Timeline                  |
| 64  | Water Quality Demonstrator        | Water tank (Sam)                | Conditions     | Conditions                |
| 65  | Leak by Unexpected Flow           | Utility room (Alex)             | Conditions     | Timeline                  |
| 66  | Empty-Room Energy Saver           | Living room (Jordan)            | Conditions     | Conditions                |
| 67  | Solar Surplus Pump                | Water tank (Sam)                | Conditions     | Timeline                  |
| 68  | Battery Reserve Lights            | Garage (Alex)                   | Conditions     | Conditions                |
| 69  | Peak-Load Scheduler               | Kitchen (Sam)                   | Conditions     | Conditions                |
| 70  | Daily Consumption Challenge       | Living room (Jordan)            | Timeline       | Timeline                  |
| 71  | Library Quiet Indicator           | Neighbourhood school            | Conditions     | Timeline                  |
| 72  | Community Hall Ventilation        | Riverside judo dojo             | Conditions     | Conditions                |
| 73  | Playground Shade                  | Riverside children’s playground | Conditions     | Conditions                |
| 74  | Sports-Ground Irrigation          | Riverside fountain park         | Conditions     | Conditions                |
| 75  | Public Bin Fill Alert             | Meadow children’s playground    | Conditions     | Timeline                  |
| 76  | Courtyard Fountain Schedule       | Riverside fountain park         | Conditions     | Conditions                |
| 77  | Raised Veranda Rain Screen        | Entrance (Alex)                 | Conditions     | Conditions                |
| 78  | Courtyard Night Lanterns          | Garden path (Alex)              | Conditions     | Timeline                  |
| 79  | Mountain Cabin Freeze Watch       | Utility room (Alex)             | Conditions     | Conditions                |
| 80  | Visitor Garden Water Feature      | Water tank (Sam)                | Timeline       | Timeline                  |
| 81  | Publish the Weather               | Greenhouse (Maya)               | Timeline, MQTT | Timeline, MQTT            |
| 82  | Remote Lamp Command               | Living room (Jordan)            | Timeline, MQTT | Timeline, MQTT            |
| 83  | Sensor Heartbeat                  | Utility room (Alex)             | Timeline, MQTT | Timeline, MQTT            |
| 84  | Reconnect Without Freezing        | Garden path (Alex)              | Timeline, MQTT | Timeline, MQTT            |
| 85  | Stale Remote Command              | Entrance (Alex)                 | Timeline, MQTT | Timeline, MQTT            |
| 86  | Find the Wrong Pin                | Garden path (Alex)              | Conditions     | Conditions                |
| 87  | Repair the Missing Ground         | Entrance (Alex)                 | Conditions     | Conditions                |
| 88  | Threshold Detective               | Bedroom (Nina)                  | Conditions     | Conditions                |
| 89  | Frozen Sensor Recovery            | Kitchen (Sam)                   | Conditions     | Timeline                  |
| 90  | Noisy Motion Signal               | Entrance (Alex)                 | Timeline       | Timeline                  |
| 91  | Armed Door Alarm                  | Garage (Alex)                   | Conditions     | Timeline                  |
| 92  | Authorised Locker Access          | Police station                  | Timeline, MQTT | Timeline, MQTT            |
| 93  | Private Occupancy Dashboard       | Business office                 | Timeline, MQTT | Timeline, MQTT            |
| 94  | Reject Untrusted Commands         | Bedroom (Nina)                  | Timeline, MQTT | Timeline, MQTT            |
| 95  | Safe Restart                      | Water tank (Sam)                | Timeline       | Timeline                  |
| 96  | One-Day Sensor Diary              | Greenhouse (Maya)               | Timeline       | Timeline                  |
| 97  | Predict Then Test                 | Entrance (Alex)                 | Conditions     | Conditions, predict first |
| 98  | Smart Home Commissioning          | Entrance (Alex)                 | Conditions     | Timeline                  |
| 99  | Connected Community Challenge     | Business office                 | Conditions     | Timeline, MQTT            |
| 100 | World Technician Final Expedition | Living room (Jordan)            | Saved progress | Saved progress            |

Some catalogue rules were adapted to the game: whole-centimetre distances are checked at whole numbers; Two-Hand Start and Bicycle Dock Check-In check at 0.1 s and Noisy Motion Signal at 0.05 s, rather than the catalogue’s millisecond boundaries; Private Occupancy Dashboard keeps 5 one-minute buckets rather than 60; Emergency Vehicle Priority and Traffic Queue Detector run on the game’s two-road cycle; and Threshold Detective’s written explanation is the quest’s Check your understanding questions.

### Quests that follow the situation

Residents react to what is happening. A quest is **needed now** when its own rule gives a different answer in the current conditions than on a calm, ordinary day (21 °C, daylight, dry, calm, nobody moving). At sunset the path, bedroom and reading lights are needed; in a storm, the storm and rain quests; in a heatwave, the cooling quests. This is worked out from each quest's conditions, so teacher quests react too. A reading must be clearly past a limit (for example 1 °C, or 100 on the 0–4095 scale) before it counts, so a reading hovering at a limit does not make a quest flicker.

- The quest panel shows **Needed now** with each resident's request and the reason (for example "🌇 It is getting dark: Maya, Light the Path"), and **All quests** tags them.
- A short alert announces each new need, including from the Day/Night switch and from the simulated day reaching evening. Arriving at a destination sets the scene quietly.
- Talking to a resident opens with their urgent request and says why.
- Choosing a needed quest keeps the current conditions (the path is still dark); other quests start from fresh practice conditions. Finished quests are not asked for again, and nothing switches the student's quest for them.

### Check your understanding

After a quest is passed, the Tests panel asks three questions built from that quest's own rule, sensors and scenarios, so every quest has them (in the language the student passed with):

- **Predict:** the output in one of the quest's scenarios, at the exact boundary where possible (for example, "At threshold: the readings are light 1800. Are the path lights ON or OFF?").
- **Read:** what the student's sensor-reading code gives the program (a 0–4095 number, °C, a percentage, centimetres, or HIGH/LOW).
- **Change:** which part of the condition to change to switch at a different reading, or, for quests without a numeric threshold, what the `else` is for.

Every answer, right or wrong, is explained; students keep trying until they get it right. A right first try earns 10 XP. Results are saved with the quest, included in progress reports, and shown in the class view.

### Day log

The **Day log** tab runs the student's program through a stylised 24-hour day (sun from 06:00 to 18:00, warmest mid-afternoon, afternoon rain in wet scenarios, resident routines for motion and occupancy) and logs every sensor and output every 10 minutes. Soil and tank levels respond to pumps and rain between readings. Students see an hourly table, download all 144 readings as CSV, and answer up to three questions that can only be answered from their own data: when an output first turned on, how long it was on in total, and the day's highest reading. Each answer is explained. The program gets the same 25 steps per reading as the mission tests, so the log shows exactly what the tests would decide.

### Connected challenges: dashboards and security

Programs can use a simulated MQTT broker (`mqttConnect`, `mqttPublish`, `mqttSubscribe`, `mqttRead`, `mqttConnected`, `mqttReconnect`). Nothing is sent online.

- **Dashboard** tab: three quests where students write the program a phone-style dashboard talks to. They publish temperature on a timer, follow a fan switch and report the fan's state back, and send a plant alert once per change instead of on every loop. While the program runs, the dashboard shows each published topic as a tile, offers the quest's switches, and lists recent messages. **Test like an attacker or a network fault** sends any number to any topic as the dashboard or as a stranger, and turns the broker off and on.
- **Fault finding → Security repairs**: four programs that work but are unsafe. A gate opens for any message (it should check the shared code). A thermometer publishes the door code on a debug topic. An irrigation valve stays open when the network drops (it should fail safe, then reconnect and resubscribe). A soil sensor floods the broker on every loop (it should publish about once a second). Each has hints and attack tests.

The game's simulator ends a step at any `delay`, but these challenge tests honour delay lengths as real hardware does, so a `delay(1000)` fix and a `millis()` timer both pass. Like the other repairs, security repairs unlock after the first quest is passed with the student's own code.

### Real board (Web Serial)

In **Live circuit → Real board**, **Download board program** generates a program for the student's installed devices: an Arduino sketch for ESP32 or `main.py` for the Pico. Sensors that need a library (temperature, humidity, distance) are left as TODOs. Once it is flashed, **Connect a real board** (Chrome or Edge on a computer) reads lines such as `IOTQ light=2310 motion=1`. Those real readings replace the simulated sensors while the student's simulated program runs. With **Send outputs to the board**, the program's outputs come back as `OUT 26=1 25=128` lines, and the board sets only its circuit's output pins. Outputs are switched off when the program stops or the board disconnects. Other browsers keep everything else working.

### Install and play offline

The game can be installed as an app (browser menu, or **Settings → Install app** when offered) and opens offline after the first visit. The build stamps the service worker (`public/sw.js`) with every file and a content version. Each deploy is stored as one complete copy, downloaded straight from the server (GitHub Pages lets browsers keep files for 10 minutes, which would otherwise mix in the previous deploy). An open page keeps using its version; when a new one has downloaded, a bar offers **A new version of IoT Quest is ready · Reload**, so a page never runs half old and half new code. Other open tabs say **IoT Quest was updated in another tab · Reload**. Browsers still running the earlier offline code are moved to the new version automatically on their next visit. If a machine ever seems stuck on an old version, **Settings → Get the latest version** (or adding `?fresh` to the address) clears the saved copy and reloads; progress is kept. Live weather still needs the network; offline, the header shows **Offline · practice weather**. The character models (about 45 MB) are not stored; offline, people whose model has not loaded are drawn as jointed figures. The unbuilt `sw.js` served by `npm run dev` caches nothing, so development is never affected. To try offline locally, run `npm run build`, then `ROOT=dist/client npm run dev`.

### Class progress for teachers

Progress is saved in each student's browser, so students hand it in as a file:

- **Students:** Package → **Hand in your progress**. Type your name (and optionally a class code), then download the progress report (`iotquest-progress-<name>-<date>.json`) and submit it through the LMS or Teams. Nothing is sent online.
- **Teachers:** open `teacher.html` (linked from the Package tab, or `/teacher.html` on the site) and drop in the class's report files. The class view shows:
  - a grid of students × quests for each destination and level: ✓ passed, ? passed but needs review (fewer than half of the understanding questions right first time), … working on it (with the Guide step they are up to), ! needs help (3 or more test attempts or hints on a quest not yet passed), – not started, plus test attempts, hints and understanding per quest (each student's details also show how many times they talked to the quest's resident, which is also a CSV column);
  - totals: students, quests passed on average, and how many students need help;
  - a **Who needs help** list, most attempts and hints first;
  - each student's details and code when you select a cell;
  - a filter by class code, and **Download CSV** (one row per student and quest) for the gradebook.
- **Teacher quests:** in `teacher.html`, **Create a quest for your class** builds a quest from one sensor, one output and a rule (for example "turn the buzzer on when the temperature is at or below 2 °C"). The preview shows the goal and the exact tests: well below, just below, at, just above and well above the threshold. **Download quest file** saves a small JSON file to share. Students use **Quests → All quests → Import a teacher quest**, then install, wire and write the code with the Guide like any quest. Results appear in the class view under **Teacher quests**. Quest files store only the teacher's choices, and every import rebuilds and re-checks the quest, so an edited file cannot produce a broken quest.
- Reports stay in memory on the teacher's computer and are gone when the page closes. Damaged or edited files are rejected or cleaned up; if a student hands in more than once, the newest report is used. Student names in the CSV cannot run spreadsheet formulas.

### Community districts

A town opens close beside the technician, at home, where the people, plants and furniture can be seen; the zoom buttons move nearer or further from there. The **World** view includes the neighbourhood alongside the home and garden, and **Overview** returns to it. Each playable destination now has a shared, explorable community map with connected residential, high-street, logistics and industrial blocks, rendered directly in the 3D world with moving traffic, pedestrians, signals and device effects. Click a building, its label, or an area marker to place the technician immediately at its safe workstation and open its matching Components panel in Split view. This also works while the simulation is paused. **Install & program buildings** opens the current building or the factory. The residential destination is the original regional home and garden. Room and garden controls retain their close views and existing installations. Returning to the home or the World view restores ordinary property movement; the globe and existing projects stay available. These are compact teaching layouts inspired by regional materials, roof/courtyard styles, signs and driving sides, rather than geographic replicas of each city.

The new residential block includes **Willow house**, **Courtyard house** and **Garden cottage**, with regional roof/façade styles, furnished interiors, porch lights and planted gardens. Click a home to enter its workstation and automate porch lighting, room comfort or garden watering. Talk to Avery, Samira or Leo through their resident label or **T** nearby. Shared footpaths connect the homes to shops and workplaces; daily pedestrians now start and return to the new homes as well as the original property. Residential quests are appended so existing projects and saved quest indices stay intact.

The world renderer now applies procedural grass, earth, wood grain, masonry, stone, fabric, roof and asphalt detail across the original property and new districts. Sunlight follows live/astronomical sky settings or the practice simulation clock, with warmer low sunlight and softer light under cloud. Soft ground shadows and vehicle/pedestrian contact shadows ground the scene; glass, wet roads and water have reflective highlights. Water motion uses the simulation clock and freezes on pause or reduced motion. Climate-appropriate ground extends beneath the whole neighbourhood, and asymmetric height-field foothills replace the former dome shapes. Characters have facial details. Existing collision geometry, routes and device programs are retained.

Homes now include detailed sofas, beds, wardrobes, kitchens and refrigerators. Shops have stocked display shelves, counters and glass-front refrigeration; offices have desks, computers, keyboards and chairs; warehouses have loaded steel racks and pallet jacks; factories have tool benches, raw-material storage and machine gauges. Bus-stop benches and road-service storage complete the public areas. Timber, fabric, glass, steel, concrete, ceramic and plastic use distinct material finishes. New furniture is checked against public routes, existing obstacles and the central IoT installation space. Equipment status displays respond to the installed devices' actual outputs, and upper façades follow the cutaway toggle.

The new areas use the same main **Components → Wiring → Code → Run → Test** workflow as the house, garden and farm. Selecting a building opens its installation section and normal quest, keeping its saved devices, wiring and language-specific code when revisited. Install each highlighted component, connect power/ground/resistors, choose or edit GPIOs, and write Arduino C++ or MicroPython in the existing editor. The regular Guide, Serial monitor, scenario tests, XP, badges, board switching, project saving and language-specific code apply to these quests. New quests are appended after the original quests to keep saved project indices stable.

Sections include Shop floor, Business office, Loading bay, Factory floor, Community roads and Parking area. Quests cover doors, refrigeration, comfort and energy, access alerts, loading-bay warnings, stock monitoring, safe conveyors, street lighting, signal proposals and entry barriers. Temperature and vibration are calibrated channels; light remains 0–4095. Bay/request inputs are digital and the parking channel reports the free-space count. Practice controls can override these channels to test faults and boundaries until another quest is chosen; scene readings otherwise reflect deliveries and requests.

The road mission installs separate EW, NS and WALK outputs at the GPIOs shown in Wiring. HIGH proposes that movement. The native controller validates the combined request, inserts amber/all-red and pedestrian clearance, rejects conflicting greens, and holds red for occupied crossings. Rejections appear in the main Serial debugging panel. The main editor's actual GPIO outputs drive the rendered conveyor, doors, warning lamps, street lights and parking barrier. Components are placed on reachable floor points outside walls and machinery.

The simulation uses directed lanes, shortest-path routes, curved turns, junction reservations, exit clearance checks, crossing occupancy, oriented vehicle footprints and a fixed 50 ms movement step. The same crossing interaction protects every resident. Loading yards have separate entrance and exit routes and a guarded footpath crossing. Signal intersections alternate vehicle green, amber, all-red, walk and pedestrian clearance. Outer marked crossings use a conservative pedestrian-yield policy; this is a classroom traffic simulation rather than a complete jurisdictional road-law model. Safety references: [Transport Victoria traffic lights](https://transport.vic.gov.au/road-and-active-transport/road-rules-and-safety/traffic-lights), [UK pedestrian crossing guidance](https://www.gov.uk/guidance/the-highway-code/rules-for-pedestrians-1-to-35).

Live/practice weather from the selected destination applies across the district. Rain reduces speed and braking capability. Local time selects morning workplace trips, daytime shop/bus-stop trips and evening journeys home; simulated darkness lowers the light channel, and programmed street-light modules illuminate street/building lights. Density controls set target populations; existing users finish their routes when targets decrease. Pause and 1×/4×/12× controls advance controller ticks and traffic on one community clock. The 3D world and native controller share the main simulation clock, including pause and 12× acceleration. Traffic and People sliders in the world header adjust density. The program keeps driving visible effects while the student uses other main-editor tabs or walks around.

Run `node --test tests/community.test.mjs` for crossing approach/clearance, queues, blocked exits, deliveries, both language runtimes, lane conventions, route connectivity, accelerated rain movement and a ten-minute collision/traffic-progress soak test. The implementation deliberately serializes junction traffic to preserve safety; heavy traffic and continuous pedestrian demand can produce long queues.
