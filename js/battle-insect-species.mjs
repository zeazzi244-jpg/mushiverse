// Lightweight catalogue resolver shared by 2D rules and archived 3D development.
// Resolve the established catalogue identity without changing saved card data.
export function insectSpecies(card, catalogue=globalThis.window) {
  if(typeof card?.species==='string'&&card.species)return card.species;
  const identity=card?.id??card?.name;
  for(const [get,field] of [
    ['mushiverseOriginalCard','slug'],['mushiverseOriginalCardById','slug'],
    ['mushiverseClassicCard','legacyName'],['mushiverseArchivedCard','name']
  ]) {
    try{
      const value=catalogue?.[get]?.(identity)?.[field];
      if(typeof value==='string'&&value)return value;
    }catch{/* A missing catalogue entry is allowed. */}
  }
  return '';
}
