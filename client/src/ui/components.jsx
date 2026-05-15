import React from 'react';

const RED_SUITS = new Set(['H', 'D', '♥', '♦']);

export function AppShell({ children, center = false, game = false, className = '' }) {
    const classes = ['app-shell', center && 'app-shell--center', game && 'app-shell--game', className]
        .filter(Boolean)
        .join(' ');
    return <div className={classes}>{children}</div>;
}

export function Panel({ children, narrow = false, flat = false, className = '' }) {
    const classes = ['panel', narrow && 'panel--narrow', flat && 'panel--flat', className]
        .filter(Boolean)
        .join(' ');
    return <section className={classes}>{children}</section>;
}

export function Button({ children, variant = 'secondary', className = '', ...props }) {
    const classes = ['btn', `btn--${variant}`, className].filter(Boolean).join(' ');
    return <button className={classes} {...props}>{children}</button>;
}

export function Badge({ children, variant = 'default', className = '' }) {
    const classes = ['badge', variant !== 'default' && `badge--${variant}`, className]
        .filter(Boolean)
        .join(' ');
    return <span className={classes}>{children}</span>;
}

export function Divider() {
    return <div className="divider" />;
}

export function StatusBar({ left, center, right }) {
    return (
        <div className="status-bar">
            <span>{left}</span>
            <strong>{center}</strong>
            <span>{right}</span>
        </div>
    );
}

export function ChipAmount({ amount = 0, large = false }) {
    return (
        <span className={`chip-amount${large ? ' chip-amount--large' : ''}`}>
            {Number(amount || 0).toLocaleString()}
        </span>
    );
}

export function PlayingCard({ card, faceDown = false, size = 'md', muted = false }) {
    const rank = card?.rank || '';
    const suit = card?.suit || '';
    const red = RED_SUITS.has(suit);
    const classes = [
        'playing-card',
        `playing-card--${size}`,
        red && 'playing-card--red',
        (faceDown || !card) && 'playing-card--down',
        muted && 'playing-card--muted',
    ].filter(Boolean).join(' ');

    if (faceDown || !card) {
        return (
            <div className={classes} aria-label="Face-down card">
                <span className="playing-card__back-mark" />
            </div>
        );
    }

    return (
        <div className={classes} aria-label={`${rank} ${suit}`}>
            <span className="playing-card__corner">
                {rank}<br />{suit}
            </span>
            <span>{suit}</span>
            <span className="playing-card__corner playing-card__corner--bottom">
                {rank}<br />{suit}
            </span>
        </div>
    );
}

export function PlayerSeat({
    name,
    initials,
    chips,
    color,
    active = false,
    folded = false,
    allIn = false,
    dealer = false,
    bet = 0,
    winner = false,
    empty = false,
}) {
    const classes = [
        'player-seat',
        active && 'player-seat--active',
        folded && 'player-seat--folded',
        winner && 'player-seat--winner',
        empty && 'player-seat--empty',
    ].filter(Boolean).join(' ');
    const displayName = empty ? 'Open seat' : (name || 'Player');
    const displayInitials = empty ? '--' : (initials || displayName.slice(0, 2).toUpperCase());

    return (
        <div className={classes} style={{ '--seat-color': color }}>
            <div className="player-seat__avatar">{displayInitials}</div>
            <div className="player-seat__name">{displayName}</div>
            {!empty && <div className="player-seat__chips">{Number(chips || 0).toLocaleString()}</div>}
            {!empty && bet > 0 && <div className="player-seat__bet">Bet {bet}</div>}
            <div className="row" style={{ gap: 4, justifyContent: 'center' }}>
                {dealer && <Badge variant="gold">D</Badge>}
                {allIn && <Badge variant="danger">All in</Badge>}
                {folded && <Badge>Folded</Badge>}
                {winner && <Badge variant="gold">Winner</Badge>}
            </div>
        </div>
    );
}

export function ActionBar({ actions, raiseAmount, minRaise, maxRaise, onRaiseAmountChange, onAction }) {
    return (
        <div className="action-bar">
            {actions.map(action => {
                if (action.kind === 'amount') {
                    return (
                        <div className="action-bar__raise" key={action.id}>
                            <input
                                className="field"
                                type="number"
                                min={minRaise}
                                max={maxRaise}
                                step={10}
                                value={raiseAmount}
                                onChange={e => onRaiseAmountChange(Number(e.target.value))}
                            />
                            <Button
                                className="btn--raise"
                                variant="raise"
                                onClick={() => onAction(action.id, raiseAmount)}
                            >
                                {action.label} {raiseAmount}
                            </Button>
                        </div>
                    );
                }

                return (
                    <Button
                        key={action.id}
                        variant={action.variant}
                        onClick={() => onAction(action.id)}
                    >
                        {action.label}
                    </Button>
                );
            })}
        </div>
    );
}
