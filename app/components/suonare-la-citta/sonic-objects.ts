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
  "color": string,
  "label_en": string,
  "label_it": string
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
    "color": "b",
    "label_en": "Jets at an airshow",
    "label_it": "Aerei all'aeroporto"
  },
  {
    "audioFile": "beethovencarspeaker",
    "svg": "02",
    "color": "g",
    "label_en": "Music played on a car speaker",
    "label_it": "Riproduzione di musica da un cassettone auto"
  },
  {
    "audioFile": "birdsbugsplanes",
    "svg": "03",
    "color": "y",
    "label_en": "Birds, bugs, and planes",
    "label_it": "Iuccellini, insetti e aerei"
  },
  {
    "audioFile": "churchbellsflorence",
    "svg": "04",
    "color": "p",
    "label_en": "Church bells in Florence",
    "label_it": "Campane di chiesa a Firenze"
  },
  {
    "audioFile": "classicaloutdoors",
    "svg": "05",
    "color": "b",
    "label_en": "An outdoors performance of classical music",
    "label_it": "Concerto all'aperto di musica classica"
  },
  {
    "audioFile": "comedyclub",
    "svg": "16", // Would be 06, but that SVG seems messed up.
    "color": "g",
    "label_en": "A comedy club",
    "label_it": "Commedia da palco"
  },
  {
    "audioFile": "construction",
    "svg": "07",
    "color": "y",
    "label_en": "Construction sounds",
    "label_it": "Suoni di costruzioni"
  },
  {
    "audioFile": "ctabrownline",
    "svg": "08",
    "color": "p",
    "label_en": "The Chicago Transit Authority's Brown Line",
    "label_it": "Senzala della CTAB di Chicago"
  },
  {
    "audioFile": "folkfestival",
    "svg": "09",
    "color": "b",
    "label_en": "A folk festival",
    "label_it": "Festival di folk"
  },
  {
    "audioFile": "lakemichiganwaves",
    "svg": "10",
    "color": "g",
    "label_en": "Waves crashing on Lake Michigan",
    "label_it": "Dinamica delle onde sull'oceano del Michigan"
  },
  {
    "audioFile": "percussion",
    "svg": "11",
    "color": "y",
    "label_en": "A group playing percussion instruments",
    "label_it": "Gruppo di percussionsi"
  },
  {
    "audioFile": "policesirens",
    "svg": "12",
    "color": "b",
    "label_en": "Police sirens",
    "label_it": "Sirene poliziesche"
  },
  {
    "audioFile": "radioad",
    "svg": "13",
    "color": "g",
    "label_en": "An advertisement on the radio",
    "label_it": "Annuncio radiofonico"
  },
  {
    "audioFile": "sirenchicago",
    "svg": "14",
    "color": "y",
    "label_en": "A siren test in Chicago",
    "label_it": "Prova di sirene di Chicago"
  },
  {
    "audioFile": "streetnoises",
    "svg": "15",
    "color": "p",
    "label_en": "Noisy street sounds",
    "label_it": "Suoni di strada sordi"
  },
];
