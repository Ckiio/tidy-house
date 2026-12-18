#!/usr/bin/env python3
"""Processa imagens de itens geradas sobre fundo verde (#00FF00) e gera
PNGs transparentes prontos para o jogo. Também redimensiona para web."""
import sys, os
from PIL import Image, ImageFilter
import numpy as np

SRC = 'assets/items'      # arquivos <tipo>_g.png
OUT = 'assets/items'      # saida <tipo>.png
SIZE = 256

def key_green(src_path, out_path, size=SIZE):
    im = Image.open(src_path).convert('RGB')
    arr = np.array(im).astype(np.int32)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    greenness = g - np.maximum(r, b)          # quao verde e' o pixel
    # alpha: 0 onde muito verde, 255 onde objeto; transicao suave
    alpha = np.clip((70 - greenness) / 35.0, 0, 1) * 255
    alpha = alpha.astype(np.uint8)
    rgb = arr.astype(np.uint8)
    # borra a mascara p/ bordas suaves
    amask = Image.fromarray(alpha, 'L').filter(ImageFilter.GaussianBlur(1.2))
    out = Image.new('RGBA', (rgb.shape[1], rgb.shape[0]))
    out.paste(Image.fromarray(rgb, 'RGB'), (0, 0))
    out.putalpha(amask)
    # centraliza/recorta o objeto e redimensiona
    bbox = amask.getbbox()
    if bbox:
        out = out.crop(bbox)
    out = out.resize((size, size), Image.LANCZOS)
    out.save(out_path)
    transp = float((np.array(amask) < 10).mean())
    print(f'{os.path.basename(out_path)}: {out.size}, fundo transparente ~{transp*100:.0f}%')

if __name__ == '__main__':
    targets = sys.argv[1:] if len(sys.argv) > 1 else None
    for fn in sorted(os.listdir(SRC)):
        if not fn.endswith('_g.png'):
            continue
        base = fn[:-len('_g.png')]
        if targets and base not in targets:
            continue
        key_green(os.path.join(SRC, fn), os.path.join(OUT, base + '.png'))
