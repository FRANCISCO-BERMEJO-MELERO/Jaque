/** Traduce los nombres del catálogo de Lichess, que están en inglés. */

/** Los que no salen de la regla general. */
const FAMILIES: Readonly<Record<string, string>> = {
  'Alekhine Defense': 'Defensa Alekhine', 'Australian Defense': 'Defensa australiana', 'Basque Opening': 'Apertura vasca',
  "Bishop's Opening": 'Apertura del alfil', 'Blackmar-Diemer Gambit': 'Gambito Blackmar-Diemer', 'Canard Opening': 'Apertura del pato',
  'Catalan Opening': 'Apertura catalana', 'Center Game': 'Apertura del centro', 'Creepy Crawly Formation': 'Formación Creepy Crawly',
  'Czech Defense': 'Defensa checa', 'Danish Gambit': 'Gambito danés', 'Dresden Opening': 'Apertura de Dresde', 'Dutch Defense': 'Defensa holandesa',
  'East Indian Defense': 'Defensa india del este', 'Elephant Gambit': 'Gambito elefante', 'English Defense': 'Defensa inglesa',
  'English Opening': 'Apertura inglesa', 'English Orangutan': 'Orangután inglés', 'Four Knights Game': 'Apertura de los cuatro caballos',
  'French Defense': 'Defensa francesa', 'Formation': 'Formación', 'Global Opening': 'Apertura global', 'Hippopotamus Defense': 'Defensa hipopótamo',
  'Hungarian Opening': 'Apertura húngara', 'Indian Defense': 'Defensa india', 'Irish Gambit': 'Gambito irlandés', 'Italian Game': 'Apertura italiana',
  'Kangaroo Defense': 'Defensa canguro', "King's Gambit": 'Gambito de rey', "King's Indian Attack": 'Ataque indio de rey',
  "King's Indian Defense": 'Defensa india de rey', "King's Knight Opening": 'Apertura del caballo de rey', "King's Pawn Game": 'Apertura del peón de rey',
  "King's Pawn Opening": 'Apertura del peón de rey', 'Lasker Simul Special': 'Especial de Lasker en simultáneas', 'Latvian Gambit': 'Gambito letón',
  'Lemming Defense': 'Defensa lemming', 'Lion Defense': 'Defensa del león', 'London System': 'Sistema Londres', 'Mexican Defense': 'Defensa mexicana',
  'Modern Defense': 'Defensa moderna',
  'Nimzo-Indian Defense': 'Defensa nimzoindia', 'Bogo-Indian Defense': 'Defensa bogoindia',
  'with Max Lange Defense': 'con defensa Max Lange', 'Old Indian Defense': 'Defensa india antigua', "Petrov's Defense": 'Defensa Petrov', 'Polish Defense': 'Defensa polaca',
  'Polish Opening': 'Apertura polaca', 'Portuguese Opening': 'Apertura portuguesa', "Pseudo Queen's Indian Defense": 'Defensa seudoindia de dama',
  'Pterodactyl Defense': 'Defensa pterodáctilo', "Queen's Gambit": 'Gambito de dama', "Queen's Indian Accelerated": 'India de dama acelerada',
  "Queen's Indian Defense": 'Defensa india de dama', "Queen's Pawn Game": 'Apertura del peón de dama', "Queen's Pawn": 'Peón de dama', 'Rat Defense': 'Defensa rata',
  'Ruy Lopez': 'Apertura española', 'Saragossa Opening': 'Apertura Zaragoza', 'Scandinavian Defense': 'Defensa escandinava', 'Scotch Game': 'Apertura escocesa',
  'Semi-Slav Defense': 'Defensa semieslava', 'Sicilian Defense': 'Defensa siciliana', 'Slav Defense': 'Defensa eslava', 'Slav Indian': 'India eslava',
  'Sodium Attack': 'Ataque sodio', 'St. George Defense': 'Defensa San Jorge', 'Three Knights Opening': 'Apertura de los tres caballos',
  'Valencia Opening': 'Apertura Valencia', 'Vienna Gambit': 'Gambito vienés', 'Vienna Game': 'Apertura vienesa', 'Vulture Defense': 'Defensa buitre',
  'Amazon Attack': 'Ataque amazona', "Anderssen's Opening": 'Apertura Anderssen', "Van't Kruijs Opening": "Apertura Van 't Kruijs",
};

const KINDS: Readonly<Record<string, string>> = {
  Opening: 'apertura', Defense: 'defensa', Attack: 'ataque', Gambit: 'gambito', Countergambit: 'contragambito', System: 'sistema', Game: 'partida',
  Variation: 'variante', Line: 'línea', Counterattack: 'contraataque', Formation: 'formación', Setup: 'esquema', Trap: 'celada', Endgame: 'final',
};
const FEMININE = new Set(['apertura', 'defensa', 'variante', 'línea', 'formación', 'partida', 'celada']);

