export type ColorMap = {
  "b": string,
  "g": string,
  "y": string,
  "p": string
}
// shape of an object stored in the sonicObjectArray
export type SonicObject = {
  "audioFile": string,
  "svg": string,
  "color": string
}
export const colorMap: ColorMap = {
  "b": "#2463E6",
  "g": "#00885A",
  "y": "#FAD000",
  "p": "#E5199A"
}
// Holds details of sonic objects before the assets are loaded.
export const sonicObjectArray: SonicObject[] = [
  {
    "audioFile": "airshow",
    "svg": "01",
    "color": "b"
  },
  {
    "audioFile": "beethovencarspeaker",
    "svg": "02",
    "color": "g"
  },
  {
    "audioFile": "birdsbugsplanes",
    "svg": "03",
    "color": "y"
  },
  {
    "audioFile": "churchbellsflorence",
    "svg": "04",
    "color": "p"
  },
  {
    "audioFile": "classicaloutdoors",
    "svg": "05",
    "color": "b"
  },
  {
    "audioFile": "comedyclub",
    "svg": "16", // Would be 06, but that SVG seems messed up.
    "color": "g"
  },
  {
    "audioFile": "construction",
    "svg": "07",
    "color": "y"
  },
  {
    "audioFile": "ctabrownline",
    "svg": "08",
    "color": "p"
  },
  {
    "audioFile": "folkfestival",
    "svg": "09",
    "color": "b"
  },
  {
    "audioFile": "lakemichiganwaves",
    "svg": "10",
    "color": "g"
  },
  {
    "audioFile": "percussion",
    "svg": "11",
    "color": "y"
  },
  {
    "audioFile": "policesirens",
    "svg": "12",
    "color": "b"
  },
  {
    "audioFile": "radioad",
    "svg": "13",
    "color": "g"
  },
  {
    "audioFile": "sirenchicago",
    "svg": "14",
    "color": "y"
  },
  {
    "audioFile": "streetnoises",
    "svg": "15",
    "color": "p"
  },
];
