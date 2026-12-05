import crypto from 'node:crypto';
import type { Server, Socket } from 'socket.io';

export type UnoColor = 'rose' | 'pink' | 'lavender' | 'gold' | 'wild';
export type UnoValue =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'
  | 'skip' | 'reverse' | 'draw2' | 'wild' | 'wild4';

export interface UnoCard {
  id: string;
  color: UnoColor;
  value: UnoValue;
}

export interface RoomGamesState {
  scores: Record<string, number>;
  uno: {
    active: boolean;
    playerOrder: string[];
    hands: Record<string, UnoCard[]>;
    drawPile: UnoCard[];
    discardPile: UnoCard[];
    activeColor: Exclude<UnoColor, 'wild'>;
    turnUserId: string | null;
    unoCalledBy: Record<string, boolean>;
    winnerId: string | null;
    rewardTwist: string | null;
    lastAction: string | null;
  };
  spinner: {
    spinning: boolean;
    mood: 'romantic' | 'deep' | 'funny' | 'spicy';
    angle: number;
    resultType: 'Truth' | 'Dare';
    targetUserId: string | null;
    targetName: string | null;
    prompt: string | null;
  };
  quiz: {
    promptId: string | null;
    question: string;
    optionA: string;
    optionB: string;
    answers: Record<string, string>;
    revealed: boolean;
    totalAnswered: number;
    matchedCount: number;
  };
  ttt: {
    board: Array<string | null>;
    symbols: Record<string, 'X' | 'O'>;
    turnUserId: string | null;
    winnerId: string | 'draw' | null;
    winLine: number[] | null;
  };
  pictionary: {
    active: boolean;
    drawerId: string | null;
    secretWord: string | null;
    wordHint: string | null;
    strokes: Array<{ points: Array<{ x: number; y: number }>; color: string; size: number }>;
    solvedBy: string | null;
    round: number;
  };
}

const UNO_REWARD_TWISTS = [
  'Winner chooses tonight’s romantic movie or Bollywood track!',
  'Loser owes a 15-second sweet voice note confession ❤️',
  'Winner gets 3 uninterrupted compliments on video call!',
  'Loser must draw a tiny heart & blow a dramatic kiss to the camera 💋',
];

const SPINNER_DECKS: Record<'romantic' | 'deep' | 'funny' | 'spicy', { truths: string[]; dares: string[] }> = {
  romantic: {
    truths: [
      'What moment with me replay in your head most often?',
      'Which photo of us is your secret favorite?',
      'What song reminds you of my voice?',
    ],
    dares: [
      'Look into the camera for 15 seconds and whisper why you miss me.',
      'Write a two-line poem about us in chat right now!',
      'Give your warmest virtual kiss + hug combo!',
    ],
  },
  deep: {
    truths: [
      'When did you know our love could survive any distance?',
      'What fear did I help you let go of?',
      'What dream for our future home excites you most?',
    ],
    dares: [
      'Share one promise you want us both to keep this month.',
      'Tell your partner one thing you rarely say out loud.',
      'Close your eyes and describe our first morning together.',
    ],
  },
  funny: {
    truths: [
      'What is the funniest silly habit of mine you secretly love?',
      'Have you ever rehearsed a cute message before sending it to me?',
      'What movie scene reminds you of my dramatic reactions?',
    ],
    dares: [
      'Do your best dramatic Bollywood hero/heroine slow-motion wink on cam!',
      'Send the weirdest sticker or GIF in chat right now.',
      'Sing 2 lines of any romantic song in an overly dramatic opera voice!',
    ],
  },
  spicy: {
    truths: [
      'What outfit of mine drives you completely crazy?',
      'Where do you want my hands the first minute we reunite?',
      'What is your favorite memory of us alone together?',
    ],
    dares: [
      'Give your most irresistible smirk to the camera for 10 seconds.',
      'Send a 5-second flirty voice note whispering what you’d do if I were next to you.',
      'Describe tonight’s dream date in 3 flirty emojis.',
    ],
  },
};

