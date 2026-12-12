/** Placeholder names for a new game: the player can keep them or type their own. */
const OWNERS = ['Alex', 'Bryn', 'Casey', 'Devi', 'Eden', 'Frankie', 'Gale', 'Harper', 'Indra', 'Jules', 'Kai', 'Lior', 'Marlow', 'Nico', 'Odette', 'Quinn', 'Robin', 'Sage', 'Tali', 'Wren'];
const ADJECTIVES = ['Dog-Eared', 'Open', 'Quiet', 'Crooked', 'Paper', 'Velvet', 'Second', 'Hidden', 'Golden', 'Little', 'Midnight', 'Cosy'];
const NOUNS = ['Page', 'Shelf', 'Corner', 'Books', 'Nook', 'Cover', 'Chapter', 'Lantern', 'Bookshop', 'Spine', 'Volume', 'Fox'];

const pick = (xs: string[]): string => xs[Math.floor(Math.random() * xs.length)]!;

export const randomOwnerName = () => pick(OWNERS);

/** "The Quiet Nook", "Dog-Eared Books", ... */
export const randomStoreName = () => `${Math.random() < 0.6 ? 'The ' : ''}${pick(ADJECTIVES)} ${pick(NOUNS)}`;
