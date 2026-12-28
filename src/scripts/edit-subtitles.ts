import { mergeShortCues, parseSubtitles, retime, splitLongCues, toSrt, toVtt } from '../lib/subtitles';
import { find, toolRoot, UserFacingError } from './dom';
import { setupWorkbench } from './workbench';

const MIN_SPLIT = 10;
const root = toolRoot();
const valueOf = (id: string): string => find<HTMLInputElement>(root, `#${id}`).value;

const { redo } = setupWorkbench(root, async (file) => {
  const [shift, split, merge] = [Number(valueOf('shift')), Number(valueOf('split')), Number(valueOf('merge'))];
  if (split !== 0 && split < MIN_SPLIT) throw new UserFacingError(`Split at ${MIN_SPLIT} letters or more.`);
  const cues = parseSubtitles(await file.text());
  const timed = retime(cues, shift, Number(valueOf('speed')));
  const joined = merge > 0 ? mergeShortCues(timed, merge) : timed;
  const result = split > 0 ? splitLongCues(joined, split) : joined;
  if (result.length === 0) throw new UserFacingError('Moving by this much puts every subtitle before the start.');
  const isVtt = valueOf('format') === 'vtt';
  const text = isVtt ? toVtt(result) : toSrt(result);
  return {
    name: `${file.name.replace(/\.[^.]*$/, '')}-edited.${valueOf('format')}`,
    notes: [`${cues.length} subtitles before, ${result.length} after`],
    text,
    blob: new Blob([text], { type: isVtt ? 'text/vtt' : 'application/x-subrip' }),
  };
});
find(root, '.settings').addEventListener('change', redo);
