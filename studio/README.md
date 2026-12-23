# The studio

Every picture on this site is one hundred real-looking things on one table. They are modelled in Blender from
Python, once, and baked into cut-outs. Laying out a new picture takes a fraction of a second and no Blender.

## The look

| Setting | Value | Why |
|---|---|---|
| Camera | Straight down, no perspective, never moves | A thing looks the same wherever it stands |
| Sun | Low, from the upper left, slightly warm | The long shadow draws the side view |
| Units | Real centimetres | An egg is 5.7 long in every picture |
| Surfaces | Matte: roughness 0.7 to 0.95, no coat | Shiny plastic is what makes 3D look like stock |
| The odd one | May shine. Changed by force: cracked, burnt, bitten, bent, spilt. Never just repainted | You see what happened without a key |
| Edges | Rounded by 0.3 to 0.8 mm. Broken edges stay sharp | |
| Neighbours | No two alike: 8 or more good shapes, 7 or more bad. Size within 5%, tone within 10%, any rotation | A copy is spotted at once |
| Dirt | Crumbs, splinters, drips, creases, wear | Clean things look computer made |

Tables: denim `#5F86A8`, moss `#6F9A6A`, ochre `#B39A5E`, chalk `#C0C7BF`. Pick the one furthest from the odd one's colour.

## A prop

One folder, `props/<name>/`, with one file you write, `prop.py`. Copy `props/egg/prop.py` and change it. It defines:

- `ONE`, `MANY`: the words, "egg" and "eggs"
- `CELL`: centimetres from one thing to the next. The thing fills 65 to 85% of that, and never more than all of it
- `CLOSER`: only if the gate says the table is too bare. `CLOSER = .93` lays the things 7% nearer to each other than they were photographed
- `STATES`: how many different ones to bake, for example `{'good': 10, 'bad': 9}`, and `mixed` if there is an honest middle state
- `WORDS`: one word for each state, so a caption can say "49 whole, 26 cracked, 25 broken"
- `TABLE`: the best table for it
- `SAYS`, `GOOD_FOR`: what it stands for, and the kind of story it suits
- `setup(T)`: make the surfaces and shapes once
- `make(T, kit, state, i, rnd, g)`: build one inside group `g`, centred on it, standing on the table (z = 0)

Then:

```bash
python studio/bake.py egg --look /tmp/egg.jpg
```

```bash
python studio/bake.py egg
```

It needs Python 3.13 with `bpy==5.3.1` and `pillow`. `studio/table.py` holds the light, the camera, the surfaces
(`mat`, `fade`, `wet`) and the shapes (`box`, `lathe`, `tube`, `sheet`, `flat`, `mesh`, `text`, `pool`, `wobble`).

## What a prop must pass

1. Shrunk to 40 pixels, good and bad are told apart at once, in colour and in grey.
2. Somebody who has not seen it names it in one word.
3. Nothing floats. Nothing sinks. Everything touches the table.
4. It fits its place, so no thing covers its neighbour.
5. No faces, logos, flags, brand shapes, readable brand names, money, medicine or weapons.
