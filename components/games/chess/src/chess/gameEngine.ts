import { gameState } from './state';
import { SoundEngine } from './sound';
import {
    initStockfish,
    terminateStockfish,
    cancelPendingAI,
    notifyStockfishNewGame,
    checkAITurn,
    startStockfishReview,
    stopStockfishReview,
    renderReviewSidebar,
    requestLiveEvaluation,
    prioritizeReviewMoveAnalysis,
} from './ai';
import { init2DBoard, render2DBoard, isBlackPerspectiveView } from './board2d';
import { animateChessMove, clearBoardAnimations, MoveAnimOptions } from './animations';
import { initMultiplayer, sendResignToServer, sendRematchRequest, openMatchmakingModal, startMatchmaking, cleanupMultiplayer } from './multiplayer';

let listenerAbortController: AbortController | null = null;
let activePromotionCleanup: (() => void) | null = null;

function buildRookSlide(move: any): MoveAnimOptions['rookSlide'] {
    if (!move || !move.flags) return null;
    if (move.flags.includes('k')) {
        return {
            from: move.color === 'w' ? 'h1' : 'h8',
            to: move.color === 'w' ? 'f1' : 'f8',
            color: move.color,
        };
    }
    if (move.flags.includes('q')) {
        return {
            from: move.color === 'w' ? 'a1' : 'a8',
            to: move.color === 'w' ? 'd1' : 'd8',
            color: move.color,
        };
    }
    return null;
}

function buildCapturedInfo(move: any): MoveAnimOptions['captured'] {
    if (!move || !move.captured) return null;
    const capColor: 'w' | 'b' = move.color === 'w' ? 'b' : 'w';
    const isEnPassant = move.flags?.includes('e');
    const capSq = isEnPassant ? `${move.to[0]}${move.from[1]}` : move.to;
    return {
        type: move.captured,
        color: capColor,
        square: capSq,
    };
}

function playMoveSound(move: any, inCheck: boolean) {
    if (inCheck) {
        SoundEngine.playCheck();
    } else if (move.flags?.includes('k') || move.flags?.includes('q')) {
        SoundEngine.playCastle();
    } else if (move.captured) {
        SoundEngine.playCapture();
    } else {
        SoundEngine.playMove();
    }
}

export function executeMove(moveObj: any): boolean {
    if (gameState.isReviewMode) return false;

    let move: any = null;
    try {
        move = gameState.game.move(moveObj);
    } catch {
        return false;
    }
    if (!move) return false;

    requestLiveEvaluation(gameState.game.fen());
    playMoveSound(move, gameState.game.inCheck());

    setLastMoveHighlights(move.from, move.to);
    gameState.selectedSquare = null;
    gameState.activeMoveHighlights.clear();
    render2DBoard();

    animateChessMove({
        from: move.from,
        to: move.to,
        piece: move.piece,
        color: move.color,
        isBlackPerspective: isBlackPerspectiveView(),
        captured: buildCapturedInfo(move),
        rookSlide: buildRookSlide(move),
        durationMs: 220,
        showArrow: false,
    });

    updateStatusUI();

    if (gameState.game.isGameOver()) {
        gameState.isMatchActive = false;
        cancelPendingAI();
    } else {
        checkAITurn();
    }
    return true;
}

export function selectSquare(sq: string) {
    gameState.selectedSquare = sq;
    gameState.activeMoveHighlights.clear();

    const moves = gameState.game.moves({ square: sq as any, verbose: true });
    moves.forEach(m => {
        gameState.activeMoveHighlights.add(m.to);
    });

    render2DBoard();
}

export function clearHighlights() {
    gameState.selectedSquare = null;
    gameState.activeMoveHighlights.clear();
    render2DBoard();
}

export function setLastMoveHighlights(fromSq: string, toSq: string) {
    gameState.lastMoveSquares = fromSq && toSq ? [fromSq, toSq] : [];
}

