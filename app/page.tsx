'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Move } from 'chess.js';
import {
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Download,
  FlipVertical2,
  Gauge,
  History,
  RotateCcw,
  Settings,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;
const pieceAsset = (color: 'w' | 'b', type: string) =>
  asset(`pieces/${color}${type.toUpperCase()}.png`);
type EngineState = {
  status: string;
  depth: number;
  eval: string;
  best: string;
  line: string;
};
const emptyEngine: EngineState = {
  status: 'Starting Stockfish…',
  depth: 0,
  eval: '0.00',
  best: '—',
  line: 'Waiting for a position',
};
export default function Home() {
  const initial = useMemo(() => new Chess(), []),
    [fens, setFens] = useState([initial.fen()]),
    [moves, setMoves] = useState<Move[]>([]),
    [index, setIndex] = useState(0),
    [selected, setSelected] = useState<string | null>(null),
    [flipped, setFlipped] = useState(false),
    [engine, setEngine] = useState<EngineState>(emptyEngine),
    [pgnOpen, setPgnOpen] = useState(false),
    [pgnText, setPgnText] = useState(''),
    [importError, setImportError] = useState('');
  const workerRef = useRef<Worker | null>(null);
  const position = useMemo(() => new Chess(fens[index]), [fens, index]);
  useEffect(() => {
    const worker = new Worker(asset('stockfish-18-lite-single.js'));
    workerRef.current = worker;
    worker.onmessage = (event) => {
      const text = typeof event.data === 'string' ? event.data : '';
      if (
        text.startsWith('info') &&
        text.includes(' score ') &&
        text.includes(' pv ')
      ) {
        const depth = Number(text.match(/depth (\d+)/)?.[1] || 0),
          cp = text.match(/score cp (-?\d+)/)?.[1],
          mate = text.match(/score mate (-?\d+)/)?.[1],
          pv = text.split(' pv ')[1]?.split(' ').slice(0, 8).join(' ') || '',
          turn = new Chess(fens[index]).turn();
        let value = mate ? `M${mate}` : (Number(cp || 0) / 100).toFixed(2);
        if (turn === 'b' && !mate) value = (-Number(value)).toFixed(2);
        setEngine((s) => ({
          ...s,
          status: 'Stockfish 18 · Local',
          depth,
          eval: value,
          line: pv || s.line,
        }));
      }
      if (text.startsWith('bestmove')) {
        const best = text.split(' ')[1] || '—';
        setEngine((s) => ({ ...s, best, status: 'Stockfish 18 · Local' }));
      }
    };
    worker.postMessage('uci');
    worker.postMessage('setoption name Threads value 1');
    worker.postMessage('setoption name Hash value 32');
    return () => worker.terminate();
  }, []);
  useEffect(() => {
    const worker = workerRef.current;
    if (!worker) return;
    setEngine({ ...emptyEngine, status: 'Analyzing…' });
    worker.postMessage('stop');
    worker.postMessage(`position fen ${fens[index]}`);
    worker.postMessage('go depth 14');
  }, [fens, index]);
  const goTo = useCallback(
    (next: number) => {
      setIndex(Math.max(0, Math.min(next, moves.length)));
      setSelected(null);
    },
    [moves.length],
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goTo(index - 1);
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goTo(index + 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goTo, index]);
  function playMove(from: string, to: string) {
    const game = new Chess(fens[index]),
      move = game.move({ from, to, promotion: 'q' });
    if (!move) return;
    setFens([...fens.slice(0, index + 1), game.fen()]);
    setMoves([...moves.slice(0, index), move]);
    setIndex(index + 1);
    setSelected(null);
  }
  function clickSquare(square: string) {
    if (selected) {
      if (selected === square) {
        setSelected(null);
        return;
      }
      if (
        position
          .moves({ square: selected as never, verbose: true })
          .some((m) => m.to === square)
      ) {
        playMove(selected, square);
        return;
      }
    }
    const piece = position.get(square as never);
    setSelected(piece && piece.color === position.turn() ? square : null);
  }
  function reset() {
    const game = new Chess();
    setFens([game.fen()]);
    setMoves([]);
    setIndex(0);
    setSelected(null);
  }
  function importPgn(text: string) {
    try {
      const game = new Chess();
      game.loadPgn(text);
      const imported = game.history({ verbose: true }),
        replay = new Chess(),
        next = [replay.fen()];
      for (const m of imported) {
        replay.move(m.san);
        next.push(replay.fen());
      }
      if (!imported.length) throw new Error();
      setMoves(imported);
      setFens(next);
      setIndex(imported.length);
      setPgnOpen(false);
      setImportError('');
    } catch {
      setImportError(
        'That PGN could not be read. Copy the complete PGN from Chess.com and try again.',
      );
    }
  }
  function loadFile(file?: File) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      setPgnText(text);
      importPgn(text);
    };
    reader.readAsText(file);
  }
  const files = flipped ? 'hgfedcba'.split('') : 'abcdefgh'.split(''),
    ranks = flipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1],
    legalTargets = selected
      ? position
          .moves({ square: selected as never, verbose: true })
          .map((m) => m.to)
      : [],
    currentMove = index > 0 ? moves[index - 1] : null;
  return (
    <main className="app-shell">
      <aside className="rail">
        <div className="rail-logo"><img src={pieceAsset('w', 'n')} alt="" /></div>
        <button className="rail-item active">
          <Gauge />
          <span>Play</span>
        </button>
        <button className="rail-item" onClick={() => setPgnOpen(true)}>
          <Upload />
          <span>Import</span>
        </button>
        <button className="rail-item">
          <History />
          <span>Games</span>
        </button>
        <button className="rail-item rail-bottom">
          <Settings />
          <span>Settings</span>
        </button>
      </aside>
      <section className="play-area">
        <div className="player-strip top">
          <div className="player-avatar black"><img src={pieceAsset('b', 'p')} alt="" /></div>
          <div>
            <strong>
              {position.turn() === 'b' ? 'Black to move' : 'Black'}
            </strong>
            <span>Opponent</span>
          </div>
          <div className="clock">10:00</div>
        </div>
        <div className="board-shell">
          <div className="chessboard" data-testid="chessboard">
            {ranks.flatMap((rank, ri) =>
              files.map((file, fi) => {
                const square = `${file}${rank}`,
                  piece = position.get(square as never),
                  isLight = ('abcdefgh'.indexOf(file) + rank) % 2 === 1,
                  last =
                    currentMove &&
                    (currentMove.from === square || currentMove.to === square),
                  legal = legalTargets.includes(square as never),
                  capture = legal && !!piece;
                return (
                  <button
                    key={square}
                    data-square={square}
                    aria-label={`${square}${piece ? ` ${piece.color}${piece.type}` : ''}`}
                    className={`board-square ${isLight ? 'light' : 'dark'} ${last ? 'last' : ''} ${selected === square ? 'selected' : ''}`}
                    onClick={() => clickSquare(square)}
                  >
                    {fi === 0 && <span className="coord rank">{rank}</span>}
                    {ri === 7 && <span className="coord file">{file}</span>}
                    {legal && (
                      <span className={capture ? 'capture-ring' : 'move-dot'} />
                    )}{' '}
                    {piece && <img className="chess-piece" src={pieceAsset(piece.color, piece.type)} alt="" />}
                  </button>
                );
              }),
            )}
          </div>
        </div>
        <div className="player-strip bottom">
          <div className="player-avatar white"><img src={pieceAsset('w', 'p')} alt="" /></div>
          <div>
            <strong>
              {position.turn() === 'w' ? 'White to move' : 'White'}
            </strong>
            <span>You</span>
          </div>
          <div className="clock active">10:00</div>
        </div>
      </section>
      <aside className="analysis-panel">
        <header className="panel-header">
          <div>
            <span className="kicker">LOCAL ENGINE</span>
            <h1>Game analysis</h1>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Flip board"
            onClick={() => setFlipped((v) => !v)}
          >
            <FlipVertical2 />
          </Button>
        </header>
        <div className="engine-card">
          <div className="eval-block">
            <strong>{engine.eval}</strong>
            <span>Evaluation</span>
          </div>
          <div className="engine-info">
            <strong>{engine.status}</strong>
            <span>Depth {engine.depth || '—'} · No AI or cloud service</span>
          </div>
        </div>
        <div className="best-line">
          <div className="best-label">
            <span>Best move</span>
            <strong>{engine.best}</strong>
          </div>
          <p>{engine.line}</p>
        </div>
        <div className="move-title">
          <h2>Moves</h2>
          <span>
            {moves.length ? `${index} / ${moves.length}` : 'New game'}
          </span>
        </div>
        <div className="move-list">
          {moves.length === 0 ? (
            <div className="empty-moves">
              <strong>Make any legal move</strong>
              <span>
                You control both White and Black. Stockfish will analyze every
                position.
              </span>
            </div>
          ) : (
            Array.from({ length: Math.ceil(moves.length / 2) }, (_, i) => (
              <div className="move-row" key={i}>
                <span className="move-number">{i + 1}.</span>
                {moves[i * 2] && (
                  <button
                    className={index === i * 2 + 1 ? 'current' : ''}
                    onClick={() => goTo(i * 2 + 1)}
                  >
                    {moves[i * 2].san}
                  </button>
                )}
                {moves[i * 2 + 1] && (
                  <button
                    className={index === i * 2 + 2 ? 'current' : ''}
                    onClick={() => goTo(i * 2 + 2)}
                  >
                    {moves[i * 2 + 1].san}
                  </button>
                )}
              </div>
            ))
          )}
        </div>
        <div className="position-note">
          <span>
            {currentMove ? `After ${currentMove.san}` : 'Starting position'}
          </span>
          <p>
            {engine.status === 'Analyzing…'
              ? 'Stockfish is calculating the strongest continuation.'
              : `Stockfish prefers ${engine.best} from this position.`}
          </p>
        </div>
        <div className="controls">
          <Button
            variant="outline"
            size="icon"
            aria-label="Previous move"
            disabled={index === 0}
            onClick={() => goTo(index - 1)}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Next move"
            disabled={index === moves.length}
            onClick={() => goTo(index + 1)}
          >
            <ChevronRight />
          </Button>
          <Button variant="outline" className="reset-button" onClick={reset}>
            <RotateCcw /> New game
          </Button>
        </div>
        <button className="import-cta" onClick={() => setPgnOpen(true)}>
          <div>
            <Upload />
            <span>
              <strong>Import a Chess.com game</strong>
              <small>Paste PGN or choose a .pgn file</small>
            </span>
          </div>
          <ChevronRight />
        </button>
        <div className="shortcut">
          <span>
            <kbd>←</kbd>
            <kbd>→</kbd> Review moves
          </span>
          <span>All analysis runs on this device</span>
        </div>
      </aside>
      {pgnOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setPgnOpen(false);
          }}
        >
          <section
            className="pgn-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pgn-title"
          >
            <div className="modal-icon">
              <ClipboardPaste />
            </div>
            <h2 id="pgn-title">Import Chess.com game</h2>
            <p>
              On Chess.com, open your completed game, choose{' '}
              <strong>Share → PGN</strong>, then paste it here.
            </p>
            <textarea
              aria-label="PGN moves"
              value={pgnText}
              onChange={(e) => setPgnText(e.target.value)}
              placeholder={
                '[Event "Live Chess"]\n[White "You"]\n[Black "Opponent"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6'
              }
            />
            {importError && <div className="import-error">{importError}</div>}
            <div className="modal-actions">
              <label className="file-button">
                <Download /> Choose .pgn
                <input
                  type="file"
                  accept=".pgn,text/plain"
                  onChange={(e) => loadFile(e.target.files?.[0])}
                />
              </label>
              <Button variant="outline" onClick={() => setPgnOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => importPgn(pgnText)}
                disabled={!pgnText.trim()}
              >
                Import game
              </Button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
