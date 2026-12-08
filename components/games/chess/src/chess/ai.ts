import { Square, PieceSymbol, Color, Chess } from 'chess.js';
import { gameState } from './state';
import { PST_PAWN, PST_KNIGHT, PST_BISHOP, PST_ROOK, PST_QUEEN, PST_KING_MID } from './constants';
import { executeMove } from './gameEngine';

const STOCKFISH_URLS = [
    'https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js',
    'https://cdn.jsdelivr.net/npm/stockfish.js@10.0.2/stockfish.js',
];

let reviewWorker: Worker | null = null;
let reviewWorkerReady = false;
let stockfishBlobUrl: string | null = null;
let isStockfishLoading = false;

export const fenEvalCache: Map<string, number> = new Map();
let currentLiveAnalysisFen: string | null = null;
let currentLiveAnalysisScore: number | null = null;
let analysisTimeoutTimer: ReturnType<typeof setTimeout> | null = null;
let liveAnalysisQueue: string[] = [];
let reviewQueue: string[] = [];
let isReviewing = false;
let lastHighlightedReviewIdx = -1;

let pendingAiTimer: ReturnType<typeof setTimeout> | null = null;
let stockfishMoveTimeout: ReturnType<typeof setTimeout> | null = null;
let activeSearchId = 0;
let activeSearchMeta: {
    searchId: number;
    sessionId: number;
    fen: string;
    fallbackFn: () => void;
} | null = null;

function isCurrentAITurn(): boolean {
    if (!gameState.isMatchActive || gameState.isReviewMode || gameState.game.isGameOver()) {
        return false;
    }
    const turn = gameState.game.turn();
    return (gameState.gameMode === 'pvai-w' && turn === 'b') || (gameState.gameMode === 'pvai-b' && turn === 'w');
}

export function cancelPendingAI() {
    if (pendingAiTimer) {
        clearTimeout(pendingAiTimer);
        pendingAiTimer = null;
    }
    if (stockfishMoveTimeout) {
        clearTimeout(stockfishMoveTimeout);
        stockfishMoveTimeout = null;
    }
    activeSearchId++;
    activeSearchMeta = null;

    if (gameState.stockfishWorker && gameState.stockfishReady) {
        try {
            gameState.stockfishWorker.postMessage('stop');
        } catch {}
    }
}

export function terminateStockfish() {
    cancelPendingAI();

    if (analysisTimeoutTimer) {
        clearTimeout(analysisTimeoutTimer);
        analysisTimeoutTimer = null;
    }
    liveAnalysisQueue = [];
    currentLiveAnalysisFen = null;
    currentLiveAnalysisScore = null;
    isReviewing = false;

    if (gameState.stockfishWorker) {
        try {
            gameState.stockfishWorker.terminate();
        } catch {}
        gameState.stockfishWorker = null;
    }
    gameState.stockfishReady = false;

    if (reviewWorker) {
        try {
            reviewWorker.terminate();
        } catch {}
        reviewWorker = null;
    }
    reviewWorkerReady = false;

    if (stockfishBlobUrl) {
        try {
            URL.revokeObjectURL(stockfishBlobUrl);
        } catch {}
        stockfishBlobUrl = null;
    }
    isStockfishLoading = false;
}

async function fetchStockfishScript(): Promise<string> {
    let lastError: unknown = null;
    for (const url of STOCKFISH_URLS) {
        try {
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }
            const code = await response.text();
            if (!code || code.length < 1000 || code.trimStart().startsWith('<')) {
                throw new Error('Invalid Stockfish script payload');
            }
            return code;
        } catch (err) {
            lastError = err;
        }
    }
    throw lastError || new Error('All Stockfish CDN URLs failed');
}