function closeActiveModals() {
    if (activePromotionCleanup) {
        activePromotionCleanup();
        activePromotionCleanup = null;
    }
    document.getElementById('game-modal')?.classList.remove('active');
    document.getElementById('confirm-modal')?.classList.remove('active');
}

export function promptPromotion(callback: (piece: string) => void) {
    const modal = document.getElementById('game-modal');
    const title = document.getElementById('modal-title');
    const desc = document.getElementById('modal-desc');
    const actions = document.getElementById('modal-actions');
    if (!modal || !title || !desc || !actions) return;

    if (activePromotionCleanup) {
        activePromotionCleanup();
        activePromotionCleanup = null;
    }

    title.textContent = 'Pawn Promotion';
    desc.textContent = 'Select piece to promote your pawn:';

    actions.innerHTML = `
        <div style="display: flex; flex-direction: column; gap: 12px; width: 100%;">
            <div class="promotion-options">
                <button class="promotion-btn btn-accent" data-piece="q" type="button">♛</button>
                <button class="promotion-btn btn-accent" data-piece="r" type="button">♜</button>
                <button class="promotion-btn btn-accent" data-piece="b" type="button">♝</button>
                <button class="promotion-btn btn-accent" data-piece="n" type="button">♞</button>
            </div>
            <button id="btn-cancel-promo" class="btn-secondary" type="button" style="width: 100%; padding: 8px; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.18); color: #cbd5e1; border-radius: 10px; font-weight: 600; cursor: pointer;">Cancel</button>
        </div>
    `;

    modal.classList.add('active');

    const cleanup = () => {
        modal.classList.remove('active');
        actions.removeEventListener('click', handleChoice as any);
        activePromotionCleanup = null;
    };

    const handleChoice = (e: MouseEvent) => {
        const target = e.target as HTMLElement;
        if (target.closest('#btn-cancel-promo')) {
            cleanup();
            clearHighlights();
            return;
        }
        const pieceBtn = target.closest('[data-piece]') as HTMLElement | null;
        const piece = pieceBtn?.getAttribute('data-piece');
        if (piece) {
            cleanup();
            callback(piece);
        }
    };

    activePromotionCleanup = cleanup;
    actions.addEventListener('click', handleChoice as any);
}

export function updateStatusUI() {
    if (gameState.isReviewMode) return;

    const currentTurnChar = gameState.game.turn();
    const turn = currentTurnChar === 'w' ? "White" : "Black";
    const statusText = document.getElementById('status-text');
    const statusDot = document.getElementById('status-dot');
    if (!statusText || !statusDot) return;

    let turnSuffix = '';
    if (gameState.gameMode === 'pvp' && gameState.onlinePlayerColor) {
        turnSuffix = currentTurnChar === gameState.onlinePlayerColor ? ' (Your Turn)' : " (Opponent's Turn)";
    }

    if (gameState.game.isCheckmate()) {
        statusText.textContent = `Checkmate! ${turn === 'White' ? 'Black' : 'White'} wins!`;
        statusDot.style.backgroundColor = '#ef4444';
        statusDot.style.boxShadow = '0 0 12px #ef4444';
        const winnerColorChar = turn === 'White' ? 'b' : 'w';

        let resultType: 'win' | 'lose' | 'draw' = 'win';
        if (gameState.gameMode === 'pvp' && gameState.onlinePlayerColor) {
            resultType = winnerColorChar === gameState.onlinePlayerColor ? 'win' : 'lose';
        } else if (gameState.gameMode === 'pvai-w') {
            resultType = winnerColorChar === 'w' ? 'win' : 'lose';
        } else if (gameState.gameMode === 'pvai-b') {
            resultType = winnerColorChar === 'b' ? 'win' : 'lose';
        }

        gameState.isMatchActive = false;
        showGameOverModal(`Checkmate!`, `${turn === 'White' ? 'Black' : 'White'} wins the match.`, resultType);
    } else if (gameState.game.isDraw() || gameState.game.isStalemate() || gameState.game.isThreefoldRepetition()) {
        statusText.textContent = `Game Over - Draw!`;
        statusDot.style.backgroundColor = '#f59e0b';
        statusDot.style.boxShadow = '0 0 12px #f59e0b';
        gameState.isMatchActive = false;
        showGameOverModal(`Draw!`, `The game ended in a draw.`, 'draw');
    } else if (gameState.game.inCheck()) {
        statusText.textContent = `${turn}'s Turn (CHECK!)${turnSuffix}`;
        statusDot.style.backgroundColor = '#f59e0b';
        statusDot.style.boxShadow = '0 0 12px #f59e0b';
    } else {
        statusText.textContent = `${turn}'s Turn${turnSuffix}`;
        statusDot.style.backgroundColor = '#10b981';
        statusDot.style.boxShadow = '0 0 12px #10b981';
    }
}

