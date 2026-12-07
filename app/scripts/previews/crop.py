"""Cut the pictures that link previews show: crop.py

A link shared in a message or on a social site unfurls with the page's
og:image, drawn as a wide card of about 1.91 : 1. Each page names its own
picture in its front matter (meta.image), and this script cuts those
pictures from ones already on the site, so a card never crops a face or a
title by chance.

Each picture is one row of PICTURES: its name, the source in assets/images,
and where the crop sits down the source (0 is its top, 1 its bottom). A
crop is as wide as the source and never enlarged: a source narrower than
1200 pixels stays at its own width. Play's picture is its two screenshots
side by side.

Pictures held as IIIF images are not here: their pages name a crop of the
image by its address (content/_app.mdx, WORK_PREVIEWS, and the essays'
front matter).

Writes assets/images/previews/<name>.jpg.

    ~/.venvs/chiari-glyphs/bin/python app/scripts/previews/crop.py
"""
import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
IMAGES = os.path.join(HERE, "../../../assets/images")
OUT = os.path.join(IMAGES, "previews")
WIDTH, HEIGHT = 1200, 630

# name, source, where the crop sits down the source (0 top, 1 bottom)
PICTURES = [
    ("home", "chiari-1.jpg", 0.30),
    ("about", "chiari-guitar.jpg", 0.45),
    ("watch", "watch-gesti-1.png", 0.50),
    ("write", "write-1.jpg", 0.50),
    ("collaborate", "collab-flux-1.png", 0.40),
    ("fluxus", "collab-flux-3.jpg", 0.40),
]

# Play: the left of La Strada's screenshot beside the middle of Suonare la
# città's. Each half is (source, left edge, top edge, width), in the
# source's pixels; the height follows from the card's shape.
PLAY = [
    ("play-la-strada.jpg", 0, 0, 1144),
    ("play-suonare-la-citta.jpg", 560, 380, 1144),
]


def card(source, down):
    """The widest 1200 : 630 crop of a picture, `down` its spare height."""
    image = Image.open(os.path.join(IMAGES, source)).convert("RGB")
    width, height = image.size
    crop_height = round(width * HEIGHT / WIDTH)
    if crop_height > height:
        # A source wider than the card loses its sides instead.
        crop_width = round(height * WIDTH / HEIGHT)
        left = (width - crop_width) // 2
        box = (left, 0, left + crop_width, height)
    else:
        top = round((height - crop_height) * down)
        box = (0, top, width, top + crop_height)
    image = image.crop(box)
    if image.width > WIDTH:
        image = image.resize((WIDTH, HEIGHT), Image.LANCZOS)
    return image


def two_up(halves):
    """Two pictures side by side, a white rule between them."""
    sheet = Image.new("RGB", (WIDTH, HEIGHT), "white")
    half = WIDTH // 2
    for index, (source, left, top, width) in enumerate(halves):
        image = Image.open(os.path.join(IMAGES, source)).convert("RGB")
        height = round(width * HEIGHT / half)
        piece = image.crop((left, top, left + width, top + height)).resize((half, HEIGHT), Image.LANCZOS)
        sheet.paste(piece, (index * half, 0))
    sheet.paste("white", (half - 2, 0, half + 2, HEIGHT))
    return sheet


def save(image, name):
    path = os.path.join(OUT, name + ".jpg")
    image.save(path, "JPEG", quality=84, optimize=True, progressive=True)
    print(f"{name}.jpg  {image.width} x {image.height}  {os.path.getsize(path) // 1024} KB")


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for name, source, down in PICTURES:
        save(card(source, down), name)
    save(two_up(PLAY), "play")
