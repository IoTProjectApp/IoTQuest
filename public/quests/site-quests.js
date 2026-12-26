import { ADC_SCALE } from '../sim/signals.js';
import { siteOf } from '../world/iot-site-list.js';
// One quest at each of the town's outdoor work areas (world/iot-site-list.js), asked for by whoever
// looks after it. Every city has them all. Appended after every other built-in quest, so saved
// project and completion indices stay stable.
const ADC = ADC_SCALE;
const quest = (type, rest) => {
  const { name, keeper, role } = siteOf('site:' + type);
  return {
    communityQuest: true,
    siteQuest: true,
    communityType: 'site:' + type,
    area: name,
    resident: keeper,
    role,
    xp: 160,
    ...rest,
  };
};
export const siteQuests = [
  quest('lights', {
    title: 'Light the Way',
    quote:
      '“These lamps burn all night with nobody under them. Could they come on only when it is dark and somebody is walking past?”',
    goal: 'Turn the street lamps on when the light reading is below 1200 and the motion sensor reads HIGH. Keep them off at any other time.',
    ids: ['ldr', 'pir', 'streetLight'],
    conditions: ['light < 1200 && motion == 1'],
    badge: 'Night walker',
    learn: ['Motion sensing', 'Saving energy', 'Logical AND'],
    hint: 'Both have to be true at once: light < 1200 && motion == 1. In Python, write and in place of &&.',
    scenarios: [
      ['Someone after dark', { light: 8, motion: 1 }, [1]],
      ['Empty path after dark', { light: 8, motion: 0 }, [0]],
      ['Someone by day', { light: 80, motion: 1 }, [0]],
      ['At the light threshold', { light: 1200 / ADC, motion: 1 }, [0]],
    ],
  }),
  quest('recycling', {
    title: 'The Bin That Says When',
    quote:
      '“I drive round to bins that are half empty, and others spill over. Could a full bin shut its lid and show a red light?”',
    goal: 'When the rubbish is less than 25 cm from the sensor in the lid, the bin is full: turn the red light on and the lid motor off. At 25 cm or more, open the lid with the motor and turn the red light off.',
    ids: ['ultra', 'servo', 'red'],
    conditions: ['distance >= 25', 'distance < 25'],
    badge: 'Bin watcher',
    learn: ['Distance sensing', 'Opposite outputs', 'Thresholds'],
    hint: 'The two outputs are opposites. When distance < 25 the red light is on and the lid motor is off; otherwise it is the other way round.',
    scenarios: [
      ['Empty bin', { distance: 90 }, [1, 0]],
      ['Full bin', { distance: 10 }, [0, 1]],
      ['At the boundary', { distance: 25 }, [1, 0]],
      ['Just full', { distance: 24 }, [0, 1]],
    ],
  }),
  quest('charging', {
    title: 'Charge from the Sun',
    quote:
      '“Our shared cars should fill up on sunshine. Can the charger run only while the panels make enough power, and stop once the car is full?”',
    goal: 'Run the charger while the solar meter reads above 600 W and the battery is below 90 %. Stop it otherwise.',
    ids: ['solar', 'battery', 'charger'],
    conditions: ['solar > 600 && battery < 90'],
    badge: 'Sun charger',
    learn: ['Solar power', 'Battery care', 'Logical AND'],
    hint: 'Compare each reading with its own limit and join them: solar > 600 && battery < 90.',
    scenarios: [
      ['Sunny, half full', { solar: 1800, battery: 50 }, [1]],
      ['Sunny, already full', { solar: 1800, battery: 95 }, [0]],
      ['Cloudy', { solar: 200, battery: 50 }, [0]],
      ['At the solar threshold', { solar: 600, battery: 50 }, [0]],
      ['At the battery limit', { solar: 1800, battery: 90 }, [0]],
    ],
  }),
  quest('garden', {
    title: 'Water for the Neighbours’ Beds',
    quote:
      '“We take turns with the watering can, and somebody always forgets. Could the beds water themselves when the soil is dry, but never while it rains?”',
    goal: 'Open the irrigation valve when the soil reading is below 1400 and the rain reading is below 400. Close it otherwise.',
    ids: ['soil', 'rain', 'valve'],
    conditions: ['soil < 1400 && rain < 400'],
    badge: 'Green neighbour',
    learn: ['Soil moisture', 'Rain interlock', 'Logical AND'],
    hint: 'Dry soil gives a low reading. Open the valve only when soil < 1400 && rain < 400.',
    scenarios: [
      ['Dry soil, dry day', { soil: 15, rain: 0 }, [1]],
      ['Dry soil, raining', { soil: 15, rain: 60 }, [0]],
      ['Wet soil', { soil: 70, rain: 0 }, [0]],
      ['At the soil threshold', { soil: 1400 / ADC, rain: 0 }, [0]],
      ['At the rain threshold', { soil: 15, rain: 400 / ADC }, [0]],
    ],
  }),
  quest('weather', {
    title: 'Storm Warning',
    quote:
      '“When the wind gets up I ring round everyone by hand. Could the mast show a red light in a strong wind, and sound the siren when it turns into a storm?”',
    goal: 'Turn the red light on when the wind is above 40 km/h. Sound the buzzer when it is above 70 km/h.',
    ids: ['wind', 'red', 'buzzer'],
    conditions: ['wind > 40', 'wind > 70'],
    badge: 'Storm warden',
    learn: ['Wind speed', 'Two levels of alarm', 'Independent outputs'],
    hint: 'Use one if/else for each output. In a storm both are on, because a wind above 70 is also above 40.',
    scenarios: [
      ['Light breeze', { wind: 12 }, [0, 0]],
      ['Strong wind', { wind: 55 }, [1, 0]],
      ['Storm', { wind: 85 }, [1, 1]],
      ['At the first limit', { wind: 40 }, [0, 0]],
      ['At the storm limit', { wind: 70 }, [1, 0]],
    ],
  }),
  quest('drain', {
    title: 'Keep the Street Dry',
    quote:
      '“After heavy rain this drain fills up and the road floods. Could a pump empty it in time, and a red light call me if the water still rises?”',
    goal: 'Run the pump when the water level reading is above 2400. Turn the red light on when it is above 3400.',
    ids: ['level', 'pump', 'red'],
    conditions: ['tank > 2400', 'tank > 3400'],
    badge: 'Flood stopper',
    learn: ['Water level', 'Two thresholds', 'Fail-safe thinking'],
    hint: 'The level sensor’s reading is called tank. Compare it with 2400 for the pump and, separately, with 3400 for the light.',
    scenarios: [
      ['Dry weather', { tank: 20 }, [0, 0]],
      ['Filling up', { tank: 70 }, [1, 0]],
      ['Nearly over the edge', { tank: 95 }, [1, 1]],
      ['At the pump’s threshold', { tank: 2400 / ADC }, [0, 0]],
      ['At the light’s threshold', { tank: 3400 / ADC }, [1, 0]],
    ],
  }),
  quest('air', {
    title: 'A Breath of Clean Air',
    quote:
      '“This wall of moss cleans the air, but its fan is noisy. Could it run only when the street is dusty, with a light that says whether the air is good?”',
    goal: 'Run the fan when the dust reading is above 35. Turn the green light on when it is 35 or below.',
    ids: ['dust', 'fan', 'green'],
    conditions: ['dust > 35', 'dust <= 35'],
    badge: 'Air cleaner',
    learn: ['Air quality', 'Opposite outputs', 'Thresholds'],
    hint: 'A reading of exactly 35 still counts as clean, so the light uses <= 35 and the fan uses > 35.',
    scenarios: [
      ['Clean air', { dust: 10 }, [0, 1]],
      ['Dusty street', { dust: 70 }, [1, 0]],
      ['At the threshold', { dust: 35 }, [0, 1]],
      ['Just above it', { dust: 36 }, [1, 0]],
    ],
  }),
  quest('market', {
    title: 'Keep the Fruit Fresh',
    quote:
      '“The sun ruins my peaches by noon. Could the awning run out in bright light, and the fan start when it gets hot?”',
    goal: 'Turn the awning motor (the servo) on when the light reading is above 2600. Run the fan when the outdoor temperature is above 27 °C.',
    ids: ['ldr', 'outside', 'servo', 'fan'],
    conditions: ['light > 2600', 'outdoorTemp > 27'],
    badge: 'Market helper',
    learn: ['Light and heat', 'Servo motors', 'Independent outputs'],
    hint: 'A cold day can still be bright, so the awning and the fan each need an if/else of their own.',
    scenarios: [
      ['Hot and sunny', { light: 90, outdoorTemp: 33 }, [1, 1]],
      ['Cold and sunny', { light: 90, outdoorTemp: 8 }, [1, 0]],
      ['Warm evening', { light: 15, outdoorTemp: 30 }, [0, 1]],
      ['Cool and dull', { light: 40, outdoorTemp: 15 }, [0, 0]],
      ['At both thresholds', { light: 2600 / ADC, outdoorTemp: 27 }, [0, 0]],
    ],
  }),
  quest('tap', {
    title: 'A Fountain That Saves Water',
    quote:
      '“Children leave this fountain running all afternoon. Could it run only while a bottle or a face is close to it?”',
    goal: 'Open the valve while something is closer than 30 cm. Close it at 30 cm or more.',
    ids: ['ultra', 'valve'],
    conditions: ['distance < 30'],
    badge: 'Water saver',
    learn: ['Distance sensing', 'Valves', 'Saving water'],
    hint: 'Open the valve inside if (distance < 30), and close it in the else branch.',
    scenarios: [
      ['Bottle under the spout', { distance: 12 }, [1]],
      ['Nobody there', { distance: 200 }, [0]],
      ['At the boundary', { distance: 30 }, [0]],
      ['Just inside it', { distance: 29 }, [1]],
    ],
  }),
  quest('bikes', {
    title: 'Lock the Bikes In',
    quote:
      '“People push a bike in and walk away unsure whether it locked. Could the dock lock by itself, let go at the press of a button, and show a green light while a bike is in?”',
    goal: 'Lock the bikes with the servo while the dock contact is HIGH and the button is not pressed. Turn the green light on whenever the dock contact is HIGH.',
    ids: ['dock', 'pushButton', 'servo', 'green'],
    conditions: ['docked == 1 && pressed == 0', 'docked == 1'],
    badge: 'Bike keeper',
    learn: ['Contacts and buttons', 'Servo locks', 'Logical AND'],
    hint: 'The lock needs both: docked == 1 && pressed == 0. The green light needs only docked == 1.',
    scenarios: [
      ['Bike in the dock', { docked: 1, pressed: 0 }, [1, 1]],
      ['Button pressed', { docked: 1, pressed: 1 }, [0, 1]],
      ['Empty dock', { docked: 0, pressed: 0 }, [0, 0]],
      ['Button on an empty dock', { docked: 0, pressed: 1 }, [0, 0]],
    ],
  }),
  quest('stage', {
    title: 'Lights for the Concert',
    quote:
      '“The band starts and I am still running for the light switch. Could the coloured lights come on with the music, once it is dark enough to see them?”',
    goal: 'Turn the RGB light on when the sound level is above 55 and the light reading is below 1600. Turn it off otherwise.',
    ids: ['sound', 'ldr', 'rgb'],
    conditions: ['sound > 55 && light < 1600'],
    badge: 'Light engineer',
    learn: ['Sound level', 'Coloured light', 'Logical AND'],
    hint: 'Join the two tests with &&: sound > 55 && light < 1600.',
    scenarios: [
      ['Evening concert', { sound: 80, light: 10 }, [1]],
      ['Quiet evening', { sound: 20, light: 10 }, [0]],
      ['Afternoon rehearsal', { sound: 80, light: 80 }, [0]],
      ['At the sound threshold', { sound: 55, light: 10 }, [0]],
      ['At the light threshold', { sound: 80, light: 1600 / ADC }, [0]],
    ],
  }),
  quest('solar', {
    title: 'Follow the Sun',
    quote:
      '“This panel makes far more when it faces the sun, but a gale could tear it off. Could it tilt up in bright light and lie flat in a strong wind?”',
    goal: 'Tilt the panel with the servo when the light reading is above 1800 and the wind is below 45 km/h. Lay it flat otherwise.',
    ids: ['ldr', 'wind', 'servo'],
    conditions: ['light > 1800 && wind < 45'],
    badge: 'Sun tracker',
    learn: ['Solar tracking', 'Protecting machines', 'Logical AND'],
    hint: 'Safety comes with the sunshine: light > 1800 && wind < 45. A wind of exactly 45 km/h lays the panel flat.',
    scenarios: [
      ['Bright and calm', { light: 90, wind: 10 }, [1]],
      ['Bright and windy', { light: 90, wind: 70 }, [0]],
      ['Night', { light: 5, wind: 10 }, [0]],
      ['At the light threshold', { light: 1800 / ADC, wind: 10 }, [0]],
      ['At the wind limit', { light: 90, wind: 45 }, [0]],
    ],
  }),
  quest('parcels', {
    title: 'A Locker for Every Parcel',
    quote:
      '“I put a parcel in, and nobody knows it has come. Could a blue light show there is one inside, and the door open when its owner presses the button?”',
    goal: 'Turn the blue light on while something is closer than 30 cm to the sensor in the locker. Open the door with the servo while the button is pressed.',
    ids: ['ultra', 'pushButton', 'blue', 'servo'],
    conditions: ['distance < 30', 'pressed == 1'],
    badge: 'Parcel keeper',
    learn: ['Distance sensing', 'Buttons', 'Independent outputs'],
    hint: 'The light depends only on the distance and the door only on the button, so write two separate if/else blocks.',
    scenarios: [
      ['Parcel waiting', { distance: 15, pressed: 0 }, [1, 0]],
      ['Owner presses the button', { distance: 15, pressed: 1 }, [1, 1]],
      ['Empty locker', { distance: 60, pressed: 0 }, [0, 0]],
      ['At the boundary', { distance: 30, pressed: 0 }, [0, 0]],
      ['Button on an empty locker', { distance: 60, pressed: 1 }, [0, 1]],
    ],
  }),
  quest('pond', {
    title: 'Water for the Frogs',
    quote:
      '“In a dry week the pond shrinks and the tadpoles are left on the mud. Could the spring top it up when the water gets low, and leave it alone when it is raining?”',
    goal: 'Open the valve when the pond reading is below 1500 and the rain reading is below 400. Close it otherwise.',
    ids: ['pond', 'rain', 'valve'],
    conditions: ['pond < 1500 && rain < 400'],
    badge: 'Frog friend',
    learn: ['Water level', 'Rain interlock', 'Caring for nature'],
    hint: 'Low water and no rain: pond < 1500 && rain < 400.',
    scenarios: [
      ['Low pond, dry day', { pond: 20, rain: 0 }, [1]],
      ['Low pond, raining', { pond: 20, rain: 60 }, [0]],
      ['Full pond', { pond: 80, rain: 0 }, [0]],
      ['At the pond threshold', { pond: 1500 / ADC, rain: 0 }, [0]],
      ['At the rain threshold', { pond: 20, rain: 400 / ADC }, [0]],
    ],
  }),
  quest('speed', {
    title: 'Slow Down for the School',
    quote:
      '“Drivers forget how fast they are going past the school. Could this sign smile at the careful ones and frown at the rest?”',
    goal: 'Turn the red light on when the speed is above 40 km/h. Turn the green light on when it is 40 km/h or below.',
    ids: ['speed', 'red', 'green'],
    conditions: ['speed > 40', 'speed <= 40'],
    badge: 'Road safety helper',
    learn: ['Speed sensing', 'Opposite outputs', 'Boundaries'],
    hint: 'Exactly 40 km/h is within the limit, so green uses <= 40 and red uses > 40.',
    scenarios: [
      ['Careful driver', { speed: 32 }, [0, 1]],
      ['Too fast', { speed: 58 }, [1, 0]],
      ['At the limit', { speed: 40 }, [0, 1]],
      ['Just over it', { speed: 41 }, [1, 0]],
    ],
  }),
  quest('lookout', {
    title: 'A Light in the Clouds',
    quote:
      '“When cloud comes down over the hills, walkers cannot find the town, even at noon. Could the beacon shine when it is dark or the cloud is thick?”',
    goal: 'Turn the beacon on when the cloud cover is above 80 % or the light reading is below 1000. Turn it off otherwise.',
    ids: ['cloud', 'ldr', 'led'],
    conditions: ['cloud > 80 || light < 1000'],
    badge: 'Beacon keeper',
    learn: ['Cloud cover', 'Logical OR', 'Thresholds'],
    hint: 'Either one is reason enough: cloud > 80 || light < 1000. In Python, write or in place of ||.',
    scenarios: [
      ['Thick cloud at noon', { cloud: 95, light: 60 }, [1]],
      ['Clear night', { cloud: 5, light: 5 }, [1]],
      ['Clear day', { cloud: 10, light: 90 }, [0]],
      ['Cloudy night', { cloud: 95, light: 5 }, [1]],
      ['At both thresholds', { cloud: 80, light: 1000 / ADC }, [0]],
    ],
  }),
  quest('clock', {
    title: 'Lights for the Notice Board',
    quote:
      '“People read the notices on their way home, and then the light burns until morning. Could it be on just from six in the evening until eleven?”',
    goal: 'Turn the light on from 18:00 up to, but not including, 23:00. The clock reads the time as a number: 1800 is 18:00.',
    ids: ['clock', 'led'],
    conditions: ['clock >= 1800 && clock < 2300'],
    badge: 'Time keeper',
    learn: ['Clock time', 'Ranges', 'Logical AND'],
    hint: 'The time has to be inside a range: clock >= 1800 && clock < 2300.',
    scenarios: [
      ['Noon', { clock: 1200 }, [0]],
      ['Six in the evening', { clock: 1800 }, [1]],
      ['Half past nine', { clock: 2130 }, [1]],
      ['Eleven at night', { clock: 2300 }, [0]],
      ['Early morning', { clock: 500 }, [0]],
    ],
  }),
  quest('birds', {
    title: 'No Ice in the Bird Bath',
    quote:
      '“On frosty mornings the birds slip about on the ice and have nothing to drink. Could a small heater keep the water open when it gets cold?”',
    goal: 'Turn the heater on when the outdoor temperature is below 4 °C. Turn it off at 4 °C or above.',
    ids: ['outside', 'heater'],
    conditions: ['outdoorTemp < 4'],
    // A heater draws far more than a lamp or a buzzer.
    budget: { wh: 0.3, litres: 45 },
    badge: 'Winter friend',
    learn: ['Outdoor temperature', 'Heating', 'Thresholds'],
    hint: 'The outdoor weather station’s reading is called outdoorTemp. Compare it with 4 and turn the heater off in the else branch.',
    scenarios: [
      ['Frosty morning', { outdoorTemp: -3 }, [1]],
      ['Mild day', { outdoorTemp: 15 }, [0]],
      ['At the threshold', { outdoorTemp: 4 }, [0]],
      ['Just below it', { outdoorTemp: 3 }, [1]],
    ],
  }),
];