export function initStockfish() {
    if (isStockfishLoading || (gameState.stockfishWorker && reviewWorker)) return;
    isStockfishLoading = true;

    fetchStockfishScript()
        .then(code => {
            const blob = new Blob([code], { type: 'application/javascript' });
            stockfishBlobUrl = URL.createObjectURL(blob);

            const playWorker = new Worker(stockfishBlobUrl);
            playWorker.onmessage = handleStockfishOutput;
            playWorker.onerror = () => {
                gameState.stockfishReady = false;
                if (activeSearchMeta) {
                    const meta = activeSearchMeta;
                    activeSearchMeta = null;
                    if (stockfishMoveTimeout) {
                        clearTimeout(stockfishMoveTimeout);
                        stockfishMoveTimeout = null;
                    }
                    if (meta.sessionId === gameState.sessionId && meta.fen === gameState.game.fen() && isCurrentAITurn()) {
                        meta.fallbackFn();
                    }
                }
            };
            gameState.stockfishWorker = playWorker;
            playWorker.postMessage('uci');

            const revWorker = new Worker(stockfishBlobUrl);
            revWorker.onmessage = handleReviewWorkerOutput;
            revWorker.onerror = () => {
                reviewWorkerReady = false;
                flushLiveAnalysisWithFallback();
            };
            reviewWorker = revWorker;
            revWorker.postMessage('uci');
        })
        .catch(err => {
            console.warn('Stockfish Worker fallback active.', err);
            gameState.stockfishReady = false;
            reviewWorkerReady = false;
        })
        .finally(() => {
            isStockfishLoading = false;
        });
}

export function notifyStockfishNewGame() {
    if (gameState.stockfishWorker && gameState.stockfishReady) {
        try {
            gameState.stockfishWorker.postMessage('stop');
            gameState.stockfishWorker.postMessage('ucinewgame');
            gameState.stockfishWorker.postMessage('isready');
        } catch {}
    }
}

function getFallbackFenEval(fen: string): number {
    try {
        const tempGame = new Chess(fen);
        if (tempGame.isGameOver()) {
            if (tempGame.isCheckmate()) {
                return tempGame.turn() === 'w' ? -10000 : 10000;
            }
            return 0;
        }
        return evaluateBoard(tempGame.board());
    } catch {
        return 0;
    }
}

function flushLiveAnalysisWithFallback() {
    if (!isReviewing) return;
    if (currentLiveAnalysisFen) {
        fenEvalCache.set(currentLiveAnalysisFen, currentLiveAnalysisScore ?? getFallbackFenEval(currentLiveAnalysisFen));
        currentLiveAnalysisFen = null;
    }
    while (liveAnalysisQueue.length > 0) {
        const fen = liveAnalysisQueue.shift()!;
        if (!fenEvalCache.has(fen)) {
            fenEvalCache.set(fen, getFallbackFenEval(fen));
        }
    }
    renderReviewSidebar();
}

export function requestLiveEvaluation(fen: string) {
    if (!fenEvalCache.has(fen) && !liveAnalysisQueue.includes(fen) && currentLiveAnalysisFen !== fen) {
        liveAnalysisQueue.push(fen);
        processLiveAnalysisQueue();
    }
}

export function prioritizeReviewMoveAnalysis(index: number) {
    if (!reviewQueue || reviewQueue.length === 0) return;

    const fensToPrioritize: string[] = [];
    if (index > 0 && reviewQueue[index - 1] && !fenEvalCache.has(reviewQueue[index - 1])) {
        fensToPrioritize.push(reviewQueue[index - 1]);
    }
    if (reviewQueue[index] && !fenEvalCache.has(reviewQueue[index])) {
        fensToPrioritize.push(reviewQueue[index]);
    }

    for (let i = fensToPrioritize.length - 1; i >= 0; i--) {
        const fen = fensToPrioritize[i];
        const existingIdx = liveAnalysisQueue.indexOf(fen);
        if (existingIdx > -1) {
            liveAnalysisQueue.splice(existingIdx, 1);
        }
        liveAnalysisQueue.unshift(fen);
    }

    processLiveAnalysisQueue();
}

