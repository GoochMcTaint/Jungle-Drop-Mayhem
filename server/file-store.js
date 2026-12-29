import fs from 'node:fs';
import { RatingStore } from './ratings.js';

const YEAR = 366 * 864e5; // players not seen for this long are forgotten, as the privacy policy says

export class FileStore extends RatingStore {
  constructor(file) {
    super();
    this.file = file;
    if (fs.existsSync(file)) for (const p of JSON.parse(fs.readFileSync(file, 'utf8'))) if (!(p.seen < Date.now() - YEAR)) this.players.set(p.token, p);
  }
  save() {
    fs.writeFileSync(this.file + '.tmp', JSON.stringify([...this.players.values()].filter((p) => p.games || p.blocks?.length || p.reports?.length)));
    fs.renameSync(this.file + '.tmp', this.file);
  }
}
