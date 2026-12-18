import type { KindInfo } from './number-activities';
import { SetBlock, SetItem, SetKind } from './models';
import { englishWords, filipinoWords } from './number-words';
import { OwnKind, buildOwn, isOwn, ownProblem } from './own-words';
import { BoardKind, boardProblem, buildBoard, isBoard } from './tarl-boards';

/**
 * AHA's TaRL activities for children at home (Plans 12 and 15; AHA's answer to Q47: "You may also add some of the
 * activities from here whichever is workable"): the activities of the TaRL Numeracy and Literacy Activity Guides, with
 * the guides' own minutes. The charts, frames and floor games are in tarl-boards.ts, the talking and writing ones in
 * own-words.ts. Each is a numbered activity ("set") like the number activities: every item keeps a prompt and an
 * answer, so checking, results, paper and a phone with an older app all still work. Keep in step with the phone
 * (lib/data/lesson_blocks.dart, lib/screens/child_tarl.dart) and the server (src/teaching/lessons.ts).
 *
 * The example questions here are made up for the portal; the teacher changes them.
 */
export const TARL_KINDS: KindInfo[] = [
  {
    key: 'chart', group: 'numeracy', minutes: [10, 15], label: 'Number Chart Reading', short: 'Number Chart', fil: 'Basahin ang Number Chart',
    hint: 'Read the number, then find it on the 1 to 100 chart.', levels: 'Number knowledge', icon: 'numbers', answer: 'number',
    instruction: 'Basahin ang numero. Hanapin at pindutin ito sa chart.',
    en: { title: 'Number Chart Reading', instruction: 'Read the number. Find it on the chart and tap it.' },
  },
  {
    key: 'clap', group: 'numeracy', minutes: [5, 5], label: 'Clap & Snap', fil: 'Palakpak at Pitik',
    hint: 'Hear the claps (10 each) and the snaps (1 each), then type the number.', levels: 'Number knowledge', icon: 'clapping-hands', answer: 'number',
    instruction: 'Ang palakpak ay 10. Ang pitik ay 1. Anong numero ito?',
    en: { title: 'Clap & Snap', instruction: 'A clap is 10. A snap is 1. What number is it?' },
  },
  {
    key: 'expand', group: 'numeracy', minutes: [10, 15], label: 'Number Expansion with Cards', short: 'Number Expansion', fil: 'Buuin ang Numero',
    hint: 'Choose the cards that make the number: 300, 20 and 8 make 328.', levels: 'Number knowledge', icon: 'puzzle', answer: 'words',
    instruction: 'Piliin ang mga card na bubuo sa numero.',
    en: { title: 'Number Expansion with Cards', instruction: 'Choose the cards that make the number.' },
  },
  {
    key: 'money', group: 'numeracy', minutes: [10, 15], label: 'Numbers with Play Money', short: 'Play Money', fil: 'Perang Laruan',
    hint: 'Put play money in the hundreds, tens and ones to make the amount.', levels: 'Number knowledge', icon: 'coin', answer: 'number',
    instruction: 'Ilagay ang perang laruan para mabuo ang halaga.',
    en: { title: 'Numbers with Play Money', instruction: 'Put in play money to make the amount.' },
  },
  {
    key: 'nine', group: 'numeracy', minutes: [10, 15], label: 'Addition/Subtraction Using Fine with Nine', short: 'Fine with Nine', fil: 'Siyam na Patpat',
    hint: 'Start with nine sticks. Take some away or add some, then tell how many.', levels: 'Addition · Subtraction', icon: 'star', answer: 'number',
    instruction: 'Pindutin ang mga patpat para tulungan kang magbilang.',
    en: { title: 'Fine with Nine', instruction: 'Tap the sticks to help you count.' },
  },
  {
    key: 'addsticks', group: 'numeracy', minutes: [10, 15], label: 'Addition/Subtraction Using Bundle & Sticks', short: 'Use Bundles & Sticks', fil: 'Bigkis at Patpat',
    hint: 'Solve with bundles of ten and loose sticks: ten sticks make a bundle, and a bundle opens into ten.', levels: 'Addition · Subtraction', icon: 'pencil', answer: 'number',
    instruction: 'Basahin ang kuwento. Gamitin ang mga patpat para masagot.',
    en: { title: 'Bundles and Sticks', instruction: 'Read the story. Use the sticks to find the answer.' },
  },
  {
    key: 'addmoney', group: 'numeracy', minutes: [10, 10], label: 'Addition/Subtraction Using Play Money', short: 'Use Play Money', fil: 'Dagdag at Bawas ng Pera',
    hint: 'Solve with ₱100, ₱10 and ₱1 play money, changing ten for one or one for ten.', levels: 'Addition · Subtraction', icon: 'coin', answer: 'number',
    instruction: 'Basahin ang kuwento. Gamitin ang perang laruan para masagot.',
    en: { title: 'Adding and Subtracting Money', instruction: 'Read the story. Use the play money to find the answer.' },
  },
  {
    key: 'oral', group: 'numeracy', minutes: [10, 15], label: 'Oral Addition/Subtraction Chart', short: 'Oral Chart', fil: 'Tsart ng Dagdag at Bawas',
    hint: 'Say each answer aloud and fill the chart, one box at a time.', levels: 'Addition · Subtraction', icon: 'notes', answer: 'number',
    instruction: 'Sabihin nang malakas ang sagot, saka ito i-type.',
    en: { title: 'Oral Addition and Subtraction Chart', instruction: 'Say the answer aloud, then type it.' },
  },
  {
    key: 'mindmap', group: 'numeracy', minutes: [10, 15], label: 'Addition/Subtraction Using Mind Map', short: 'Mind Map', fil: 'Mind Map ng Numero',
    hint: 'Find the number pair that makes the number in the middle.', levels: 'Addition · Subtraction', icon: 'sun', answer: 'number',
    instruction: 'Anong numero ang kulang para mabuo ang nasa gitna?',
    en: { title: 'Number Mind Map', instruction: 'Which number is missing to make the one in the middle?' },
  },
  {
    key: 'times', group: 'numeracy', minutes: [10, 15], label: 'Multiplication Using Sticks', short: 'Multiply with Sticks', fil: 'Mga Grupo ng Patpat',
    hint: 'Count equal groups of sticks: six groups of two is 6 × 2.', levels: 'Multiplication', icon: 'abacus', answer: 'number',
    instruction: 'Bilangin ang mga patpat sa bawat grupo. Ilan lahat?',
    en: { title: 'Multiplication Using Sticks', instruction: 'Count the sticks in each group. How many in all?' },
  },
  {
    key: 'toss', group: 'numeracy', minutes: [10, 15], label: 'Addition/Subtraction Using Toss the Ball', short: 'Toss the Ball', fil: 'Saluhin ang Bola',
    hint: 'Catch the ball, say the answer aloud in a full sentence, and tap it. A missed ball comes back at the end.', levels: 'Addition · Subtraction', icon: 'soccer-ball', answer: 'choice',
    instruction: 'Sabihin nang malakas ang sagot, saka pindutin.',
    en: { title: 'Toss the Ball', instruction: 'Say the answer aloud, then tap it.' },
  },
  {
    key: 'ladder', group: 'numeracy', minutes: [10, 15], label: 'Multiplication Using Ladder Method', short: 'Ladder Method', fil: 'Paraang Hagdan',
    hint: 'Lines cross like a ladder; count the dots where they meet: 4 × 3 = 12.', levels: 'Multiplication', icon: 'ruler', answer: 'number',
    instruction: 'Bilangin ang mga tuldok kung saan nagsasalubong ang mga guhit.',
    en: { title: 'Ladder Method', instruction: 'Count the dots where the lines meet.' },
  },
  {
    key: 'table', group: 'numeracy', minutes: [10, 15], label: 'Multiplication Charts', fil: 'Tsart ng Pagpaparami',
    hint: 'Hear a table, read it on the chart, then fill in the blank chart.', levels: 'Multiplication', icon: 'keyboard', answer: 'number',
    instruction: 'Makinig muna. Pagkatapos, ikaw naman.',
    en: { title: 'Multiplication Chart', instruction: 'Listen first. Then it is your turn.' },
  },
  {
    key: 'zeros', group: 'numeracy', minutes: [10, 15], label: 'Multiplication Using Number Pattern with Zeroes', short: 'Pattern with Zeroes', fil: 'Pattern ng mga Zero',
    hint: 'Multiply the natural numbers first, then add all the zeros: 2 × 3, 20 × 3, 200 × 3.', levels: 'Multiplication', icon: 'sparkles', answer: 'number',
    instruction: 'I-multiply muna ang mga numero, saka idagdag ang lahat ng zero.',
    en: { title: 'Number Pattern with Zeroes', instruction: 'Multiply the numbers first, then add all the zeros.' },
  },
  {
    key: 'frame', group: 'numeracy', minutes: [10, 15], label: 'Multiplication Using Place Value Frame', short: 'Place Value Frame', fil: 'Place Value Frame',
    hint: 'Multiply the ones, then the tens, in hundreds, tens and ones; then add: 25 × 4 = 100.', levels: 'Multiplication', icon: 'school', answer: 'number',
    instruction: 'Punan ang bawat hanay, saka pagsamahin.',
    en: { title: 'Place Value Frame', instruction: 'Fill in each row, then add.' },
  },
  {
    key: 'box', group: 'numeracy', minutes: [10, 15], label: 'Multiplication Using Box Method', short: 'Box Method', fil: 'Paraang Kahon',
    hint: 'Open the number into tens and ones in a box, multiply each, then add: 23 × 4 = 92.', levels: 'Multiplication', icon: 'building', answer: 'number',
    instruction: 'Punan ang kahon, saka pagsamahin.',
    en: { title: 'Box Method', instruction: 'Fill in the box, then add.' },
  },
  {
    key: 'divchart', group: 'numeracy', minutes: [10, 15], label: 'Division Using Multiplication Chart', short: 'Divide on the Chart', fil: 'Paghahati sa Tsart',
    hint: 'Find the number in the row, then go up to the answer: 20 ÷ 4 = 5.', levels: 'Division', icon: 'compass', answer: 'number',
    instruction: 'Hanapin ang numero sa hanay, saka tumingin sa itaas.',
    en: { title: 'Division on the Chart', instruction: 'Find the number in the row, then look up.' },
  },
  {
    key: 'divmoney', group: 'numeracy', minutes: [10, 15], label: 'Division Using Play Money', short: 'Divide Play Money', fil: 'Paghahati ng Pera',
    hint: 'Share play money among children, then write each step: divide, multiply, subtract, bring down.', levels: 'Division', icon: 'handshake', answer: 'number',
    instruction: 'Ipamahagi ang pera, saka isulat ang bawat hakbang.',
    en: { title: 'Sharing Play Money', instruction: 'Share the money, then write each step.' },
  },
  {
    key: 'diary', group: 'numeracy', minutes: [10, 10], label: 'Number Diary', fil: 'Diary ng Numero',
    hint: 'Turn the tens page and the ones page to show a number, then tell your favorite one.', levels: 'Number knowledge', icon: 'heart', answer: 'number',
    instruction: 'Buklatin ang mga pahina hanggang makita ang numero.',
    en: { title: 'Number Diary', instruction: 'Turn the pages until you see the number.' },
  },
  {
    key: 'jump', group: 'numeracy', minutes: [10, 15], label: 'Number Jump / Number Twister', short: 'Number Jump & Twister', fil: 'Talon sa Numero',
    hint: 'Jump on the number called, or put hands and feet on four numbers.', levels: 'Number knowledge', icon: 'dancer', answer: 'number',
    instruction: 'Pakinggan o basahin ang numero, saka pindutin.',
    en: { title: 'Number Jump', instruction: 'Hear or read the number, then tap it.' },
  },
  {
    key: 'wheel', group: 'numeracy', minutes: [10, 15], label: 'Number Wheel', fil: 'Gulong ng Numero',
    hint: 'Count the stones in the Ones, Tens and Hundreds circles, or place them to make a number.', levels: 'Number knowledge', icon: 'rock', answer: 'number',
    instruction: 'Bilangin ang mga bato sa bawat bilog.',
    en: { title: 'Number Wheel', instruction: 'Count the stones in each circle.' },
  },
  {
    key: 'expchart', group: 'numeracy', minutes: [10, 15], label: 'Expansion Chart Reading', short: 'Expansion Chart', fil: 'Expansion Chart',
    hint: 'Hear the numbers of the chart in a pattern, then read them the same way.', levels: 'Number knowledge', icon: 'books', answer: 'number',
    instruction: 'Makinig muna. Pagkatapos, basahin at pindutin.',
    en: { title: 'Expansion Chart', instruction: 'Listen first. Then read and tap.' },
  },
  {
    key: 'syllables', group: 'literacy', minutes: [15, 15], label: 'Syllable Chart Reading', short: 'Syllable Chart', fil: 'Tsart ng Pantig',
    hint: 'Read the word, then tap its syllables on the chart.', levels: 'Beginner · Letter', icon: 'blue-book', answer: 'words',
    instruction: 'Basahin ang salita. Pindutin ang mga pantig nito sa tsart.',
    en: { title: 'Syllable Chart Reading', instruction: 'Read the word. Tap its syllables on the chart.' },
  },
  {
    key: 'flip', group: 'literacy', minutes: [5, 5], label: 'Flipping of Flash Card', short: 'Flash Cards', fil: 'Hanapin ang Letra',
    hint: 'Turn over nine cards, one at a time, to find the letter.', levels: 'Beginner · Letter', icon: 'magnifier', answer: 'choice',
    instruction: 'Buksan ang mga card hanggang makita mo ang letra.',
    en: { title: 'Find the Letter', instruction: 'Turn the cards over until you find the letter.' },
  },
  {
    key: 'rhyme', group: 'literacy', minutes: [10, 10], label: 'Rhyming Words', fil: 'Magkatugmang Salita',
    hint: 'Choose the word with the same ending sound.', levels: 'Beginner · Letter', icon: 'drum', answer: 'choice',
    instruction: 'Piliin ang salitang katugma.',
    en: { title: 'Rhyming Words', instruction: 'Choose the word that rhymes.' },
  },
  {
    key: 'build', group: 'literacy', minutes: [10, 10], label: 'Word Building with Beginning & Ending Letter', short: 'Word Building', fil: 'Buuin ang Salita',
    hint: 'Type a word that starts and ends with the letters shown.', levels: 'Beginner · Letter', icon: 'crayon', answer: 'number',
    instruction: 'Mag-type ng salitang may ganitong simula at dulo.',
    en: { title: 'Word Building', instruction: 'Type a word that starts and ends like this.' },
  },
  {
    key: 'correct', group: 'literacy', minutes: [10, 10], label: 'Correct the Incorrect', fil: 'Itama ang Mali',
    hint: 'Tap the wrong word in the sentence, then choose the right one.', levels: 'Word · Paragraph', icon: 'bulb', answer: 'choice',
    instruction: 'Pindutin ang maling salita, saka piliin ang tama.',
    en: { title: 'Correct the Incorrect', instruction: 'Tap the wrong word, then choose the right one.' },
  },
  {
    key: 'basket', group: 'literacy', minutes: [15, 15], label: 'Basket Game', fil: 'Basket ng mga Letra',
    hint: 'The basket stops at the child, who takes a letter, says its name and sound, and finds a word for it.', levels: 'Beginner · Letter', icon: 'basket', answer: 'choice',
    instruction: 'Kapag tumigil sa iyo ang basket, bumunot ng letra.',
    en: { title: 'Basket Game', instruction: 'When the basket stops at you, take a letter.' },
  },
  {
    key: 'letterjump', group: 'literacy', minutes: [15, 15], label: 'Letter Jump / Letter Twister', short: 'Letter Jump & Twister', fil: 'Talon sa Letra',
    hint: 'Jump on the letter called and say its name and sound, or put hands and a leg on the next ones.', levels: 'Beginner · Letter', icon: 'ballet', answer: 'choice',
    instruction: 'Pakinggan o basahin ang letra, saka pindutin.',
    en: { title: 'Letter Jump', instruction: 'Hear or read the letter, then tap it.' },
  },
  {
    key: 'tictac', group: 'literacy', minutes: [10, 10], label: 'Tic Tac Toe', fil: 'Tic Tac Toe',
    hint: 'Two players place letters or syllables, saying the sound each time, then write a word with each.', levels: 'Beginner · Letter', icon: 'red-circle', answer: 'words',
    instruction: 'Sabihin ang tunog bago ilagay ang letra.',
    en: { title: 'Tic Tac Toe', instruction: 'Say the sound before you place the letter.' },
  },
  {
    key: 'lettermap', group: 'literacy', minutes: [10, 10], label: 'Mind Map of Letters', short: 'Letter Mind Map', fil: 'Mind Map ng Letra',
    hint: 'Write words that start with the letter in the middle.', levels: 'Beginner · Letter', icon: 'sun-face', answer: 'words',
    instruction: 'Mag-isip ng mga salitang nagsisimula sa letra.',
    en: { title: 'Letter Mind Map', instruction: 'Think of words that start with the letter.' },
  },
  {
    key: 'talk', group: 'literacy', minutes: [15, 15], label: 'Informal Talk or Storytelling', short: 'Storytelling', fil: 'Kuwentuhan',
    hint: 'Hear the teacher’s short story and question, then tell your own story at home.', levels: 'Whole class', icon: 'smile-hearts', answer: 'words',
    instruction: 'Pakinggan ang kuwento. Ikaw naman ang magkuwento!',
    en: { title: 'Story Time', instruction: 'Listen to the story. Then tell yours!' },
  },
  {
    key: 'picture', group: 'literacy', minutes: [10, 15], label: 'Picture Reading', fil: 'Basahin ang Larawan',
    hint: 'Write words for what is in the picture, then a sentence, then tell its story.', levels: 'Whole class', icon: 'framed', answer: 'words',
    instruction: 'Tingnan nang mabuti ang larawan.',
    en: { title: 'Picture Reading', instruction: 'Look closely at the picture.' },
  },
  {
    key: 'wordmap', group: 'literacy', minutes: [15, 15], label: 'Mind Map', short: 'Word Mind Map', fil: 'Mind Map',
    hint: 'Put a favorite word in the middle, add related words, then write a sentence.', levels: 'Whole class', icon: 'seedling', answer: 'words',
    instruction: 'Mag-isip ng mga salitang kaugnay ng nasa gitna.',
    en: { title: 'Mind Map', instruction: 'Think of words that go with the one in the middle.' },
  },
  {
    key: 'whatsnext', group: 'literacy', minutes: [10, 10], label: 'Story Making “What’s Next”', short: 'What’s Next', fil: 'Ano ang Susunod?',
    hint: 'Add a sentence to the teacher’s story, in turns with someone at home, then read it all.', levels: 'Word · Paragraph', icon: 'owl', answer: 'words',
    instruction: 'Dagdagan ang kuwento, isa-isang pangungusap.',
    en: { title: 'What’s Next?', instruction: 'Add to the story, one sentence at a time.' },
  },
  {
    key: 'paragraph', group: 'literacy', minutes: [10, 10], label: 'Mind Map: Creating Sentences & Paragraph', short: 'Sentences & Paragraph', fil: 'Pangungusap at Talata',
    hint: 'Read a text, name its main idea, add related words, then write sentences that become a paragraph.', levels: 'Word · Paragraph', icon: 'potted-plant', answer: 'words',
    instruction: 'Basahin ang teksto, saka gumawa ng sariling talata.',
    en: { title: 'Sentences and a Paragraph', instruction: 'Read the text, then write your own paragraph.' },
  },
];