function processLiveAnalysisQueue() {
    if (currentLiveAnalysisFen || liveAnalysisQueue.length === 0) return;

    if (!reviewWorker || !reviewWorkerReady) {
        // If Stockfish review worker isn't available yet and we're in Review Mode, don't hang forever
        if (isReviewing && !isStockfishLoading) {
            flushLiveAnalysisWithFallback();
        }
        return;
    }

    currentLiveAnalysisFen = liveAnalysisQueue.shift()!;
    currentLiveAnalysisScore = null;

    try {
        reviewWorker.postMessage('position fen ' + currentLiveAnalysisFen);
        reviewWorker.postMessage('go depth 10');
    } catch {
        fenEvalCache.set(currentLiveAnalysisFen, getFallbackFenEval(currentLiveAnalysisFen));
        currentLiveAnalysisFen = null;
        processLiveAnalysisQueue();
        return;
    }

    if (analysisTimeoutTimer) clearTimeout(analysisTimeoutTimer);
    analysisTimeoutTimer = setTimeout(() => {
        if (currentLiveAnalysisFen) {
            const scoreToSave = currentLiveAnalysisScore ?? getFallbackFenEval(currentLiveAnalysisFen);
            fenEvalCache.set(currentLiveAnalysisFen, scoreToSave);
            currentLiveAnalysisFen = null;
            processLiveAnalysisQueue();
            if (isReviewing) {
                renderReviewSidebar();
            }
        }
    }, 3500);
}

export function handleReviewWorkerOutput(event: MessageEvent) {
    const line = typeof event.data === 'string' ? event.data : '';
    if (line === 'uciok') {
        reviewWorker?.postMessage('isready');
        reviewWorkerReady = true;
        processLiveAnalysisQueue();
        return;
    }
    if (line === 'readyok') {
        reviewWorkerReady = true;
        processLiveAnalysisQueue();
        return;
    }

    if (!currentLiveAnalysisFen) return;

    if (line.includes('score cp ')) {
        const match = line.match(/score cp (-?\d+)/);
        if (match) {
            let cp = parseInt(match[1], 10);
            const fenParts = currentLiveAnalysisFen.split(' ');
            if (fenParts[1] !== 'w') cp = -cp;
            currentLiveAnalysisScore = cp;
        }
    } else if (line.includes('score mate ')) {
        const match = line.match(/score mate (-?\d+)/);
        if (match) {
            const movesToMate = parseInt(match[1], 10);
            let cp = movesToMate > 0 ? 10000 - movesToMate * 10 : -10000 - movesToMate * 10;
            const fenParts = currentLiveAnalysisFen.split(' ');
            if (fenParts[1] !== 'w') cp = -cp;
            currentLiveAnalysisScore = cp;
        }
    }

    if (line.startsWith('bestmove')) {
        if (analysisTimeoutTimer) {
            clearTimeout(analysisTimeoutTimer);
            analysisTimeoutTimer = null;
        }

        if (currentLiveAnalysisFen) {
            const scoreToSave = currentLiveAnalysisScore ?? getFallbackFenEval(currentLiveAnalysisFen);
            fenEvalCache.set(currentLiveAnalysisFen, scoreToSave);
        }

        currentLiveAnalysisFen = null;
        processLiveAnalysisQueue();

        if (isReviewing) {
            renderReviewSidebar();
        }
    }
}

export function startStockfishReview() {
    isReviewing = true;
    lastHighlightedReviewIdx = -1;
    gameState.moveEvaluations = [];

    const tempGame = new Chess();
    reviewQueue = [tempGame.fen()];
    requestLiveEvaluation(tempGame.fen());

    for (const move of gameState.reviewHistory) {
        try {
            tempGame.move({ from: move.from, to: move.to, promotion: move.promotion });
            const fen = tempGame.fen();
            reviewQueue.push(fen);
            requestLiveEvaluation(fen);
        } catch (e) {
            console.warn('Error reconstructing review move:', e);
        }
    }

    // Safety fallback if reviewWorker takes too long to initialize
    setTimeout(() => {
        if (isReviewing && !reviewWorkerReady) {
            flushLiveAnalysisWithFallback();
        }
    }, 2500);

    renderReviewSidebar();
}

