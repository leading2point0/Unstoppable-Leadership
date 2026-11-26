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