/** The first fifteen, drawn by shared/tarl-scene.ts. */
export type SceneKind = 'chart' | 'clap' | 'expand' | 'money' | 'nine' | 'addsticks' | 'addmoney' | 'oral' | 'mindmap' | 'times' | 'syllables' | 'flip' | 'rhyme' | 'build' | 'correct';
export type TarlKind = SceneKind | BoardKind | OwnKind;

const TARL_KEYS = new Set<string>(TARL_KINDS.map((k) => k.key));

export function isTarl(kind: SetKind | undefined): kind is TarlKind {
  return TARL_KEYS.has(kind ?? '');
}

/** Questions answered on the picture itself (a chart, cards, money, a sentence, the floor box), with no pad or choices below it. */
export function answersOnPicture(kind: SetKind | undefined, it?: SetItem): boolean {
  switch (kind) {
    case 'chart':
    case 'expand':
    case 'money':
    case 'syllables':
    case 'flip':
    case 'correct':
    case 'divchart':
    case 'expchart':
    case 'jump':
    case 'letterjump':
    case 'diary':
      return true;
    case 'table':
      return it?.ask === 'read';
    case 'wheel':
      return it?.ask === 'make';
    default:
      return false;
  }
}

/** Whether the child's answer is right: the key's answer; for the diary's last question, any number of the child's own. */
export function tellsOwnNumber(kind: SetKind | undefined, it: SetItem): boolean {
  return kind === 'diary' && it.ask === 'own';
}