export function stopStockfishReview() {
    isReviewing = false;
    lastHighlightedReviewIdx = -1;
}

export function handleStockfishOutput(event: MessageEvent) {
    const line = typeof event.data === 'string' ? event.data : '';
    if (line === 'uciok') {
        gameState.stockfishReady = true;
        gameState.stockfishWorker?.postMessage('isready');
        return;
    }
    if (line === 'readyok') {
        gameState.stockfishReady = true;
        return;
    }

    if (line.startsWith('bestmove')) {
        const meta = activeSearchMeta;
        if (!meta) return;

        // Clear current search tracking immediately
        activeSearchMeta = null;
        if (stockfishMoveTimeout) {
            clearTimeout(stockfishMoveTimeout);
            stockfishMoveTimeout = null;
        }

        // Reject stale responses from previous games, turns, or non-AI states
        if (
            meta.sessionId !== gameState.sessionId ||
            meta.fen !== gameState.game.fen() ||
            !isCurrentAITurn()
        ) {
            return;
        }

        const moveStr = line.split(' ')[1];
        if (moveStr && moveStr !== '(none)' && moveStr.length >= 4) {
            const from = moveStr.substring(0, 2) as Square;
            const to = moveStr.substring(2, 4) as Square;
            const promotion = moveStr.length > 4 ? moveStr.substring(4, 5) : undefined;
            if (executeMove({ from, to, promotion })) {
                return;
            }
        }

        // If Stockfish returned (none) or invalid move, run fallback so turn never locks
        meta.fallbackFn();
    }
}

