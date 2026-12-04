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
  streamMode: 'datachannel' | 'mediastream';
  isPlaying: boolean;
  currentTime: number;
  playbackRate: number;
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
