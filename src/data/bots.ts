import type { MoveTier } from '../types/chess';

export type BotEvent =
  | 'greeting'
  | 'playerBrilliant'
  | 'playerGreat'
  | 'playerBest'
  | 'playerBlunder'
  | 'playerMistake'
  | 'playerMiss'
  | 'playerCapture'
  | 'playerCaptureQueen'
  | 'playerCheck'
  | 'playerCastle'
  | 'botCapture'
  | 'botCaptureQueen'
  | 'botCheck'
  | 'botCastle'
  | 'botMove'
  | 'botWin'
  | 'playerWin'
  | 'draw';

export interface ChessBot {
  id: string;
  name: string;
  elo: number;
  levelLabel: string;
  styleTag: string;
  bio: string;
  avatar: string;
  accentColor: string;
  /** Engine tuning parameters */
  strength: {
    depth: number;
    multiPv: number;
    skillLevel?: number; // 0..20 for weaker human-like bots
    uciElo?: number; // 1320..3190 for UCI_LimitStrength bots
    /** Probability weights for picking PV line 1, 2, 3, ... */
    pvWeights: number[];
    /** Extra chance (0..1) on low-Elo bots to pick a random legal non-suicidal/goofy move */
    randomMoveChance: number;
    thinkDelayMs: [number, number]; // [min, max]
  };
  commentary: Record<BotEvent, string[]>;
}

