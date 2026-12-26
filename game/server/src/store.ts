import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { SavedArena } from './engine';

/** Atomic JSON checkpoint; never writes in the middle of a combat step. */
export class ArenaStore {
  private pending:Promise<void>=Promise.resolve();
  constructor(private readonly path:string){}
  async load():Promise<SavedArena|null> {
    try {
      const raw=JSON.parse(await readFile(this.path,'utf8')) as SavedArena;
      return raw && raw.version===1 && Array.isArray(raw.players) ? raw : null;
    } catch(error) {
      if((error as NodeJS.ErrnoException).code==='ENOENT')return null;
      // A corrupt/unreadable checkpoint is not an empty audience. Refuse to
      // silently overwrite it; the operator can inspect or restore the file.
      throw new Error(`Could not read saved progression: ${this.path}`,{cause:error});
    }
  }
  save(data:SavedArena):Promise<void> {
    const content=JSON.stringify(data);
    this.pending=this.pending.catch(()=>{}).then(async()=>{
      await mkdir(dirname(this.path),{recursive:true});
      const temp=`${this.path}.${process.pid}.tmp`;
      await writeFile(temp,content,{mode:0o600});
      await rename(temp,this.path);
    });
    return this.pending;
  }
}
