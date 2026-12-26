// Who the town's people are: their models, clothes and looks (public/people/townsfolk.js), the
// technicians, and the clear parts of their hair (public/people/hair-cards.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { castingFor, wornBy } from '../public/people/townsfolk.js';
import { castFor, MEN, WOMEN } from '../public/people/people-cast.js';
import { technicianLook, TECHNICIAN_LOOKS } from '../public/people/character-outfits.js';
import { checkAppearance } from '../public/people/character-appearance.js';
import { checkWardrobe, canChange, REGIONS } from '../public/people/character-wardrobe.js';
import { strandsOf } from '../public/people/hair-cards.js';
import { ThreeCharacters } from '../public/people/three-characters.js';

const COLOUR = /^#[0-9a-f]{6}$/,
  crowd = (kind, n, options = () => ({})) =>
    Array.from({ length: n }, (_, i) => castingFor(kind + ':' + i, '', options(i))),
  turns = (i) => ({ woman: i % 2 === 0 }),
  sound = ({ model, outfit, appearance }) => {
    assert.deepEqual(checkAppearance(appearance), []);
    assert.deepEqual(checkWardrobe(outfit.wardrobe, model), []);
    for (const region of REGIONS)
      assert.notEqual(outfit.wardrobe?.[region], model, 'nobody borrows their own clothes');
    if (outfit.wardrobe) assert.ok(canChange(model));
    if (outfit.wardrobe) assert.match(outfit.wardrobe.base.color, COLOUR);
  };

test('a street of people is a street of different people, the same on every visit', () => {
  const people = crowd('walker', 60, turns),
    looks = new Set(people.map((p) => JSON.stringify(p)));
  assert.ok(looks.size > 55, looks.size + ' of 60 differ');
  assert.deepEqual(crowd('walker', 60, turns), people);
  people.forEach(sound);
  people.forEach((p, i) => assert.ok((i % 2 ? MEN : WOMEN).includes(p.model)));
  assert.ok(new Set(people.map((p) => p.appearance.skin)).size >= 5);
  assert.ok(new Set(people.map((p) => p.appearance.hair?.color)).size >= 5);
});

test('the household and people in uniform look as they were made', () => {
  for (const [id, name] of [
    ['Maya', 'Maya'],
    ['Alex', 'Alex'],
    ['Sam', 'Sam'],
    ['civic:hospital', 'Dr. Lee'],
    ['recreation:pool', 'Alex Rivera'],
  ]) {
    const cast = castingFor(id, name);
    assert.equal(cast.model, castFor(id, name));
    assert.deepEqual(cast.appearance, {});
    assert.equal(cast.outfit.wardrobe, undefined);
  }
});

test('children are played by young faces: no beards, no bald heads, no grey hair', () => {
  const children = crowd('child', 80, (i) => ({ ...turns(i), child: true }));
  children.forEach(sound);
  for (const { model, appearance } of children) {
    assert.ok(!['Adam', 'Brian', 'Alex', 'James', 'Bryce', 'Chad'].includes(model), model);
    assert.equal(appearance.beard, undefined);
    assert.ok(!['#9a9590', '#cfcac2'].includes(appearance.hair?.color));
  }
  assert.ok(new Set(children.map((c) => JSON.stringify(c))).size > 40);
});

test('teams wear their kit, no two of a team alike; swimmers wear swimwear', () => {
  const team = crowd('football', 10, (i) => ({ woman: i % 3 === 1 }));
  team.forEach(sound);
  for (const side of [team.slice(0, 5), team.slice(5)]) {
    const [keeper, ...players] = side;
    assert.equal(new Set(players.map((p) => p.outfit.top)).size, 1);
    assert.notEqual(keeper.outfit.top, players[0].outfit.top);
    assert.equal(new Set(side.map((p) => p.model + p.appearance.skin)).size, 5);
  }
  assert.notEqual(team[1].outfit.top, team[6].outfit.top);
  const court = crowd('basketball', 6, turns);
  court.forEach(sound);
  assert.notEqual(court[0].outfit.top, court[3].outfit.top);
  for (const swimmer of crowd('swimmer', 4, turns)) {
    sound(swimmer);
    assert.equal(swimmer.outfit.wardrobe.top, 'off');
    assert.equal(swimmer.outfit.wardrobe.bottom, 'off');
    // They are placed by how deep a body of the model's own height floats.
    assert.equal(swimmer.appearance.height, undefined);
  }
});

