/**
 * Converts SubRip (.srt) text into standard WebVTT (.vtt) text so HTML5 <track> renders cues cleanly.
 */
export function normalizeToWebVtt(rawText: string, fileName?: string): string {
  const cleaned = rawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  const isAlreadyVtt = /^WEBVTT\b/i.test(cleaned) || fileName?.toLowerCase().endsWith('.vtt');
  if (isAlreadyVtt && /^WEBVTT\b/i.test(cleaned)) {
    return cleaned;
  }

  // Convert SRT timestamps `00:01:23,456` -> `00:01:23.456` and drop pure numeric cue indices
  const blocks = cleaned.split(/\n{2,}/);
  const vttCues: string[] = [];

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trimEnd());
    if (lines.length === 0) continue;

    let startIndex = 0;
    if (/^\d+$/.test(lines[0].trim()) && lines[1] && lines[1].includes('-->')) {
      startIndex = 1;
    }

    const timingLine = lines[startIndex];
    if (!timingLine || !timingLine.includes('-->')) {
      continue;
    }

    const normalizedTiming = timingLine.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
    const cueBody = lines.slice(startIndex + 1).join('\n');
    vttCues.push(`${normalizedTiming}\n${cueBody}`);
  }

  return `WEBVTT\n\n${vttCues.join('\n\n')}\n`;
}

export function createSubtitleBlobUrl(vttText: string): string {
  const blob = new Blob([vttText], { type: 'text/vtt;charset=utf-8' });
  return URL.createObjectURL(blob);
}
