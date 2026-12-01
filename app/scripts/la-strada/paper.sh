#!/bin/sh
# The paper a shared note is typed on: a clean piece of the sheet's own paper
# (paper.webp), and the burn of the sheet's own edges (paper-burn.webp), which the
# exhibit lays over that piece, multiplied, at any size. Both are cut from
# score-ground.webp (prepare.py), the sheet with its actions erased. See README.md,
# The paper. Needs ImageMagick 7.
set -eu
cd "$(dirname "$0")/../../.."
out=assets/la-strada
ground="$out/score-ground.webp"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

W=1200 # the pieces' width and height, in the ground's pixels
H=600
E=240 # how far in from an edge its burn reaches

# A clean piece of paper from the middle of the sheet, clear of the fold, the tape
# and the erased lines.
magick "$ground" -crop ${W}x${H}+420+980 +repage -alpha off "$tmp/paper.png"

# The sheet's own edges beside it, cut where the sheet is cut (17, 14 and 19 pixels
# in from the scan's left, right and foot): its left and right edges, and a clean
# stretch of its foot, which stands for its head too, the head having tape on it.
magick "$ground" -crop ${E}x${H}+18+1000 +repage "$tmp/left.png"
magick "$ground" -crop ${E}x${H}+2191+1000 +repage "$tmp/right.png"
magick "$ground" -crop ${W}x${E}+450+2978 +repage "$tmp/bottom.png"
magick "$tmp/bottom.png" -flip "$tmp/top.png"

# How far each edge's burn reaches in: all of it at the edge, nothing 240 pixels in.
magick -size ${H}x${E} gradient:white-black -rotate -90 -level 0%,70% "$tmp/fade-left.png"
magick "$tmp/fade-left.png" -flop "$tmp/fade-right.png"
magick -size ${W}x${E} gradient:white-black -level 0%,70% "$tmp/fade-top.png"
magick "$tmp/fade-top.png" -flip "$tmp/fade-bottom.png"

# Each edge's burn: the edge over the paper's own colour, which leaves white where the
# edge is the paper and darker where the edge has browned, faded in from the edge.
paper=$(magick "$tmp/paper.png" -scale 1x1! -format "rgb(%[fx:int(255*r)],%[fx:int(255*g)],%[fx:int(255*b)])" info:)
for side in left right top bottom; do
  magick "$tmp/$side.png" -background "$paper" -alpha remove -alpha off \
    \( +clone -fill "$paper" -colorize 100 \) -compose divide_src -composite "$tmp/$side-ratio.png"
  magick "$tmp/$side-ratio.png" "$tmp/fade-$side.png" -alpha off -compose copy_opacity -composite \
    -background white -alpha remove -alpha off "$tmp/$side-burn.png"
done

# The four burns together, multiplied where they meet, so the corners brown most, as
# the sheet's do. White in the middle: the exhibit draws only the ring.
magick -size ${W}x${H} xc:white \
  "$tmp/left-burn.png" -geometry +0+0 -compose multiply -composite \
  "$tmp/right-burn.png" -geometry +$((W - E))+0 -compose multiply -composite \
  "$tmp/top-burn.png" -geometry +0+0 -compose multiply -composite \
  "$tmp/bottom-burn.png" -geometry +0+$((H - E)) -compose multiply -composite "$tmp/burn.png"

magick "$tmp/paper.png" -strip -quality 82 "$out/paper.webp"
magick "$tmp/burn.png" -strip -quality 92 "$out/paper-burn.webp"
echo "wrote $out/paper.webp and $out/paper-burn.webp"
