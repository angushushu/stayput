import { outputName } from '../lib/format';
import { stripMetadata } from '../lib/metadata';
import type { ExifSummary } from '../lib/tiff';
import { toolRoot } from './dom';
import { setupWorkbench, type JobResult } from './workbench';

function describeFindings({ gps, camera, dateTaken, software }: ExifSummary): string[] {
  return [
    gps && `Location: ${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)}`,
    camera && `Camera: ${camera}`,
    dateTaken && `Date: ${dateTaken.replace(/^(\d{4}):(\d{2}):/, '$1-$2-')}`,
    software && `Software: ${software}`,
  ].filter((line): line is string => Boolean(line));
}

async function cleanFile(file: File): Promise<JobResult> {
  const { bytes, mime, removed, summary } = stripMetadata(new Uint8Array(await file.arrayBuffer()));
  return {
    blob: new Blob([bytes], { type: mime }),
    name: outputName(file.name, 'clean', mime),
    notes: removed.length > 0
      ? [`Removed: ${removed.join(', ')}`, ...describeFindings(summary)]
      : ['Nothing to remove. This file was already clean.'],
  };
}

setupWorkbench(toolRoot(), cleanFile);