function getBotDisplayInfo(diff: string): { name: string; rating: string } {
    const names: Record<string, { name: string; rating: string }> = {
        'martin': { name: 'Martin (200)', rating: '~200 ELO' },
        'easy': { name: 'Jimmy (800)', rating: '~800 ELO' },
        'medium': { name: 'Nelson (1500)', rating: '~1500 ELO' },
        'gm': { name: 'Stockfish (Master)', rating: '2500+ ELO' },
    };
    return names[diff] || { name: 'Bot Opponent', rating: 'AI Engine' };
}

export function showSidebarView(view: 'main' | 'bots' | 'searching' | 'game') {
    const main = document.getElementById('sidebar-main-menu');
    const bots = document.getElementById('sidebar-bots-menu');
    const searching = document.getElementById('sidebar-searching-view');
    const game = document.getElementById('sidebar-active-game');
    const rightSidebar = document.getElementById('right-sidebar');
    const btnResign = document.getElementById('btn-resign');

    if (main) main.classList.toggle('hidden', view !== 'main');
    if (bots) bots.classList.toggle('hidden', view !== 'bots');
    if (searching) searching.classList.toggle('hidden', view !== 'searching');
    if (game) game.classList.toggle('hidden', view !== 'game');

    const container = document.querySelector('.app-main-container');
    if (container) {
        container.classList.toggle('in-game', view === 'game');
    }

    if (view === 'game') {
        if (rightSidebar) rightSidebar.style.display = 'none';
        if (btnResign) btnResign.classList.remove('hidden');
    } else {
        if (rightSidebar) rightSidebar.style.display = 'flex';
        if (btnResign) btnResign.classList.add('hidden');
    }

    const topName = document.getElementById('player-top-name');
    const topRating = document.getElementById('player-top-rating');
    const bottomName = document.getElementById('player-bottom-name');
    const bottomRating = document.getElementById('player-bottom-rating');
    const topBadge = document.getElementById('player-top-badge');
    const bottomBadge = document.getElementById('player-bottom-badge');

    const userIsBlack =
        (gameState.gameMode === 'pvai-b') ||
        (gameState.gameMode === 'pvp' && gameState.onlinePlayerColor === 'b');

    if (bottomBadge && topBadge) {
        bottomBadge.textContent = userIsBlack ? 'Black' : 'White';
        topBadge.textContent = userIsBlack ? 'White' : 'Black';
    }

    if (bottomName && bottomRating) {
        if (gameState.gameMode === 'pvp' && gameState.onlinePlayerColor) {
            bottomName.textContent = gameState.onlinePlayerColor === 'w' ? 'You (White)' : 'You (Black)';
        } else if (gameState.gameMode === 'pvai-w') {
            bottomName.textContent = 'You (White)';
        } else if (gameState.gameMode === 'pvai-b') {
            bottomName.textContent = 'You (Black)';
        } else {
            bottomName.textContent = 'You';
        }
        bottomRating.textContent = '1500 ELO';
    }

    if (topName && topRating) {
        if (view === 'game') {
            if (gameState.gameMode === 'pvp') {
                topName.textContent = 'Online Opponent';
                topRating.textContent = 'Similar Skill';
            } else {
                const botInfo = getBotDisplayInfo(gameState.aiDifficulty || 'easy');
                topName.textContent = botInfo.name;
                topRating.textContent = botInfo.rating;
            }
        } else {
            topName.textContent = 'Opponent';
            topRating.textContent = '1500 ELO';
        }
    }
}