const int = (s: string | undefined) => (s !== undefined && /^\d+$/.test(s.trim()) ? Number(s.trim()) : NaN);
const clamp = (n: number, lo: number, hi: number) => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : lo);

// ------------------------------------------------------------------ Number Expansion with Cards

/** 328 → 300, 20, 8 (a zero has no card: 605 → 600, 5). */
export function expandParts(n: number): number[] {
  return [...String(n)].map((d, i, all) => Number(d) * 10 ** (all.length - 1 - i)).filter((v) => v > 0);
}

/** The cards on the table: the number's own, and three more made like a real mistake (a digit in the wrong place). */
export function expandCards(n: number): string[] {
  const own = expandParts(n);
  const digits = [...String(n)].map(Number).reverse();
  const tries = [
    ...digits.map((d, p) => (p ? d * 10 ** (p - 1) : d * 10)).reverse(),
    ...digits.map((d, p) => d * 10 ** (p + 1)).reverse(),
    ...digits.map((d, p) => (d < 9 ? d + 1 : 1) * 10 ** p),
  ];
  const extra: number[] = [];
  for (const v of tries) if (extra.length < 3 && v > 0 && v < 10 ** 4 && !own.includes(v) && !extra.includes(v)) extra.push(v);
  return [...own, ...extra].sort((a, b) => a - b).map(String);
}

