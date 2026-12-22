#!/bin/sh
# Makes the App Store images in framed/ from the plain screenshots here. Needs `npm install` (the app's font) and Chrome.
# large/ is 1320 x 2868, medium/ is 1206 x 2622 (App Store Connect does not accept the large size there).
set -e
cd "$(dirname "$0")"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
mkdir -p framed/large framed/medium
for n in 1 2 3 4; do
  "$CHROME" --headless --allow-file-access-from-files --hide-scrollbars --force-device-scale-factor=1 --window-size=1320,2868 \
    --screenshot="$PWD/framed/large/$n.png" "file://$PWD/frame.html?n=$n" 2>/dev/null
  sips -z 2622 1206 "framed/large/$n.png" --out "framed/medium/$n.png" >/dev/null
done
# The product page header and the search results image, one of each.
for image in header:3840,1646 search:3840,2560; do
  "$CHROME" --headless --allow-file-access-from-files --hide-scrollbars --force-device-scale-factor=1 --virtual-time-budget=60000 \
    --window-size="${image#*:}" --screenshot="$PWD/framed/${image%:*}.png" "file://$PWD/${image%:*}.html" 2>/dev/null
done
sips -g pixelWidth -g pixelHeight -g hasAlpha framed/*.png framed/*/*.png
