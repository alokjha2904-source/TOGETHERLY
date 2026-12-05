export type AmbiencePreset =
  | 'pink-sunset'
  | 'rainy-night'
  | 'starry-night'
  | 'fireplace'
  | 'moonlight';

export type RomanticKind = 'heart' | 'kiss' | 'hug' | 'love' | 'sparkles';

export interface User {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  locationLabel: string | null;
  timezone: string | null;
  statusMessage: string | null;
  lastActiveAt: string;
  roomId: string | null;
  createdAt?: string;
}

export interface Room {
  id: string;
  name: string;
  inviteCode: string;
  coupleNickname: string | null;
  relationshipStartDate: string | null;
  anniversaryDate: string | null;
  storyNote: string | null;
  ambiencePreset: AmbiencePreset;
  totalWatchSeconds: number;
  totalMoviesWatched: number;
  totalVirtualDates: number;
  totalHeartsSent: number;
  currentVideoId: string | null;
  currentVideoTitle: string | null;
  members: User[];
}

export interface PresenceMember {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  locationLabel: string | null;
  cameraOn: boolean;
  micOn: boolean;
  activeView: string;
  online: boolean;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  type: 'text' | 'gif' | 'image' | 'voice' | 'romantic';
  content: string;
  mediaUrl: string | null;
  mediaDuration: number | null;
  readAt: string | null;
  createdAt: string;
  sender: {
    id: string;
    displayName: string;
    avatarUrl: string | null;
  };
}

export interface MemoryItem {
  id: string;
  roomId: string;
  uploadedById: string;
  title: string;
  caption: string | null;
  imageUrl: string;
  specialDate: string;
  isMilestone: boolean;
  location: string | null;
  createdAt: string;
  uploadedBy: {
    id: string;
    displayName: string;
    avatarUrl: string | null;
  };
}

export interface YoutubeQueueItem {
  videoId: string;
  title: string;
  thumbnailUrl?: string | null;
  addedBy?: string;
}

export interface YoutubeWatchState {
  videoId: string | null;
  title: string | null;
  queue: YoutubeQueueItem[];
  isPlaying: boolean;
  currentTime: number;
  playbackRate: number;
  serverTimestamp: number;
  updatedBy: string | null;
}

export interface LocalMovieWatchState {
  fileId: string | null;
  fileName: string | null;
  fileSize: number;
  mimeType: string | null;
  duration: number;
  hostUserId: string | null;
  streamMode: 'datachannel' | 'mediastream' | 'dualfile';
  subtitleName?: string | null;
  subtitleVtt?: string | null;
  isPlaying: boolean;
  currentTime: number;
  playbackRate: number;
  serverTimestamp: number;
  updatedBy: string | null;
}

export interface OnlineWatchState {
  sourceUrl: string | null;
  resolvedUrl: string | null;
  provider: 'youtube' | 'vimeo' | 'dailymotion' | 'twitch' | 'hls' | 'html5' | 'webpage';
  streamType: 'embed-api' | 'hls' | 'html5' | 'webpage';
  videoId: string | null;
  channelName: string | null;
  title: string | null;
  posterUrl: string | null;
  iframeLikelyBlocked: boolean;
  note: string | null;
  isPlaying: boolean;
  currentTime: number;
  playbackRate: number;
  countdownTargetAt: number | null;
  serverTimestamp: number;
  updatedBy: string | null;
}

export interface RomanticBurstEvent {
  id: string;
  kind: RomanticKind;
  fromUserId: string;
  fromName: string;
  sentAt: number;
}

export interface CouplePrompt {
  id: string;
  category: 'questions' | 'truth-or-dare' | 'would-you-rather' | 'guess-my-answer' | 'challenges';
  subtype?: 'Truth' | 'Dare';
  prompt: string;
  optionA?: string;
  optionB?: string;
  durationMinutes?: number;
}

export interface DateNightGameState {
  category: string;
  promptId: string | null;
  promptText: string | null;
  subtype?: string | null;
  optionA?: string | null;
  optionB?: string | null;
  answers: Record<string, string>;
  revealed: boolean;
}

export interface DateNightSessionItem {
  id: string;
  theme: string;
  activityType: string | null;
  durationSeconds: number;
  notes: string | null;
  startedAt: string;
  endedAt: string | null;
  startedBy: { id: string; displayName: string };
}

export interface DashboardData {
  hasRoom: boolean;
  stats?: {
    daysTogether: number;
    nextAnniversaryAt: string | null;
    totalWatchSeconds: number;
    totalMoviesWatched: number;
    totalVirtualDates: number;
    totalHeartsSent: number;
    sharedMemoriesCount: number;
    messagesCount: number;
    partnerLastActiveAt: string | null;
  };
  room?: Room;
  recentMemories?: MemoryItem[];
  recentDates?: DateNightSessionItem[];
}

export interface StreakData {
  streak: {
    id: string;
    roomId: string;
    currentStreak: number;
    longestStreak: number;
    freezeShields: number;
    lastIgnitedDate: string | null;
    lastFrozenDate: string | null;
    flameStage: 'spark' | 'warm-flame' | 'rose-gold' | 'eternal-aurora' | string;
    unlockedBadges: string[];
    activeThemeBadge: string | null;
  };
  todayKey: string;
  dailyQuestion: string;
  todayCheckIns: Array<{
    id: string;
    userId: string;
    ritualType: string;
    answerText: string | null;
    moodEmoji: string | null;
    photoUrl: string | null;
    createdAt: string;
    user: { id: string; displayName: string; avatarUrl: string | null };
  }>;
  recentCheckIns: Array<{
    id: string;
    dateKey: string;
    ritualType: string;
    answerText: string | null;
    moodEmoji: string | null;
    photoUrl: string | null;
    user: { id: string; displayName: string; avatarUrl: string | null };
  }>;
  milestones: Array<{
    id: string;
    milestoneDays: number;
    badgeKey: string;
    badgeTitle: string;
    unlockedAt: string;
  }>;
  availableMilestones: Array<{ days: number; key: string; title: string }>;
  roomMemberCount: number;
  ignitedToday: boolean;
}

export interface BollywoodTrack {
  id: string;
  videoId: string;
  title: string;
  artist: string;
  stationId: string;
  durationSec: number;
  vibe: string;
}

export interface BollywoodStation {
  id: string;
  name: string;
  subtitle: string;
  moodColor: string;
  tracks: BollywoodTrack[];
}

export interface MusicLoungeState {
  stationId: string;
  currentTrack: BollywoodTrack | null;
  queue: BollywoodTrack[];
  isPlaying: boolean;
  currentTime: number;
  serverTimestamp: number;
  updatedBy: string | null;
}

export interface UnoCard {
  id: string;
  color: 'rose' | 'pink' | 'lavender' | 'gold' | 'wild';
  value: string;
}

export interface GamesSnapshot {
  scores: Record<string, number>;
  uno: {
    active: boolean;
    playerOrder: string[];
    myHand: UnoCard[];
    handCounts: Record<string, number>;
    topCard: UnoCard | null;
    drawCount: number;
    activeColor: 'rose' | 'pink' | 'lavender' | 'gold';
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
