import React from 'react';
import { Client } from 'boardgame.io/react';
import { SocketIO } from 'boardgame.io/multiplayer';
import { Poker } from '../games/poker.js';
import { createPokerUiModel } from '../games/pokerUiModel.js';
import { AppShell, Badge, ChipAmount, PlayerSeat, PlayingCard } from '../ui/components.jsx';

const server = `${window.location.protocol}//${window.location.hostname}:${window.location.port || 8000}`;

function BoardDisplay({ G, ctx, matchID }) {
    if (!G) {
        return (
            <AppShell center game>
                <Badge>Connecting to game...</Badge>
            </AppShell>
        );
    }

    const model = createPokerUiModel({ G, ctx, matchID });
    const seats = [...model.seatStates];
    while (seats.length < 6) {
        seats.push({ id: `empty-${seats.length}`, empty: true });
    }

    return (
        <AppShell game>
            <div className="table-board">
                <div className="table-hud">
                    <div>
                        <div className="table-brand">SPHERE</div>
                        <p className="app-subtitle">Texas Hold'em - Match {matchID}</p>
                    </div>
                    <div className="row">
                        <Badge variant="gold">{model.phaseLabel}</Badge>
                        <ChipAmount amount={model.pot} large />
                    </div>
                </div>

                <div className="table-center">
                    <Badge>{model.currentBet > 0 ? `Current bet ${model.currentBet}` : 'No open bet'}</Badge>
                    <div className="community-tray">
                        {model.communitySlots.map((card, index) => (
                            <PlayingCard
                                key={index}
                                card={card}
                                size="lg"
                                faceDown={!card}
                                muted={!card}
                            />
                        ))}
                    </div>
                    {model.winnerState && <Badge variant="gold">{model.winnerState.message}</Badge>}
                </div>

                {seats.slice(0, 6).map((seat, index) => (
                    <div className={`seat-position seat-position--${index}`} key={seat.id}>
                        <PlayerSeat {...seat} />
                        {!seat.empty && (
                            <div className="hole-cards" aria-label="Hidden hand">
                                <PlayingCard size="sm" faceDown />
                                <PlayingCard size="sm" faceDown />
                            </div>
                        )}
                    </div>
                ))}

                <div className="table-ticker">{model.statusText}</div>
            </div>
        </AppShell>
    );
}

const BoardClient = Client({
    game: Poker,
    board: BoardDisplay,
    multiplayer: SocketIO({ server }),
    debug: false,
});

export default function BoardView({ matchID }) {
    return <BoardClient matchID={matchID} />;
}