test('a model chosen in the Character Editor is dressed in what it can wear', () => {
  const kit = castingFor('football:1', '', { woman: true, model: 'Shannon' });
  assert.equal(kit.model, 'Shannon');
  sound(kit);
  // Nobody borrows their own clothes, and an imported model keeps what it came in.
  assert.equal(kit.outfit.wardrobe.top, undefined);
  assert.equal(castingFor('football:1', '', { model: 'Alex' }).outfit.wardrobe.top, 'Shannon');
  assert.equal(castingFor('football:1', '', { model: 'Imported' }).outfit.wardrobe, undefined);
  for (const chosen of TECHNICIAN_LOOKS) {
    const { model, outfit, appearance } = technicianLook(chosen);
    sound({ model, outfit, appearance });
    for (const other of [...WOMEN, ...MEN])
      sound({ model: other, outfit: wornBy(other, outfit), appearance });
  }
});

test('the settings offer the technicians there are', () => {
  const game = readFileSync('public/game.js', 'utf8'),
    offered = [
      ...game.match(/<select id="appearanceSetting".*?<\/select>/)[0].matchAll(/value="([^"]+)"/g),
    ].map((m) => m[1]);
  assert.deepEqual(offered, TECHNICIAN_LOOKS);
  assert.equal(new Set(TECHNICIAN_LOOKS.map((l) => technicianLook(l).model)).size, 3);
  // Whatever is saved, someone is there.
  assert.equal(technicianLook('?'), technicianLook(TECHNICIAN_LOOKS[0]));
  for (const chosen of TECHNICIAN_LOOKS)
    assert.ok(existsSync(`public/models/people/${technicianLook(chosen).model}.glbz`));
});

test('hair painted on black is solid where there is hair and clear where there is not', () => {
  const size = 32,
    picture = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4,
        strand = x % 4 === 1 && y < 24;
      picture.set(strand ? [120, 80, 40, 255] : [1, 1, 0, 255], i);
    }
  assert.ok(strandsOf(picture, size, size));
  const at = (x, y) => [...picture.slice((y * size + x) * 4, (y * size + x) * 4 + 4)];
  assert.equal(at(1, 5)[3], 255);
  assert.equal(at(3, 5)[3], 0);
  // Clear parts are the hair's colour, so that no black edge shows from far away.
  assert.deepEqual(at(3, 5).slice(0, 3), at(1, 5).slice(0, 3));
  // A picture with nothing clear in it is left alone.
  const skin = new Uint8ClampedArray(size * size * 4).fill(180);
  assert.equal(strandsOf(skin, size, size), false);
  assert.ok(skin.every((v) => v === 180));
});

test('people out of sight are let go, the longest gone first', () => {
  const people = new Map(),
    crowd = {
      people,
      goings: 0,
      remove: (key) => people.delete(key),
    },
    show = (...keys) => {
      for (const key of keys)
        if (!people.has(key)) people.set(key, { root: { visible: true }, shadow: {} });
      ThreeCharacters.prototype.leave.call(crowd, new Set(keys));
    };
  // Someone new every frame, as on a journey through many towns.
  for (let i = 0; i < 200; i++) show('player', 'walker:' + i);
  assert.ok(people.size < 40, people.size + ' kept');
  assert.ok(people.has('player') && people.has('walker:199'));
  assert.ok(people.has('walker:190') && !people.has('walker:100'));
  assert.equal(people.get('walker:198').root.visible, false);
  assert.equal(people.get('player').root.visible, true);
});
