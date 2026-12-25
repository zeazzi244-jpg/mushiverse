"""Create mobile-sized stage texture from our own local Blender scene.
A macro depth-of-field grade hides distant geometry and preserves crisp
foreground soil. This is static terrain, never an insect/card sprite.
"""
from PIL import Image,ImageEnhance,ImageFilter
from pathlib import Path
p=Path.cwd()
im=Image.open(p/'art-authoring/forest/macro-forest.png').convert('RGB')
# Only subtle depth falloff in the far background; retain grass, actual leaf
# silhouette and dirt detail, rather than hiding the scene in a bokeh wash.
blur=im.filter(ImageFilter.GaussianBlur(1.3))
w,h=im.size
mask=Image.new('L',(w,h))
for y in range(h):
    t=1-max(0,min(1,(y/h-.11)/.37))
    t=t*t*(3-2*t)
    mask.paste(round(t*180),(0,y,w,y+1))
im=Image.composite(blur,im,mask)
im=ImageEnhance.Color(im).enhance(.94)
im=ImageEnhance.Contrast(im).enhance(1.04)
im.save(p/'css/battle/forest-clearing-detail.webp','WEBP',quality=82,method=6)
