/* Shared by the TV display and the phone remote. */
const LETTERS = 'BINGO';
const letterOf = n => LETTERS[Math.floor((n - 1) / 15)];
const ALL = ['XXXXX', 'XXXXX', 'XXXXX', 'XXXXX', 'XXXXX'];
// 5x5 grids, X = square to cover. Several frames cycle on screen. The centre square is the FREE space.
const PATTERNS = [
  { id: 'standard', name: 'Standard (any line)', note: 'Any 5 in a row: across, down or diagonal. Free space counts.',
    frames: [['.....','XXXXX','.....','.....','.....'], ['...X.','...X.','...X.','...X.','...X.'], ['X....','.X...','..X..','...X.','....X'], ['....X','...X.','..X..','.X...','X....']] },
  { id: 'corners', name: 'Four Corners', note: 'Cover all four corner squares.', frames: [['X...X','.....','.....','.....','X...X']] },
  { id: 'cornerscenter', name: 'Four Corners + Center', note: 'Four corners plus the free space.', frames: [['X...X','.....','..X..','.....','X...X']] },
  { id: 'blackout', name: 'Blackout (Coverall)', note: 'Cover every square on the card.', frames: [ALL] },
  { id: 't', name: 'Letter T', note: 'Top row plus the middle column.', frames: [['XXXXX','..X..','..X..','..X..','..X..']] },
  { id: 'l', name: 'Letter L', note: 'First column plus the bottom row.', frames: [['X....','X....','X....','X....','XXXXX']] },
  { id: 'x', name: 'Letter X', note: 'Both diagonals.', frames: [['X...X','.X.X.','..X..','.X.X.','X...X']] },
  { id: 'plus', name: 'Plus Sign', note: 'Middle row plus middle column.', frames: [['..X..','..X..','XXXXX','..X..','..X..']] },
  { id: 'h', name: 'Letter H', note: 'First and last columns plus the middle row.', frames: [['X...X','X...X','XXXXX','X...X','X...X']] },
  { id: 'u', name: 'Letter U', note: 'First and last columns plus the bottom row.', frames: [['X...X','X...X','X...X','X...X','XXXXX']] },
  { id: 'n', name: 'Letter N', note: 'First and last columns plus the diagonal.', frames: [['X...X','XX..X','X.X.X','X..XX','X...X']] },
  { id: 'z', name: 'Letter Z', note: 'Top row, bottom row and the diagonal.', frames: [['XXXXX','...X.','..X..','.X...','XXXXX']] },
  { id: 'frame', name: 'Picture Frame', note: 'The entire outside edge of the card.', frames: [['XXXXX','X...X','X...X','X...X','XXXXX']] },
  { id: 'inside', name: 'Inside Square', note: 'The 3x3 ring around the free space.', frames: [['.....','.XXX.','.X.X.','.XXX.','.....']] },
  { id: 'diamond', name: 'Diamond', note: 'Diamond shape through the edge midpoints.', frames: [['..X..','.X.X.','X...X','.X.X.','..X..']] },
  { id: 'stamp', name: 'Postage Stamp', note: 'A 2x2 block in any one corner.', frames: [['XX...','XX...','.....','.....','.....'], ['...XX','...XX','.....','.....','.....'], ['.....','.....','.....','XX...','XX...'], ['.....','.....','.....','...XX','...XX']] },
];
const patternOf = id => PATTERNS.find(p => p.id === id) || PATTERNS[0];
const miniHTML = frame => frame.map((row, r) => [...row].map((ch, c) => `<div class="${ch === 'X' ? 'on' : ''}">${r === 2 && c === 2 ? '★' : ''}</div>`).join('')).join('');
const VOICES = [{ id: 'f1', label: 'Female 1' }, { id: 'f2', label: 'Female 2' }, { id: 'm1', label: 'Male 1' }, { id: 'm2', label: 'Male 2' }];

