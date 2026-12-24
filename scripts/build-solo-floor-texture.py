"""Embed only the insect-free moss/rock surface from existing Volne art.
This is a terrain pigment texture under the 3D scene, not card art in battle.
"""
from io import BytesIO
from pathlib import Path
from PIL import Image, ImageEnhance
import base64,re
root=Path(__file__).resolve().parents[1]
im=Image.open(root/'assets/cards/classic/mv-classic-094.webp').convert('RGB')
patch=im.crop((42,585,510,790)).resize((468,205),Image.Resampling.LANCZOS)
patch=ImageEnhance.Color(patch).enhance(.78)
b=BytesIO();patch.save(b,'JPEG',quality=82,optimize=True)
uri='data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode()
target=root/'css/battle/forest-floor-detail.svg'
s=target.read_text()
s=re.sub(r'<image id="mossRock"[^>]*/>','',s)
marker='<rect y="230" width="900" height="520" fill="url(#soilLight)"/>'
assert marker in s
# Scale the texture with the floor, never with the moving beetles.
s=s.replace(marker,f'<image id="mossRock" href="{uri}" x="0" y="230" width="900" height="520" preserveAspectRatio="none" opacity=".70"/>'+marker)
target.write_text(s)
