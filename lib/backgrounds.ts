export const photos = [
  ["Ciudad nocturna", "1519501025264-65ba15a82390"],
  ["Montañas al amanecer", "1470770841072-f978cf4d019e"],
  ["Bosque", "1441974231531-c6227db76b6e"],
  ["Mar y playa", "1507525428034-b723cf961d3e"],
  ["Nieve y montañas", "1464822759023-fed622ff2c3b"],
  ["Lago y paisaje", "1470252649378-9c29740c9fa8"],
];
export const colors = [
  ["Azul noche", "night", "#384962", "#13223a"],
  ["Océano", "ocean", "#166ba4", "#153455"],
  ["Violeta", "violet", "#5845b7", "#292457"],
  ["Atardecer", "sunset", "#a84d62", "#5f263f"],
  ["Menta", "mint", "#20846f", "#174c4a"],
  ["Grafito", "graphite", "#474c54", "#1a1d21"],
];
export function background(key: string, width = 1920) {
  const photo = photos.find(([, id]) => id === key);
  if (photo)
    return `linear-gradient(#0b102433,#0b102466),url(https://images.unsplash.com/photo-${photo[1]}?w=${width}&fit=crop) center/cover`;
  const [, , from, to] = colors.find(([, id]) => id === key) ?? colors[0];
  return `linear-gradient(145deg,${from},${to})`;
}