export function openFrontPageModal() {
    cancelPendingAI();
    stopStockfishReview();
    clearBoardAnimations();
    closeActiveModals();
    gameState.sessionId++;
    gameState.isMatchActive = false;
    gameState.isReviewMode = false;
    gameState.selectedSquare = null;
    gameState.activeMoveHighlights.clear();

    showSidebarView('main');
    const frontModal = document.getElementById('front-page-modal');
    if (frontModal) frontModal.classList.remove('active');
}

export function updateModeUI() {
    const pvpControls = document.getElementById('pvp-controls');
    if (pvpControls) {
        pvpControls.classList.remove('hidden');
    }
    const topName = document.getElementById('player-top-name');
    const topRating = document.getElementById('player-top-rating');
    if (topName && topRating) {
        if (gameState.gameMode === 'pvp') {
            topName.textContent = 'Online Opponent';
            topRating.textContent = 'Similar Skill';
        } else {
            const botInfo = getBotDisplayInfo(gameState.aiDifficulty || 'easy');
            topName.textContent = botInfo.name;
            topRating.textContent = botInfo.rating;
        }
    }
}

export function handleResign() {
    if (!gameState.isMatchActive || gameState.game.isGameOver() || (gameState.gameMode === 'pvp' && gameState.onlineStatus === 'ended')) return;
    const confirmModal = document.getElementById('confirm-modal');
    if (confirmModal) {
        confirmModal.classList.add('active');
    }
}

export function executeResign() {
    const confirmModal = document.getElementById('confirm-modal');
    if (confirmModal) confirmModal.classList.remove('active');

    if (gameState.game.isGameOver() || (gameState.gameMode === 'pvp' && gameState.onlineStatus === 'ended')) return;

    cancelPendingAI();
    gameState.isMatchActive = false;

    let resigningColorChar: 'w' | 'b' = gameState.game.turn();
    if (gameState.gameMode === 'pvp' && gameState.onlinePlayerColor) {
        resigningColorChar = gameState.onlinePlayerColor;
    } else if (gameState.gameMode === 'pvai-w') {
        resigningColorChar = 'w';
    } else if (gameState.gameMode === 'pvai-b') {
        resigningColorChar = 'b';
    }

    const turn = resigningColorChar === 'w' ? 'White' : 'Black';
    const winner = turn === 'White' ? 'Black' : 'White';

    if (gameState.gameMode === 'pvp') {
        sendResignToServer();
        gameState.onlineStatus = 'ended';
    } else {
        gameState.onlineStatus = 'idle';
    }

    SoundEngine.playCheck();
    showGameOverModal(`${turn} Resigned`, `${winner} wins the match by resignation.`, 'lose');
}

