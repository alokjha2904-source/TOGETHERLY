export interface CouplePrompt {
  id: string;
  category: 'questions' | 'truth-or-dare' | 'would-you-rather' | 'guess-my-answer' | 'challenges';
  subtype?: 'Truth' | 'Dare';
  prompt: string;
  optionA?: string;
  optionB?: string;
  durationMinutes?: number;
}

export const COUPLE_PROMPTS: CouplePrompt[] = [
  // Random Romantic Questions
  {
    id: 'q1',
    category: 'questions',
    prompt: 'What is one tiny everyday moment with me that you replay in your head when you miss me?',
  },
  {
    id: 'q2',
    category: 'questions',
    prompt: 'When we finally close the distance, what is the very first ordinary morning routine you want us to share?',
  },
  {
    id: 'q3',
    category: 'questions',
    prompt: 'Which song instantly reminds you of us no matter where you are?',
  },
  {
    id: 'q4',
    category: 'questions',
    prompt: 'What is something new you learned about yourself through loving me from afar?',
  },
  {
    id: 'q5',
    category: 'questions',
    prompt: 'If you could teleport here for just 15 minutes right now, how would we spend every second?',
  },
  {
    id: 'q6',
    category: 'questions',
    prompt: 'What compliment from me has stayed with you the longest?',
  },
  // Truth or Dare
  {
    id: 'td1',
    category: 'truth-or-dare',
    subtype: 'Truth',
    prompt: 'Tell me the exact moment you realized you were completely falling for me.',
  },
  {
    id: 'td2',
    category: 'truth-or-dare',
    subtype: 'Dare',
    prompt: 'Look straight into the camera for 20 seconds and tell me three things you adore about me without looking away.',
  },
  {
    id: 'td3',
    category: 'truth-or-dare',
    subtype: 'Truth',
    prompt: 'What is the cutest screenshot or photo of me you still have saved on your phone?',
  },
  {
    id: 'td4',
    category: 'truth-or-dare',
    subtype: 'Dare',
    prompt: 'Send a 10-second voice note humming or whispering a sweet goodnight message right now.',
  },
  {
    id: 'td5',
    category: 'truth-or-dare',
    subtype: 'Truth',
    prompt: 'What outfit of mine makes your heart skip a beat every single time?',
  },
  {
    id: 'td6',
    category: 'truth-or-dare',
    subtype: 'Dare',
    prompt: 'Draw a tiny heart on a sticky note or your hand and show it to the camera with your best dramatic movie kiss.',
  },
  // Would You Rather
  {
    id: 'wyr1',
    category: 'would-you-rather',
    prompt: 'Would you rather spend a cozy rainy weekend locked indoors cooking together, or stargazing on a quiet mountain cabin deck?',
    optionA: 'Cozy rainy indoor cooking',
    optionB: 'Mountain stargazing cabin',
  },
  {
    id: 'wyr2',
    category: 'would-you-rather',
    prompt: 'Would you rather receive unexpected handwritten love letters in the mail every month, or a surprise weekend flight visit once a season?',
    optionA: 'Handwritten love letters',
    optionB: 'Surprise weekend visit',
  },
  {
    id: 'wyr3',
    category: 'would-you-rather',
    prompt: 'Would you rather slow-dance in the kitchen at 2 AM, or watch sunrise on an empty beach wrapped in one blanket?',
    optionA: '2 AM kitchen slow-dance',
    optionB: 'Sunrise beach blanket',
  },
  {
    id: 'wyr4',
    category: 'would-you-rather',
    prompt: 'Would you rather fall asleep on video call every night, or wake up to a sweet morning video diary every day?',
    optionA: 'Sleep on video call',
    optionB: 'Morning video diary',
  },
  // Guess My Answer
  {
    id: 'gma1',
    category: 'guess-my-answer',
    prompt: 'What would be our ideal midnight snack during a movie marathon?',
    optionA: 'Warm brownies & ice cream',
    optionB: 'Spicy ramen & bubble tea',
  },
  {
    id: 'gma2',
    category: 'guess-my-answer',
    prompt: 'On our dream anniversary trip, which vibe wins?',
    optionA: 'Parisian rooftop & museums',
    optionB: 'Kyoto lanterns & quiet cafes',
  },
  {
    id: 'gma3',
    category: 'guess-my-answer',
    prompt: 'Who is more likely to cry first during an emotional romantic movie?',
    optionA: 'Me (definitely)',
    optionB: 'You (secretly softie)',
  },
  {
    id: 'gma4',
    category: 'guess-my-answer',
    prompt: 'What is our favorite shared love language when we are together?',
    optionA: 'Long hugs & physical closeness',
    optionB: 'Deep late-night talks',
  },
  // Virtual Date Challenges
  {
    id: 'ch1',
    category: 'challenges',
    prompt: 'Simultaneous Sunset Photo: Look out your nearest window, snap a picture of your sky right now, and share it in Memories with a love note.',
    durationMinutes: 5,
  },
  {
    id: 'ch2',
    category: 'challenges',
    prompt: 'Make-the-Same-Drink Date: Both make tea, hot chocolate, or coffee at the same time on camera, clink glasses at the lens, and toast to your next reunion.',
    durationMinutes: 10,
  },
  {
    id: 'ch3',
    category: 'challenges',
    prompt: '60-Second Appreciation Sprint: Take turns for 1 minute each listing everything you appreciated about your partner this week.',
    durationMinutes: 3,
  },
  {
    id: 'ch4',
    category: 'challenges',
    prompt: 'Future Bucket List: Pick one city, one cozy ritual, and one movie you promise to experience side-by-side next time you meet.',
    durationMinutes: 8,
  },
];

