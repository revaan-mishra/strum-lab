"""Run after node scripts/showcase.cjs with Pillow installed, from repository root."""
from PIL import Image
from pathlib import Path

for key, count, ms, name in [('house', 4, 1957, 'studio'), ('ode', 10, 714, 'melody')]:
    frames = []
    for n in range(count):
        with Image.open(Path('node_modules/.showcase') / f'{key}{n}.png') as src:
            frames.append(src.convert('RGB').quantize(colors=256))
    times = [10*(round((i+1)*ms/10)-round(i*ms/10)) for i in range(count)]
    frames[0].save(f'docs/{name}.gif', save_all=True, append_images=frames[1:],
                   duration=times, loop=0)
    frames[0].save(f'docs/{name}-still.png')
    with Image.open(f'docs/{name}.gif') as gif:
        assert gif.n_frames == count
