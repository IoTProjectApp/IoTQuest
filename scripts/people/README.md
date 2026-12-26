# The game's people

Everyone in the game is made here: their bodies, faces, hair and clothes, and every way they move.
The files they become are in `public/models/people`:

- `<Name>.glbz`: a person, and `<Name>-low.glbz`: the same person with fewer triangles, for further away.
- `animations.glbz`: every movement, and `animations.json`: how long each lasts and how far it goes.

Nothing here runs in the game or in its build. It is only needed to change someone, add someone, or
add a movement.

## Making them

You need [Blender](https://www.blender.org) 5.3 or later (used for its picture formats and for
thinning the light versions) and these files, which are not in the repository:

| What                                                                                 | Where from                                                                                                                                                                                                                                             | Goes in                       |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| The base body and its shapes                                                         | `makehuman/data` in [makehuman](https://github.com/makehumancommunity/makehuman)                                                                                                                                                                       | `<data>`                      |
| Skins, eyes, hair and clothes                                                        | the packs `makehuman_system_assets`, `hair01`, `skins01`, `shirts01`, `pants01`, `dress01`, `suits01`, `shoes01`, `faceunits01` and `visemes01` from [MakeHuman's asset packs](https://static.makehumancommunity.org/assets/assetpacks.html), unzipped | `<packs>/<pack's name>/files` |
| Recordings of people moving (the ones `motions.py` names, as `<subject>_<take>.bvh`) | the BVH version of the [Carnegie Mellon motion capture library](http://mocap.cs.cmu.edu)                                                                                                                                                               | `<recordings>`                |

```sh
BLENDER="blender -b --factory-startup --python"
$BLENDER scripts/people/build.py -- <data> <packs> <made>          # everyone
$BLENDER scripts/people/build.py -- <data> <packs> <made> Kate Josh # only these two
$BLENDER scripts/people/motions.py -- <data> <packs> <recordings> <made>
node scripts/people/pack.mjs <made> public/models/people
```

`<made>` is a folder of your own, outside the repository, for the plain `.glb` files. `pack.mjs`
packs them to about a third of the size (`public/people/packed-model.js` says how), and the game
unpacks them as they arrive. Copy `animations.json` from `<made>` to `public/models/people` too.

Then `node --test tests/people-life.test.mjs` checks the files against the game's own tables:
clothes (`MODEL_PIECES` in `character-wardrobe.js`), legs (`MODEL_LEGS` in `character-models.js`)
and movements (`BUILT_IN` in `character-clips.js`).

## What is where

- `cast.py`: who there is: age, build, face, skin, hair and clothes. Change people here.
- `build.py`: dresses a body, paints its skin, thins the light version and writes the files.
- `body.py`, `skeleton.py`, `bodies.py`: the body's shape, its bones, and an average body to move.
- `motions.py`: which recordings there are, where each starts and stops, and the movements put
  together by hand (a bow, sitting, a swim stroke). Change movements here.
- `capture.py`, `clips.py`: put a recording on the game's skeleton, keep feet on the ground, close
  loops, and correct how the head, arms and fingers are held (`poise`, `hang`, `hands`).
- `glb.py`, `pictures.py`: write glTF files and pictures.
- `pack.mjs`: packs the finished files for downloading.

The bones have the names Mixamo gives them (`mixamorigHips`), because that is the naming most
rigged characters and clips come with, so the Character Editor can bring those in. No Mixamo file is
used. The people are nobody in particular: no real person was modelled. Skin that clothes cover is
left out of the files.

## Credits

- **Bodies, faces, skin, hair and clothes** are made from [MakeHuman](http://www.makehumancommunity.org)
  assets, all released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/): the ones that
  come with it, and these by members of its community: Cortu (`cortu_strawberry_cloud_hair`),
  culturalibre (`culturalibre_hair_02`, `_05`, `_06`), Elvaerwyn (`elvs_french_braid_variation`),
  MargaretToigo (`toigo_ankle_boots_female`, `toigo_ankle_boots_male`, `toigo_ballet_flats`,
  `toigo_blunt_bob`, `toigo_female_double-breasted_suit`, `toigo_female_suit`,
  `toigo_fisherman_sweater`, `toigo_inverted_bob`, `toigo_light_skin_female_freckles`,
  `toigo_male_suit_3`, `toigo_mj_cloth_shoes`, `toigo_shift_dress`, `toigo_wool_pants`), namuhekam
  (`namuhekam_male_polo_shirt`) and RehmanPolanski (`rehmanpolanski_hair_bun_brown`). A few of these
  files still have an old exporter's AGPL line at the top; their authors published them as CC0, as
  each pack's own list says. MakeHuman's program is AGPL; none of it is used or copied here.
- **Movement** is from the Carnegie Mellon University motion capture library (mocap.cs.cmu.edu),
  which was created with funding from NSF EIA-0196217 and may be used freely, in the BVH version made
  by B. Hahne.