export function showGameOverModal(title: string, desc: string, resultType: 'win' | 'lose' | 'draw' = 'draw') {
    const modal = document.getElementById('game-modal');
    const modalCard = document.getElementById('game-modal-card');
    const modalTitle = document.getElementById('modal-title');
    const modalDesc = document.getElementById('modal-desc');
    const actions = document.getElementById('modal-actions');
    if (!modal || !modalCard || !modalTitle || !modalDesc || !actions) return;

    modalTitle.textContent = title;
    modalDesc.textContent = desc;

    modalCard.classList.remove('win', 'lose', 'draw');
    modalCard.classList.add(resultType);

    if (gameState.gameMode === 'pvp') {
        actions.innerHTML = `
            <div style="display: flex; flex-direction: column; gap: 10px; width: 100%;">
                <button id="modal-rematch-btn" class="btn-accent" style="width: 100%; padding: 12px; font-weight: 600;">Request Rematch</button>
                <button id="modal-review-btn" class="btn-secondary" style="width: 100%; padding: 12px; background: rgba(255, 255, 255, 0.1); border: 1px solid rgba(255, 255, 255, 0.2); color: #fff; border-radius: 10px; font-weight: 600; cursor: pointer;">Review Game</button>
                <button id="modal-exit-pvp-btn" class="btn-secondary" style="width: 100%; padding: 12px; background: rgba(255, 255, 255, 0.1); border: 1px solid rgba(255, 255, 255, 0.2); color: #ef4444; border-radius: 10px; font-weight: 600; cursor: pointer;">Main Menu</button>
            </div>
        `;

        const rematchBtn = document.getElementById('modal-rematch-btn');
        if (rematchBtn) {
            rematchBtn.addEventListener('click', () => {
                rematchBtn.textContent = "Waiting for opponent...";
                (rematchBtn as HTMLButtonElement).disabled = true;
                sendRematchRequest();
            });
        }

        const reviewBtn = document.getElementById('modal-review-btn');
        if (reviewBtn) reviewBtn.addEventListener('click', () => enterReviewMode());

        const exitBtn = document.getElementById('modal-exit-pvp-btn');
        if (exitBtn) {
            exitBtn.addEventListener('click', () => {
                modal.classList.remove('active');
                openFrontPageModal();
            });
        }
    } else {
        actions.innerHTML = `
            <div style="display: flex; flex-direction: column; gap: 10px; width: 100%;">
                <button id="modal-restart-btn" class="btn-accent" style="width: 100%; padding: 12px; font-weight: 600;">Play Again</button>
                <button id="modal-menu-btn" class="btn-secondary" style="width: 100%; padding: 12px; background: rgba(255, 255, 255, 0.1); border: 1px solid rgba(255, 255, 255, 0.2); color: #fff; border-radius: 10px; font-weight: 600; cursor: pointer;">Main Menu</button>
                <button id="modal-review-btn" class="btn-secondary" style="width: 100%; padding: 12px; background: rgba(255, 255, 255, 0.1); border: 1px solid rgba(255, 255, 255, 0.2); color: #fff; border-radius: 10px; font-weight: 600; cursor: pointer;">Review Game</button>
            </div>
        `;

        const restartBtn = document.getElementById('modal-restart-btn');
        if (restartBtn) {
            restartBtn.addEventListener('click', () => {
                modal.classList.remove('active');
                const isWhite = Math.random() < 0.5;
                gameState.gameMode = isWhite ? 'pvai-w' : 'pvai-b';
                gameState.isMatchActive = true;
                updateModeUI();
                resetGame();
                showSidebarView('game');
            });
        }

        const menuBtn = document.getElementById('modal-menu-btn');
        if (menuBtn) {
            menuBtn.addEventListener('click', () => {
                modal.classList.remove('active');
                openFrontPageModal();
            });
        }

        const reviewBtn = document.getElementById('modal-review-btn');
        if (reviewBtn) reviewBtn.addEventListener('click', () => enterReviewMode());
    }

    modal.classList.add('active');
}

export function enterReviewMode() {
    cancelPendingAI();
    clearBoardAnimations();
    closeActiveModals();

    const rs = document.getElementById('right-sidebar');
    if (rs) rs.style.display = 'none';

    const btnResign = document.getElementById('btn-resign');
    if (btnResign) btnResign.classList.add('hidden');

    gameState.isMatchActive = false;
    gameState.isReviewMode = true;
    gameState.reviewHistory = gameState.game.history({ verbose: true });
    gameState.reviewMoveIndex = gameState.reviewHistory.length;

    startStockfishReview();

    const reviewPanel = document.getElementById('review-panel');
    const reviewSidebar = document.getElementById('review-sidebar');
    const topPanel = document.getElementById('top-ui-panel');
    const statusText = document.getElementById('status-text');

    if (reviewPanel) reviewPanel.classList.remove('hidden');
    if (reviewSidebar) reviewSidebar.classList.remove('hidden');
    if (topPanel) topPanel.classList.add('hidden');
    if (statusText) statusText.textContent = "Review Mode";

    updateReviewBoard(gameState.reviewMoveIndex > 0 ? 'forward' : 'none');
}

