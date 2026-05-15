import React, { useState } from 'react';
import { Client } from 'boardgame.io/react';
import { SocketIO } from 'boardgame.io/multiplayer';
import { Poker } from '../games/poker.js';
import { createPokerUiModel } from '../games/pokerUiModel.js';
import {
    ActionBar,
    Badge,
    ChipAmount,
    Divider,
    PlayingCard,
    StatusBar,
} from '../ui/components.jsx';

const server = `${window.location.protocol}//${window.location.hostname}:${window.location.port || 8000}`;

function PlayerBoard({ G, ctx, moves, playerID, matchID }) {
    const [raiseAmount, setRaiseAmount] = useState(20);

    if (!G) {
        return (
            <div className="phone-screen">
                <StatusBar left="Poker" center="Connecting" right={`Match ${matchID}`} />
            </div>
        );
    }

    const model = createPokerUiModel({ G, ctx, playerID, matchID });
    const me = model.me;
    if (!me) {
        return (
            <div className="phone-screen">
                <StatusBar left="Poker" center="Waiting" right={`Seat ${playerID}`} />
                <main className="phone-main">
                    <Badge>Waiting for game to start...</Badge>
                </main>
            </div>
        );
    }

    function handleAction(action, amount) {
        if (action === 'fold') moves.fold();
        if (action === 'check') moves.check();
        if (action === 'call') moves.call();
        if (action === 'bet') moves.bet(amount);
        if (action === 'raise') moves.raise(amount);
    }

    const visibleHand = me.hand?.length ? me.hand : [null, null];
    const handFaceDown = me.folded || !me.hand?.length;
    const resultLabel = ctx.gameover
        ? (ctx.gameover.winner === playerID ? 'You win the game' : `Player ${ctx.gameover.winner} wins`)
        : model.winnerState?.message;

    return (
        <div className="phone-screen">
            <StatusBar
                left={model.phaseLabel}
                center={<ChipAmount amount={model.pot} />}
                right={model.isMyTurn ? 'Your turn' : 'Waiting'}
            />

            <main className="phone-main">
                <section className="phone-card-panel">
                    {visibleHand.map((card, index) => (
                        <PlayingCard
                            key={index}
                            card={card}
                            size="lg"
                            faceDown={handFaceDown}
                            muted={me.folded}
                        />
                    ))}
                </section>

                <div className="phone-rank">
                    {me.folded ? 'Folded' : me.isAllIn ? 'All in' : resultLabel || (model.isMyTurn ? 'Action required' : model.statusText)}
                </div>

                <Divider />

                <section className="recap-strip">
                    <div className="recap-item">
                        <span>Stack</span>
                        <span>{Number(me.chips || 0).toLocaleString()}</span>
                    </div>
                    <div className="recap-item">
                        <span>Bet</span>
                        <span>{Number(me.currentBet || 0).toLocaleString()}</span>
                    </div>
                    <div className="recap-item">
                        <span>To call</span>
                        <span>{Number(model.callAmount || 0).toLocaleString()}</span>
                    </div>
                </section>

                {G.communityCards?.length > 0 && (
                    <section className="stack">
                        <Badge>Board</Badge>
                        <div className="row">
                            {model.communitySlots.map((card, index) => (
                                <PlayingCard
                                    key={index}
                                    card={card}
                                    size="sm"
                                    faceDown={!card}
                                    muted={!card}
                                />
                            ))}
                        </div>
                    </section>
                )}

                <section className="stack">
                    <Badge>Table</Badge>
                    <div className="row">
                        {model.seatStates
                            .filter(seat => seat.id !== playerID)
                            .map(seat => (
                                <Badge key={seat.id} variant={seat.active ? 'gold' : seat.folded ? 'default' : 'default'}>
                                    {seat.name}: {Number(seat.chips || 0).toLocaleString()}
                                </Badge>
                            ))}
                    </div>
                </section>
            </main>

            <footer className="phone-bottom">
                {model.actions.length > 0 ? (
                    <ActionBar
                        actions={model.actions}
                        raiseAmount={raiseAmount}
                        minRaise={model.minRaise}
                        maxRaise={model.maxRaise}
                        onRaiseAmountChange={setRaiseAmount}
                        onAction={handleAction}
                    />
                ) : (
                    <Badge>{resultLabel || (me.folded ? 'You folded' : 'Waiting for action')}</Badge>
                )}
            </footer>
        </div>
    );
}

function makeClient() {
    return Client({
        game: Poker,
        board: PlayerBoard,
        multiplayer: SocketIO({ server }),
        debug: false,
    });
}

export default function PlayerView({ matchID, playerID }) {
    const credentials = localStorage.getItem(`creds_${matchID}_${playerID}`);
    const PlayerClient = React.useMemo(() => makeClient(), []);
    return (
        <PlayerClient
            matchID={matchID}
            playerID={playerID}
            credentials={credentials}
        />
    );
}