// ------------------------------------------------------------------ Addition and subtraction

/** Fine with Nine, bundles and sticks, play money, and the oral chart: two numbers, added or taken away. */
export type SumKind = 'nine' | 'addsticks' | 'addmoney' | 'oral';

export function isSum(kind: SetKind | undefined): kind is SumKind {
  return kind === 'nine' || kind === 'addsticks' || kind === 'addmoney' || kind === 'oral';
}

/** "27 + 15", "52 − 27". */
export function sumOf(it: SetItem): string {
  return `${it.total ?? 0} ${it.op === 'take' ? '−' : '+'} ${it.take ?? 0}`;
}

/** The two numbers kept within what the picture can show, the question in words, and its answer. */
function buildSum(kind: SumKind, it: SetItem, english: boolean): SetItem {
  const away = it.op === 'take';
  // Two digits of sticks, three of play money; on the oral chart one digit is added, or taken from up to two digits.
  const most = kind === 'addmoney' ? 999 : 99;
  const total = kind === 'nine' ? 9 : kind === 'oral' ? clamp(it.total ?? 1, 0, away ? 99 : 9) : clamp(it.total ?? 1, 1, away ? most : most - 1);
  const other =
    kind === 'oral' ? clamp(it.take ?? 1, 0, away ? Math.min(9, total) : 9) : clamp(it.take ?? 1, 1, kind === 'nine' ? 9 : away ? total : most - total);
  const out: SetItem = { ...it, op: away ? 'take' : 'add', total, take: other, answer: String(away ? total - other : total + other) };
  if (kind === 'oral') out.prompt = `${sumOf(out)} = ?`;
  else if (kind === 'addmoney') {
    if (english) out.prompt = away ? `You have ₱${total}. You spend ₱${other}. How much is left?` : `You have ₱${total}. You get ₱${other} more. How much in all?`;
    else out.prompt = away ? `May ₱${total} ka. Gumastos ka ng ₱${other}. Magkano ang natira?` : `May ₱${total} ka. Nadagdagan ito ng ₱${other}. Magkano lahat?`;
  } else if (english) out.prompt = away ? `There are ${total} sticks. Take away ${other}. How many are left?` : `There are ${total} sticks. Add ${other} more. How many altogether?`;
  else out.prompt = away ? `May ${total} na patpat. Alisin ang ${other}. Ilan ang natira?` : `May ${total} na patpat. Dagdagan ng ${other}. Ilan lahat?`;
  return out;
}

/** The places of the bundles (tens, ones) and of the play money (hundreds, tens, ones). */
export function sumPlaces(kind: SetKind | undefined): number[] {
  return kind === 'addmoney' ? [100, 10, 1] : [10, 1];
}

/**
 * What lies in each place when the question opens. Adding: both numbers together (`first` of them from the first
 * number), so ten of a place can be changed for one of the next. Taking away: the first number.
 */
export function matStart(kind: SetKind | undefined, it: SetItem): { count: number; first: number }[] {
  return sumPlaces(kind).map((v) => {
    const first = Math.floor((it.total ?? 0) / v) % 10;
    return { first, count: first + (it.op === 'take' ? 0 : Math.floor((it.take ?? 0) / v) % 10) };
  });
}

/** Up to `most` of the numbers along one side of the chart, with the one being worked out among them. */
function side(all: number[], now: number, most: number): number[] {
  const list = [...new Set(all)].sort((a, b) => a - b);
  const from = Math.max(0, Math.min(list.indexOf(now) - most + 2, list.length - most));
  return list.slice(from, from + most);
}

