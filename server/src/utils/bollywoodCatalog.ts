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

export const BOLLYWOOD_STATIONS: BollywoodStation[] = [
  {
    id: 'arijit-lofi',
    name: 'Late Night Arijit & Lo-Fi',
    subtitle: 'Soulful midnight melodies for quiet miles apart',
    moodColor: 'from-rose-500 via-pink-500 to-purple-500',
    tracks: [
      {
        id: 'tum-hi-ho',
        videoId: 'Umqb9KENgmk',
        title: 'Tum Hi Ho',
        artist: 'Arijit Singh • Aashiqui 2',
        stationId: 'arijit-lofi',
        durationSec: 262,
        vibe: 'Deep Romance',
      },
      {
        id: 'agar-tum-saath-ho',
        videoId: 'sK7riqg2mr4',
        title: 'Agar Tum Saath Ho',
        artist: 'Alka Yagnik & Arijit Singh • Tamasha',
        stationId: 'arijit-lofi',
        durationSec: 341,
        vibe: 'Longing & Warmth',
      },
      {
        id: 'kesariya',
        videoId: 'BddP6PYo2gs',
        title: 'Kesariya',
        artist: 'Arijit Singh • Brahmastra',
        stationId: 'arijit-lofi',
        durationSec: 268,
        vibe: 'Golden Glow',
      },
      {
        id: 'shayad',
        videoId: 'MJyKN-8UncM',
        title: 'Shayad',
        artist: 'Arijit Singh • Love Aaj Kal',
        stationId: 'arijit-lofi',
        durationSec: 248,
        vibe: 'Midnight Feel',
      },
      {
        id: 'channa-mereya',
        videoId: '284Ov7ysmfA',
        title: 'Channa Mereya',
        artist: 'Arijit Singh • Ae Dil Hai Mushkil',
        stationId: 'arijit-lofi',
        durationSec: 289,
        vibe: 'Emotional Soul',
      },
    ],
  },
  {
    id: '90s-romance',
    name: '90s Bollywood Romance',
    subtitle: 'Timeless evergreen love classics',
    moodColor: 'from-pink-500 via-rose-400 to-amber-400',
    tracks: [
      {
        id: 'tujhe-dekha-to',
        videoId: 'cNV5hLSa9H8',
        title: 'Tujhe Dekha To',
        artist: 'Kumar Sanu & Lata Mangeshkar • DDLJ',
        stationId: '90s-romance',
        durationSec: 302,
        vibe: 'Classic Evergreen',
      },
      {
        id: 'pehla-nasha',
        videoId: 'bRUzf7LgjLM',
        title: 'Pehla Nasha',
        artist: 'Udit Narayan & Sadhana Sargam',
        stationId: '90s-romance',
        durationSec: 294,
        vibe: 'First Love',
      },
      {
        id: 'kuch-kuch-hota-hai',
        videoId: '7PzwQx4cK5s',
        title: 'Kuch Kuch Hota Hai',
        artist: 'Udit Narayan & Alka Yagnik',
        stationId: '90s-romance',
        durationSec: 296,
        vibe: 'Nostalgia',
      },
      {
        id: 'mere-haath-mein',
        videoId: '56b4d2zX82A',
        title: 'Mere Haath Mein',
        artist: 'Sonu Nigam & Sunidhi Chauhan • Fanaa',
        stationId: '90s-romance',
        durationSec: 284,
        vibe: 'Holding Hands',
      },
    ],
  },
  {
    id: 'rainy-drive',
    name: 'Rainy Drive Acoustic',
    subtitle: 'Window raindrops & soft guitar strings',
    moodColor: 'from-violet-500 via-purple-500 to-pink-500',
    tracks: [
      {
        id: 'kabira',
        videoId: 'jHNNMj5bNQw',
        title: 'Kabira (Encore)',
        artist: 'Arijit Singh & Harshdeep Kaur',
        stationId: 'rainy-drive',
        durationSec: 251,
        vibe: 'Cozy Rain',
      },
      {
        id: 'raabta',
        videoId: 'zlt38OOqwDc',
        title: 'Raabta (Kehte Hain Khuda Ne)',
        artist: 'Arijit Singh • Agent Vinod',
        stationId: 'rainy-drive',
        durationSec: 244,
        vibe: 'Soul Connection',
      },
      {
        id: 'kaise-hua',
        videoId: 'WWXm39leYew',
        title: 'Kaise Hua',
        artist: 'Vishal Mishra • Kabir Singh',
        stationId: 'rainy-drive',
        durationSec: 234,
        vibe: 'Rainy Drive',
      },
      {
        id: 'ilahi',
        videoId: 'fdubeG-i99o',
        title: 'Ilahi',
        artist: 'Arijit Singh • YJHD',
        stationId: 'rainy-drive',
        durationSec: 213,
        vibe: 'Wanderlust Together',
      },
    ],
  },
  {
    id: 'unplugged',
    name: 'Bollywood Unplugged',
    subtitle: 'Intimate acoustic vocals & slow dances',
    moodColor: 'from-rose-400 via-fuchsia-500 to-indigo-500',
    tracks: [
      {
        id: 'tera-ban-jaunga',
        videoId: 'mQiiw7uRngk',
        title: 'Tera Ban Jaunga',
        artist: 'Akhil Sachdeva & Tulsi Kumar',
        stationId: 'unplugged',
        durationSec: 236,
        vibe: 'Promise',
      },
      {
        id: 'tum-se-hi',
        videoId: 'mt9xg0mmt28',
        title: 'Tum Se Hi',
        artist: 'Mohit Chauhan • Jab We Met',
        stationId: 'unplugged',
        durationSec: 321,
        vibe: 'Pure Joy',
      },
      {
        id: 'pee-loon',
        videoId: 'D8XftB1dBKY',
        title: 'Pee Loon',
        artist: 'Mohit Chauhan',
        stationId: 'unplugged',
        durationSec: 287,
        vibe: 'Velvet Evening',
      },
      {
        id: 'khairiyat',
        videoId: 'hoNb6HuNmU0',
        title: 'Khairiyat',
        artist: 'Arijit Singh • Chhichhore',
        stationId: 'unplugged',
        durationSec: 280,
        vibe: 'Sweet Memory',
      },
    ],
  },
];

export const ALL_BOLLYWOOD_TRACKS: BollywoodTrack[] = BOLLYWOOD_STATIONS.flatMap((s) => s.tracks);