export function renderReviewSidebar() {
    const listEl = document.getElementById('review-moves-list');
    if (!listEl) return;

    const prevScrollTop = listEl.scrollTop;
    listEl.innerHTML = '';

    gameState.moveEvaluations = [];
    let isFullyAnalyzed = true;

    for (let i = 0; i < gameState.reviewHistory.length; i++) {
        const move = gameState.reviewHistory[i];
        const prevFen = reviewQueue[i];
        const currFen = reviewQueue[i + 1];

        const hasPrev = prevFen !== undefined && fenEvalCache.has(prevFen);
        const hasCurr = currFen !== undefined && fenEvalCache.has(currFen);

        let ev: { classification: string; label: string; badgeColor: string } | undefined;

        if (hasPrev && hasCurr) {
            const prevEval = fenEvalCache.get(prevFen)!;
            const currEval = fenEvalCache.get(currFen)!;
            const diff = move.color === 'w' ? (currEval - prevEval) : (prevEval - currEval);

            let classification = 'normal';
            let label = 'Normal';
            let badgeColor = '#64748b';

            if (diff <= -250) {
                classification = 'blunder';
                label = 'Blunder ❓❓';
                badgeColor = '#ef4444';
            } else if (diff <= -100) {
                classification = 'mistake';
                label = 'Mistake ❓';
                badgeColor = '#f97316';
            } else if (diff <= -50) {
                classification = 'inaccuracy';
                label = 'Inaccuracy ?!';
                badgeColor = '#eab308';
            } else if (diff >= 150) {
                classification = 'brilliant';
                label = 'Brilliant !!';
                badgeColor = '#06b6d4';
            } else if (diff >= 50) {
                classification = 'great';
                label = 'Great !';
                badgeColor = '#3b82f6';
            } else if (diff >= 10) {
                classification = 'good';
                label = 'Good ✓';
                badgeColor = '#22c55e';
            } else if (diff >= -10 && diff <= 9) {
                classification = 'best';
                label = 'Best ✨';
                badgeColor = '#10b981';
            }

            ev = { classification, label, badgeColor };
            gameState.moveEvaluations.push(ev);
        } else {
            isFullyAnalyzed = false;
            gameState.moveEvaluations.push({ classification: 'normal', label: 'Analyzing...', badgeColor: '#64748b' });
        }

        const moveNumber = Math.floor(i / 2) + 1;
        const moveLabel = move.color === 'w' ? `${moveNumber}. ${move.san}` : `${moveNumber}... ${move.san}`;
        const isActive = i === gameState.reviewMoveIndex - 1;

        const el = document.createElement('div');
        el.className = `review-move-item${isActive ? ' active' : ''}`;
        el.dataset.moveIndex = String(i + 1);

        el.onclick = () => {
            gameState.reviewMoveIndex = i + 1;
            prioritizeReviewMoveAnalysis(i + 1);
            document.dispatchEvent(new CustomEvent('jumpToReviewMove', { detail: { index: i + 1, animate: true } }));
        };

        const nameSpan = document.createElement('span');
        nameSpan.className = 'review-move-name';
        nameSpan.textContent = moveLabel;

        const badgeSpan = document.createElement('span');
        badgeSpan.className = 'review-move-badge';
        badgeSpan.style.backgroundColor = ev ? ev.badgeColor : 'rgba(148, 163, 184, 0.15)';
        badgeSpan.style.color = ev ? '#fff' : '#94a3b8';
        badgeSpan.style.border = ev ? 'none' : '1px solid rgba(148, 163, 184, 0.3)';
        badgeSpan.textContent = ev ? ev.label : 'Analyzing...';

        el.appendChild(nameSpan);
        el.appendChild(badgeSpan);
        listEl.appendChild(el);
    }

    listEl.scrollTop = prevScrollTop;

    if (lastHighlightedReviewIdx !== gameState.reviewMoveIndex) {
        lastHighlightedReviewIdx = gameState.reviewMoveIndex;
        const activeItem = listEl.querySelector('.review-move-item.active');
        if (activeItem) {
            activeItem.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
    }

    const statusText = document.getElementById('review-status');
    if (statusText) {
        if (isFullyAnalyzed) {
            statusText.textContent = `Move ${gameState.reviewMoveIndex} / ${gameState.reviewHistory.length}`;
        } else {
            let count = 0;
            for (const f of reviewQueue) {
                if (fenEvalCache.has(f)) count++;
            }
            statusText.textContent = `Stockfish Analyzing: ${count}/${reviewQueue.length}`;
        }
    }
}

const OPENING_BOOK: Record<string, { san: string; weight: number }[]> = {
    "": [
        { san: "e4", weight: 45 },
        { san: "d4", weight: 35 },
        { san: "c4", weight: 12 },
        { san: "Nf3", weight: 8 }
    ],
    "e4": [
        { san: "e5", weight: 40 },
        { san: "c5", weight: 30 },
        { san: "e6", weight: 15 },
        { san: "c6", weight: 15 }
    ],
    "e4 e5": [
        { san: "Nf3", weight: 50 },
        { san: "Bc4", weight: 20 },
        { san: "Nc3", weight: 15 },
        { san: "f4", weight: 15 }
    ],
    "e4 e5 Nf3": [
        { san: "Nc6", weight: 60 },
        { san: "Nf6", weight: 30 },
        { san: "d6", weight: 10 }
    ],
    "e4 e5 Nf3 Nc6": [
        { san: "Bb5", weight: 40 },
        { san: "Bc4", weight: 35 },
        { san: "d4", weight: 20 },
        { san: "Nc3", weight: 5 }
    ],
    "e4 c5": [
        { san: "Nf3", weight: 70 },
        { san: "Nc3", weight: 20 },
        { san: "c3", weight: 10 }
    ],
    "e4 e6": [
        { san: "d4", weight: 80 },
        { san: "Nf3", weight: 20 }
    ],
    "e4 c6": [
        { san: "d4", weight: 80 },
        { san: "Nf3", weight: 20 }
    ],
    "d4": [
        { san: "d5", weight: 45 },
        { san: "Nf6", weight: 35 },
        { san: "e6", weight: 10 },
        { san: "g6", weight: 10 }
    ],
    "d4 d5": [
        { san: "c4", weight: 65 },
        { san: "Nf3", weight: 20 },
        { san: "Bf4", weight: 15 }
    ],
    "d4 Nf6": [
        { san: "c4", weight: 60 },
        { san: "Nf3", weight: 20 },
        { san: "Bf4", weight: 20 }
    ],
    "c4": [
        { san: "e5", weight: 35 },
        { san: "c5", weight: 30 },
        { san: "Nf6", weight: 25 },
        { san: "e6", weight: 10 }
    ],
    "Nf3": [
        { san: "d5", weight: 40 },
        { san: "Nf6", weight: 35 },
        { san: "c5", weight: 15 },
        { san: "g6", weight: 10 }
    ]
};

function getBookMove(): any | null {
    const history = gameState.game.history();
    const historyKey = history.join(" ");

    const candidates = OPENING_BOOK[historyKey];
    if (!candidates || candidates.length === 0) return null;

    const totalWeight = candidates.reduce((sum, c) => sum + c.weight, 0);
    let rand = Math.random() * totalWeight;

    for (const cand of candidates) {
        if (rand < cand.weight) {
            const moves = gameState.game.moves({ verbose: true });
            const match = moves.find(m => m.san === cand.san);
            if (match) return match;
            break;
        }
        rand -= cand.weight;
    }

    return null;
}

export function evaluateBoard(boardState: ({ type: PieceSymbol; color: Color } | null)[][]): number {
    let totalEval = 0;
    const pieceValues: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

    for (let r = 0; r < 8; r++) {
        for (let f = 0; f < 8; f++) {
            const piece = boardState[r][f];
            if (!piece) continue;

            const isWhite = piece.color === 'w';
            const rowIdx = isWhite ? r : 7 - r;
            let val = pieceValues[piece.type];

            if (piece.type === 'p') val += PST_PAWN[rowIdx][f];
            else if (piece.type === 'n') val += PST_KNIGHT[rowIdx][f];
            else if (piece.type === 'b') val += PST_BISHOP[rowIdx][f];
            else if (piece.type === 'r') val += PST_ROOK[rowIdx][f];
            else if (piece.type === 'q') val += PST_QUEEN[rowIdx][f];
            else if (piece.type === 'k') val += PST_KING_MID[rowIdx][f];

            totalEval += isWhite ? val : -val;
        }
    }

    return totalEval;
}

function getOrderedMoves() {
    const moves = gameState.game.moves({ verbose: true });
    return moves.sort((a, b) => {
        const aScore = (a.captured ? 10 : 0) + (a.promotion ? 9 : 0) + (a.san.includes('+') ? 3 : 0);
        const bScore = (b.captured ? 10 : 0) + (b.promotion ? 9 : 0) + (b.san.includes('+') ? 3 : 0);
        return bScore - aScore;
    });
}

function quiescence(alpha: number, beta: number, isMaximizing: boolean, depthLimit = 1): number {
    const standPat = evaluateBoard(gameState.game.board());
    if (depthLimit === 0) return standPat;

    if (isMaximizing) {
        if (standPat >= beta) return beta;
        if (standPat > alpha) alpha = standPat;

        const captureMoves = gameState.game.moves({ verbose: true }).filter(m => m.captured);
        for (const move of captureMoves) {
            gameState.game.move(move);
            const score = quiescence(alpha, beta, false, depthLimit - 1);
            gameState.game.undo();

            if (score >= beta) return beta;
            if (score > alpha) alpha = score;
        }
        return alpha;
    } else {
        if (standPat <= alpha) return alpha;
        if (standPat < beta) beta = standPat;

        const captureMoves = gameState.game.moves({ verbose: true }).filter(m => m.captured);
        for (const move of captureMoves) {
            gameState.game.move(move);
            const score = quiescence(alpha, beta, true, depthLimit - 1);
            gameState.game.undo();

            if (score <= alpha) return alpha;
            if (score < beta) beta = score;
        }
        return beta;
    }
}

export function minimax(depth: number, alpha: number, beta: number, isMaximizing: boolean): number {
    if (gameState.game.isGameOver()) {
        if (gameState.game.isCheckmate()) {
            return isMaximizing ? -15000 - depth : 15000 + depth;
        }
        return 0;
    }

    if (depth === 0) {
        return quiescence(alpha, beta, isMaximizing, 1);
    }

    const moves = getOrderedMoves();

    if (isMaximizing) {
        let maxEval = -Infinity;
        for (const move of moves) {
            gameState.game.move(move);
            const evalVal = minimax(depth - 1, alpha, beta, false);
            gameState.game.undo();
            maxEval = Math.max(maxEval, evalVal);
            alpha = Math.max(alpha, evalVal);
            if (beta <= alpha) break;
        }
        return maxEval;
    } else {
        let minEval = Infinity;
        for (const move of moves) {
            gameState.game.move(move);
            const evalVal = minimax(depth - 1, alpha, beta, true);
            gameState.game.undo();
            minEval = Math.min(minEval, evalVal);
            beta = Math.min(beta, evalVal);
            if (beta <= alpha) break;
        }
        return minEval;
    }
}

export function checkAITurn() {
    if (pendingAiTimer) {
        clearTimeout(pendingAiTimer);
        pendingAiTimer = null;
    }

    if (!isCurrentAITurn()) return;

    const statusText = document.getElementById('status-text');
    if (statusText) statusText.textContent = "Bot is thinking...";

    const expectedSessionId = gameState.sessionId;
    const expectedFen = gameState.game.fen();

    pendingAiTimer = setTimeout(() => {
        pendingAiTimer = null;
        if (
            gameState.sessionId !== expectedSessionId ||
            gameState.game.fen() !== expectedFen ||
            !isCurrentAITurn()
        ) {
            return;
        }
        makeAIMove();
    }, 300);
}

export function makeAIMove() {
    if (!isCurrentAITurn()) return;

    if (gameState.aiDifficulty === 'martin') {
        makeMartinMove();
    } else if (gameState.aiDifficulty === 'easy') {
        makeEasyMove();
    } else if (gameState.aiDifficulty === 'medium') {
        makeMediumMove();
    } else if (gameState.aiDifficulty === 'gm') {
        makeGrandmasterMove();
    } else {
        makeEasyMove();
    }
}

export function makeMartinMove() {
    if (!isCurrentAITurn()) return;
    const bookMove = getBookMove();
    if (bookMove && Math.random() < 0.7) {
        executeMove(bookMove);
        return;
    }

    const moves = gameState.game.moves({ verbose: true });
    if (moves.length === 0) return;

    const captureMoves = moves.filter(m => m.captured);
    if (captureMoves.length > 0 && Math.random() < 0.25) {
        executeMove(captureMoves[Math.floor(Math.random() * captureMoves.length)]);
    } else {
        executeMove(moves[Math.floor(Math.random() * moves.length)]);
    }
}

function sendStockfishCommand(skillLevel: number, depth: number, movetimeMs: number, fallbackFn: () => void) {
    if (stockfishMoveTimeout) {
        clearTimeout(stockfishMoveTimeout);
        stockfishMoveTimeout = null;
    }

    if (!isCurrentAITurn()) return;

    const expectedSessionId = gameState.sessionId;
    const expectedFen = gameState.game.fen();

    const safeFallback = () => {
        if (
            gameState.sessionId !== expectedSessionId ||
            gameState.game.fen() !== expectedFen ||
            !isCurrentAITurn()
        ) {
            return;
        }
        fallbackFn();
    };

    if (gameState.stockfishWorker && gameState.stockfishReady) {
        const searchId = ++activeSearchId;
        activeSearchMeta = {
            searchId,
            sessionId: expectedSessionId,
            fen: expectedFen,
            fallbackFn: safeFallback,
        };

        stockfishMoveTimeout = setTimeout(() => {
            if (activeSearchMeta?.searchId === searchId) {
                console.warn('Stockfish response timed out. Executing local move.');
                activeSearchMeta = null;
                stockfishMoveTimeout = null;
                try {
                    gameState.stockfishWorker?.postMessage('stop');
                } catch {}
                safeFallback();
            }
        }, movetimeMs + 1400);

        try {
            gameState.stockfishWorker.postMessage('stop');
            gameState.stockfishWorker.postMessage(`setoption name Skill Level value ${skillLevel}`);
            gameState.stockfishWorker.postMessage('position fen ' + expectedFen);
            gameState.stockfishWorker.postMessage(`go depth ${depth} movetime ${movetimeMs}`);
            return;
        } catch (e) {
            console.warn('Failed to post message to Stockfish worker:', e);
            activeSearchMeta = null;
            if (stockfishMoveTimeout) {
                clearTimeout(stockfishMoveTimeout);
                stockfishMoveTimeout = null;
            }
        }
    }

    safeFallback();
}

export function makeEasyMove() {
    sendStockfishCommand(2, 4, 400, () => {
        const bookMove = getBookMove();
        if (bookMove && Math.random() < 0.5) {
            executeMove(bookMove);
            return;
        }

        const moves = gameState.game.moves({ verbose: true });
        if (moves.length === 0) return;

        const isWhite = gameState.game.turn() === 'w';
        const scoredMoves = moves.map(m => {
            gameState.game.move(m);
            const score = evaluateBoard(gameState.game.board()) + (Math.random() * 80 - 40);
            gameState.game.undo();
            return { move: m, score };
        });

        scoredMoves.sort((a, b) => isWhite ? b.score - a.score : a.score - b.score);
        const topCount = Math.min(4, scoredMoves.length);
        executeMove(scoredMoves[Math.floor(Math.random() * topCount)].move);
    });
}

export function makeMediumMove() {
    sendStockfishCommand(10, 7, 800, () => {
        const bookMove = getBookMove();
        if (bookMove) {
            executeMove(bookMove);
            return;
        }

        const moves = getOrderedMoves();
        if (moves.length === 0) return;

        const isWhite = gameState.game.turn() === 'w';
        let bestMove = moves[0];
        let bestScore = isWhite ? -Infinity : Infinity;
        let alpha = -Infinity;
        let beta = Infinity;

        for (const move of moves) {
            gameState.game.move(move);
            const score = minimax(1, alpha, beta, !isWhite);
            gameState.game.undo();

            if (isWhite) {
                if (score > bestScore) {
                    bestScore = score;
                    bestMove = move;
                }
                alpha = Math.max(alpha, bestScore);
            } else {
                if (score < bestScore) {
                    bestScore = score;
                    bestMove = move;
                }
                beta = Math.min(beta, bestScore);
            }
        }

        executeMove(bestMove);
    });
}

export function makeGrandmasterMove() {
    sendStockfishCommand(20, 11, 1200, () => {
        const bookMove = getBookMove();
        if (bookMove && Math.random() < 0.4) {
            executeMove(bookMove);
            return;
        }

        const moves = getOrderedMoves();
        if (moves.length === 0) return;

        const isWhite = gameState.game.turn() === 'w';
        let bestMove = moves[0];
        let bestScore = isWhite ? -Infinity : Infinity;
        let alpha = -Infinity;
        let beta = Infinity;

        for (const move of moves) {
            gameState.game.move(move);
            const score = minimax(2, alpha, beta, !isWhite);
            gameState.game.undo();

            if (isWhite) {
                if (score > bestScore) {
                    bestScore = score;
                    bestMove = move;
                }
                alpha = Math.max(alpha, bestScore);
            } else {
                if (score < bestScore) {
                    bestScore = score;
                    bestMove = move;
                }
                beta = Math.min(beta, bestScore);
            }
        }

        executeMove(bestMove);
    });
}
