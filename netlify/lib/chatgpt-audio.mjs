import { musicFileLimit } from '../../shared/site-music.mjs';
import { oauthError } from './chatgpt-oauth.mjs';

// Accept complete Layer III frames only. Strip ID3 artwork, private metadata
// and the optional trailing ID3v1 tag instead of republishing them.
export function cleanMp3(bytes) {
  const invalid = () => {
    throw oauthError('Expected a complete MPEG Layer III recording.');
  };
  if (bytes.length > musicFileLimit || bytes.length < 8) invalid();
  let start = 0,
    end = bytes.length;
  if (bytes.toString('ascii', 0, 3) === 'ID3') {
    if (bytes.length < 10 || bytes[3] < 2 || bytes[3] > 4 || bytes.subarray(6, 10).some((x) => x > 127))
      invalid();
    start =
      10 +
      bytes.subarray(6, 10).reduce((sum, x) => sum * 128 + x, 0) +
      (bytes[3] === 4 && bytes[5] & 16 ? 10 : 0);
  }
  if (end >= 128 && bytes.toString('ascii', end - 128, end - 125) === 'TAG') end -= 128;
  let pos = start,
    frames = 0;
  while (pos < end) {
    if (pos + 4 > end || bytes[pos] !== 255 || (bytes[pos + 1] & 0xe6) !== 0xe2) invalid();
    const version = (bytes[pos + 1] >> 3) & 3;
    if (version === 1) invalid();
    const header = bytes[pos + 2];
    const rate = [44100, 48000, 32000][(header >> 2) & 3] / (version === 3 ? 1 : version === 2 ? 2 : 4);
    const kbps = (
      version === 3
        ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
        : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
    )[header >> 4];
    if (!rate || !kbps) invalid();
    pos += Math.floor(((version === 3 ? 144000 : 72000) * kbps) / rate) + ((header >> 1) & 1);
    frames++;
  }
  if (frames < 2 || pos !== end) invalid();
  return bytes.subarray(start, end);
}
