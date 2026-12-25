import { inSentence, landmarkPlace } from '../world/landmark-places.js';
// Quests at the city's landmark, worked on in the forecourt before it (world/landmark-court.js):
// its lamps, its gate, its fountains, and then all three from one controller. Every city has the
// four, asked for by whoever looks after its own building. Appended after every other built-in
// quest, so saved project and completion indices stay stable.
const ADC = 40.95;
const quest = (words, rest) => ({
  communityQuest: true,
  landmarkQuest: true,
  communityType: 'landmark',
  role: 'Looks after the landmark',
  // What the quest is called and asked for at a given building; applied by landmarkWords.
  words,
  ...rest,
});
export const landmarkQuests = [
  quest(
    ({ the, lights }) => ({
      title: 'Light Up ' + the,
      quote: `“Once the sun goes down, nobody can see the building. Could a light sensor switch on ${lights}, and switch them off again in daylight?”`,
    }),
    {
      goal: 'Turn the floodlights on when the light reading is below 1500. Turn them off at 1500 or above. Watch the building light up.',
      ids: ['ldr', 'led'],
      conditions: ['light < 1500'],
      xp: 180,
      badge: 'Landmark lighter',
      learn: ['Analogue input', 'Floodlights', 'Thresholds'],
      hint: 'Compare light < 1500, and add an else branch that turns the lamps off. A reading of exactly 1500 leaves them off.',
      scenarios: [
        ['After sunset', { light: 10 }, [1]],
        ['Daylight', { light: 80 }, [0]],
        ['Just below the boundary', { light: 1499 / ADC }, [1]],
        ['At the boundary', { light: 1500 / ADC }, [0]],
      ],
    },
  ),
  quest(
    ({ the }) => ({
      title: 'Open the Gate at ' + the,
      quote:
        '“I spend my days opening the gate for visitors and closing it behind them. Could it open when somebody comes close to it, and close again once they are through?”',
    }),
    {
      goal: 'Open the gate while the ultrasonic sensor measures less than 150 cm. Close it at 150 cm or more. Then walk through it.',
      ids: ['ultra', 'gate'],
      conditions: ['distance < 150'],
      xp: 190,
      badge: 'Landmark gatekeeper',
      learn: ['Distance sensing', 'Thresholds', 'Motor output'],
      hint: 'The sensor reports centimetres. Compare distance < 150, and close the gate in the else branch.',
      scenarios: [
        ['Visitor at the gate', { distance: 60 }, [1]],
        ['Nobody near', { distance: 320 }, [0]],
        ['Just inside the boundary', { distance: 149 }, [1]],
        ['At the boundary', { distance: 150 }, [0]],
      ],
    },
  ),
  quest(
    ({ the }) => ({
      title: 'Fountains at ' + the,
      quote:
        '“The fountains run all day, even when there is nobody here to see them. Could they start when somebody walks into the forecourt, and never use the last of the water in the tank?”',
    }),
    {
      goal: 'Run the fountain pump while the motion sensor reads HIGH and the tank reading is above 400. Stop it when nobody is there, or at a tank reading of 400 or below.',
      ids: ['pir', 'level', 'pump'],
      conditions: ['motion == 1 && tank > 400'],
      xp: 210,
      badge: 'Fountain keeper',
      learn: ['Motion sensing', 'Water reserve', 'Logical AND'],
      hint: 'Combine motion == 1 and tank > 400 with && (and in Python). A tank reading of exactly 400 is the reserve, so the pump must be off.',
      scenarios: [
        ['Visitors and a full tank', { motion: 1, tank: 80 }, [1]],
        ['Empty forecourt', { motion: 0, tank: 80 }, [0]],
        ['Tank at the reserve', { motion: 1, tank: 400 / ADC }, [0]],
        ['Just above the reserve', { motion: 1, tank: 401 / ADC }, [1]],
        ['Nobody there, empty tank', { motion: 0, tank: 0 }, [0]],
      ],
    },
  ),
  quest(
    ({ the, lights }) => ({
      title: 'One Controller for ' + the,
      quote: `“We have a lot of visitors coming this evening. Can one controller look after ${lights}, the gate and the fountains together?”`,
    }),
    {
      goal: 'Floodlights on below a light reading of 1500. Gate open below 150 cm. Fountain pump on while the motion sensor reads HIGH and the tank reading is above 400. Each output works independently.',
      ids: ['ldr', 'led', 'ultra', 'gate', 'pir', 'level', 'pump'],
      conditions: ['light < 1500', 'distance < 150', 'motion == 1 && tank > 400'],
      xp: 320,
      badge: 'Landmark engineer',
      learn: ['System design', 'Shared controllers', 'Independent outputs'],
      hint: 'Keep three separate if/else blocks, one for each output. Changing one sensor should not change the other two outputs.',
      scenarios: [
        ['Quiet daytime', { light: 85, distance: 320, motion: 0, tank: 80 }, [0, 0, 0]],
        ['Visitors after dark', { light: 8, distance: 60, motion: 1, tank: 80 }, [1, 1, 1]],
        ['Empty forecourt after dark', { light: 8, distance: 320, motion: 0, tank: 80 }, [1, 0, 0]],
        ['Visitor by day', { light: 85, distance: 60, motion: 0, tank: 80 }, [0, 1, 0]],
        ['Reserve reached', { light: 85, distance: 320, motion: 1, tank: 5 }, [0, 0, 0]],
      ],
    },
  ),
];
// A landmark quest as it is asked for at one city's building: where it is, whose it is, and its
// title and request, unless the Quest Editor has given it others. `m` is changed and returned.
export function landmarkWords(m, city) {
  const { name, keeper, lights } = landmarkPlace(city),
    the = inSentence(name),
    words = m.words({ the, lights });
  for (const [k, text] of Object.entries(words)) if (!m.built || m[k] === m.built[k]) m[k] = text;
  return Object.assign(m, { area: name, resident: keeper });
}
// The original home's landmark, which quests use until they are adapted to a city.
for (const q of landmarkQuests) {
  landmarkWords(q, 'legacy');
  q.built = { title: q.title, quote: q.quote };
}