export function exitReviewMode() {
    stopStockfishReview();
    clearBoardAnimations();
    gameState.isReviewMode = false;
    gameState.isMatchActive = false;

    const reviewPanel = document.getElementById('review-panel');
    const reviewSidebar = document.getElementById('review-sidebar');
    const topPanel = document.getElementById('top-ui-panel');

    if (reviewPanel) reviewPanel.classList.add('hidden');
    if (reviewSidebar) reviewSidebar.classList.add('hidden');
    if (topPanel && gameState.gameMode !== 'pvp') topPanel.classList.remove('hidden');

    gameState.reviewMoveIndex = gameState.reviewHistory.length;
    updateReviewBoard('none');
    updateStatusUI();
    openFrontPageModal();
}

export function updateReviewBoard(
    animDirection: 'forward' | 'backward' | 'none' = 'none',
    undoneMove?: any
) {
    gameState.game.reset();
    for (let i = 0; i < gameState.reviewMoveIndex; i++) {
        const move = gameState.reviewHistory[i];
        if (move) {
            gameState.game.move({ from: move.from, to: move.to, promotion: move.promotion });
        }
    }

    const lastMove = gameState.reviewMoveIndex > 0
        ? gameState.reviewHistory[gameState.reviewMoveIndex - 1]
        : null;

    if (lastMove) {
        setLastMoveHighlights(lastMove.from, lastMove.to);
    } else {
        setLastMoveHighlights('', '');
    }

    render2DBoard();

    if (animDirection === 'forward' && lastMove) {
        playMoveSound(lastMove, gameState.game.inCheck());
        animateChessMove({
            from: lastMove.from,
            to: lastMove.to,
            piece: lastMove.piece,
            color: lastMove.color,
            isBlackPerspective: isBlackPerspectiveView(),
            captured: buildCapturedInfo(lastMove),
            rookSlide: buildRookSlide(lastMove),
            durationMs: 400,
            showArrow: true,
        });
    } else if (animDirection === 'backward' && undoneMove) {
        SoundEngine.playMove();
        const rook = buildRookSlide(undoneMove);
        animateChessMove({
            from: undoneMove.to,
            to: undoneMove.from,
            piece: undoneMove.piece,
            color: undoneMove.color,
            isBlackPerspective: isBlackPerspectiveView(),
            rookSlide: rook ? { from: rook.to, to: rook.from, color: rook.color } : null,
            durationMs: 320,
            showArrow: false,
            reverse: true,
        });
    } else {
        clearBoardAnimations();
    }

    const statusBox = document.getElementById('review-status');
    const statusText = document.getElementById('status-text');
    const statusDot = document.getElementById('status-dot');

    if (statusBox) {
        statusBox.textContent = `Move ${gameState.reviewMoveIndex} / ${gameState.reviewHistory.length}`;
    }

    if (statusText && statusDot) {
        if (lastMove) {
            const evalObj = gameState.moveEvaluations[gameState.reviewMoveIndex - 1];
            const moveNum = Math.floor((gameState.reviewMoveIndex - 1) / 2) + 1;
            const prefix = lastMove.color === 'w' ? `${moveNum}.` : `${moveNum}...`;
            const moveDesc = `${prefix} ${lastMove.san}`;
            statusText.textContent = evalObj && evalObj.label !== 'Analyzing...'
                ? `${moveDesc} • ${evalObj.label}`
                : `${moveDesc} (${lastMove.from} → ${lastMove.to})`;

            if (evalObj?.classification === 'blunder') {
                statusDot.style.backgroundColor = '#ef4444';
                statusDot.style.boxShadow = '0 0 12px #ef4444';
            } else if (evalObj?.classification === 'mistake' || evalObj?.classification === 'inaccuracy') {
                statusDot.style.backgroundColor = '#f59e0b';
                statusDot.style.boxShadow = '0 0 12px #f59e0b';
            } else if (evalObj?.classification === 'excellent' || evalObj?.classification === 'brilliant' || evalObj?.classification === 'best') {
                statusDot.style.backgroundColor = '#10b981';
                statusDot.style.boxShadow = '0 0 12px #10b981';
            } else {
                statusDot.style.backgroundColor = '#3b82f6';
                statusDot.style.boxShadow = '0 0 12px #3b82f6';
            }
        } else {
            statusText.textContent = "Review Mode - Start Position";
            statusDot.style.backgroundColor = '#3b82f6';
            statusDot.style.boxShadow = '0 0 12px #3b82f6';
        }
    }

    renderReviewSidebar();
    prioritizeReviewMoveAnalysis(gameState.reviewMoveIndex);
}

