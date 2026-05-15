const SEAT_COLORS = ['#e8734a', '#3b82d8', '#38b060', '#dc3545', '#9b59b6', '#f0c040'];
const PHASE_LABELS = {
    waiting: 'Waiting',
    preflop: 'Pre-flop',
    flop: 'Flop',
    turn: 'Turn',
    river: 'River',
    showdown: 'Showdown',
};

function titleCasePhase(phase) {
    return PHASE_LABELS[phase] || String(phase || 'Waiting');
}

function getInitials(name, fallback) {
    if (!name) return `P${fallback}`;
    return name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(part => part[0])
        .join('')
        .toUpperCase();
}

function playerName(id, player) {
    return player?.name || player?.playerName || `Player ${id}`;
}

export function createPokerUiModel({ G, ctx, playerID, matchID }) {
    const players = Object.entries(G?.players || {});
    const activePlayerID = ctx?.currentPlayer;
    const me = playerID != null ? G?.players?.[playerID] : null;
    const callAmount = me ? Math.max(0, Math.min((G.currentBet || 0) - (me.totalBetThisRound || 0), me.chips || 0)) : 0;
    const isMyTurn = Boolean(playerID != null && activePlayerID === playerID);
    const canAct = Boolean(isMyTurn && me && !me.folded && !me.isAllIn && !ctx?.gameover);

    const seatStates = players.map(([id, player], index) => ({
        id,
        name: playerName(id, player),
        initials: getInitials(playerName(id, player), id),
        chips: player.chips,
        color: SEAT_COLORS[index % SEAT_COLORS.length],
        active: activePlayerID === id,
        folded: Boolean(player.folded),
        allIn: Boolean(player.isAllIn),
        dealer: Number(id) === Number(G?.dealerIndex),
        bet: player.currentBet || 0,
        winner: (G?.winners || []).includes(id) || ctx?.gameover?.winner === id,
        hand: player.hand || [],
    }));

    const communitySlots = Array.from({ length: 5 }, (_, index) => G?.communityCards?.[index] || null);
    const actions = [];
    if (canAct) {
        actions.push({ id: 'fold', label: 'Fold', variant: 'danger' });
        if ((G.currentBet || 0) <= (me.totalBetThisRound || 0)) {
            actions.push({ id: 'check', label: 'Check', variant: 'check' });
        }
        if ((G.currentBet || 0) > (me.totalBetThisRound || 0)) {
            actions.push({ id: 'call', label: `Call ${callAmount}`, variant: 'call' });
        }
        if ((G.currentBet || 0) === 0) {
            actions.push({ id: 'bet', label: 'Bet', variant: 'raise', kind: 'amount' });
        } else {
            actions.push({ id: 'raise', label: 'Raise +', variant: 'raise', kind: 'amount' });
        }
    }

    const winnerState = ctx?.gameover
        ? { message: `Game over. Player ${ctx.gameover.winner} wins.`, winnerID: ctx.gameover.winner }
        : G?.winnerMessage
            ? { message: G.winnerMessage, winnerID: G.winners?.[0] }
            : null;

    const activeName = activePlayerID != null
        ? seatStates.find(seat => seat.id === activePlayerID)?.name
        : null;

    return {
        matchID,
        phase: G?.phase,
        phaseLabel: titleCasePhase(G?.phase),
        pot: G?.pot || 0,
        currentBet: G?.currentBet || 0,
        activePlayerID,
        activeName,
        isMyTurn,
        me,
        meSeat: seatStates.find(seat => seat.id === playerID) || null,
        seatStates,
        communitySlots,
        actions,
        callAmount,
        minRaise: 20,
        maxRaise: me?.chips || 0,
        winnerState,
        statusText: winnerState?.message || (activeName ? `${activeName} is thinking...` : 'Waiting for table state...'),
    };
}