const QUIZ_QUESTIONS: Array<{ id: string; q: string; a: string; b: string }> = [
  { id: 'qz1', q: 'Midnight craving during our movie marathon?', a: 'Warm brownies & ice cream', b: 'Hot Maggi / spicy noodles' },
  { id: 'qz2', q: 'Ideal rainy Sunday together?', a: 'Cuddled in bed listening to rain', b: 'Long drive with chai & music' },
  { id: 'qz3', q: 'First destination after closing the distance?', a: 'Cozy mountain cabin', b: 'Sunset beach getaway' },
  { id: 'qz4', q: 'Love language we crave most right now?', a: 'Tight 5-minute hug', b: 'Talking till 3 AM' },
  { id: 'qz5', q: 'Who apologizes with a cute meme first?', a: 'Definitely me', b: 'Secretly you' },
  { id: 'qz6', q: 'Morning ritual once we live together?', a: 'Coffee/chai in bed together', b: 'Slow sleepy cuddles first' },
];

const PICTIONARY_WORDS = [
  'Sunset', 'Popcorn', 'Moonlight', 'Heartbeat', 'Rainbow',
  'Guitar', 'Umbrella', 'Coffee', 'Airplane', 'Starlight',
  'Cupcake', 'Butterfly', 'Rose', 'Candle', 'Pillow',
];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function createUnoDeck(): UnoCard[] {
  const colors: Array<Exclude<UnoColor, 'wild'>> = ['rose', 'pink', 'lavender', 'gold'];
  const values: UnoValue[] = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse', 'draw2'];
  const deck: UnoCard[] = [];
  let seq = 1;

  for (const color of colors) {
    for (const val of values) {
      deck.push({ id: `c${seq++}`, color, value: val });
      if (val !== '0') {
        deck.push({ id: `c${seq++}`, color, value: val });
      }
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push({ id: `c${seq++}`, color: 'wild', value: 'wild' });
    deck.push({ id: `c${seq++}`, color: 'wild', value: 'wild4' });
  }
  return shuffle(deck);
}

export function createInitialGamesState(): RoomGamesState {
  return {
    scores: {},
    uno: {
      active: false,
      playerOrder: [],
      hands: {},
      drawPile: [],
      discardPile: [],
      activeColor: 'rose',
      turnUserId: null,
      unoCalledBy: {},
      winnerId: null,
      rewardTwist: null,
      lastAction: null,
    },
    spinner: {
      spinning: false,
      mood: 'romantic',
      angle: 0,
      resultType: 'Truth',
      targetUserId: null,
      targetName: null,
      prompt: null,
    },
    quiz: {
      promptId: QUIZ_QUESTIONS[0].id,
      question: QUIZ_QUESTIONS[0].q,
      optionA: QUIZ_QUESTIONS[0].a,
      optionB: QUIZ_QUESTIONS[0].b,
      answers: {},
      revealed: false,
      totalAnswered: 0,
      matchedCount: 0,
    },
    ttt: {
      board: Array(9).fill(null),
      symbols: {},
      turnUserId: null,
      winnerId: null,
      winLine: null,
    },
    pictionary: {
      active: false,
      drawerId: null,
      secretWord: null,
      wordHint: null,
      strokes: [],
      solvedBy: null,
      round: 0,
    },
  };
}

export function serializeGamesForUser(games: RoomGamesState, userId: string) {
  const handCounts: Record<string, number> = {};
  for (const [uid, hand] of Object.entries(games.uno.hands)) {
    handCounts[uid] = hand.length;
  }

  return {
    scores: games.scores,
    uno: {
      active: games.uno.active,
      playerOrder: games.uno.playerOrder,
      myHand: games.uno.hands[userId] || [],
      handCounts,
      topCard: games.uno.discardPile[games.uno.discardPile.length - 1] || null,
      drawCount: games.uno.drawPile.length,
      activeColor: games.uno.activeColor,
      turnUserId: games.uno.turnUserId,
      unoCalledBy: games.uno.unoCalledBy,
      winnerId: games.uno.winnerId,
      rewardTwist: games.uno.rewardTwist,
      lastAction: games.uno.lastAction,
    },
    spinner: games.spinner,
    quiz: games.quiz,
    ttt: games.ttt,
    pictionary: {
      active: games.pictionary.active,
      drawerId: games.pictionary.drawerId,
      secretWord: games.pictionary.drawerId === userId || games.pictionary.solvedBy ? games.pictionary.secretWord : null,
      wordHint: games.pictionary.wordHint,
      strokes: games.pictionary.strokes,
      solvedBy: games.pictionary.solvedBy,
      round: games.pictionary.round,
    },
  };
}

function drawCardsFromUno(uno: RoomGamesState['uno'], count: number): UnoCard[] {
  const drawn: UnoCard[] = [];
  for (let i = 0; i < count; i++) {
    if (uno.drawPile.length === 0 && uno.discardPile.length > 1) {
      const top = uno.discardPile.pop()!;
      uno.drawPile = shuffle(uno.discardPile);
      uno.discardPile = [top];
    }
    const card = uno.drawPile.pop();
    if (card) drawn.push(card);
  }
  return drawn;
}

function checkTttWinner(board: Array<string | null>): { winnerSymbol: string | null; line: number[] | null } {
  const lines = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
  ];
  for (const [a, b, c] of lines) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winnerSymbol: board[a], line: [a, b, c] };
    }
  }
  return { winnerSymbol: null, line: null };
}

