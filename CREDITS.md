# Credits

Third-party work in Gridline GP, with the credit its licence asks for.

## The 2026 car

This work is based on "F1 2026 concept (polygon model)"
(https://sketchfab.com/3d-models/f1-2026-concept-polygon-model-ea3bde709b1e4dc9b0ec8557d106ed42) by Qvist_designs
(https://sketchfab.com/Qvist_Designs) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).

Changes made for the game (tools/blender/qvist.py): turned into the game's frame and scale, cut down from about
1 million to about 60,000 triangles, split into the parts the game moves (wheels, wing flaps), painted with the game's
own colours and liveries, given brake lights, a helmet, a steering wheel and the driver's anchor points. The game's
own licence (LICENSE) does not cover this model: it stays under CC-BY-4.0.

## The electric car (GP ELECTRIC)

This work is based on "Formula E Nissan Gen2 2019/2020 Lowpoly"
(https://sketchfab.com/3d-models/formula-e-nissan-gen2-20192020-lowpoly-46d13900441840c18b9222fa05c73f74) by CLeN
(https://sketchfab.com/CLeN) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).

Changes made for the game (tools/blender/fe_nissan.py → src/game/models/fe.glb): the team's livery and sponsors' logos
(its textures) removed, scaled to the game's electric car (2.97 m wheelbase, 1.80 m wide) and turned into the game's
frame, every part given one of the game's paint roles (painted in each car's own livery), the wheels, mirrors, rear light,
halo lights and front wing halves split into the parts the game moves, the driver's anchor points added. The game's own
licence (LICENSE) does not cover this model: it stays under CC-BY-4.0.

(Until 2026-11-16 the electric car was based on "Formula E [Jaguar I Type-4]"
(https://sketchfab.com/3d-models/formula-e-jaguar-i-type-4-c722e175f91240a88eec2d777b6d503f) by 3dblenderlol
(https://sketchfab.com/3dblenderlol), CC-BY-4.0; its build script tools/blender/fe.py is kept.)

## The driver, helmet and steering wheel (2026 car)

The driver is based on "race driver" (https://sketchfab.com/3d-models/race-driver-e4e97df9865d466c8359fbb23e757308)
by BELAZ (https://sketchfab.com/asset_for_games) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).
The figure is a Ready Player Me avatar (https://readyplayer.me); Ready Player Me avatars are offered under CC BY-NC-SA
4.0 (https://creativecommons.org/licenses/by-nc-sa/4.0/), so the adapted driver is shared under those terms too:
non-commercial use, credit, and changes shared under the same licence.

The helmet is based on "Racing helmet" (https://sketchfab.com/3d-models/racing-helmet-b92c1426837e47778db2487f2c2d7121)
by MizuCorp (https://sketchfab.com/mizucorp4) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).

The steering wheel is based on "Steering-Wheel type Formula"
(https://sketchfab.com/3d-models/steering-wheel-type-formula-9a6207a32d1f4fa4b6ded33181a9edd1) by
OscarContrerasLithgow (https://sketchfab.com/Vistra-) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).

Changes made for the game (tools/blender/cockpit.py → src/game/models/driver.glb): the driver scaled to 1.76 m, seated
and posed in the car (reclined, arms slimmed, hands on the wheel at nine steering angles, black gloves, the head
replaced by the helmet), the helmet's visor closed and tinted, the helmet and wheel cut down in triangles, textures made
smaller. The game's own licence (LICENSE) does not cover these models: they stay under their own licences.

## Libraries and fonts

The game's page bundles Three.js (MIT) and the Saira, Saira Condensed and DM Sans fonts (SIL Open Font License 1.1, via
Fontsource); the phone page bundles React, React DOM and scheduler (MIT), react-icons (MIT; its Remix Icon set under the
Apache License 2.0), jsQR (Apache License 2.0) and Capacitor (MIT). Their copyright notices and licence texts are in
THIRD-PARTY-LICENSES.txt, shipped with the game (made by `npm run third-party`). The desktop app's own packages (ws, qrcode,
node-forge and their dependencies) ship with their licence files, Electron with its own.

## The steering assist for phones and pads

`src/sim/steer-assist.js` (and its presets, `STEER_ASSIST` in `src/sim/tuning.js`) is adapted from
`src/lib/sim/steering-assist.ts` of LibreCorsa (https://github.com/KhazP/librecorsa), which is itself adapted from
AC-Advanced-Gamepad-Assist v1.5.5 (https://github.com/adam10603/AC-Advanced-Gamepad-Assist) by Adam D. Both are under
the MIT License. Changes made for the game: rewritten in this project's JavaScript and sign conventions on its own car
model and deterministic maths, without the stick smoother, the keyboard parts or the peak-slip learning; three presets.

> Copyright (c) 2026 KhazP
>
> Copyright (c) 2023 Adam D.
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
> documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
> rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
> persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
> Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
> WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
> COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
> OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Real circuits (all 40 in the dataset)

The circuits' outlines and heights (src/sim/circuits-real.js, made by tools/real-circuits.mjs) are smoothed, resampled
and started at the real start line; the game draws its own roads, kerbs, walls and scenery round them. Each circuit is named
after its town or city only (Spa, Spielberg, Mogyoród, São Paulo, Austin, Abu Dhabi …): no venue brands, sponsors' or people's names (in the
descriptions too), and no event names; the game is not associated with or endorsed by the circuits, Formula One or Formula E. Players can hide them all
(circuit step: Real circuits HIDE).

- Every real circuit's outline: from "f1-circuits" by Tomislav Bacinger (https://github.com/bacinger/f1-circuits), unofficial
  data, under the MIT License:

> Copyright (c) 2019-2025 Tomislav Bacinger
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
> documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
> rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
> persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
> Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
> WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
> COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
> OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

- Heights: from terrain data read through OpenTopoData (https://www.opentopodata.org): in Europe and Turkey EU-DEM v1.1
  (© European Union, Copernicus Land Monitoring Service), in the United States the USGS National Elevation Dataset (public
  domain), elsewhere NASA SRTM (public domain). Where Formula 1 publishes a circuit's height range ("Highs and lows", 2016:
  21 circuits) the profile is scaled to it; elsewhere the data's own. SRTM heights are smoothed (it is a surface model:
  trees and roofs read as hills) and no slope is steeper than 10 %. Monaco's profile is set by hand at its corners, where
  the data reads the rooftops; Suzuka's bridge is added by hand (the data reads the ground under it); two legs of Baku that
  share a boulevard are moved apart by about 2 m so both roads are 12 m wide. Start lines and Monaco's tunnel are placed
  from the outlines' own shape.
