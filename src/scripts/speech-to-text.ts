import { toSrt } from '../lib/subtitles';
import { transcribe } from './ai-client';
import { find, toolRoot, UserFacingError } from './dom';
import { setupModelChoice } from './model-choice';
import { setupWorkbench } from './workbench';

const SAMPLE_RATE = 16_000;
const root = toolRoot();
const quality = setupModelChoice(root);
/** Languages the best model knows. The small one knows them all. */
const BEST_LANGUAGES = ['en', 'fr', 'de', 'it', 'es', 'pt', 'el', 'nl', 'pl', 'ar', 'vi', 'zh', 'ja', 'ko'];
const language = find<HTMLSelectElement>(root, '#language');
const button = find<HTMLButtonElement>(root, '#record');
const recordStatus = find<HTMLElement>(root, '#record-status');

/** The model needs one channel at 16 kHz; the browser converts while decoding. */
async function decodeAudio(file: File): Promise<Float32Array> {
  try {
    const context = new OfflineAudioContext(1, 1, SAMPLE_RATE);
    const audio = await context.decodeAudioData(await file.arrayBuffer());
    const channels = Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i));
    return channels.length === 1 ? channels[0]! : channels[0]!.map((_, i) => channels.reduce((sum, channel) => sum + channel[i]!, 0) / channels.length);
  } catch (cause) {
    throw new UserFacingError('This browser could not find sound it can play in this file.', { cause });
  }
}

const { add } = setupWorkbench(root, async (file, report) => {
  const model = await quality();
  if (model === 'best' && !BEST_LANGUAGES.includes(language.value)) {
    throw new UserFacingError('The best model does not know this language. Choose the small model and try again.');
  }
  const audio = await decodeAudio(file);
  const { text, cues } = await transcribe({ audio, quality: model, language: language.value }, report);
  if (!text) return { name: file.name, original: file, notes: ['No speech was found.'] };
  return {
    name: `${file.name.replace(/\.[^.]*$/, '')}.srt`,
    notes: [], text, original: file,
    blob: new Blob([toSrt(cues)], { type: 'application/x-subrip' }),
    downloadLabel: 'Save subtitles (SRT)',
  };
}, { name: 'speech.wav', load: () => import('../assets/examples/speech.wav?inline') });

let recorder: MediaRecorder | null = null;

async function startRecording(): Promise<void> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const parts: Blob[] = [];
  const active = new MediaRecorder(stream);
  active.addEventListener('dataavailable', ({ data }) => parts.push(data));
  active.addEventListener('stop', () => {
    stream.getTracks().forEach((track) => track.stop());
    recorder = null;
    button.textContent = 'Record';
    recordStatus.textContent = '';
    add([new File(parts, 'Recording.webm', { type: active.mimeType })]);
  });
  active.start();
  recorder = active;
  button.textContent = 'Stop';
  recordStatus.textContent = 'Recording…';
}

button.addEventListener('click', async () => {
  if (recorder) return recorder.stop();
  button.disabled = true;
  try {
    await startRecording();
  } catch (error) {
    console.warn(error);
    recordStatus.textContent = 'The microphone is not available. Allow it in your browser, or choose a file.';
  } finally {
    button.disabled = false;
  }
});
