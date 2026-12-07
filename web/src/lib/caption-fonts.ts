// Give each physical font file a unique family alias in both Canvas engines.
const families = [
  ["Inter Display", "InterDisplay", "otf", 900],
  ["Inter", "Inter", "otf", 700],
  ["Barlow Condensed", "BarlowCondensed", "ttf", 900],
  ["Atkinson Hyperlegible Next", "AtkinsonHyperlegibleNext", "ttf", 800],
  ["Spectral", "Spectral", "ttf", 800],
  ["IBM Plex Mono", "IBMPlexMono", "ttf", 700],
] as const;
const weights = ["SemiBold", "Bold", "ExtraBold", "Black"];
export const fontFamilies = families.map(([family]) => family);
export const faces = families.flatMap(([family, stem, ext, max]) =>
  weights.map((weight, i) => ({ family, weight: 600 + i * 100, file: stem + "-" + weight + "." + ext, alias: "Cue" + stem + weight }))
    .filter(face => face.weight <= max));
export function captionFace(family: string, weight: number) {
  const matches = faces.filter(face => face.family === family);
  return matches.find(face => face.weight >= weight) ?? matches.at(-1) ?? faces[2];
}
export const captionFontCss = faces.map(f => `@font-face{font-family:"${f.alias}";src:url("/fonts/${f.file}");font-display:block}`).join("\n");