export function registerGameSocketHandlers(
  io: Server,
  socket: Socket,
  authUser: { id: string; displayName: string },
  getRoomContext: () => { roomId: string; games: RoomGamesState; memberIds: string[]; memberNames: Record<string, string> } | null,
) {
  const broadcastGames = (roomId: string, games: RoomGamesState) => {
    const roomSockets = io.sockets.adapter.rooms.get(roomId);
    if (!roomSockets) return;
    for (const sid of roomSockets) {
      const targetSocket = io.sockets.sockets.get(sid);
      const targetUserId = targetSocket?.data?.user?.id as string | undefined;
      if (targetSocket && targetUserId) {
        targetSocket.emit('games:state', serializeGamesForUser(games, targetUserId));
      }
    }
  };

  // ============ UNO / COUPLE COLOR CARDS ============
  socket.on('games:uno-start', () => {
    const ctx = getRoomContext();
    if (!ctx) return;
    const players = ctx.memberIds.length >= 2 ? ctx.memberIds.slice(0, 2) : [authUser.id];
    const deck = createUnoDeck();
    const hands: Record<string, UnoCard[]> = {};
    for (const pid of players) {
      hands[pid] = deck.splice(0, 7);
    }
    let firstIdx = deck.findIndex((c) => c.color !== 'wild' && !['skip', 'reverse', 'draw2'].includes(c.value));
    if (firstIdx < 0) firstIdx = 0;
    const [firstCard] = deck.splice(firstIdx, 1);

    ctx.games.uno = {
      active: true,
      playerOrder: players,
      hands,
      drawPile: deck,
      discardPile: [firstCard],
      activeColor: firstCard.color === 'wild' ? 'rose' : firstCard.color,
      turnUserId: players[0],
      unoCalledBy: {},
      winnerId: null,
      rewardTwist: null,
      lastAction: `${authUser.displayName} dealt a fresh UNO deck!`,
    };
    broadcastGames(ctx.roomId, ctx.games);
  });

  socket.on('games:uno-play', (payload: { cardId: string; chosenColor?: Exclude<UnoColor, 'wild'> }) => {
    const ctx = getRoomContext();
    if (!ctx) return;
    const { uno } = ctx.games;
    if (!uno.active || uno.winnerId || uno.turnUserId !== authUser.id) return;

    const hand = uno.hands[authUser.id];
    if (!hand) return;
    const idx = hand.findIndex((c) => c.id === payload.cardId);
    if (idx === -1) return;

    const card = hand[idx];
    const topCard = uno.discardPile[uno.discardPile.length - 1];
    const legal =
      card.color === 'wild' ||
      card.color === uno.activeColor ||
      (topCard && card.value === topCard.value);
    if (!legal) return;

    hand.splice(idx, 1);
    uno.discardPile.push(card);
    uno.activeColor = card.color === 'wild' ? payload.chosenColor || 'rose' : card.color;

    const opponentId = uno.playerOrder.find((id) => id !== authUser.id) || authUser.id;
    const oppName = ctx.memberNames[opponentId] || 'Partner';

    if (hand.length === 0) {
      uno.winnerId = authUser.id;
      uno.active = false;
      uno.rewardTwist = UNO_REWARD_TWISTS[crypto.randomInt(0, UNO_REWARD_TWISTS.length)];
      ctx.games.scores[authUser.id] = (ctx.games.scores[authUser.id] || 0) + 10;
      uno.lastAction = `${authUser.displayName} won Couple UNO! 🎉`;
      broadcastGames(ctx.roomId, ctx.games);
      return;
    }

    if (hand.length !== 1) {
      uno.unoCalledBy[authUser.id] = false;
    }

    if (card.value === 'draw2') {
      const drawn = drawCardsFromUno(uno, 2);
      uno.hands[opponentId] = [...(uno.hands[opponentId] || []), ...drawn];
      uno.unoCalledBy[opponentId] = false;
      uno.turnUserId = authUser.id; // In 2-player, +2 skips opponent
      uno.lastAction = `${authUser.displayName} played +2! ${oppName} draws 2 cards.`;
    } else if (card.value === 'wild4') {
      const drawn = drawCardsFromUno(uno, 4);
      uno.hands[opponentId] = [...(uno.hands[opponentId] || []), ...drawn];
      uno.unoCalledBy[opponentId] = false;
      uno.turnUserId = authUser.id;
      uno.lastAction = `${authUser.displayName} dropped Wild +4 (${uno.activeColor})! ${oppName} draws 4!`;
    } else if (card.value === 'skip' || card.value === 'reverse') {
      uno.turnUserId = authUser.id; // Reverse acts as skip in 2-player UNO
      uno.lastAction = `${authUser.displayName} played ${card.value.toUpperCase()} — goes again!`;
    } else {
      uno.turnUserId = opponentId;
      uno.lastAction = `${authUser.displayName} played ${card.color} ${card.value}.`;
    }

    broadcastGames(ctx.roomId, ctx.games);
  });

  socket.on('games:uno-draw', () => {
    const ctx = getRoomContext();
    if (!ctx) return;
    const { uno } = ctx.games;
    if (!uno.active || uno.winnerId || uno.turnUserId !== authUser.id) return;

    const drawn = drawCardsFromUno(uno, 1);
    uno.hands[authUser.id] = [...(uno.hands[authUser.id] || []), ...drawn];
    uno.unoCalledBy[authUser.id] = false;
    const opponentId = uno.playerOrder.find((id) => id !== authUser.id) || authUser.id;
    uno.turnUserId = opponentId;
    uno.lastAction = `${authUser.displayName} drew a card.`;
    broadcastGames(ctx.roomId, ctx.games);
  });

  socket.on('games:uno-call', () => {
    const ctx = getRoomContext();
    if (!ctx) return;
    const { uno } = ctx.games;
    const handLen = uno.hands[authUser.id]?.length ?? 0;
    if (handLen <= 2) {
      uno.unoCalledBy[authUser.id] = true;
      uno.lastAction = `${authUser.displayName} shouted UNO! 🔥`;
      broadcastGames(ctx.roomId, ctx.games);
    }
  });

  socket.on('games:uno-catch', () => {
    const ctx = getRoomContext();
    if (!ctx) return;
    const { uno } = ctx.games;
    const opponentId = uno.playerOrder.find((id) => id !== authUser.id);
    if (!opponentId) return;
    if ((uno.hands[opponentId]?.length ?? 0) === 1 && !uno.unoCalledBy[opponentId]) {
      const penalty = drawCardsFromUno(uno, 2);
      uno.hands[opponentId].push(...penalty);
      uno.lastAction = `${authUser.displayName} caught ${ctx.memberNames[opponentId] || 'Partner'} not calling UNO! (+2 cards)`;
      broadcastGames(ctx.roomId, ctx.games);
    }
  });

  // ============ TRUTH OR DARE SPINNER ============
  socket.on('games:spinner-spin', (payload: { mood?: 'romantic' | 'deep' | 'funny' | 'spicy' }) => {
    const ctx = getRoomContext();
    if (!ctx) return;
    const mood = payload.mood && SPINNER_DECKS[payload.mood] ? payload.mood : 'romantic';
    const deck = SPINNER_DECKS[mood];
    const resultType: 'Truth' | 'Dare' = crypto.randomInt(0, 2) === 0 ? 'Truth' : 'Dare';
    const pool = resultType === 'Truth' ? deck.truths : deck.dares;
    const prompt = pool[crypto.randomInt(0, pool.length)];
    const targetUserId = ctx.memberIds[crypto.randomInt(0, Math.max(1, ctx.memberIds.length))] || authUser.id;
    const spinOffset = 1080 + crypto.randomInt(45, 345);

    ctx.games.spinner = {
      spinning: true,
      mood,
      angle: ctx.games.spinner.angle + spinOffset,
      resultType,
      targetUserId,
      targetName: ctx.memberNames[targetUserId] || authUser.displayName,
      prompt,
    };
    broadcastGames(ctx.roomId, ctx.games);
  });

  // ============ COMPATIBILITY QUIZ ============
  socket.on('games:quiz-next', () => {
    const ctx = getRoomContext();
    if (!ctx) return;
    const currentIdx = QUIZ_QUESTIONS.findIndex((q) => q.id === ctx.games.quiz.promptId);
    const nextQ = QUIZ_QUESTIONS[(currentIdx + 1) % QUIZ_QUESTIONS.length];
    ctx.games.quiz.promptId = nextQ.id;
    ctx.games.quiz.question = nextQ.q;
    ctx.games.quiz.optionA = nextQ.a;
    ctx.games.quiz.optionB = nextQ.b;
    ctx.games.quiz.answers = {};
    ctx.games.quiz.revealed = false;
    broadcastGames(ctx.roomId, ctx.games);
  });

  socket.on('games:quiz-answer', (payload: { choice: string }) => {
    const ctx = getRoomContext();
    if (!ctx) return;
    const { quiz } = ctx.games;
    if (quiz.revealed) return;
    quiz.answers[authUser.id] = String(payload.choice).slice(0, 200);
    const ansVals = Object.values(quiz.answers);
    if (ansVals.length >= 2) {
      quiz.revealed = true;
      quiz.totalAnswered += 1;
      if (ansVals[0] === ansVals[1]) {
        quiz.matchedCount += 1;
        for (const uid of Object.keys(quiz.answers)) {
          ctx.games.scores[uid] = (ctx.games.scores[uid] || 0) + 5;
        }
      }
    }
    broadcastGames(ctx.roomId, ctx.games);
  });

  // ============ TIC-TAC-TOE GLOW ============
  socket.on('games:ttt-start', () => {
    const ctx = getRoomContext();
    if (!ctx) return;
    const p1 = ctx.memberIds[0] || authUser.id;
    const p2 = ctx.memberIds[1];
    ctx.games.ttt = {
      board: Array(9).fill(null),
      symbols: p2 ? { [p1]: 'X', [p2]: 'O' } : { [p1]: 'X' },
      turnUserId: p1,
      winnerId: null,
      winLine: null,
    };
    broadcastGames(ctx.roomId, ctx.games);
  });

  socket.on('games:ttt-move', (payload: { index: number }) => {
    const ctx = getRoomContext();
    if (!ctx) return;
    const { ttt } = ctx.games;
    if (ttt.winnerId) return;
    if (!ttt.turnUserId) {
      const p1 = ctx.memberIds[0] || authUser.id;
      const p2 = ctx.memberIds[1];
      ttt.symbols = p2 ? { [p1]: 'X', [p2]: 'O' } : { [p1]: 'X' };
      ttt.turnUserId = authUser.id;
    }
    if (ttt.turnUserId !== authUser.id) return;
    const idx = Number(payload.index);
    if (!Number.isInteger(idx) || idx < 0 || idx > 8 || ttt.board[idx]) return;

    const sym = ttt.symbols[authUser.id] || 'X';
    ttt.board[idx] = sym;

    const { winnerSymbol, line } = checkTttWinner(ttt.board);
    if (winnerSymbol) {
      ttt.winnerId = authUser.id;
      ttt.winLine = line;
      ctx.games.scores[authUser.id] = (ctx.games.scores[authUser.id] || 0) + 5;
    } else if (ttt.board.every(Boolean)) {
      ttt.winnerId = 'draw';
    } else {
      const nextPlayer = ctx.memberIds.find((id) => id !== authUser.id) || authUser.id;
      ttt.turnUserId = nextPlayer;
    }
    broadcastGames(ctx.roomId, ctx.games);
  });

  // ============ DRAW & GUESS (PICTIONARY) ============
  socket.on('games:pictionary-start', () => {
    const ctx = getRoomContext();
    if (!ctx) return;
    const prevDrawer = ctx.games.pictionary.drawerId;
    const nextDrawer =
      (prevDrawer && ctx.memberIds.find((id) => id !== prevDrawer)) || ctx.memberIds[0] || authUser.id;
    const word = PICTIONARY_WORDS[crypto.randomInt(0, PICTIONARY_WORDS.length)];
    const hint = `${word[0]}${' _'.repeat(word.length - 1)} (${word.length})`;

    ctx.games.pictionary = {
      active: true,
      drawerId: nextDrawer,
      secretWord: word,
      wordHint: hint,
      strokes: [],
      solvedBy: null,
      round: ctx.games.pictionary.round + 1,
    };
    broadcastGames(ctx.roomId, ctx.games);
  });

  socket.on('games:pictionary-stroke', (payload: { points: Array<{ x: number; y: number }>; color: string; size: number }) => {
    const ctx = getRoomContext();
    if (!ctx) return;
    const { pictionary } = ctx.games;
    if (!pictionary.active || pictionary.drawerId !== authUser.id) return;
    if (!Array.isArray(payload.points) || payload.points.length === 0) return;

    const stroke = {
      points: payload.points.slice(0, 300),
      color: String(payload.color || '#e11d48'),
      size: Math.min(18, Math.max(2, Number(payload.size || 4))),
    };
    pictionary.strokes.push(stroke);
    if (pictionary.strokes.length > 250) pictionary.strokes.shift();
    socket.to(ctx.roomId).emit('games:pictionary-stroke', stroke);
  });

  socket.on('games:pictionary-clear', () => {
    const ctx = getRoomContext();
    if (!ctx) return;
    if (ctx.games.pictionary.drawerId !== authUser.id) return;
    ctx.games.pictionary.strokes = [];
    io.to(ctx.roomId).emit('games:pictionary-clear');
  });

  socket.on('games:pictionary-guess', (payload: { guess: string }) => {
    const ctx = getRoomContext();
    if (!ctx) return;
    const { pictionary } = ctx.games;
    if (!pictionary.active || !pictionary.secretWord || pictionary.solvedBy) return;
    const cleanGuess = String(payload.guess || '').trim().toLowerCase();
    if (!cleanGuess) return;

    if (cleanGuess === pictionary.secretWord.toLowerCase()) {
      pictionary.solvedBy = authUser.id;
      ctx.games.scores[authUser.id] = (ctx.games.scores[authUser.id] || 0) + 8;
      if (pictionary.drawerId && pictionary.drawerId !== authUser.id) {
        ctx.games.scores[pictionary.drawerId] = (ctx.games.scores[pictionary.drawerId] || 0) + 4;
      }
      io.to(ctx.roomId).emit('games:pictionary-solved', {
        winnerName: authUser.displayName,
        word: pictionary.secretWord,
      });
      broadcastGames(ctx.roomId, ctx.games);
    } else {
      io.to(ctx.roomId).emit('games:pictionary-miss', {
        guesserName: authUser.displayName,
        guess: cleanGuess.slice(0, 40),
      });
    }
  });
}