/** Adjetivos corrientes, en masculino y femenino. */
const ADJECTIVES: Readonly<Record<string, readonly [string, string]>> = {
  Accelerated: ['acelerado', 'acelerada'], Classical: ['clásico', 'clásica'], Closed: ['cerrado', 'cerrada'], Open: ['abierto', 'abierta'],
  Modern: ['moderno', 'moderna'], Normal: ['normal', 'normal'], Old: ['antiguo', 'antigua'], Orthodox: ['ortodoxo', 'ortodoxa'], Symmetrical: ['simétrico', 'simétrica'],
  Traditional: ['tradicional', 'tradicional'], Central: ['central', 'central'], Double: ['doble', 'doble'], Quiet: ['tranquilo', 'tranquila'],
  Dutch: ['holandés', 'holandesa'], French: ['francés', 'francesa'], English: ['inglés', 'inglesa'], Italian: ['italiano', 'italiana'], Spanish: ['español', 'española'],
  Russian: ['ruso', 'rusa'], Hungarian: ['húngaro', 'húngara'], Yugoslav: ['yugoslavo', 'yugoslava'], Indian: ['indio', 'india'], Sicilian: ['siciliano', 'siciliana'],
  Scotch: ['escocés', 'escocesa'], Swedish: ['sueco', 'sueca'], Polish: ['polaco', 'polaca'], Czech: ['checo', 'checa'], Berlin: ['berlinés', 'berlinesa'], Scandinavian: ['escandinavo', 'escandinava'], Portuguese: ['portugués', 'portuguesa'], 'Anglo-Indian': ['angloindio', 'angloindia'],
  'Anglo-Slav': ['angloeslavo', 'angloeslava'], Baltic: ['báltico', 'báltica'],
  Austrian: ['austriaco', 'austriaca'], American: ['estadounidense', 'estadounidense'], Romantic: ['romántico', 'romántica'], Positional: ['posicional', 'posicional'],
  Bohemian: ['bohemio', 'bohemia'], Norwegian: ['noruego', 'noruega'], Argentine: ['argentino', 'argentina'], Brazilian: ['brasileño', 'brasileña'],
};
/** Los que en español llevan «de»: «variante del cambio». */
const NOUNS: Readonly<Record<string, string>> = {
  Exchange: 'del cambio', Advance: 'del avance', Dragon: 'del dragón', Main: 'principal', Fianchetto: 'del fianchetto', "Bishop's": 'del alfil', "King's": 'de rey', "Queen's": 'de dama',
  'Four Knights': 'de los cuatro caballos', 'Two Knights': 'de los dos caballos', 'Three Knights': 'de los tres caballos', 'Four Pawns': 'de los cuatro peones', 'Three Pawns': 'de los tres peones',
  "King's Indian": 'india de rey', "Queen's Indian": 'india de dama', 'Poisoned Pawn': 'del peón envenenado', Pin: 'de la clavada', Wing: 'del flanco', Retreat: 'de la retirada', Moscow: 'Moscú', Leningrad: 'Leningrado', 'St. Petersburg': 'San Petersburgo', Lion: 'del león',
  'Accelerated Dragon': 'del dragón acelerado', "King's English": 'inglesa de rey', "King's Pawn": 'del peón de rey', "Queen's Pawn": 'del peón de dama', 'Fried Liver': 'Fegatello', Knight: 'del caballo', Pawn: 'del peón', Center: 'del centro',
};

/** Partes que van solas, sin «variante» ni nada detrás. */
const ALONE: Readonly<Record<string, string>> = {
  Closed: 'cerrada', Open: 'abierta', Classical: 'clásica', Central: 'central', 'Accelerated Dragon': 'dragón acelerado', 'Maróczy Bind': 'nudo de Maróczy',
  Sicilian: 'siciliana', 'Giuoco Pianissimo': 'giuoco pianissimo', 'Giuoco Piano': 'giuoco piano', 'Old Benoni': 'antigua Benoni',
};

const upper = (text: string): string => text[0]!.toUpperCase() + text.slice(1);

/** «Najdorf Variation» → «variante Najdorf». */
function phrase(text: string): string {
  const ending = / (Accepted|Declined)$/.exec(text);
  if (ending) {
    const base = part(text.slice(0, ending.index));
    const feminine = FEMININE.has(base.split(' ')[0]!.toLowerCase());
    return `${base} ${ending[1] === 'Accepted' ? 'aceptad' : 'rehusad'}${feminine ? 'a' : 'o'}`;
  }
  const words = text.split(' ');
  const kind = KINDS[words.at(-1)!];
  if (!kind || words.length < 2) return text.replace(/^with (.+)$/, 'con $1').replace(/ and /g, ' y ');
  const rest = words.slice(0, -1).join(' ');
  if (NOUNS[rest]) return `${kind} ${NOUNS[rest]}`;
  const adjective = ADJECTIVES[rest]?.[FEMININE.has(kind) ? 1 : 0];
  return `${kind} ${adjective ?? rest}`;
}
/** Las figuras de las jugadas que van dentro de un nombre también se traducen: «with Nf3» → «con Cf3». */
const moves = (text: string): string => text.replace(/\b([KQRBN])(?=[a-h]?[1-8]?x?[a-h][1-8]\b)/g, (letter) => ({ K: 'R', Q: 'D', R: 'T', B: 'A', N: 'C' })[letter]!);
const part = (text: string): string => ALONE[text] ?? FAMILIES[text] ?? phrase(text);
const lower = (text: string): string => text[0]!.toLowerCase() + text.slice(1);

/** «Sicilian Defense: Najdorf Variation, English Attack» → «Defensa siciliana: variante Najdorf, ataque inglés». */
export function translate(name: string): string {
  const [family = '', ...rest] = name.split(': ');
  // Un nombre de persona conserva la mayúscula; uno de apertura, no, salvo que empiece.
  const each = (text: string): string => text.split(', ').map((one) => (part(one) === one ? one : lower(part(one)))).join(', ');
  return moves([upper(each(family)), ...rest.map(each)].join(': '));
}
