// What is playing, as the archive reports it: Plana only listens to the player's own audio element (play, pause, ended, ... events). She never starts, stops, seeks or changes it, and she reads nothing else about it
// than which entry it holds (the id the archive already writes on the element) and whether it is running.
const $ = id => document.getElementById(id);

export class Music {
  constructor() {
    this.id = ''; this.playing = false; this.on = false; this.audio = null; this.onChange = null;
    this.read = () => {
      const a = this.audio; if (!a) return;
      const id = a.dataset.entryId || '', playing = !!id && !a.paused && !a.ended && !a.error;
      if (id === this.id && playing === this.playing) return;
      this.id = id; this.playing = playing;
      if (this.onChange) this.onChange(this);
    };
  }
  start() {
    if (this.on) return;
    this.audio = $('persistentAudio'); if (!this.audio) return;
    this.on = true;
    for (const name of ['play', 'playing', 'pause', 'ended', 'emptied', 'error', 'loadstart']) this.audio.addEventListener(name, this.read);
    this.read();
  }
  stop() {
    if (!this.on) return;
    this.on = false;
    for (const name of ['play', 'playing', 'pause', 'ended', 'emptied', 'error', 'loadstart']) this.audio.removeEventListener(name, this.read);
    this.id = ''; this.playing = false;
  }
  // the card of the track that is playing (null when it is not in the list that is showing)
  card() {
    if (!this.id) return null;
    for (const el of document.querySelectorAll('#grid .item[data-entry-kind="music"]')) if (el.dataset.entryId === this.id) return el;
    return null;
  }
}