export type ChartCell = 'done' | 'now' | 'later' | 'none';

/** The oral chart around question `at`: its rows (the first numbers) and columns (the numbers added or taken away). */
export function oralChart(items: SetItem[], at: number): { rows: number[]; cols: number[]; cells: ChartCell[][]; answers: string[][] } {
  const now = items[at];
  const same = items.map((x, i) => ({ x, i })).filter((p) => p.x.op === now.op);
  const rows = side(same.map((p) => p.x.total ?? 0), now.total ?? 0, 4);
  const cols = side(same.map((p) => p.x.take ?? 0), now.take ?? 0, 5);
  const on = (r: number, c: number) => same.filter((p) => p.x.total === r && p.x.take === c);
  const state = (r: number, c: number): ChartCell => {
    const here = on(r, c);
    if (!here.length) return 'none';
    return here.some((p) => p.i === at) ? 'now' : here.some((p) => p.i < at) ? 'done' : 'later';
  };
  return { rows, cols, cells: rows.map((r) => cols.map((c) => state(r, c))), answers: rows.map((r) => cols.map((c) => on(r, c)[0]?.x.answer ?? '')) };
}

// ------------------------------------------------------------------ Syllable Chart Reading

const VOWELS = 'aeiou';

/** A Filipino word in its syllables: "mesa" → me sa, "mangga" → mang ga, "maaga" → ma a ga. The teacher can change them. */
export function splitSyllables(word: string): string[] {
  const letters = word.toLowerCase().replace(/[^a-zñ]/g, '').match(/ng|[a-zñ]/g) ?? [];
  const isVowel = (u: string | undefined) => !!u && u.length === 1 && VOWELS.includes(u);
  const out: string[] = [];
  let cur = '';
  for (let i = 0; i < letters.length; i++) {
    cur += letters[i];
    if (!isVowel(letters[i])) continue;
    // After a vowel: how many consonants come before the next vowel decides where the syllable ends.
    let next = i + 1;
    while (next < letters.length && !isVowel(letters[next])) next++;
    if (next >= letters.length) {
      cur += letters.slice(i + 1).join('');
      i = letters.length;
    } else if (next - i - 1 >= 2) {
      cur += letters[i + 1];
      i++;
    }
    out.push(cur);
    cur = '';
  }
  if (cur) out.push(cur);
  return out;
}

/** Rows added to a short chart, so it still reads like one. */
const FILL_ROWS = ['b', 'k', 't', 'm', 's', 'l', 'n'];
export const CHART_ROWS = 8;

/**
 * The syllable chart a word is found on: for each of its syllables the row it belongs to ("me" → ma me mi mo mu, "pis"
 * → pas pes pis pos pus), and a few more rows, in alphabetical order. Five syllables a row.
 */
export function syllableChart(syllables: string[]): string[] {
  const rows = new Map<string, string[]>();
  const odd: string[] = [];
  for (const raw of syllables) {
    const s = raw.toLowerCase();
    const m = /^([^aeiou]*)([aeiou])([^aeiou]*)$/.exec(s);
    if (m) rows.set(`${m[3] ? '1' : '0'}${m[1]}|${m[3]}`, [...VOWELS].map((v) => m[1] + v + m[3]));
    else if (s && !odd.includes(s)) odd.push(s);
  }
  for (const c of FILL_ROWS) if (rows.size + Math.ceil(odd.length / 5) < 3 && !rows.has(`0${c}|`)) rows.set(`0${c}|`, [...VOWELS].map((v) => c + v));
  const out = [...rows.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).flatMap(([, row]) => row);
  // A syllable with two vowels ("ea") has no row of its own: such ones share a last row, filled up to five.
  if (odd.length) {
    const spare = FILL_ROWS.flatMap((c) => [...VOWELS].map((v) => c + v)).filter((x) => !out.includes(x) && !odd.includes(x));
    out.push(...odd, ...spare.slice(0, (5 - (odd.length % 5)) % 5));
  }
  return out.slice(0, CHART_ROWS * 5);
}

/** "me-sa, la pis" typed by the teacher, as the key keeps it: "me sa la pis". */
export function cleanSyllables(text: string): string {
  return text
    .toLowerCase()
    .split(/[^a-zñ]+/)
    .filter(Boolean)
    .join(' ');
}

// ------------------------------------------------------------------ Flipping of Flash Card

const FLASH_FILL = ['A', 'B', 'K', 'E', 'M', 'S', 'O', 'T', 'L', 'I', 'N', 'P'];

/** One letter of the alphabet (or NG), as a capital; '' for anything else. */
export function cleanLetter(text: string): string {
  const t = text.trim().toUpperCase();
  return /^([A-ZÑ]|NG)$/.test(t) ? t : '';
}

/** A letter as it is on the flash card: "B b", "Ng ng". */
export function flashLetter(letter: string): string {
  return letter.length > 1 ? `${letter[0]}${letter.slice(1).toLowerCase()} ${letter.toLowerCase()}` : `${letter} ${letter.toLowerCase()}`;
}

/**
 * The same nine cards in the same places for every question, as in the guide: finding one letter helps the child
 * remember where the others are. (More than nine letters asked: the questions after them get nine cards of their own.)
 */
export function sameCards(items: SetItem[]): SetItem[] {
  const groups: { letters: string[]; at: number[] }[] = [];
  items.forEach((it, i) => {
    const last = groups[groups.length - 1];
    if (last && (!it.answer || last.letters.includes(it.answer) || last.letters.length < 9)) {
      last.at.push(i);
      if (it.answer && !last.letters.includes(it.answer)) last.letters.push(it.answer);
    } else groups.push({ letters: it.answer ? [it.answer] : [], at: [i] });
  });
  const out = [...items];
  for (const g of groups) {
    const letters = [...g.letters];
    for (const l of FLASH_FILL) if (letters.length < 9 && !letters.includes(l)) letters.push(l);
    const cards = letters
      .map((l, i) => ({ l, k: (l.charCodeAt(0) * 11 + i * 7) % 29, i }))
      .sort((a, b) => a.k - b.k || a.i - b.i)
      .map((x) => x.l);
    for (const i of g.at) {
      const it = out[i];
      // Three letters to choose from, for a phone whose app does not have the cards yet.
      const others = [cards[(i * 2) % 9], cards[(i * 2 + 4) % 9], cards[(i * 2 + 7) % 9]].filter((l) => l !== it.answer).slice(0, 2);
      out[i] = it.answer ? { ...it, cards, choices: placed(it.n, it.answer, others) } : { ...it, cards };
    }
  }
  return out;
}