export const CHESS_BOTS: ChessBot[] = [
  {
    id: 'toby',
    name: 'Toby',
    elo: 400,
    levelLabel: 'Beginner',
    styleTag: 'Cheerful newcomer',
    bio: 'Still figuring out how the horsey moves. Loves cheering for both sides.',
    avatar: '/src/assets/images/bot_toby_portrait_1797985017065.jpg',
    accentColor: '#6E8C65',
    strength: {
      depth: 2,
      multiPv: 5,
      skillLevel: 0,
      pvWeights: [0.22, 0.24, 0.22, 0.18, 0.14],
      randomMoveChance: 0.24,
      thinkDelayMs: [450, 750],
    },
    commentary: {
      greeting: [
        'Hi! I remembered where the king goes today. Good luck!',
        'Let’s have a fun game — promise I won’t peek at the rulebook.',
      ],
      playerBrilliant: [
        'Whoa!! I don’t even know how that works, but it looked awesome!',
        'Hold on, that move deserves a standing ovation!',
      ],
      playerGreat: [
        'Oooh, nice move! You definitely know what you’re doing.',
        'That looked super clever!',
      ],
      playerBest: [
        'Ooh, solid! I was hoping you wouldn’t notice that.',
        'Very nice! You’re making this tricky for me.',
      ],
      playerBlunder: [
        'Wait... did you mean to leave that there? Because I might take it!',
        'Oh! I think we both just gasped a little.',
      ],
      playerMistake: [
        'Hmm, I think I might have a sneaky move now!',
        'Ooh, thanks! Let me see if I can spot what to do.',
      ],
      playerMiss: [
        'Phew! I thought I was in big trouble there!',
        'Wait, did I just survive that?',
      ],
      playerCapture: [
        'Aww, I liked that piece!',
        'Hey, fair trade! Maybe. Probably not.',
      ],
      playerCaptureQueen: [
        'MY QUEEN! Okay, deep breaths... pawns are cool too, right?',
        'Oof, there goes my best piece!',
      ],
      playerCheck: [
        'Eep! My king says hello and also wants to run away.',
        'Check! Let me find a safe square.',
      ],
      playerCastle: [
        'Fancy king move! I keep forgetting how to do that.',
        'Safe and cozy! Good idea.',
      ],
      botCapture: [
        'Ooh, snack time! Hope that wasn’t a trap.',
        'Got one! Wait... is something attacking my piece now?',
      ],
      botCaptureQueen: [
        'WAIT I GOT THE QUEEN?! I’m framing this game!',
        'No way! Did I really just win a queen?',
      ],
      botCheck: [
        'Check! Did I do that right?',
        'Aha! Take a look at your king!',
      ],
      botCastle: [
        'Did it! Two pieces in one turn!',
        'Tucking my king in for a nap.',
      ],
      botMove: [
        'Okay, I’m feeling good about this one... mostly.',
        'Moving forward! Probably.',
        'Hmm, this square looks friendly.',
      ],
      botWin: [
        'Wait, I WON?! Good game! Wanna play again?',
        'That was so fun! Let’s definitely rematch!',
      ],
      playerWin: [
        'GG! You played great — I learned a lot!',
        'Nicely done! Next time I’ll protect my queen better.',
      ],
      draw: [
        'A tie! High five!',
        'Nobody loses today — that’s the best outcome!',
      ],
    },
  },
  {
    id: 'elena',
    name: 'Elena',
    elo: 850,
    levelLabel: 'Novice',
    styleTag: 'Club learner',
    bio: 'Encouraging club player who loves clean opening development and friendly banter.',
    avatar: '/src/assets/images/bot_elena_portrait_1797985017428.jpg',
    accentColor: '#B47B2B',
    strength: {
      depth: 4,
      multiPv: 4,
      skillLevel: 2,
      pvWeights: [0.42, 0.28, 0.18, 0.12],
      randomMoveChance: 0.08,
      thinkDelayMs: [500, 820],
    },
    commentary: {
      greeting: [
        'Ready for a friendly match? Let’s play some clean chess!',
        'Knights before bishops, control the center — let’s go!',
      ],
      playerBrilliant: [
        'Brilliant move! I’m genuinely taking notes on that one.',
        'Wow, what a creative sacrifice!',
      ],
      playerGreat: [
        'Sharp find! You didn’t give me an inch there.',
        'Great move — that really puts pressure on me.',
      ],
      playerBest: [
        'Nice! Right in the center of things.',
        'Textbook play — I respect it.',
      ],
      playerBlunder: [
        'Uh oh, I think something just slipped past you!',
        'Wait a second — let me double-check if that’s free.',
      ],
      playerMistake: [
        'That gives me a little breathing room!',
        'Hmm, maybe there’s a stronger way there.',
      ],
      playerMiss: [
        'Lucky break for me! You had a dangerous idea there.',
        'Phew, my king appreciates the mercy!',
      ],
      playerCapture: [
        'Good capture — now let me keep my position together.',
        'Nice trade! Things are opening up.',
      ],
      playerCaptureQueen: [
        'Oh no, my queen! Time to fight with pure determination.',
        'Ouch! That’s going to be a tough climb back.',
      ],
      playerCheck: [
        'Check! Let’s see how I can tuck away safely.',
        'Good check — keeps me on my toes.',
      ],
      playerCastle: [
        'Smart! Getting the king safe early always pays off.',
        'Nice castling — now the real middlegame begins.',
      ],
      botCapture: [
        'I’ll happily take that one!',
        'Just grabbing a little material while I can.',
      ],
      botCaptureQueen: [
        'I spotted your queen! Always watch for loose pieces.',
        'Whoa, grabbing the queen makes my whole day!',
      ],
      botCheck: [
        'Check! Let’s keep the momentum going.',
        'A little check to keep you guessing.',
      ],
      botCastle: [
        'Safety first! Now let’s connect the rooks.',
        'King is tucked away.',
      ],
      botMove: [
        'Trying to keep my pieces active.',
        'Building up a plan piece by piece.',
        'Let’s see how you answer this!',
      ],
      botWin: [
        'Good game! You had some really nice moments out there.',
        'Well played! Want to run it back with colors swapped?',
      ],
      playerWin: [
        'Congrats! You outplayed me cleanly.',
        'Awesome finish — you earned that win!',
      ],
      draw: [
        'Good battle! A fair draw for both of us.',
        'Well fought — evenly matched to the end!',
      ],
    },
  },
  {
    id: 'devon',
    name: 'Devon',
    elo: 1250,
    levelLabel: 'Club',
    styleTag: 'Street tactician',
    bio: 'Fast-talking park regular who lives for knight forks and back-rank traps.',
    avatar: '/src/assets/images/bot_devon_portrait_1797985017377.jpg',
    accentColor: '#3E5A7A',
    strength: {
      depth: 6,
      multiPv: 3,
      skillLevel: 5,
      pvWeights: [0.62, 0.25, 0.13],
      randomMoveChance: 0,
      thinkDelayMs: [520, 880],
    },
    commentary: {
      greeting: [
        'Hope you brought your tactics today. Watch those forks!',
        'Park rules: touch move and no complaining about skewers. Let’s play.',
      ],
      playerBrilliant: [
        'Yo, THAT was cold! Respect where it’s due.',
        'Okay, you didn’t have to do me like that — brilliant!',
      ],
      playerGreat: [
        'Locked in, huh? Only move on the board and you found it.',
        'Clean tactic. My clock would be sweating right now.',
      ],
      playerBest: [
        'Solid. You’re not falling for the easy tricks.',
        'Respect — strong move.',
      ],
      playerBlunder: [
        'Whoa, hold up — you just dropped something big!',
        'Oh, you gotta keep your guard up on this board!',
      ],
      playerMistake: [
        'Ooh, I see an angle now. Let’s test it.',
        'Careful — loose pieces get punished out here.',
      ],
      playerMiss: [
        'Man, you let me off the hook right there!',
        'Whew! Thought I was cooked for a second.',
      ],
      playerCapture: [
        'Alright, fair shot. Let’s see what’s next.',
        'You win some, you trade some.',
      ],
      playerCaptureQueen: [
        'Dang! Right off the board! Nice spot.',
        'Lost the lady — guess I’m playing scrappy now.',
      ],
      playerCheck: [
        'Alright, check received. Give me a sec.',
        'Nice check. No panic.',
      ],
      playerCastle: [
        'Smart move getting off the center file.',
        'Now let’s see if that king stays safe.',
      ],
      botCapture: [
        'Snatched! Keep your pieces defended.',
        'Appreciate the gift!',
      ],
      botCaptureQueen: [
        'BOOM! Got the queen!',
        'Can’t leave the queen hanging in the park!',
      ],
      botCheck: [
        'Check! Feel the heat yet?',
        'Right at the king. Your move.',
      ],
      botCastle: [
        'Tucked away and ready to counterattack.',
        'Castle up, then throw punches.',
      ],
      botMove: [
        'Watch closely — there’s a trap brewing.',
        'Setting up the next trick.',
        'Putting a little pressure on your side.',
      ],
      botWin: [
        'GG! Run it back anytime — I’m always at the table.',
        'Gotcha! Watch those tactics next game.',
      ],
      playerWin: [
        'You got me fair and square. Great game!',
        'Clean W. You definitely know your patterns.',
      ],
      draw: [
        'Standoff! Neither of us blinked.',
        'Good game — shake hands and rematch?',
      ],
    },
  },
  {
    id: 'priya',
    name: 'Priya',
    elo: 1650,
    levelLabel: 'Intermediate',
    styleTag: 'Positional planner',
    bio: 'Calm, methodical player who slowly improves every piece until the position cracks.',
    avatar: '/src/assets/images/bot_priya_portrait_1797985018159.jpg',
    accentColor: '#0F6B50',
    strength: {
      depth: 9,
      multiPv: 2,
      uciElo: 1650,
      pvWeights: [0.82, 0.18],
      randomMoveChance: 0,
      thinkDelayMs: [550, 920],
    },
    commentary: {
      greeting: [
        'Small positional advantages compound over time. Shall we begin?',
        'Play calmly and look for each piece’s best square. Good luck.',
      ],
      playerBrilliant: [
        'Remarkable idea. That cuts straight through the tension.',
        'Truly brilliant — I did not anticipate that sacrifice.',
      ],
      playerGreat: [
        'Exact calculation. That was the critical move.',
        'Well found — you preserved the initiative.',
      ],
      playerBest: [
        'Very harmonious play.',
        'A principled, accurate choice.',
      ],
      playerBlunder: [
        'Ah — that concedes a decisive weakness.',
        'Careful. That move disrupts your coordination.',
      ],
      playerMistake: [
        'A slight slip, enough to invite counterplay.',
        'That leaves a key square under my control.',
      ],
      playerMiss: [
        'You had a stronger continuation there, I think.',
        'A fortunate escape for my position.',
      ],
      playerCapture: [
        'The pawn structure just got very interesting.',
        'Simplifying on your terms — fair enough.',
      ],
      playerCaptureQueen: [
        'A sharp blow to lose the queen. Credit to your vision.',
        'Well spotted. I will have to resist stubbornly.',
      ],
      playerCheck: [
        'Check. Let me regroup thoughtfully.',
        'A forcing move — nicely timed.',
      ],
      playerCastle: [
        'Good discipline. Connecting the rooks matters.',
        'Now both wings are clear to fight.',
      ],
      botCapture: [
        'Taking the concession calmly.',
        'A small gain that improves my structure.',
      ],
      botCaptureQueen: [
        'Your queen was overloaded — decisive gain.',
        'Precision pays off.',
      ],
      botCheck: [
        'Check. Notice how the pieces coordinate.',
        'Testing the shelter around your king.',
      ],
      botCastle: [
        'Securing the king before opening the center.',
        'Order and safety first.',
      ],
      botMove: [
        'Improving my worst-placed piece.',
        'Maintaining the tension.',
        'Controlling the key dark squares.',
      ],
      botWin: [
        'Good game. Patient pressure carried the day.',
        'Thank you for the match — let’s review the turning point.',
      ],
      playerWin: [
        'Well earned. Your technique was very convincing.',
        'Strong game — you outmaneuvered me cleanly.',
      ],
      draw: [
        'Balanced from start to finish. A well-played draw.',
        'Fine equilibrium — neither side could break through.',
      ],
    },
  },
  {
    id: 'viktor',
    name: 'Viktor',
    elo: 2100,
    levelLabel: 'Advanced',
    styleTag: 'Sharp attacker',
    bio: 'Relentless tactician who trades safety for tempo and punishes hesitation.',
    avatar: '/src/assets/images/bot_viktor_portrait_1797985018212.jpg',
    accentColor: '#5C5044',
    strength: {
      depth: 11,
      multiPv: 2,
      uciElo: 2100,
      pvWeights: [0.9, 0.1],
      randomMoveChance: 0,
      thinkDelayMs: [600, 980],
    },
    commentary: {
      greeting: [
        'Quiet games bore me. Show me your best defense.',
        'Time to calculate deeply. Every tempo counts.',
      ],
      playerBrilliant: [
        'Ha! Bravissimo. A true attacking sacrifice!',
        'Now THAT is chess. Brilliant calculation.',
      ],
      playerGreat: [
        'Cold-blooded defense. Impressive.',
        'Only move on the board, and you played it.',
      ],
      playerBest: [
        'Accurate. You keep up the pace.',
        'No weakness there. Good.',
      ],
      playerBlunder: [
        'Fatal. That gives me a crushing attack.',
        'Ah, a serious error — the lines are opening now.',
      ],
      playerMistake: [
        'Hesitation is costly against active pieces.',
        'Now I seize the initiative.',
      ],
      playerMiss: [
        'You let the knockout slip away.',
        'Careful — I rarely grant a second chance.',
      ],
      playerCapture: [
        'So be it. The open file serves me too.',
        'Sharp trade.',
      ],
      playerCaptureQueen: [
        'A stinging blow! You caught me off guard.',
        'Well calculated — I underestimated that tactic.',
      ],
      playerCheck: [
        'Aggressive. I approve.',
        'Check — let us see if it leads to mate.',
      ],
      playerCastle: [
        'You chose a shelter. Let us test its walls.',
        'Castling will not stop the storm forever.',
      ],
      botCapture: [
        'Stripping away your defenders.',
        'Your position begins to unravel.',
      ],
      botCaptureQueen: [
        'The queen falls. Overwhelming advantage.',
        'You left a tactical door unlocked.',
      ],
      botCheck: [
        'Check. No rest for your king.',
        'The attack reaches your doorstep.',
      ],
      botCastle: [
        'My king steps aside while the rooks take aim.',
        'Ready to launch the assault.',
      ],
      botMove: [
        'Searching for the decisive breakthrough.',
        'Keep calculating — the sharp lines matter.',
        'Maximum tension.',
      ],
      botWin: [
        'Relentless pressure decided it. Care for a rematch?',
        'Good fight — review the tactical misses and strike back.',
      ],
      playerWin: [
        'Outstanding victory. You out-calculated me.',
        'I tip my king. Sharp, fearless chess.',
      ],
      draw: [
        'A fierce duel. Neither side yielded an inch.',
        'Honors even after sharp complications.',
      ],
    },
  },
  {
    id: 'aurelia',
    name: 'Aurelia',
    elo: 2650,
    levelLabel: 'Master',
    styleTag: 'Grandmaster precision',
    bio: 'Unflappable master strength. Every square, tempo, and endgame nuance matters.',
    avatar: '/src/assets/images/bot_aurelia_portrait_1797985018464.jpg',
    accentColor: '#2C4C5B',
    strength: {
      depth: 14,
      multiPv: 1,
      uciElo: 2650,
      pvWeights: [1],
      randomMoveChance: 0,
      thinkDelayMs: [650, 1050],
    },
    commentary: {
      greeting: [
        'Every square has a purpose. Let us play accurately.',
        'Welcome. Take your time — the nuances matter.',
      ],
      playerBrilliant: [
        'Extraordinary. A move worthy of a study collection.',
        'Superb sacrifice. You earned my deepest respect.',
      ],
      playerGreat: [
        'Precise. Few players find the sole saving resource.',
        'Masterful accuracy under pressure.',
      ],
      playerBest: [
        'Exact.',
        'Sound and well-judged.',
      ],
      playerBlunder: [
        'Alas, that single lapse changes the evaluation entirely.',
        'A decisive oversight. Precision cannot blink.',
      ],
      playerMistake: [
        'An inaccuracy of consequence.',
        'That concedes more control than the position allows.',
      ],
      playerMiss: [
        'A critical opportunity passed quietly by.',
        'The winning path was there for a moment.',
      ],
      playerCapture: [
        'A reasonable transformation.',
        'Interesting — the endgame balance shifts.',
      ],
      playerCaptureQueen: [
        'A rare oversight on my part. Admirably punished.',
        'Well executed. The initiative is firmly yours.',
      ],
      playerCheck: [
        'Noted. I respond with calm.',
        'Forcing play — well timed.',
      ],
      playerCastle: [
        'Prudent.',
        'The foundation is set.',
      ],
      botCapture: [
        'Simply taking what the position offers.',
        'Clarity over complication.',
      ],
      botCaptureQueen: [
        'Decisive material advantage.',
        'Precision punishes every loose thread.',
      ],
      botCheck: [
        'Check. The king’s mobility narrows.',
        'A quiet step closer.',
      ],
      botCastle: [
        'Harmony before action.',
        'Secured.',
      ],
      botMove: [
        'Maintaining quiet inevitability.',
        'Every piece in service of the center.',
        'Deepening the pressure.',
      ],
      botWin: [
        'Thank you for a thoughtful game. Study the turning points in Game Review.',
        'Well fought. Accuracy is built one review at a time.',
      ],
      playerWin: [
        'A remarkable triumph. Congratulations on a truly fine game.',
        'Flawless resolve. You defeated master-level resistance.',
      ],
      draw: [
        'Exemplary defense. A draw of high quality.',
        'Perfect balance. Neither side could force a flaw.',
      ],
    },
  },
];

export function pickBotLine(bot: ChessBot, event: BotEvent): string {
  const pool = bot.commentary[event];
  if (!pool || pool.length === 0) return '';
  return pool[Math.floor(Math.random() * pool.length)];
}

export function tierToBotEvent(tier: MoveTier): BotEvent | null {
  switch (tier) {
    case 'brilliant':
      return 'playerBrilliant';
    case 'great':
      return 'playerGreat';
    case 'blunder':
      return 'playerBlunder';
    case 'mistake':
      return 'playerMistake';
    case 'miss':
      return 'playerMiss';
    case 'best':
      return Math.random() < 0.3 ? 'playerBest' : null;
    default:
      return null;
  }
}

export function getBotById(id: string | null): ChessBot | null {
  if (!id) return null;
  return CHESS_BOTS.find((b) => b.id === id) ?? null;
}