export interface CuratedGif {
  id: string;
  title: string;
  tag: string;
  url: string;
}

function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

// Built-in animated SVG stickers/GIF-cards so GIF sharing always works reliably without requiring external API keys
export const CURATED_ROMANTIC_GIFS: CuratedGif[] = [
  {
    id: 'gif-heart-pulse',
    title: 'Beating Heart',
    tag: 'love heart',
    url: svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160"><defs><linearGradient id="bg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffe4ee"/><stop offset="100%" stop-color="#ede9fe"/></linearGradient></defs><rect width="240" height="160" rx="22" fill="url(#bg1)"/><g transform="translate(120 74)"><path d="M0 32 C-42 6 -52 -24 -26 -38 C-10 -46 0 -32 0 -22 C0 -32 10 -46 26 -38 C52 -24 42 6 0 32 Z" fill="#f43f7a"><animateTransform attributeName="transform" type="scale" values="1;1.16;1;1.1;1" dur="1.4s" repeatCount="indefinite"/></path></g><text x="120" y="138" text-anchor="middle" font-family="Georgia, serif" font-size="15" fill="#9d174d">Missing You So Much</text></svg>`),
  },
  {
    id: 'gif-kiss-float',
    title: 'Flying Kiss',
    tag: 'kiss muah',
    url: svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160"><defs><linearGradient id="bg2" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff1f5"/><stop offset="100%" stop-color="#fbcfe8"/></linearGradient></defs><rect width="240" height="160" rx="22" fill="url(#bg2)"/><text x="72" y="92" font-size="48">😘</text><text x="148" y="82" font-size="28">💋<animate attributeName="y" values="88;52;88" dur="1.8s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.4;1;0.4" dur="1.8s" repeatCount="indefinite"/></text><text x="120" y="138" text-anchor="middle" font-family="Georgia, serif" font-size="15" fill="#be185d">Sending Sweet Kisses</text></svg>`),
  },
  {
    id: 'gif-cozy-hug',
    title: 'Warm Virtual Hug',
    tag: 'hug cuddle',
    url: svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160"><defs><linearGradient id="bg3" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fdf2f8"/><stop offset="100%" stop-color="#e9d5ff"/></linearGradient></defs><rect width="240" height="160" rx="22" fill="url(#bg3)"/><circle cx="120" cy="72" r="42" fill="#fda4af" opacity="0.35"><animate attributeName="r" values="36;48;36" dur="2.2s" repeatCount="indefinite"/></circle><text x="120" y="88" text-anchor="middle" font-size="48">🤗</text><text x="120" y="138" text-anchor="middle" font-family="Georgia, serif" font-size="15" fill="#7e22ce">Tightest Hug Ever</text></svg>`),
  },
  {
    id: 'gif-movie-date',
    title: 'Movie Night Ready',
    tag: 'movie popcorn date',
    url: svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160"><defs><linearGradient id="bg4" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fae8ff"/><stop offset="100%" stop-color="#ffe4e6"/></linearGradient></defs><rect width="240" height="160" rx="22" fill="url(#bg4)"/><text x="88" y="88" text-anchor="middle" font-size="42">🍿</text><text x="152" y="88" text-anchor="middle" font-size="42">🎬</text><text x="120" y="42" text-anchor="middle" font-size="22">✨<animate attributeName="opacity" values="0.2;1;0.2" dur="1.5s" repeatCount="indefinite"/></text><text x="120" y="138" text-anchor="middle" font-family="Georgia, serif" font-size="15" fill="#9d174d">Movie Date With You</text></svg>`),
  },
  {
    id: 'gif-starlight',
    title: 'Under Same Sky',
    tag: 'stars night moon',
    url: svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160"><defs><linearGradient id="bg5" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#3b235a"/><stop offset="100%" stop-color="#6b2b68"/></linearGradient></defs><rect width="240" height="160" rx="22" fill="url(#bg5)"/><circle cx="52" cy="40" r="2.5" fill="#fde68a"><animate attributeName="opacity" values="0.2;1;0.2" dur="1.7s" repeatCount="indefinite"/></circle><circle cx="188" cy="44" r="3" fill="#fbcfe8"><animate attributeName="opacity" values="1;0.3;1" dur="2.1s" repeatCount="indefinite"/></circle><text x="120" y="86" text-anchor="middle" font-size="44">🌙✨</text><text x="120" y="136" text-anchor="middle" font-family="Georgia, serif" font-size="14" fill="#fce7f3">Same Moon, One Heart</text></svg>`),
  },
  {
    id: 'gif-goodnight',
    title: 'Sweet Dreams',
    tag: 'goodnight sleep love',
    url: svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160"><defs><linearGradient id="bg6" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f3e8ff"/><stop offset="100%" stop-color="#ffe4ee"/></linearGradient></defs><rect width="240" height="160" rx="22" fill="url(#bg6)"/><text x="120" y="86" text-anchor="middle" font-size="46">🥰💖</text><text x="120" y="138" text-anchor="middle" font-family="Georgia, serif" font-size="15" fill="#6b21a8">Forever My Favorite</text></svg>`),
  },
];
