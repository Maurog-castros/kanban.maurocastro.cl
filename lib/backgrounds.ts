export const photos = [
  ["Ciudad nocturna", "1519501025264-65ba15a82390"],
  ["Montañas al amanecer", "1470770841072-f978cf4d019e"],
  ["Bosque", "1441974231531-c6227db76b6e"],
  ["Mar y playa", "1507525428034-b723cf961d3e"],
  ["Nieve y montañas", "1464822759023-fed622ff2c3b"],
  ["Lago y paisaje", "1470252649378-9c29740c9fa8"],
  ["Circuitos electrónicos", "1518770660439-4636190af475"],
  ["Robot humanoide", "1485827404703-89b55fcc595e"],
  ["Tierra desde el espacio", "1451187580459-43490279c0fa"],
  ["Plano digital", "1550751827-4bd374c3f58b"],
  ["Centro de datos", "1558494949-ef010cbdcc31"],
  ["Terminal de comandos", "1518432031352-d6fc5c10da5a"],
  ["Código fuente", "1461749280684-dccba630e2f6"],
  ["Ciudad de neón", "1519608487953-e999c86e7455"],
  ["Realidad virtual", "1535223289827-42f1e9919769"],
  ["Portátil futurista", "1531297484001-80022131f5a1"],
  ["Montañas entre nubes", "1470071459604-3b5ec3a7fe05"],
  ["Valle verde al atardecer", "1472214103451-9374bd1c798e"],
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
