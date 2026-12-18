import { preferUnseen } from './cardRotation';
import type { Question } from './types';

export type ChallengeCard = {
  id: string;
  answer: string;
  image?: string;
  forbidden?: readonly [string, string, string];
};

const asset = (path: string) => `${import.meta.env.BASE_URL}challenges/cards/${path}`;

const europeanCountries = [
  ['de', 'Deutschland'], ['fr', 'Frankreich'], ['it', 'Italien'], ['ie', 'Irland'],
  ['be', 'Belgien'], ['nl', 'Niederlande'], ['lu', 'Luxemburg'], ['at', 'Österreich'],
  ['pl', 'Polen'], ['ua', 'Ukraine'], ['bg', 'Bulgarien'], ['ro', 'Rumänien'],
  ['hu', 'Ungarn'], ['lt', 'Litauen'], ['lv', 'Lettland'], ['ee', 'Estland'],
  ['fi', 'Finnland'], ['se', 'Schweden'], ['no', 'Norwegen'], ['dk', 'Dänemark'],
  ['is', 'Island'], ['cz', 'Tschechien'], ['gr', 'Griechenland'], ['ch', 'Schweiz'],
] as const;

const flagCards: readonly ChallengeCard[] = europeanCountries.map(([id, answer]) => ({
  id, answer, image: asset(`flags/${id}.svg`),
}));

// One visible action per card. No props, setting or hidden backstory required.
const scenarios = [
  'Du putzt dir die Zähne', 'Du pustest einen Luftballon auf',
  'Du spielst Gitarre', 'Du wirfst eine Angel aus',
  'Du leckst an einer Eistüte', 'Du schneidest dir die Haare',
  'Du machst ein Selfie', 'Du wiegst ein Baby im Arm',
  'Du ziehst dir einen Pullover an', 'Du spielst Schlagzeug',
  'Du fährst Auto', 'Du schälst eine Banane',
  'Du putzt ein Fenster', 'Du schießt einen Pfeil mit dem Bogen',
  'Du hämmerst einen Nagel ein', 'Du spielst Tennis',
  'Du bläst Kerzen aus', 'Du bindest deine Schuhe',
  'Du spielst Klavier', 'Du öffnest einen Regenschirm',
  'Du ruderst in einem Boot', 'Du drehst eine Glühbirne ein',
  'Du isst Spaghetti', 'Du hebst eine schwere Hantel',
  'Du siehst durch ein Fernglas', 'Du spielst Geige',
  'Du bürstest deine Haare', 'Du boxt gegen einen Sandsack',
  'Du schlägst einen Golfball', 'Du telefonierst',
  'Du schnäuzt dir die Nase', 'Du machst Brustschwimmen',
] as const;

const mimeCards: readonly ChallengeCard[] = scenarios.map((answer) => ({ id: answer, answer }));

const descriptions = [
  ['Kaktus', 'Stachel', 'Wüste', 'Pflanze'],
  ['Pizza', 'Käse', 'Italien', 'Teig'],
  ['Pinguin', 'Eis', 'Vogel', 'watscheln'],
  ['Kino', 'Film', 'Popcorn', 'Leinwand'],
  ['Regenschirm', 'nass', 'Wasser', 'aufspannen'],
  ['Bäckerei', 'Brot', 'Brötchen', 'Ofen'],
  ['Giraffe', 'Hals', 'lang', 'Afrika'],
  ['Koffer', 'Reise', 'packen', 'Urlaub'],
  ['Fahrrad', 'Pedal', 'Lenker', 'Klingel'],
  ['Gitarre', 'Saite', 'Musik', 'spielen'],
  ['Schnee', 'weiß', 'kalt', 'Winter'],
  ['Schlüssel', 'Tür', 'Schloss', 'öffnen'],
  ['Pirat', 'Schiff', 'Schatz', 'Augenklappe'],
  ['Brille', 'Augen', 'sehen', 'Glas'],
  ['Sofa', 'sitzen', 'Couch', 'Wohnzimmer'],
  ['Banane', 'gelb', 'krumm', 'Affe'],
  ['Geist', 'Gespenst', 'spuken', 'Schloss'],
  ['Kaffee', 'Tasse', 'Bohne', 'wach'],
  ['Kerze', 'Feuer', 'Wachs', 'Licht'],
  ['Zirkus', 'Clown', 'Zelt', 'Manege'],
  ['Fußball', 'Tor', 'schießen', 'Stadion'],
  ['Spiegel', 'Bild', 'Bad', 'sehen'],
  ['Uhr', 'Zeit', 'Zeiger', 'Stunde'],
  ['Strand', 'Sand', 'Meer', 'Urlaub'],
  ['Rakete', 'Weltall', 'Mond', 'fliegen'],
  ['Treppe', 'Stufe', 'hoch', 'gehen'],
  ['Schokolade', 'süß', 'Kakao', 'Tafel'],
  ['Biene', 'Honig', 'summen', 'stechen'],
  ['Schere', 'schneiden', 'Papier', 'Basteln'],
  ['Vulkan', 'Lava', 'Berg', 'Ausbruch'],
  ['Kühlschrank', 'kalt', 'Küche', 'Essen'],
  ['Schwimmbad', 'Wasser', 'Becken', 'Tauchen'],
  ['Kamel', 'Höcker', 'Wüste', 'Sand'],
  ['Ampel', 'rot', 'grün', 'Straße'],
  ['Roboter', 'Maschine', 'Computer', 'Metall'],
  ['Käse', 'Milch', 'Maus', 'Löcher'],
  ['Geschenk', 'Geburtstag', 'auspacken', 'Weihnachten'],
  ['Drache', 'Feuer', 'fliegen', 'Ritter'],
  ['Kissen', 'Bett', 'weich', 'Kopf'],
  ['Schnecke', 'langsam', 'Haus', 'Schleim'],
] as const;

const descriptionCards: readonly ChallengeCard[] = descriptions.map(([answer, ...forbidden]) => ({
  id: answer, answer, forbidden,
}));

function getChallengeCardPool(question: Question): readonly ChallengeCard[] {
  if (question.type === 'flags') return flagCards;
  if (question.type === 'describe') return descriptionCards;
  if (question.type === 'pantomime') return mimeCards;
  return [];
}

export function getChallengeCardCount(question: Question): number {
  return getChallengeCardPool(question).length;
}

export function isCardChallenge(question: Question): boolean {
  return getChallengeCardPool(question).length > 0;
}

export function createChallengeCardDeck(question: Question, random = Math.random, history: readonly string[] = []): ChallengeCard[] {
  const cards = [...getChallengeCardPool(question)];
  for (let index = cards.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [cards[index], cards[other]] = [cards[other], cards[index]];
  }
  return preferUnseen(cards, card => card.id, history);
}