// ------------------------------------------------------------------ Rhyming Words, Correct the Incorrect: the choices

/** The three choices with the right one in a place that changes from question to question. */
export function placed(n: number, answer: string, others: string[]): string[] {
  const out = [others[0] ?? '', others[1] ?? ''];
  out.splice(n % 3, 0, answer);
  return out;
}

/** The two wrong choices of a question, wherever they stand. */
export function othersOf(it: SetItem): [string, string] {
  const all = it.choices ?? [];
  const own = all[it.n % 3] === it.answer || !all.includes(it.answer) ? it.n % 3 : all.indexOf(it.answer);
  const rest = [0, 1, 2].filter((i) => i !== own).map((i) => all[i] ?? '');
  return [rest[0], rest[1]];
}

/** The ending two rhyming words share ("bata", "mata" → "ata"); '' when it is under two letters. */
export function sharedEnding(a: string, b: string): string {
  const x = a.trim().toLowerCase();
  const y = b.trim().toLowerCase();
  let k = 0;
  while (k < Math.min(x.length, y.length) && x[x.length - 1 - k] === y[y.length - 1 - k]) k++;
  return k >= 2 ? a.trim().slice(a.trim().length - k) : '';
}

// ------------------------------------------------------------------ Word Building: the first and last letters

export const BUILD_GAP = '____';

export function buildEnds(prompt: string): { first: string; last: string } {
  const [first = '', last = ''] = prompt.split(BUILD_GAP);
  return { first, last };
}

/** Whether a word starts and ends with the letters shown (those letters alone are not a word). */
export function fitsEnds(word: string, first: string, last: string): boolean {
  const w = word.trim().toLowerCase();
  const a = first.trim().toLowerCase();
  const b = last.trim().toLowerCase();
  return w.length > a.length + b.length - 1 && w !== a && w !== b && w.startsWith(a) && w.endsWith(b);
}

// ------------------------------------------------------------------ Correct the Incorrect: the sentence

