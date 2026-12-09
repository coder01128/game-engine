# Lessons (Sum Racer, Dec 2026)

## Dead ends
- **Flat sprite packs:** need 16 to 32 matching angles and do not take the scene's light.
- **TRELLIS (free image-to-3D):** the model is MIT, but the hosted demo exports through NVIDIA research-only libraries and its default background remover is non-commercial. Not for paid work.
- **Meshy free plan:** requires credit in the game. **Hunyuan3D:** licence excludes the EU, UK and South Korea.
- **img2threejs** (Apache-2.0): its generator only makes basic shapes. Its method of comparing renders with references is worth using; none of its code is in the game.
Licences change; check again before relying on any of these.

## What went wrong in the car model, and the fix
- Yellow looked pale in the game: use a deeper yellow than the reference hex.
- Side intakes and mirrors read as a face: make intakes thin slots.
- Front wing merged into a slab: leave visible gaps between flaps.
- Dark from the chase camera: add a little emissive lift and a bright trailing edge on the rear.

## Title art
- Embed or ship the background with the page; leave room for the logo and the 3D vehicle.

## Moto Multiply (Dec 2026)
- The first race view used flat-colour shapes; the owner asked why it did not look like the title screen. Painted horizon, plant cards and ground textures fixed that.
- Painted textures on lit, tone-mapped materials go dull: use unlit materials with tone mapping off.
- Water drawn as short straight dashes read as bathroom tiles; use a few soft ellipses.
- A path builder added the last corner twice and every race simulation still passed. Check the geometry itself.