/* Live state from the server (SSE with automatic reconnect). */
function connect(onState, onStatus) {
  let skew = 0;
  const es = new EventSource('/api/events');
  es.onmessage = e => { const s = JSON.parse(e.data); s.recvAt = Date.now(); onState(s); };
  es.onopen = () => onStatus && onStatus(true);
  es.onerror = () => onStatus && onStatus(false);
  return es;
}

/* Traditional bingo call-out nicknames (family-friendly picks from the classic UK list; a few numbers have none). */
const NICK = {1:"Kelly's eye",2:'One little duck',3:'Cup of tea',4:'Knock at the door',5:'Man alive',6:'Half a dozen',7:'Lucky seven',8:'Garden gate',9:"Doctor's orders",
10:'Downing Street',11:'Legs eleven',12:'One dozen',13:'Unlucky for some',14:"Valentine's Day",15:'Young and keen',16:'Sweet sixteen',17:'Dancing queen',18:'Coming of age',
19:'Goodbye teens',20:'One score',21:'Key of the door',22:'Two little ducks',23:'Thee and me',24:'Two dozen',25:'Duck and dive',26:'Pick and mix',27:'Gateway to heaven',
28:'In a state',29:'Rise and shine',30:'Burlington Bertie',31:'Get up and run',32:'Buckle my shoe',33:'All the threes',34:'Ask for more',35:'Jump and jive',36:'Three dozen',
37:'More than eleven',38:'Christmas cake',39:'Steps',40:'Life begins at forty',41:'Time for fun',42:'Winnie the Pooh',44:'Droopy drawers',45:'Halfway there',46:'Up to tricks',
47:'Four and seven',48:'Four dozen',49:'Nifty fifty minus one',50:'Half a century',51:'Tweak of the thumb',52:'Weeks in a year',53:'Stuck in the tree',54:'Clean the floor',
55:'Snakes alive',56:'Was she worth it',57:'Heinz varieties',58:'Make them wait',59:'Brighton line',60:'Five dozen',61:"Baker's bun",62:'Tickety-boo',63:'Tickle me',
64:'Red raw',65:'Old age pension',66:'Clickety click',67:'Made in heaven',68:'Saving grace',70:'Three score and ten',71:'Bang on the drum',72:'Six dozen',73:'Queen bee',
74:'Candy store',75:'Strive and strive'};
const SOUNDS = [{id:'fanfare',label:'Fanfare',e:'🎺'},{id:'drumroll',label:'Drum roll',e:'🥁'},{id:'applause',label:'Applause',e:'👏'},{id:'airhorn',label:'Air horn',e:'📣'},
  {id:'tada',label:'Ta-da!',e:'✨'},{id:'ding',label:'Ding!',e:'🔔'},{id:'quack',label:'Quack (22)',e:'🦆'},{id:'sad',label:'So close…',e:'😢'}];
const SAYINGS = ['Eyes down, look in!','Good luck, everyone!','Bingo! We have a winner!','Check that card, please.','Hold your cards while we verify.','Valid bingo. Congratulations!',
  'Not a valid bingo. Play on!','Anyone close? Shout when you need one!','Next game coming up.','Take a quick break. We will be right back.','Last chance for this game!','Unlucky for some!'];

/* ---------- Card win check (used by the server to verify claims and by the player's phone to enable the BINGO button) ----------
   card: 25 numbers, row-major, 0 = FREE. covered: Set of numbers that were both called AND tapped by the player. */
function winCheck(card, covered, patternId) {
  const on = i => card[i] === 0 || covered.has(card[i]);
  const p = patternOf(patternId);
  if (p.id === 'standard') {
    const lines = [];
    for (let k = 0; k < 5; k++) { lines.push([0, 1, 2, 3, 4].map(c => k * 5 + c), [0, 1, 2, 3, 4].map(r => r * 5 + k)); }
    lines.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
    return lines.some(l => l.every(on));
  }
  return p.frames.some(f => [...f.join('')].every((ch, i) => ch !== 'X' || on(i)));   // any frame: Postage Stamp = any corner
}
if (typeof module !== 'undefined') module.exports = { PATTERNS, patternOf, winCheck };