const bare = (w: string) => w.toLowerCase().replace(/[^a-zñ0-9'-]/g, '');

/** The places of the wrong word (or phrase) among the sentence's words; empty when the sentence does not have it. */
export function wrongWords(sentence: string, wrong: string | undefined): number[] {
  const words = sentence.split(/\s+/).filter(Boolean).map(bare);
  const look = (wrong ?? '').split(/\s+/).map(bare).filter(Boolean);
  if (!look.length) return [];
  for (let i = 0; i + look.length <= words.length; i++) {
    if (look.every((w, k) => words[i + k] === w)) return look.map((_, k) => i + k);
  }
  return [];
}

/** The sentence put right: the right word where the wrong one was, with its capital letter and full stop kept. */
export function corrected(sentence: string, wrong: string | undefined, right: string): string {
  const words = sentence.split(/\s+/).filter(Boolean);
  const at = wrongWords(sentence, wrong);
  if (!at.length || !right.trim()) return sentence;
  const tail = /[^\p{L}\p{N}'-]+$/u.exec(words[at[at.length - 1]])?.[0] ?? '';
  const r = right.trim();
  const word = /^\p{Lu}/u.test(words[at[0]]) ? r[0].toUpperCase() + r.slice(1) : r;
  words.splice(at[0], at.length, word + tail);
  return words.join(' ');
}

// ------------------------------------------------------------------ making the items

/** "3 palakpak at 4 pitik" / "3 claps and 4 snaps": the question in words, for paper and for an older app. */
export function clapWords(n: number, english = false): string {
  const part = (k: number, fil: string, one: string, many: string) => (k ? `${k} ${english ? (k === 1 ? one : many) : fil}` : '');
  return [part(Math.floor(n / 10), 'palakpak', 'clap', 'claps'), part(n % 10, 'pitik', 'snap', 'snaps')].filter(Boolean).join(english ? ' and ' : ' at ');
}

/** How many sticks are in each group of a multiplication question. */
export function eachOf(it: SetItem): number {
  return Math.round((it.total ?? 0) / Math.max(1, it.groups ?? 1));
}

/**
 * An item made whole from what the teacher typed: the words the child sees, the answer, and the cards. Words the
 * teacher writes themself (a rhyme, a sentence, a word's syllables) are kept as they are.
 */
export function buildTarl(kind: TarlKind, it: SetItem, english = false): SetItem {
  switch (kind) {
    case 'chart': {
      const n = clamp(int(it.answer), 1, 100);
      return { ...it, answer: String(n), prompt: english ? englishWords(n) : `${filipinoWords(n)}\n${englishWords(n)}` };
    }
    case 'clap': {
      const n = clamp(int(it.answer), 1, 99);
      return { ...it, answer: String(n), prompt: clapWords(n, english) };
    }
    case 'expand': {
      const n = clamp(int(it.prompt), 11, 9999);
      return { ...it, prompt: String(n), answer: expandParts(n).join(' '), cards: expandCards(n) };
    }
    case 'money': {
      const n = clamp(int(it.answer), 1, 999);
      return { ...it, answer: String(n), prompt: `₱${n}` };
    }
    case 'nine':
    case 'addsticks':
    case 'addmoney':
    case 'oral':
      return buildSum(kind, it, english);
    case 'mindmap': {
      // For the tables (AHA's Multiplication Charts, step 7) the pairs are multiplied: 6 × 2, 3 × 4.
      if (it.op === 'times') {
        const take = clamp(it.take ?? 2, 1, 10);
        const other = clamp((it.total ?? take * 2) / take, 1, 10);
        return { ...it, total: take * other, take, answer: String(other), prompt: `${take} × __ = ${take * other}` };
      }
      const { op: _op, ...rest } = it;
      void _op;
      const total = clamp(it.total ?? 10, 2, 20);
      const take = clamp(it.take ?? 1, 0, total);
      return { ...rest, total, take, answer: String(total - take), prompt: `${take} + __ = ${total}` };
    }
    case 'times': {
      const groups = clamp(it.groups ?? 2, 1, 10);
      const each = clamp((it.total ?? groups * 2) / groups, 1, 10);
      return { ...it, groups, total: groups * each, answer: String(groups * each), prompt: `${groups} × ${each} = ?` };
    }
    case 'syllables': {
      const answer = cleanSyllables(it.answer);
      return { ...it, answer, cards: answer ? syllableChart(answer.split(' ')) : [] };
    }
    case 'flip': {
      const letter = cleanLetter(it.answer);
      return { ...it, answer: letter, prompt: letter ? flashLetter(letter) : '' };
    }
    default:
      return isBoard(kind) ? buildBoard(kind, it, english) : isOwn(kind) ? buildOwn(kind, it, english) : { ...it };
  }
}

/** How an answer is written on the sheet and in the checked paper: "300 + 20 + 8", "me-sa", "5, 2, 9, 4". */
export function shownAnswer(kind: SetKind | undefined, answer: string): string {
  const parts = answer.trim().split(/\s+/);
  const list = kind === 'table' || kind === 'expchart' || kind === 'jump' || kind === 'letterjump';
  return kind === 'expand' ? parts.join(' + ') : kind === 'syllables' ? parts.join('-') : list ? parts.join(', ') : answer;
}

/**
 * What still makes a question impossible or meaningless for the child, in the teacher's words ('' when nothing does).
 * An empty question or answer is already told by the lesson's checks (core/lesson-checks.ts).
 */
export function tarlProblem(kind: SetKind | undefined, it: SetItem): string {
  if (isOwn(kind)) return ownProblem(kind, it);
  if (kind === 'basket' || kind === 'wheel') return boardProblem(kind, it, othersOf(it));
  if (!it.prompt.trim() || !it.answer.trim()) return '';
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  switch (kind) {
    case 'syllables':
      return it.answer.replace(/ /g, '') !== it.prompt.toLowerCase().replace(/[^a-zñ]/g, '')
        ? `The syllables do not make the word “${it.prompt.trim()}”`
        : '';
    case 'rhyme':
    case 'correct': {
      if (kind === 'correct' && !wrongWords(it.prompt, it.wrong).length) {
        return it.wrong?.trim() ? `“${it.wrong.trim()}” is not in the sentence` : 'Write which word is wrong';
      }
      const others = othersOf(it);
      if (others.some((o) => !o.trim())) return 'Write two other words to choose from';
      if (others.some((o) => same(o, it.answer)) || same(others[0], others[1])) return 'The three words must be different';
      return '';
    }
    case 'build': {
      const { first, last } = buildEnds(it.prompt);
      const a = first.trim();
      const b = last.trim();
      if (!a && !b) return 'Write the first or the last letter';
      const bad = [it.answer, ...(it.accept ?? [])].find((w) => w.trim() && !fitsEnds(w, a, b));
      return bad ? `“${bad.trim()}” does not ${[a && `start with “${a}”`, b && `end with “${b}”`].filter(Boolean).join(' and ')}` : '';
    }
    default:
      return '';
  }
}

// ------------------------------------------------------------------ the first questions

type Start = Partial<SetItem> & { others?: [string, string] };

const STARTERS: Record<TarlKind, Start[]> = {
  chart: [{ answer: '7' }, { answer: '15' }, { answer: '34' }],
  clap: [{ answer: '12' }, { answer: '23' }, { answer: '31' }],
  expand: [{ prompt: '47' }, { prompt: '328' }, { prompt: '605' }],
  money: [{ answer: '35' }, { answer: '142' }, { answer: '306' }],
  nine: [{ op: 'take', take: 4 }, { op: 'add', take: 3 }, { op: 'take', take: 7 }],
  addsticks: [{ op: 'add', total: 23, take: 14 }, { op: 'add', total: 27, take: 15 }, { op: 'take', total: 42, take: 17 }],
  addmoney: [{ op: 'add', total: 124, take: 215 }, { op: 'add', total: 245, take: 138 }, { op: 'take', total: 352, take: 127 }],
  oral: [3, 6].flatMap((total) => [2, 4, 5].map((take) => ({ op: 'add' as const, total, take }))),
  mindmap: [{ total: 10, take: 6 }, { total: 10, take: 3 }, { total: 10, take: 8 }],
  times: [{ groups: 2, total: 6 }, { groups: 3, total: 12 }, { groups: 5, total: 10 }],
  table: [{ ask: 'read', total: 2 }, { total: 2, take: 4 }, { total: 2, take: 7 }, { total: 2, take: 9 }],
  zeros: [{ total: 2, take: 3 }, { total: 20, take: 3 }, { total: 200, take: 3 }, { total: 2000, take: 3 }, { total: 2, take: 30 }],
  frame: [{ total: 25, take: 4 }, { total: 12, take: 3 }, { total: 34, take: 2 }],
  box: [{ total: 23, take: 4 }, { total: 14, take: 5 }, { total: 32, take: 3 }],
  ladder: [{ total: 4, take: 3 }, { total: 2, take: 5 }, { total: 6, take: 3 }],
  divchart: [{ total: 20, groups: 4 }, { total: 18, groups: 3 }, { total: 35, groups: 5 }],
  divmoney: [{ total: 35, groups: 4 }, { total: 48, groups: 4 }, { total: 75, groups: 6 }],
  jump: [{ answer: '7' }, { answer: '4' }, { ask: 'twister', answer: '5 2 9 4' }],
  wheel: [{ answer: '34' }, { answer: '225' }, { ask: 'make', answer: '203' }],
  expchart: [{ ask: 'right', groups: 2, total: 1, take: 4 }, { ask: 'down', groups: 3, total: 1, take: 3 }, { ask: 'zigzag', groups: 3, total: 4, take: 6 }],
  diary: [{ answer: '24' }, { answer: '68' }, { ask: 'own', answer: '15' }],
  toss: [{ op: 'add', total: 6, take: 5 }, { op: 'add', total: 4, take: 3 }, { op: 'take', total: 12, take: 4 }, { op: 'take', total: 15, take: 7 }],
  syllables: [{ prompt: 'mesa' }, { prompt: 'bola' }, { prompt: 'lapis' }],
  flip: [{ answer: 'B' }, { answer: 'M' }, { answer: 'S' }],
  rhyme: [
    { prompt: 'bata', answer: 'mata', others: ['bola', 'lapis'] },
    { prompt: 'baso', answer: 'aso', others: ['mesa', 'ilaw'] },
    { prompt: 'ilaw', answer: 'araw', others: ['puno', 'isda'] },
  ],
  build: [
    { prompt: `b${BUILD_GAP}a`, answer: 'bata', accept: ['bola', 'baka', 'basa'] },
    { prompt: `p${BUILD_GAP}o`, answer: 'puso', accept: ['paso', 'piso', 'pito', 'puno'] },
  ],
  correct: [
    { prompt: 'Ang isda ay lumilipad.', wrong: 'lumilipad', answer: 'lumalangoy', others: ['tumatahol', 'nagbabasa'] },
    { prompt: 'Malamig ang apoy.', wrong: 'Malamig', answer: 'Mainit', others: ['Matamis', 'Basa'] },
    { prompt: 'Ang araw ay lumalabas sa gabi.', wrong: 'gabi', answer: 'umaga', others: ['ilog', 'kahon'] },
  ],
  letterjump: [{ answer: 'M' }, { answer: 'S' }, { ask: 'twister', answer: 'B A T O' }],
  basket: [
    { cards: ['P'], answer: 'pusa', others: ['mata', 'bola'] },
    { cards: ['M'], answer: 'mangga', others: ['aso', 'lapis'] },
    { cards: ['S'], answer: 'susi', others: ['bato', 'ilaw'] },
  ],
  tictac: [{ cards: ['A', 'M'] }],
  lettermap: [{ cards: ['B'], count: 3 }],
  talk: [{ prompt: 'Ano ang masayang ginawa ninyo ng pamilya mo?', text: 'Noong Sabado, nagluto kami ni Lola ng ginataan. Ang saya namin habang naghahalo!', hint: 'Masaya ako dahil …' }],
  picture: [{ count: 3, groups: 1 }],
  wordmap: [{ cards: ['ulan', 'araw', 'bulaklak'], count: 4, groups: 1 }],
  whatsnext: [{ text: 'Isang umaga, naglakad si Lita papunta sa ilog.', count: 4 }],
  paragraph: [{ text: 'Buhay ang mga halaman. Kailangan nila ang araw at tubig para lumaki. Umiinom ng tubig ang mga ugat, at nasa mga dahon ang pagkain nila.', answer: 'halaman', accept: ['mga halaman'], count: 5, groups: 3 }],
};

const ENGLISH_STARTERS: Partial<Record<TarlKind, Start[]>> = {
  basket: [
    { cards: ['P'], answer: 'pencil', others: ['milk', 'bag'] },
    { cards: ['M'], answer: 'moon', others: ['dog', 'leaf'] },
    { cards: ['S'], answer: 'sun', others: ['ball', 'tree'] },
  ],
  talk: [{ prompt: 'What happy thing did you do with your family?', text: 'On Saturday, my grandmother and I cooked together. We laughed while we stirred the pot!', hint: 'I am happy because …' }],
  picture: [{ count: 3, groups: 1 }],
  wordmap: [{ cards: ['rain', 'sun', 'flower'], count: 4, groups: 1 }],
  whatsnext: [{ text: 'One morning, Lita walked to the river.', count: 4 }],
  paragraph: [{ text: 'Plants are alive. They need sun and water to grow. The roots drink the water, and the leaves make the food.', answer: 'plants', accept: ['plant'], count: 5, groups: 3 }],
  syllables: [{ prompt: 'robot' }, { prompt: 'banana' }, { prompt: 'paper', answer: 'pa per' }],
  rhyme: [
    { prompt: 'cat', answer: 'hat', others: ['dog', 'sun'] },
    { prompt: 'ball', answer: 'wall', others: ['book', 'tree'] },
    { prompt: 'ring', answer: 'king', others: ['milk', 'bus'] },
  ],
  build: [
    { prompt: `c${BUILD_GAP}t`, answer: 'cat', accept: ['cut', 'coat', 'cot'] },
    { prompt: `b${BUILD_GAP}d`, answer: 'bed', accept: ['bad', 'bird', 'bread'] },
  ],
  correct: [
    { prompt: 'The fish can fly.', wrong: 'fly', answer: 'swim', others: ['bark', 'read'] },
    { prompt: 'Fire is cold.', wrong: 'cold', answer: 'hot', others: ['sweet', 'wet'] },
    { prompt: 'A cow has two legs.', wrong: 'two', answer: 'four', others: ['ten', 'no'] },
  ],
};

/** The first questions of a new TaRL activity, ready to change. */
export function tarlStarters(kind: TarlKind, english = false): SetItem[] {
  const list = (english && ENGLISH_STARTERS[kind]) || STARTERS[kind];
  const items = list.map(({ others, ...s }, i) => {
    const it: SetItem = { prompt: '', answer: '', ...s, n: i + 1 };
    if (kind === 'syllables' && !it.answer) it.answer = splitSyllables(it.prompt).join(' ');
    if (others) it.choices = placed(it.n, it.answer, others);
    return buildTarl(kind, it, english);
  });
  return kind === 'flip' ? sameCards(items) : items;
}

/** What an activity's questions share, put right after one of them changed: the nine flash cards. */
export function finishItems(set: SetBlock): SetItem[] {
  return set.kind === 'flip' ? sameCards(set.items) : set.items;
}

/** The next question of a TaRL activity: numbers start like the one before it, words start empty. */
export function nextTarl(kind: TarlKind, last: SetItem | undefined, n: number, english = false): SetItem {
  const empty: SetItem = { n, prompt: '', answer: '' };
  switch (kind) {
    case 'flip': {
      const cards = last?.cards ?? [];
      return buildTarl('flip', { ...empty, answer: cards[(cards.indexOf(last?.answer ?? '') + 1) % Math.max(1, cards.length)] ?? 'A' }, english);
    }
    case 'syllables':
    case 'rhyme':
    case 'correct':
      return empty;
    case 'build':
      return { ...empty, prompt: BUILD_GAP };
    case 'expand':
      return buildTarl(kind, { ...empty, prompt: last?.prompt ?? '' }, english);
    case 'table':
      return buildTarl(kind, { ...empty, total: last?.total ?? 2, take: ((last?.take ?? 0) % 10) + 1 }, english);
    case 'zeros': {
      const more = (last?.total ?? 2) * 10;
      return buildTarl(kind, { ...empty, total: more > 9999 ? 2 : more, take: last?.take ?? 3 }, english);
    }
    case 'basket':
    case 'tictac':
    case 'lettermap':
    case 'talk':
      return { ...empty, cards: [], ...(kind === 'lettermap' ? { count: last?.count ?? 3 } : {}) };
    case 'picture':
    case 'wordmap':
    case 'whatsnext':
    case 'paragraph':
      return buildTarl(kind, { ...empty, count: last?.count, groups: last?.groups }, english);
    default: {
      const it: SetItem = { ...empty, answer: last?.answer ?? '' };
      if (last?.op) it.op = last.op;
      if (last?.ask) it.ask = last.ask;
      for (const f of ['total', 'take', 'groups'] as const) if (last?.[f] !== undefined) it[f] = last[f];
      return buildTarl(kind, it, english);
    }
  }
}

// ------------------------------------------------------------------ the guides' minutes

/** "10–15 min", "5 min". */
export function minutesLabel(m: readonly [number, number]): string {
  return m[0] === m[1] ? `${m[0]} min` : `${m[0]}–${m[1]} min`;
}
