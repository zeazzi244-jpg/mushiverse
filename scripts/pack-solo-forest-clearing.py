"""Create mobile-sized stage texture from our own local Blender scene.
A macro depth-of-field grade hides distant geometry and preserves crisp
foreground soil. This is static terrain, never an insect/card sprite.
"""
from PIL import Image,ImageEnhance,ImageFilter
from pathlib import Path
p=Path.cwd()
im=Image.open(p/'art-authoring/forest/macro-forest.png').convert('RGB')
# Lens depth includes defocused distant trees while retaining the clearing.
blur=im.filter(ImageFilter.GaussianBlur(15))
w,h=im.size
mask=Image.new('L',(w,h))
for y in range(h):
    t=1-max(0,min(1,(y/h-.24)/.24))
    t=t*t*(3-2*t)
    mask.paste(round(t*255),(0,y,w,y+1))
im=Image.composite(blur,im,mask)
im=ImageEnhance.Color(im).enhance(.83)
im=ImageEnhance.Contrast(im).enhance(1.08)
im=ImageEnhance.Brightness(im).enhance(.82)
im.save(p/'css/battle/forest-clearing-macro.webp','WEBP',quality=83,method=6)
