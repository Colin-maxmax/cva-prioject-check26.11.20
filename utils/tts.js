// 语音播报：调用后端语音合成，返回 base64 音频后本地播放
// 长文本按句子分段合成、顺序播放（后端单次限制 500 字）
const api = require('./api.js');

const MAX_CHUNK = 450;
const BREAK_CHARS = '。！？；!?;\n';

let audio = null;
let currentFile = '';
let generation = 0;
let activeResolve = null;

function cleanup() {
  if (audio) {
    try { audio.stop(); } catch (err) { /* ignore */ }
    try { audio.destroy(); } catch (err) { /* ignore */ }
    audio = null;
  }
  if (currentFile) {
    try { wx.getFileSystemManager().unlink({ filePath: currentFile }); } catch (err) { /* ignore */ }
    currentFile = '';
  }
  const resolve = activeResolve;
  activeResolve = null;
  if (resolve) resolve('stopped');
}

function stop() {
  generation += 1;
  cleanup();
}

function writeAudio(base64) {
  return new Promise((resolve, reject) => {
    const filePath = `${wx.env.USER_DATA_PATH}/tts_${Date.now()}.mp3`;
    wx.getFileSystemManager().writeFile({
      filePath,
      data: base64,
      encoding: 'base64',
      success: () => resolve(filePath),
      fail: () => reject(new Error('音频写入失败'))
    });
  });
}

function splitText(text) {
  const content = String(text || '').replace(/\s+/g, ' ').trim();
  if (!content) return [];
  if (content.length <= MAX_CHUNK) return [content];

  const chunks = [];
  let rest = content;
  while (rest.length > MAX_CHUNK) {
    let cut = -1;
    const minCut = Math.floor(MAX_CHUNK * 0.5);
    for (let i = MAX_CHUNK; i > minCut; i -= 1) {
      if (BREAK_CHARS.indexOf(rest.charAt(i - 1)) !== -1) {
        cut = i;
        break;
      }
    }
    if (cut === -1) cut = MAX_CHUNK;
    chunks.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) chunks.push(rest);
  return chunks.filter(Boolean);
}

function playFile(filePath) {
  return new Promise((resolve, reject) => {
    audio = wx.createInnerAudioContext();
    activeResolve = () => resolve('stopped');
    audio.src = filePath;
    audio.onEnded(() => {
      activeResolve = null;
      cleanup();
      resolve('ended');
    });
    audio.onError(() => {
      activeResolve = null;
      cleanup();
      reject(new Error('语音播放失败'));
    });
    audio.play();
  });
}

async function speak(text, options = {}) {
  const chunks = splitText(text);
  if (!chunks.length) throw new Error('没有可播报的内容');

  stop();
  const myGeneration = generation;
  let started = false;

  for (let i = 0; i < chunks.length; i += 1) {
    const res = await api.tts({ text: chunks[i] });
    if (myGeneration !== generation) return;
    if (!res || !res.audio) throw new Error('语音合成失败，请稍后重试');

    const filePath = await writeAudio(res.audio);
    if (myGeneration !== generation) {
      try { wx.getFileSystemManager().unlink({ filePath }); } catch (err) { /* ignore */ }
      return;
    }
    currentFile = filePath;

    if (!started) {
      started = true;
      if (options.onStart) options.onStart();
    }
    const result = await playFile(filePath);
    if (result !== 'ended' || myGeneration !== generation) return;
  }

  if (myGeneration === generation && options.onEnd) options.onEnd();
}

module.exports = {
  speak,
  stop,
  splitText,
  isAvailable: () => true
};