export function resetGame() {
    cancelPendingAI();
    stopStockfishReview();
    clearBoardAnimations();
    closeActiveModals();

    gameState.sessionId++;
    gameState.isAnimating = false;
    gameState.isReviewMode = false;

    if (gameState.gameMode !== 'pvp') {
        gameState.onlineStatus = 'idle';
    }

    gameState.game.reset();
    gameState.isFlipped = false;
    gameState.selectedSquare = null;
    gameState.lastMoveSquares = [];
    gameState.activeMoveHighlights.clear();

    notifyStockfishNewGame();
    requestLiveEvaluation(gameState.game.fen());
    render2DBoard();
    updateModeUI();
    updateStatusUI();

    if (gameState.isMatchActive) {
        checkAITurn();
    }
}

export function setupEventListeners() {
    if (listenerAbortController) {
        listenerAbortController.abort();
    }
    listenerAbortController = new AbortController();
    const { signal } = listenerAbortController;

    const initAudio = () => SoundEngine.init();
    window.addEventListener('pointerdown', initAudio, { signal });
    window.addEventListener('click', initAudio, { signal });

    const choicePvp = document.getElementById('btn-choice-pvp');
    if (choicePvp) {
        choicePvp.addEventListener('click', () => {
            cancelPendingAI();
            gameState.isMatchActive = false;
            gameState.gameMode = 'pvp';
            updateModeUI();
            showSidebarView('searching');
            openMatchmakingModal();
            startMatchmaking();
        }, { signal });
    }

    const choiceBot = document.getElementById('btn-choice-bot');
    if (choiceBot) {
        choiceBot.addEventListener('click', () => {
            showSidebarView('bots');
        }, { signal });
    }

    const botBack = document.getElementById('btn-bot-back');
    if (botBack) {
        botBack.addEventListener('click', () => {
            showSidebarView('main');
        }, { signal });
    }

    const botCards = document.querySelectorAll('.bot-card');
    botCards.forEach(card => {
        card.addEventListener('click', () => {
            const diff = card.getAttribute('data-diff') || 'easy';
            gameState.aiDifficulty = diff;
            const isWhite = Math.random() < 0.5;
            gameState.gameMode = isWhite ? 'pvai-w' : 'pvai-b';
            gameState.isMatchActive = true;

            updateModeUI();
            resetGame();
            showSidebarView('game');
        }, { signal });
    });

    const btnSidebarMenu = document.getElementById('btn-sidebar-menu');
    if (btnSidebarMenu) {
        btnSidebarMenu.addEventListener('click', () => {
            if (gameState.gameMode === 'pvp' && gameState.onlineStatus !== 'idle' && gameState.onlineStatus !== 'ended') {
                const confirmModal = document.getElementById('confirm-modal');
                if (confirmModal) confirmModal.classList.add('active');
            } else {
                openFrontPageModal();
            }
        }, { signal });
    }

    const btnResign = document.getElementById('btn-resign');
    if (btnResign) btnResign.addEventListener('click', handleResign, { signal });

    const btnFlipBoard = document.getElementById('btn-flip-board');
    if (btnFlipBoard) {
        btnFlipBoard.addEventListener('click', () => {
            clearBoardAnimations();
            gameState.isFlipped = !gameState.isFlipped;
            render2DBoard();
        }, { signal });
    }

    const btnSoundToggle = document.getElementById('btn-sound-toggle');
    const soundIcon = document.getElementById('sound-icon');
    if (btnSoundToggle) {
        btnSoundToggle.addEventListener('click', () => {
            SoundEngine.muted = !SoundEngine.muted;
            if (soundIcon) {
                soundIcon.innerHTML = SoundEngine.muted
                    ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>'
                    : '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>';
            }
            btnSoundToggle.setAttribute('title', SoundEngine.muted ? 'Unmute Sound' : 'Mute Sound');
        }, { signal });
    }

    const btnConfirmResign = document.getElementById('btn-confirm-resign');
    if (btnConfirmResign) btnConfirmResign.addEventListener('click', executeResign, { signal });

    const btnCancelResign = document.getElementById('btn-cancel-resign');
    if (btnCancelResign) {
        btnCancelResign.addEventListener('click', () => {
            const confirmModal = document.getElementById('confirm-modal');
            if (confirmModal) confirmModal.classList.remove('active');
        }, { signal });
    }

    const stepReviewPrev = () => {
        if (gameState.isReviewMode && gameState.reviewMoveIndex > 0) {
            const undoneMove = gameState.reviewHistory[gameState.reviewMoveIndex - 1];
            gameState.reviewMoveIndex--;
            updateReviewBoard('backward', undoneMove);
        }
    };

    const stepReviewNext = () => {
        if (gameState.isReviewMode && gameState.reviewMoveIndex < gameState.reviewHistory.length) {
            gameState.reviewMoveIndex++;
            updateReviewBoard('forward');
        }
    };

    const btnReviewPrev = document.getElementById('btn-review-prev');
    if (btnReviewPrev) btnReviewPrev.addEventListener('click', stepReviewPrev, { signal });

    const btnReviewNext = document.getElementById('btn-review-next');
    if (btnReviewNext) btnReviewNext.addEventListener('click', stepReviewNext, { signal });

    const btnReviewExit = document.getElementById('btn-review-exit');
    if (btnReviewExit) btnReviewExit.addEventListener('click', exitReviewMode, { signal });

    window.addEventListener('keydown', (e: KeyboardEvent) => {
        if (!gameState.isReviewMode) return;
        if (e.key === 'ArrowLeft') {
            e.preventDefault();
            stepReviewPrev();
        } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            stepReviewNext();
        }
    }, { signal });

    document.addEventListener('jumpToReviewMove', ((e: CustomEvent) => {
        if (!gameState.isReviewMode) return;
        const payload = e.detail;
        const targetIndex = typeof payload === 'number' ? payload : payload?.index;
        const shouldAnimate = typeof payload === 'number' ? true : Boolean(payload?.animate);
        if (typeof targetIndex === 'number') {
            gameState.reviewMoveIndex = targetIndex;
            updateReviewBoard(shouldAnimate && targetIndex > 0 ? 'forward' : 'none');
        }
    }) as EventListener, { signal });
}

export function cleanupGame() {
    if (listenerAbortController) {
        listenerAbortController.abort();
        listenerAbortController = null;
    }
    clearBoardAnimations();
    closeActiveModals();
    terminateStockfish();
    cleanupMultiplayer();
    gameState.sessionId++;
    gameState.isMatchActive = false;
    gameState.isReviewMode = false;
    gameState.isAnimating = false;
    gameState.selectedSquare = null;
    gameState.activeMoveHighlights.clear();
}

export function initGame(): () => void {
    cleanupGame();
    gameState.gameMode = 'pvai-w';
    gameState.isMatchActive = false;
    initStockfish();
    init2DBoard();
    resetGame();
    showSidebarView('main');
    setupEventListeners();
    initMultiplayer();

    return () => {
        cleanupGame();
    };
}
